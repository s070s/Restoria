/**
 * «Αναβάθμιση όλων…» for hundreds of sites (plan 40): one run kept in the control-plane database
 * (`lib/upgrade-runs.ts`), so it survives a closed window or a restart and goes on with «Συνέχεια».
 *
 * 1. `checking`: each site's dry run in turn (`upgradeSiteWithEngine` without `confirm`); its line and plan hash are
 *    stored. Nothing changes. At its end the sample whose pages will be compared is chosen (RS-SCALE-03,
 *    `lib/upgrade-sample.ts`: the first wave, one site per distinct theme or layout, a random 2 percent) and stored, so the
 *    Owner reads which sites are compared before starting.
 * 2. `ready`: the Owner reads every line and presses «Αναβάθμιση N ιστότοπων» (`beginUpgrades`).
 * 3. `upgrading`: each site confirmed with its own stored plan hash, one at a time, `PAUSE_BETWEEN_SITES_MS` apart.
 *    The first wave (`FIRST_WAVE_SITES`, test publishes first) must be online before the rest start, and at most
 *    `MAX_BUILDING_SITES` build at once. Only the sample is built on this PC and compared page by page before its push
 *    (RS-UPG-SAFE, a compare takes many minutes per site); a difference sends nothing and stops the run. Every other
 *    site is checked by its own Cloudflare build, and a failed one stops the run like any failed build. A sample site
 *    that cannot be checked stops the run too, and no site outside the sample goes out before compared sites are online.
 *    Each upgraded site is followed until its live `/build-info.json` names the
 *    new commit (`readUpgradeLiveState`); a failed build, or no new commit online after `LIVE_TIMEOUT_MS`, stops the
 *    run by itself. A site refused on its own (its plan changed, its repository refused the push…) never stops the
 *    rest — nothing changed online — but a refusal about the engine, the settings or the GitHub login does.
 * 4. `done`: every site has its final line.
 *
 * A pushed sample site also gets the live page compare of «Αναβάθμιση μηχανής…» (`live-compare.ts`, one at a time in
 * the background): it checks the engine on the live site and removes the build kept for it. Once the site is online the
 * run waits for that compare before it decides what comes next, and a live difference stops it. A site sent without a
 * compare is never marked verified, so «Επαναφορά προηγούμενης μηχανής…» never goes back to that engine.
 *
 * The editor process is the clock (plan 45, A-08): a background job (`ensureUpgradeDriver`) calls
 * `stepUpgradeRun` again after each answer's `nextInMs`, with or without a window open, so closing the dialog
 * never stops the run; reopening it shows where the run stands, and «Διακοπή» and «Συνέχεια» still work. Each call
 * does one site's work at most, holding a short lease in the database so two editors never work at once. A run
 * nobody moved for `STALE_RUN_MS` (the editor closed) shows as stopped until «Συνέχεια».
 *
 * GitHub's limits: one site at a time with `PAUSE_BETWEEN_SITES_MS` between upgrades keeps the pushes far under
 * GitHub's 500 writes an hour, the engine's CI is asked once per run (`engine-ci.ts`), and an answer that GitHub
 * is limiting the requests (`isRateLimited`) makes the run wait, longer each time (`RATE_LIMIT_BACKOFF_MS`
 * doubled up to `MAX_BACKOFF_MS`), and then try the same site again — never marking it failed.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { parseContent } from "@/lib/schema";
import {
  COMPARING_LIVE_DETAIL,
  FIRST_WAVE_SITES,
  UPGRADE_ALL_ACTIONS,
  type BulkNext,
  type BulkPhase,
  type BulkRunView,
  type BulkSite,
  type BulkSiteState,
  type BulkSiteView,
  type BulkWaitReason,
  type UpgradeAllAction,
  type UpgradeAllAnswer,
} from "../lib/bulk-upgrade";
import { getControlPlaneDb, migrateControlPlaneDb } from "../lib/db";
import type { LiveCompareRecord } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { bulkUpgradable, upgradeCheckOf } from "../lib/publish-copy";
import { readPublishOverview } from "../lib/publish-overview";
import { buildSignature, chooseBuildSample } from "../lib/upgrade-sample";
import { SiteError } from "../lib/site-error";
import { listSites, readSite, readSiteDeploy } from "../lib/sites";
import { ENGINE_STATUS, GH_LOGIN } from "../lib/technician-commands";
import {
  claimLease,
  countComparedSitesInState,
  countSitesInState,
  createRun,
  firstComparedSiteInState,
  firstSiteInState,
  inTransaction,
  latestRun,
  releaseLease,
  renewLease,
  runSites,
  sitesInState,
  updateRun,
  updateSite,
  type SitePatch,
  type UpgradeRunRow,
  type UpgradeSiteRow,
} from "../lib/upgrade-runs";
import { scheduleBackupIfChanged } from "./backup-queue";
import { buildForCommit, sameCommit, type BuildSummary } from "./builds";
import { publishError } from "./errors";
import { GITHUB_AUTH_SENTENCE } from "./http";
import { auditedLiveCommitFrom, liveAddresses } from "./live-build-info";
import { operationCloudflare, withSteps, type OperationDeps } from "./operation-base";
import { recentBuilds } from "./provision-builds";
import { redact } from "./redact";
import { runCommand, type PublishCommandRunner } from "./run-command";
import { readSecrets } from "./secrets";
import { isBuildFailure } from "./site-build";
import { scheduleLiveCompare } from "./live-compare";
import { releaseIdleWorkingCopy } from "./disk-budget";
import { siteRepoDir } from "./publish-checkout";
import { BUILD_FAILED_SENTENCE, BUILD_STOPPED_SENTENCE } from "./site-status";
import type { OperationResponse, UpgradeRequest } from "./types";
import { CONTENT_FILE, defaultUpgradeDeps, readEngineState, upgradeSiteWithEngine, type EngineState, type SiteUpgradeOptions, type SiteUpgradeOutcome } from "./upgrade";

/** The pause between two upgrades, so GitHub and Cloudflare are never asked too fast. */
export const PAUSE_BETWEEN_SITES_MS = 30_000;
/** Upgraded sites still building at once, at most: a broken engine reaches few sites before the run stops. */
export const MAX_BUILDING_SITES = 5;
/** How often an upgraded site's live `/build-info.json` (and its build) is asked again. */
export const LIVE_CHECK_EVERY_MS = 30_000;
/** An upgraded site must show its new commit within this (a Workers build takes about 3 minutes). */
export const LIVE_TIMEOUT_MS = 15 * 60_000;
/** A run nobody moved for this long had its window or the editor closed: it waits for «Συνέχεια». */
export const STALE_RUN_MS = 2 * 60_000;
/** How long one call may hold the run; renewed while it works, so a stopped editor's hold ends by itself. */
const LEASE_MS = 2 * 60_000;
const LEASE_RENEW_MS = 30_000;
/** When another editor holds the run, ask again after this. */
export const BUSY_RETRY_MS = 5_000;
/** The first wait after GitHub limited the requests; each next one in a row is twice as long, up to the most. */
export const RATE_LIMIT_BACKOFF_MS = 5 * 60_000;
export const MAX_BACKOFF_MS = 60 * 60_000;
/** The background job waits at most this long between two steps, so a long wait still keeps the run moving. */
export const DRIVER_HEARTBEAT_MS = 30_000;
/** What GitHub (git or gh) answers when it limits the requests. */
const RATE_LIMITED_OUTPUT = /rate limit|too many requests|abuse detection|\b429\b/i;

export const NOT_LIVE_STOP_SENTENCE =
  "Η αναβάθμιση σταμάτησε μόνη της: η νέα έκδοση ενός ιστότοπου δεν δημοσιεύτηκε (δείτε τη γραμμή του παρακάτω). Οι επόμενοι ιστότοποι δεν άλλαξαν. Διορθώστε την αιτία και πατήστε «Συνέχεια».";
export const NOT_LIVE_IN_TIME_SENTENCE =
  "Ο δημοσιευμένος ιστότοπος δεν δείχνει τη νέα έκδοση, αν και πέρασε ο χρόνος μιας κατασκευής. Ανοίξτε την «Κατάσταση δημοσίευσης…» του ιστότοπου.";
export const ENGINE_CHANGED_SENTENCE =
  "Η μηχανή Restoria άλλαξε μετά τον έλεγχο, οπότε τα σχέδια των ιστότοπων δεν ισχύουν πια. Πατήστε «Νέος έλεγχος».";
export const INTERRUPTED_SENTENCE =
  "Η αναβάθμιση σταμάτησε επειδή έκλεισε ο επεξεργαστής. Πατήστε «Συνέχεια» για να προχωρήσει από εκεί που έμεινε.";
export const LOCAL_BUILD_STOP_SENTENCE =
  "Η αναβάθμιση σταμάτησε μόνη της: η νέα έκδοση ενός ιστότοπου δεν κατασκευάστηκε σε αυτόν τον υπολογιστή (δείτε τη γραμμή του παρακάτω) και δεν στάλθηκε. Διορθώστε την αιτία και πατήστε «Συνέχεια».";
export const SAMPLE_UNCHECKED_STOP_SENTENCE =
  "Η αναβάθμιση σταμάτησε μόνη της: ένας ιστότοπος του δείγματος δεν μπόρεσε να ελεγχθεί (δείτε τη γραμμή του παρακάτω) και δεν στέλνεται τίποτα άλλο. Διορθώστε την αιτία και πατήστε «Συνέχεια».";
export const SAMPLE_NOT_PROVEN_SENTENCE =
  "Η αναβάθμιση σταμάτησε μόνη της: κανένας ιστότοπος του δείγματος δεν ελέγχθηκε και δημοσιεύτηκε, οπότε οι υπόλοιποι δεν στέλνονται. Διορθώστε την αιτία και πατήστε «Νέος έλεγχος».";
export const PAGES_DIFFER_STOP_SENTENCE =
  "Η αναβάθμιση σταμάτησε μόνη της: βρέθηκαν διαφορές σε σελίδες ενός ιστότοπου (δείτε τη γραμμή του παρακάτω) και δεν στάλθηκε. Δείτε τις διαφορές· με τη «Συνέχεια» προχωρούν οι υπόλοιποι ιστότοποι.";
export const LIVE_DIFFERS_STOP_SENTENCE =
  "Η αναβάθμιση σταμάτησε: ο δημοσιευμένος ιστότοπος διαφέρει από αυτόν που ελέγχθηκε. Δείτε «Χρειάζονται προσοχή».";
/** The line of a sample site whose live pages differ from the build that was sent. */
export const LIVE_DIFFERS_SENTENCE = "Ανοίξτε τις εικόνες από τη γραμμή του ιστότοπου στο «Χρειάζονται προσοχή».";
/** The line of a sample site that is online while its live compare could not run (its engine stays unverified). */
export const LIVE_NOT_COMPARED_SENTENCE =
  "Οι σελίδες του συγκρίθηκαν πριν από την αποστολή· η σύγκριση στον δημοσιευμένο ιστότοπο δεν έγινε.";
const RUNNING_ELSEWHERE_SENTENCE =
  "Η «Αναβάθμιση όλων…» ήδη προχωρά. Πατήστε πρώτα «Διακοπή».";
const NOT_READY_SENTENCE = "Ο έλεγχος των ιστότοπων δεν έχει τελειώσει· ανοίξτε ξανά την «Αναβάθμιση όλων…».";
const UNKNOWN_ACTION_SENTENCE = "Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα της αναβάθμισης. Φορτώστε ξανά τη σελίδα.";

/** Where an upgraded site's new commit stands. */
export type LiveState = { readonly state: "live" } | { readonly state: "building" } | { readonly state: "failed"; readonly sentence: string };

/** What the live compare found; `null` when it could not compare. */
export type LiveVerdict = Pick<LiveCompareRecord, "identical" | "differing">;

/** What choosing the sample needs (RS-SCALE-03); without `signatureOf` every site is in it. */
export interface SampleDeps {
  /** A site's build features (`buildSignature`); throws when its content cannot be read. */
  readonly signatureOf?: (slug: string) => string[];
  /** A number in [0, 1) for the random share; tests fix it. */
  readonly random?: () => number;
}

/** What a run step needs from outside; tests pass fakes. */
export interface UpgradeQueueDeps extends SampleDeps {
  /** The engine to bring, after the engine checkout passed its checks (`readEngineState`). */
  readonly readEngine: () => Promise<EngineState>;
  /** One site's dry run (`{}`) or confirmed upgrade, with the commit it pushed (`upgradeSiteWithEngine`). */
  readonly upgradeSite: (slug: string, request: UpgradeRequest, engine: EngineState, options?: SiteUpgradeOptions) => Promise<SiteUpgradeOutcome>;
  /** Whether an upgraded site's new commit is online, still building, or failed (`readUpgradeLiveState`). */
  readonly liveState: (slug: string, pushedSha: string) => Promise<LiveState>;
  /**
   * The live compare of a pushed commit (`live-compare.ts`): asked right after the push, so it runs in the background
   * even when the run stops, and again once the site is online, for what it found. It never throws.
   */
  readonly compareLive?: (slug: string, pushedSha: string) => Promise<LiveVerdict | null>;
  /** Told after a site's upgrade ran (the GitHub backup queue). */
  readonly siteChanged?: (slug: string) => void;
  /** The clock (tests move it). */
  readonly now?: () => Date;
}

/** The clock alone: the requests that only read or mark the run. */
type QueueClock = Pick<UpgradeQueueDeps, "now">;

function nowOf(deps: QueueClock): number {
  return (deps.now ? deps.now() : new Date()).getTime();
}

function iso(time: number): string {
  return new Date(time).toISOString();
}

function database(given?: DatabaseSync): DatabaseSync {
  const db = given ?? getControlPlaneDb();
  migrateControlPlaneDb(db);
  return db;
}

// ---------------------------------------------------------------------------------------------------------
// Where the run stands

/** The run moves on by itself: checking or upgrading, and not stopped. */
function isMoving(run: UpgradeRunRow): boolean {
  return !run.paused && (run.phase === "checking" || run.phase === "upgrading");
}

/** A moving run that nobody holds and nobody moved for `STALE_RUN_MS`: its window or the editor closed. */
function isStale(run: UpgradeRunRow, now: number): boolean {
  if (!isMoving(run)) return false;
  const held = run.leaseUntil !== null && Date.parse(run.leaseUntil) > now;
  return !held && now - Date.parse(run.updatedAt) > STALE_RUN_MS;
}

function isRunning(run: UpgradeRunRow, now: number): boolean {
  return isMoving(run) && !isStale(run, now);
}

const LIVE_COMPARE_WAIT: BulkNext = { kind: "wait", reason: "live_compare", ms: LIVE_CHECK_EVERY_MS, count: 1 };

/** What the run does next. */
type Decision =
  | { readonly kind: "check" | "upgrade"; readonly site: UpgradeSiteRow }
  | { readonly kind: "wait"; readonly reason: BulkWaitReason; readonly ms: number; readonly count: number }
  | { readonly kind: "finish"; readonly phase: "ready" | "done" }
  | { readonly kind: "stop"; readonly sentence: string }
  | { readonly kind: "none" };

/** How long the run still waits because GitHub limited the requests (0: not waiting). */
function backoffLeft(run: UpgradeRunRow, now: number): number {
  const until = Date.parse(run.backoffUntil ?? "");
  if (Number.isNaN(until)) return 0;
  return Math.max(0, until - now);
}

/** What a decision asks of the run's sites: the first in a state, and how many are in one. */
interface SiteView {
  readonly first: (state: BulkSiteState) => UpgradeSiteRow | undefined;
  readonly count: (state: BulkSiteState) => number;
  /** The same two, of the sample alone (`localBuild`): the sites this PC compares before their push. */
  readonly firstCompared: (state: BulkSiteState) => UpgradeSiteRow | undefined;
  readonly countCompared: (state: BulkSiteState) => number;
}

/** The view of rows already read (the dialog's answer shows them all anyway). */
function viewOfRows(sites: readonly UpgradeSiteRow[]): SiteView {
  const compared = sites.filter((site) => site.localBuild);
  return {
    first: (state) => sites.find((site) => site.state === state),
    count: (state) => sites.filter((site) => site.state === state).length,
    firstCompared: (state) => compared.find((site) => site.state === state),
    countCompared: (state) => compared.filter((site) => site.state === state).length,
  };
}

/** The view that asks the database for what a step needs, so a step reads the same few rows at 10,000 sites as at 100. */
function viewOfDatabase(db: DatabaseSync, runId: number): SiteView {
  return {
    first: (state) => firstSiteInState(db, runId, state),
    count: (state) => countSitesInState(db, runId, state),
    firstCompared: (state) => firstComparedSiteInState(db, runId, state),
    countCompared: (state) => countComparedSitesInState(db, runId, state),
  };
}

function decide(run: UpgradeRunRow, sites: SiteView, now: number): Decision {
  if (!isRunning(run, now)) return { kind: "none" };
  const backoff = backoffLeft(run, now);
  if (backoff > 0) return { kind: "wait", reason: "rate_limit", ms: backoff, count: 0 };
  if (run.phase === "checking") {
    const pending = sites.first("pending");
    return pending ? { kind: "check", site: pending } : { kind: "finish", phase: "ready" };
  }
  return decideUpgrade(run, sites, now);
}

function waitForBuilds(count: number): Decision {
  return { kind: "wait", reason: "builds", ms: LIVE_CHECK_EVERY_MS, count };
}

/** The next upgrade, once the first wave is online, fewer than `MAX_BUILDING_SITES` build and the pause is over. */
function decideUpgrade(run: UpgradeRunRow, sites: SiteView, now: number): Decision {
  const ready = sites.first("ready");
  const building = sites.count("building");
  const live = sites.count("live");
  if (!ready) return building === 0 ? { kind: "finish", phase: "done" } : waitForBuilds(building);
  const firstWaveBuilding = live < run.firstWave && live + building >= run.firstWave;
  const firstWaveWait: Decision = { kind: "wait", reason: "first_wave", ms: LIVE_CHECK_EVERY_MS, count: run.firstWave };
  if (firstWaveBuilding) return firstWaveWait;
  // A site outside the sample goes out only once the sample proved the engine: as many compared sites online as the
  // first wave holds or, when no compared site is left to send or build, at least one. A refused or differing row of
  // the sample never counts.
  let next = ready;
  const comparedLive = sites.countCompared("live");
  if (!ready.localBuild && comparedLive < run.firstWave) {
    const compared = sites.firstCompared("ready");
    if (compared) next = compared;
    else if (sites.countCompared("building") > 0) return firstWaveWait;
    else if (comparedLive === 0) return { kind: "stop", sentence: SAMPLE_NOT_PROVEN_SENTENCE };
  }
  if (building >= MAX_BUILDING_SITES) return waitForBuilds(building);
  const pause = pauseLeft(run, now);
  if (pause > 0) return { kind: "wait", reason: "pause", ms: pause, count: 0 };
  return { kind: "upgrade", site: next };
}

function pauseLeft(run: UpgradeRunRow, now: number): number {
  const last = Date.parse(run.lastUpgradeAt ?? "");
  if (Number.isNaN(last)) return 0;
  return Math.max(0, PAUSE_BETWEEN_SITES_MS - (now - last));
}

function nextOf(decision: Decision): BulkNext {
  if (decision.kind === "check" || decision.kind === "upgrade") return { kind: decision.kind, name: decision.site.displayName };
  if (decision.kind === "wait") return { kind: "wait", reason: decision.reason, ms: decision.ms, count: decision.count };
  return { kind: "none" };
}

/** When the dialog asks the run to go on: at once (work, or a finish to record), after a wait, or never. */
function nextInMsOf(decision: Decision): number | null {
  if (decision.kind === "none") return null;
  return decision.kind === "wait" ? decision.ms : 0;
}

/**
 * The technician's command for a stop only the technician can fix, by its sentence: the run stores the sentence
 * alone, and «Αναβάθμιση όλων…» shows the command in the closed «Για τον τεχνικό σας» fold (UXF2-B5-E review).
 */
const STOP_TECHNICIAN_COMMANDS: ReadonlyMap<string, string> = new Map([
  [LOCAL_SENTENCES.engine_dirty, ENGINE_STATUS],
  [GITHUB_AUTH_SENTENCE, GH_LOGIN],
  // The shared fallback sends the GitHub case to the technician too.
  [LOCAL_SENTENCES.provider_auth, GH_LOGIN],
]);

function viewOf(run: UpgradeRunRow, sites: readonly UpgradeSiteRow[], decision: Decision, now: number): BulkRunView {
  const stale = isStale(run, now);
  const stopReason = run.paused ? run.stopReason : stale ? INTERRUPTED_SENTENCE : "";
  const stopTechnician = STOP_TECHNICIAN_COMMANDS.get(stopReason);
  return {
    phase: run.phase,
    paused: run.paused || stale,
    stopReason,
    ...(stopTechnician ? { stopTechnician } : {}),
    firstWave: run.firstWave,
    working: run.leaseUntil !== null && Date.parse(run.leaseUntil) > now,
    sites: sites.map((site) => siteViewOf(run, site)),
    next: decision.kind !== "none" && sites.some(isComparingLive) ? LIVE_COMPARE_WAIT : nextOf(decision),
  };
}

function siteViewOf(run: UpgradeRunRow, site: UpgradeSiteRow): BulkSiteView {
  const view = { slug: site.slug, displayName: site.displayName, state: site.state, detail: site.detail };
  // The sample is chosen when the check ends; before that no site is said to be compared or not.
  return run.phase === "checking" ? view : { ...view, compared: site.localBuild };
}

/** Online, with the run waiting for its live compare (`comparedLivePatch`). */
function isComparingLive(site: UpgradeSiteRow): boolean {
  return site.state === "building" && site.detail === COMPARING_LIVE_DETAIL;
}

function answerOf(db: DatabaseSync, now: number): UpgradeAllAnswer {
  const run = latestRun(db);
  if (!run) return { run: null, nextInMs: null };
  const sites = runSites(db, run.id);
  const decision = decide(run, viewOfRows(sites), now);
  return { run: viewOf(run, sites, decision, now), nextInMs: nextInMsOf(decision) };
}

// ---------------------------------------------------------------------------------------------------------
// The Owner's requests

/** The current run as the dialog shows it; nothing changes. */
export function readUpgradeRun(deps: QueueClock = {}, given?: DatabaseSync): UpgradeAllAnswer {
  return answerOf(database(given), nowOf(deps));
}

/** A new run over `sites` (checked first), replacing the last one; refused while another window moves it. */
export function startUpgradeRun(sites: readonly BulkSite[], deps: QueueClock = {}, given?: DatabaseSync): UpgradeAllAnswer {
  const db = database(given);
  const now = nowOf(deps);
  const current = latestRun(db);
  if (current && isRunning(current, now)) throw publishError("busy", { reason: "upgrade_all_running" }, RUNNING_ELSEWHERE_SENTENCE);
  createRun(db, sites, sites.length > 0 ? "checking" : "done", iso(now));
  return answerOf(db, now);
}

/** «Αναβάθμιση N ιστότοπων»: the checked run starts its upgrades, the first wave first. */
export function beginUpgrades(deps: QueueClock = {}, given?: DatabaseSync): UpgradeAllAnswer {
  const db = database(given);
  const now = nowOf(deps);
  const run = latestRun(db);
  if (run?.phase !== "ready") throw new SiteError("invalid_request", 409, NOT_READY_SENTENCE, { reason: "not_ready" });
  const ready = countSitesInState(db, run.id, "ready");
  const firstWave = Math.min(FIRST_WAVE_SITES, ready);
  updateRun(db, run.id, { phase: ready > 0 ? "upgrading" : "done", firstWave, paused: false, stopReason: "" }, iso(now));
  return answerOf(db, now);
}

/** «Διακοπή»: the run stops; a call already working on a site finishes that site. */
export function pauseUpgradeRun(deps: QueueClock = {}, given?: DatabaseSync): UpgradeAllAnswer {
  const db = database(given);
  const now = nowOf(deps);
  const run = latestRun(db);
  if (run && isMoving(run)) updateRun(db, run.id, { paused: true, stopReason: "" }, iso(now));
  return answerOf(db, now);
}

/** «Συνέχεια»: a run stopped by the Owner, by itself or by a closed window goes on from where it stopped. */
export function resumeUpgradeRun(deps: QueueClock = {}, given?: DatabaseSync): UpgradeAllAnswer {
  const db = database(given);
  const now = nowOf(deps);
  const run = latestRun(db);
  if (run && (run.phase === "checking" || run.phase === "upgrading")) updateRun(db, run.id, { paused: false, stopReason: "" }, iso(now));
  return answerOf(db, now);
}

// ---------------------------------------------------------------------------------------------------------
// One step

/** What the background job needs after a step: when to ask again, and where the run stands (no row of its sites). */
interface UpgradeStepAnswer {
  readonly nextInMs: number | null;
  /** `null` when no run exists. */
  readonly phase: BulkPhase | null;
  readonly paused: boolean;
}

/**
 * One step of a running run (see the module comment), holding its lease; the answer says when to ask again.
 * It reads only the rows the step needs, so its cost does not grow with the fleet.
 */
export async function stepUpgradeRun(deps: UpgradeQueueDeps, given?: DatabaseSync): Promise<UpgradeStepAnswer> {
  const db = database(given);
  const busy = await moveRun(db, deps);
  const now = nowOf(deps);
  const run = latestRun(db);
  if (!run) return { nextInMs: null, phase: null, paused: false };
  const nextInMs = busy ? BUSY_RETRY_MS : nextInMsOf(decide(run, viewOfDatabase(db, run.id), now));
  return { nextInMs, phase: run.phase, paused: run.paused || isStale(run, now) };
}

/** The writes a step makes once its awaited work (a site's dry run or upgrade) is done. */
type Writes = () => void;
const NO_WRITES: Writes = () => undefined;

/** Claim the run, do one step, let go; `true` when another editor holds the run. A run that does not move is left alone. */
async function moveRun(db: DatabaseSync, deps: UpgradeQueueDeps): Promise<boolean> {
  const now = nowOf(deps);
  const run = latestRun(db);
  if (!run || !isRunning(run, now)) return false;
  const owner = claimLease(db, run.id, iso(now), iso(now + LEASE_MS));
  if (!owner) return true;
  const renewal = setInterval(() => renewLease(db, run.id, owner, iso(nowOf(deps) + LEASE_MS)), LEASE_RENEW_MS);
  // The renewal alone must not keep the editor process running.
  renewal.unref();
  let released = false;
  try {
    const writes = await step(db, run.id, deps);
    clearInterval(renewal);
    // One commit for what the step found out, the run having moved (a step that only waited too: a window is keeping
    // it, so it is never taken as abandoned) and the lease let go. Never open across the awaited work above.
    inTransaction(db, () => {
      writes();
      updateRun(db, run.id, {}, iso(nowOf(deps)));
      releaseLease(db, run.id, owner);
    });
    released = true;
  } finally {
    clearInterval(renewal);
    if (!released) releaseLease(db, run.id, owner);
  }
  return false;
}

/** The run, while it still moves: `null` after «Διακοπή» or «Νέος έλεγχος» from another window. */
function movingRun(db: DatabaseSync, runId: number): UpgradeRunRow | null {
  const run = latestRun(db);
  return run && run.id === runId && isMoving(run) ? run : null;
}

/** Follow the upgraded sites, then do what comes next: a check, an upgrade, or recording the end of a phase. */
async function step(db: DatabaseSync, runId: number, deps: UpgradeQueueDeps): Promise<Writes> {
  const run = movingRun(db, runId);
  if (!run) return NO_WRITES;
  if (run.phase === "upgrading" && (await followBuildingSites(db, run, deps))) return NO_WRITES;
  const decision = decide(run, viewOfDatabase(db, run.id), nowOf(deps));
  if (decision.kind === "finish") return finishPhase(db, run, decision.phase, deps);
  if (decision.kind === "stop") return () => stopRun(db, run, decision.sentence, deps);
  if (decision.kind === "check") return checkSite(db, run, decision.site, deps);
  if (decision.kind === "upgrade") return upgradeOneSite(db, run, decision.site, deps);
  return NO_WRITES;
}

/** The features of a site that cannot be read: one of its own, so it is never taken for covered and is compared. */
function featuresOrUnique(slug: string, signatureOf: (slug: string) => string[]): string[] {
  try {
    return signatureOf(slug);
  } catch {
    return [`unreadable:${slug}`];
  }
}

/**
 * The ready sites outside the sample (`chooseBuildSample`): they are sent without a build and a page compare on this PC.
 * Reads every ready site's content, so it runs before the write transaction opens.
 */
function sitesOutsideSample(ready: readonly UpgradeSiteRow[], deps: SampleDeps): UpgradeSiteRow[] {
  const { signatureOf } = deps;
  if (!signatureOf) return [];
  const candidates = ready.map((site) => ({ position: site.position, features: featuresOrUnique(site.slug, signatureOf) }));
  const sample = chooseBuildSample(candidates, Math.min(FIRST_WAVE_SITES, ready.length), deps.random ?? Math.random);
  return ready.filter((site) => !sample.has(site.position));
}

/** The end of a phase; a check that ends also stores which sites the upgrades will compare. */
function finishPhase(db: DatabaseSync, run: UpgradeRunRow, phase: "ready" | "done", deps: UpgradeQueueDeps): Writes {
  const outside = phase === "ready" ? sitesOutsideSample(sitesInState(db, run.id, "ready"), deps) : [];
  return () => {
    for (const site of outside) updateSite(db, run.id, site.position, { localBuild: false });
    updateRun(db, run.id, { phase }, iso(nowOf(deps)));
  };
}

/** Stop the run by itself, saying why. */
function stopRun(db: DatabaseSync, run: UpgradeRunRow, reason: string, deps: QueueClock): void {
  updateRun(db, run.id, { paused: true, stopReason: reason }, iso(nowOf(deps)));
}

/** The Greek sentence of a refusal; anything unexpected is logged and said as the operations say it. */
function refusalSentence(err: unknown): string {
  return withSteps(err, []).message;
}

/** A refusal that every next site would get too: the engine, the publishing settings, the GitHub login. */
function stopsTheRun(err: unknown): boolean {
  return err instanceof SiteError && (err.code === "engine_dirty" || err.code === "not_configured" || err.code === "provider_auth");
}

/** Whether a refusal is GitHub limiting the requests: the run waits and tries the same site again (A-08). */
export function isRateLimited(err: unknown): boolean {
  if (!(err instanceof SiteError)) return false;
  return RATE_LIMITED_OUTPUT.test(`${err.message}\n${JSON.stringify(err.details)}`);
}

/** GitHub limited the requests: the run waits, twice as long as the last time in a row, up to `MAX_BACKOFF_MS`. */
function backOff(db: DatabaseSync, run: UpgradeRunRow, deps: QueueClock): void {
  const count = run.backoffCount + 1;
  const wait = Math.min(RATE_LIMIT_BACKOFF_MS * 2 ** (count - 1), MAX_BACKOFF_MS);
  const now = nowOf(deps);
  updateRun(db, run.id, { backoffUntil: iso(now + wait), backoffCount: count }, iso(now));
}

/** A step GitHub answered: the next limit starts again from the shortest wait. */
function clearBackoff(db: DatabaseSync, run: UpgradeRunRow, deps: QueueClock): void {
  if (run.backoffCount === 0 && run.backoffUntil === null) return;
  updateRun(db, run.id, { backoffUntil: null, backoffCount: 0 }, iso(nowOf(deps)));
}

/** The engine to bring, checked; `null` after stopping the run (the engine refused, or changed since the check) or
 *  when GitHub asked it to wait. */
async function engineFor(db: DatabaseSync, run: UpgradeRunRow, deps: UpgradeQueueDeps): Promise<EngineState | null> {
  let engine: EngineState;
  try {
    engine = await deps.readEngine();
  } catch (err) {
    if (isRateLimited(err)) backOff(db, run, deps);
    else stopRun(db, run, refusalSentence(err), deps);
    return null;
  }
  if (run.engineSha === "") {
    updateRun(db, run.id, { engineSha: engine.sha }, iso(nowOf(deps)));
    return engine;
  }
  if (engine.sha === run.engineSha) return engine;
  stopRun(db, run, ENGINE_CHANGED_SENTENCE, deps);
  return null;
}

/** What a dry run says about a site: an upgrade to confirm later, up to date, or its own menu. */
function checkPatch(answer: OperationResponse): SitePatch {
  if (answer.kind !== "plan") return { state: "up_to_date", detail: "", planHash: "" };
  const check = upgradeCheckOf(answer.plan);
  return { state: check.state, detail: check.summary, planHash: check.planHash ?? "" };
}

/** One site's dry run: its line and plan hash, written with the rest of the step (`moveRun`). */
async function checkSite(db: DatabaseSync, run: UpgradeRunRow, site: UpgradeSiteRow, deps: UpgradeQueueDeps): Promise<Writes> {
  const engine = await engineFor(db, run, deps);
  if (!engine) return NO_WRITES;
  let patch: SitePatch;
  try {
    patch = checkPatch((await deps.upgradeSite(site.slug, {}, engine)).answer);
  } catch (err) {
    if (isRateLimited(err)) {
      backOff(db, run, deps);
      return NO_WRITES;
    }
    if (stopsTheRun(err)) {
      stopRun(db, run, refusalSentence(err), deps);
      return NO_WRITES;
    }
    patch = { state: "refused", detail: refusalSentence(err) };
  }
  return () => {
    clearBackoff(db, run, deps);
    updateSite(db, run.id, site.position, patch);
  };
}

/** A pushed commit the run follows until it is online. */
function buildingPatch(pushedSha: string, now: string): SitePatch {
  return { state: "building", detail: "", pushedSha, pushedAt: now, checkedAt: now };
}

/** A site whose page compare found differences: nothing was sent; its own menu shows them (RS-UPG-SAFE). */
export const PAGES_DIFFER_SENTENCE =
  "Βρέθηκαν διαφορές σε σελίδες και δεν στάλθηκε τίποτα. Ανοίξτε «Αναβάθμιση μηχανής…» από το μενού του ιστότοπου για να τις δείτε και να αποφασίσετε.";

/** What a confirmed upgrade leaves: its commit to follow, nothing pushed (the site got the engine meanwhile), or pages that differ. */
function upgradePatch(outcome: SiteUpgradeOutcome, now: string): SitePatch {
  if (outcome.answer.kind === "differences") return { state: "differs", detail: PAGES_DIFFER_SENTENCE };
  if (!outcome.pushedSha) return { state: "up_to_date", detail: "" };
  return buildingPatch(outcome.pushedSha, now);
}

/**
 * A confirmed upgrade answered `plan_changed` although its push is in: the editor stopped after the push, before the
 * row moved to «building», so the site is up to date now and its plan hash no longer fits (CP-PUBLISH-11). The commit
 * `main` holds then, to follow like any pushed one; `null` for any other change of plan (the row is refused as before).
 */
async function pushedBeforeStop(err: unknown, site: UpgradeSiteRow, engine: EngineState, deps: UpgradeQueueDeps): Promise<string | null> {
  if (!(err instanceof SiteError) || err.code !== "plan_changed") return null;
  try {
    const fresh = await deps.upgradeSite(site.slug, {}, engine);
    const upToDate = fresh.answer.kind === "plan" && upgradeCheckOf(fresh.answer.plan).state === "up_to_date";
    return upToDate ? (fresh.mainSha ?? null) : null;
  } catch {
    // The row is refused with the first answer; «Συνέχεια» asks again.
    return null;
  }
}

/** One site's upgrade, confirmed with the plan its check stored; the pause before the next counts from its end. */
async function upgradeOneSite(db: DatabaseSync, run: UpgradeRunRow, site: UpgradeSiteRow, deps: UpgradeQueueDeps): Promise<Writes> {
  const engine = await engineFor(db, run, deps);
  if (!engine) return NO_WRITES;
  let patch: SitePatch;
  try {
    const outcome = await deps.upgradeSite(site.slug, { confirm: true, planHash: site.planHash }, engine, { localBuild: site.localBuild });
    patch = upgradePatch(outcome, iso(nowOf(deps)));
  } catch (err) {
    if (isRateLimited(err)) {
      backOff(db, run, deps);
      return NO_WRITES;
    }
    if (stopsTheRun(err)) {
      stopRun(db, run, refusalSentence(err), deps);
      return NO_WRITES;
    }
    // A tree that did not build here was not pushed; the same engine would likely fail the next site too.
    if (isBuildFailure(err)) {
      updateSite(db, run.id, site.position, { state: "refused", detail: refusalSentence(err) });
      stopRun(db, run, LOCAL_BUILD_STOP_SENTENCE, deps);
      return NO_WRITES;
    }
    const pushedSha = await pushedBeforeStop(err, site, engine, deps);
    // A sample site that could not be checked proves nothing about the engine: nothing more is sent.
    if (!pushedSha && site.localBuild) {
      updateSite(db, run.id, site.position, { state: "refused", detail: refusalSentence(err) });
      stopRun(db, run, SAMPLE_UNCHECKED_STOP_SENTENCE, deps);
      return NO_WRITES;
    }
    patch = pushedSha ? buildingPatch(pushedSha, iso(nowOf(deps))) : { state: "refused", detail: refusalSentence(err) };
  } finally {
    deps.siteChanged?.(site.slug);
  }
  // As after «Αναβάθμιση μηχανής…»: the compare checks the live pages and removes the build it kept for them.
  if (site.localBuild && patch.state === "building" && patch.pushedSha) void deps.compareLive?.(site.slug, patch.pushedSha);
  return () => {
    clearBackoff(db, run, deps);
    updateSite(db, run.id, site.position, patch);
    updateRun(db, run.id, { lastUpgradeAt: iso(nowOf(deps)) }, iso(nowOf(deps)));
    // The Owner looks before the same engine reaches another site.
    if (patch.state === "differs") stopRun(db, run, PAGES_DIFFER_STOP_SENTENCE, deps);
  };
}

/** Whether an upgraded site is due to be asked again (`LIVE_CHECK_EVERY_MS` after the last time, or its push). */
function isDue(site: UpgradeSiteRow, now: number): boolean {
  const last = Date.parse(site.checkedAt ?? site.pushedAt ?? "");
  return Number.isNaN(last) || now - last >= LIVE_CHECK_EVERY_MS;
}

/** The site's new state once asked: online, not online (with the reason), or still building until the timeout. */
async function liveOutcome(site: UpgradeSiteRow, deps: UpgradeQueueDeps): Promise<SitePatch> {
  let answer: LiveState;
  try {
    answer = await deps.liveState(site.slug, site.pushedSha);
  } catch {
    // Unknown counts as still building: the timeout below still ends the wait.
    answer = { state: "building" };
  }
  const now = nowOf(deps);
  const checkedAt = iso(now);
  if (answer.state === "live") return { state: "live", checkedAt };
  if (answer.state === "failed") return { state: "not_live", detail: answer.sentence, checkedAt };
  const late = now - Date.parse(site.pushedAt ?? "") >= LIVE_TIMEOUT_MS;
  return late ? { state: "not_live", detail: NOT_LIVE_IN_TIME_SENTENCE, checkedAt } : { checkedAt };
}

/**
 * An online sample site with what its live compare found. It takes many minutes, so the row says it is not finished
 * while the run waits; the next wave is decided only after it.
 */
async function comparedLivePatch(db: DatabaseSync, run: UpgradeRunRow, site: UpgradeSiteRow, online: SitePatch, deps: UpgradeQueueDeps): Promise<SitePatch> {
  if (!deps.compareLive) return online;
  updateSite(db, run.id, site.position, { detail: COMPARING_LIVE_DETAIL });
  const verdict = await deps.compareLive(site.slug, site.pushedSha);
  if (!verdict) return { ...online, detail: LIVE_NOT_COMPARED_SENTENCE };
  if (!verdict.identical) return { ...online, state: "live_differs", detail: LIVE_DIFFERS_SENTENCE };
  return { ...online, detail: "" };
}

/** The sentence a site's new state stops the whole run with, if any. */
function stopSentenceOf(state: BulkSiteState | undefined): string | null {
  if (state === "not_live") return NOT_LIVE_STOP_SENTENCE;
  return state === "live_differs" ? LIVE_DIFFERS_STOP_SENTENCE : null;
}

/**
 * Ask each upgraded site that is due whether its new commit is online, and compare an online sample site's live pages.
 * `true` when the run does not go on: a site stopped it (not online, or its live pages differ), or it was stopped
 * meanwhile.
 */
async function followBuildingSites(db: DatabaseSync, run: UpgradeRunRow, deps: UpgradeQueueDeps): Promise<boolean> {
  for (const site of sitesInState(db, run.id, "building")) {
    if (!isDue(site, nowOf(deps))) continue;
    let patch = await liveOutcome(site, deps);
    if (patch.state === "live" && site.localBuild) patch = await comparedLivePatch(db, run, site, patch, deps);
    updateSite(db, run.id, site.position, patch);
    const stopSentence = stopSentenceOf(patch.state);
    if (stopSentence) {
      stopRun(db, run, stopSentence, deps);
      return true;
    }
    // A live compare takes many minutes: «Διακοπή» may have been pressed meanwhile.
    if (!movingRun(db, run.id)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------------------------------------
// The editor's real dependencies

/** The newest build of `sha` on the site's Worker, or `null` when it is not listed or cannot be read. GET only. */
async function buildOfCommit(slug: string, sha: string, deps: OperationDeps): Promise<BuildSummary | null> {
  const cloudflare = readSiteDeploy(slug)?.cloudflare;
  if (!cloudflare?.accountId || !cloudflare.workerName) return null;
  try {
    const secrets = await readSecrets();
    if (!secrets) return null;
    const cf = operationCloudflare(slug, "upgrade", secrets, deps, true);
    return buildForCommit(await recentBuilds(cf, cloudflare.accountId, cloudflare.workerName), sha);
  } catch {
    // The live site stays the proof: a list that cannot be read now only delays the news of a failure.
    return null;
  }
}

/**
 * Where an upgraded site's new commit stands: online once the live `/build-info.json` names it, failed once its
 * build failed or was cancelled, else still building. The live site is read where «Κατάσταση δημοσίευσης…» reads it
 * (`liveAddresses`: its connected domain, then workers.dev), so a site whose workers.dev address is turned off is
 * not taken as never online. GET only: the live site without a key, Cloudflare read-only.
 */
export async function readUpgradeLiveState(slug: string, pushedSha: string, deps: OperationDeps): Promise<LiveState> {
  const deploy = readSiteDeploy(slug);
  const addresses = deploy ? liveAddresses(deploy) : [];
  const live = await auditedLiveCommitFrom(slug, "upgrade", deps.fetch, addresses);
  if (sameCommit(live.sha, pushedSha)) return { state: "live" };
  const build = await buildOfCommit(slug, pushedSha, deps);
  if (build?.state === "failed") return { state: "failed", sentence: BUILD_FAILED_SENTENCE };
  if (build?.state === "cancelled") return { state: "failed", sentence: BUILD_STOPPED_SENTENCE };
  return { state: "building" };
}

/**
 * Whether the site's working copy is not needed any more after one upgrade step's answer: the upgrade finished, or a
 * dry run found nothing this run will upgrade (up to date, or its own menu). A dry run that is `ready` keeps its copy:
 * the confirmed upgrade of the same run uses it next.
 */
function copyIsIdleAfter(answer: OperationResponse): boolean {
  if (answer.kind !== "plan") return true;
  return upgradeCheckOf(answer.plan).state !== "ready";
}

/** Replaceable parts of the production wiring, for tests (the real upgrade reads the secrets file). */
interface UpgradeQueueSeams {
  readonly upgrade?: UpgradeQueueDeps["upgradeSite"];
  readonly run?: PublishCommandRunner;
}

/** The production dependencies: the engine checkout, the site upgrade, the live check, the backup queue. */
export function defaultUpgradeQueueDeps(seams: UpgradeQueueSeams = {}): UpgradeQueueDeps {
  const operation: OperationDeps = { fetch: (url, init) => fetch(url, init), run: runCommand };
  const upgrade: UpgradeQueueDeps["upgradeSite"] =
    seams.upgrade ?? (async (slug, request, engine, options) => upgradeSiteWithEngine(slug, request, engine, await defaultUpgradeDeps(), options));
  return {
    // Built when used: the commit author comes from the saved settings, which are read without blocking (async).
    readEngine: async () => readEngineState(await defaultUpgradeDeps()),
    upgradeSite: async (slug, request, engine, options) => {
      const outcome = await upgrade(slug, request, engine, options);
      // The site is idle again: its working copy is a cache of GitHub and goes (RS-SCALE-06). Every dry run of a bulk
      // check clones one, so those that will not be upgraded release it too (else the whole check keeps ~0.14 GB per site).
      if (copyIsIdleAfter(outcome.answer)) await releaseIdleWorkingCopy(slug, seams.run);
      return outcome;
    },
    liveState: (slug, pushedSha) => readUpgradeLiveState(slug, pushedSha, operation),
    compareLive: (slug, pushedSha) => scheduleLiveCompare(slug, pushedSha),
    signatureOf: siteBuildSignature,
    siteChanged: scheduleBackupIfChanged,
  };
}

/** The sites a new run goes through (`bulkUpgradable`, as the dashboard lists them), test publishes first. */
export async function upgradableSites(): Promise<BulkSite[]> {
  const sites = listSites();
  const infos = (await readPublishOverview(sites)).sites;
  const chosen = sites.filter((site) => bulkUpgradable(site, infos[site.slug]));
  // A test publish makes the safest first wave: nobody relies on it yet.
  const ordered = [...chosen.filter((site) => infos[site.slug]?.test), ...chosen.filter((site) => !infos[site.slug]?.test)];
  return ordered.map((site) => ({ slug: site.slug, displayName: site.displayName }));
}

/**
 * The build features (`buildSignature`) of the content in the site's working copy `data/repos/<slug>`, the tree the
 * upgrade changes and pushes. A working copy the idle cleanup removed (`disk-budget.ts`, RS-SCALE-06) is no failure: the
 * site's own document stands in for it. Throws when a copy exists but cannot be read, or when there is neither, so the
 * site is compared.
 */
export function siteBuildSignature(slug: string): string[] {
  const file = join(siteRepoDir(slug), CONTENT_FILE);
  // Already parsed by `readSite`, so it is not parsed again.
  if (!existsSync(file)) return buildSignature(readSite(slug).content);
  const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
  return buildSignature(parseContent(raw));
}

/** The dialog's request body `{action}`; `invalid_request` for anything else. */
export function parseUpgradeAllAction(body: unknown): UpgradeAllAction {
  const action = isRecord(body) ? body.action : undefined;
  const known = UPGRADE_ALL_ACTIONS.find((name) => name === action);
  if (!known) throw new SiteError("invalid_request", 400, UNKNOWN_ACTION_SENTENCE, { field: "action" });
  return known;
}

// ---------------------------------------------------------------------------------------------------------
// The background job (A-08)

/** Wait `ms`; tests pass one that moves a fake clock. */
export type Sleep = (ms: number) => Promise<void>;

function realSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Move the run step by step until it no longer moves on by itself (stopped, checked and waiting for the Owner, or
 * done). Each wait is at most `DRIVER_HEARTBEAT_MS`, so even a long wait (GitHub's rate limit) marks the run as
 * moving and it is never taken for one whose editor closed.
 */
export async function driveUpgradeRun(deps: UpgradeQueueDeps, sleep: Sleep = realSleep, given?: DatabaseSync): Promise<void> {
  for (;;) {
    const answer = await stepUpgradeRun(deps, given);
    if (answer.nextInMs === null) return;
    await sleep(Math.min(answer.nextInMs, DRIVER_HEARTBEAT_MS));
  }
}

/** The one background job of this editor process; kept on `globalThis`, so every server bundle shares it. */
const DRIVER_KEY = Symbol.for("restoria.upgrade-all.driver");

interface DriverState {
  running: boolean;
}

function driverState(): DriverState {
  const holder = globalThis as unknown as Record<symbol, DriverState | undefined>;
  const existing = holder[DRIVER_KEY];
  if (existing) return existing;
  const created: DriverState = { running: false };
  holder[DRIVER_KEY] = created;
  return created;
}

/**
 * The run moves on in this editor process, with or without a window open: started unless it already runs. An
 * unexpected error ends the job (logged); the run then shows as stopped and «Συνέχεια» starts it again.
 */
export function ensureUpgradeDriver(makeDeps: () => UpgradeQueueDeps = defaultUpgradeQueueDeps): void {
  const state = driverState();
  if (state.running) return;
  let deps: UpgradeQueueDeps;
  try {
    deps = makeDeps();
  } catch (err) {
    // e.g. no publishing settings yet: the run stops with that refusal, as a step would have stopped it.
    stopMovingRun(refusalSentence(err));
    return;
  }
  state.running = true;
  void driveUpgradeRun(deps)
    .catch((err: unknown) => console.error("restoria: the upgrade-all background job stopped on an unexpected error", redact(err instanceof Error ? (err.stack ?? err.message) : String(err))))
    .finally(() => {
      state.running = false;
    });
}

/** A moving run stops by itself with `reason` (the background job could not start). */
export function stopMovingRun(reason: string, deps: QueueClock = {}, given?: DatabaseSync): void {
  const db = database(given);
  const run = latestRun(db);
  if (run && isMoving(run)) stopRun(db, run, reason, deps);
}

/** The run as it stands (`GET`); a run that moves gets its background job back (an editor restarted meanwhile). */
export function watchUpgradeRun(): UpgradeAllAnswer {
  const answer = readUpgradeRun();
  if (answer.nextInMs !== null) ensureUpgradeDriver();
  return answer;
}

/** What one request of the dialog does to the run; the background job moves it afterwards. */
async function applyUpgradeAllAction(action: UpgradeAllAction): Promise<UpgradeAllAnswer> {
  switch (action) {
    case "start":
      return startUpgradeRun(await upgradableSites());
    case "advance":
      // Older windows asked the run to move on; the background job does that now.
      return readUpgradeRun();
    case "upgrade":
      return beginUpgrades();
    case "stop":
      return pauseUpgradeRun();
    case "resume":
      return resumeUpgradeRun();
  }
}

/** One request of the dialog (`POST /restoria/api/upgrade-all`); a run that moves on runs as a background job. */
export async function runUpgradeAllAction(action: UpgradeAllAction): Promise<UpgradeAllAnswer> {
  const answer = await applyUpgradeAllAction(action);
  if (answer.nextInMs !== null) ensureUpgradeDriver();
  return answer;
}
