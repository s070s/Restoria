/**
 * The compare after an upgrade's deploy (RS-UPG-SAFE, FR-004): once the pushed commit is online, every page of the live
 * site is compared with the upgraded build the push was checked with (`compare-store.ts` keeps it), asking past the
 * site's cache. The result is saved, and the engine is recorded as verified live or not (`engineHistory`). It only
 * reads the live site (GET): no form is sent.
 *
 * Every end is one line of the site's activity log: the pages all the same, the pages that differ (with a row under
 * «Χρειάζονται προσοχή»), or why nothing was compared (`liveCompareSkipped`; the engine then stays unchecked,
 * `verifiedLive: null`) — also when the editor closed before the check (`reportInterruptedLiveCompares`).
 */
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";
import { getControlPlaneDb, migrateControlPlaneDb } from "../lib/db";
import type { LiveCompareRecord, SiteDeploy } from "../lib/deploy-settings";
import { latestRun, sitesInState } from "../lib/upgrade-runs";
import { readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { appendAudit, appendAuditSafely } from "./audit";
import { auditAction, type LiveCompareSkip } from "./audit-actions";
import {
  clearLiveComparePending,
  compareDir,
  compareFolders,
  differencesHash,
  discardKeptBuild,
  holdCompare,
  livePictureDir,
  markLiveComparePending,
  pendingLiveCompares,
  saveCompare,
  startedCompares,
  type SavedCompare,
} from "./compare-store";
import { primaryAddress } from "./live-build-info";
import { compareBrowser, compareOrigins, type PageCompareResult } from "./page-compare";
import { sitemapPaths } from "./page-signature";
import { runCommand } from "./run-command";
import { serveStaticFolder } from "./static-site-server";
import { differingViews } from "./upgrade";
import { LIVE_CHECK_EVERY_MS, LIVE_TIMEOUT_MS, readUpgradeLiveState, type LiveState } from "./upgrade-queue";

export interface LiveCompareInput {
  /** The live site's origin. */
  readonly liveOrigin: string;
  /** The upgraded build the push was checked with. */
  readonly afterOut: string;
  readonly pictureDir: string;
}

export interface LiveCompareDeps {
  readonly liveState: (slug: string, sha: string) => Promise<LiveState>;
  readonly compare: (input: LiveCompareInput) => Promise<PageCompareResult>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
}

/** What one live compare came to: the saved compare, or why nothing was compared. */
type LiveCompareOutcome = SavedCompare | { readonly skipped: LiveCompareSkip };

/** A compare that cannot run for a reason the log names (no browser), not an unexpected error. */
export class LiveCompareSkippedError extends Error {
  constructor(readonly reason: LiveCompareSkip) {
    super(`live pages not compared: ${reason}`);
  }
}

/**
 * How many times the live state is asked before the site counts as no longer serving the pushed commit. Right after a
 * new version comes online a read may still reach the old one: on 2026-12-01 the read 75 ms after the first «live»
 * answer named the old commit, and the compare was dropped without a word.
 */
export const LIVE_RECHECKS = 3;

/** Live compares run one at a time on this computer: each serves a whole built site to a browser for many minutes. */
let lastTurn: Promise<unknown> = Promise.resolve();

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = lastTurn.then(work);
  // A compare that failed never holds back the next one.
  lastTurn = turn.catch(() => undefined);
  return turn;
}

function skipped(reason: LiveCompareSkip): LiveCompareOutcome {
  return { skipped: reason };
}

const STILL_BUILDING: LiveState = { state: "building" };

/** Waits until the pushed commit is online: `live`, or why it did not come (its build failed, or `LIVE_TIMEOUT_MS` passed). */
async function waitUntilLive(slug: string, pushedSha: string, deps: LiveCompareDeps): Promise<"live" | LiveCompareSkip> {
  const deadline = deps.now() + LIVE_TIMEOUT_MS;
  for (;;) {
    // A state that cannot be read counts as still building: the deadline still ends the wait.
    const answer = await deps.liveState(slug, pushedSha).catch(() => STILL_BUILDING);
    if (answer.state === "live") return "live";
    if (answer.state === "failed") return "build_failed";
    if (deps.now() >= deadline) return "not_online";
    await deps.sleep(LIVE_CHECK_EVERY_MS);
  }
}

/** A later upgrade pushed its own commit: the kept build and the pictures are that one's now. */
function replacedByLaterPush(deploy: SiteDeploy, pushedSha: string): boolean {
  const newest = deploy.github?.engineHistory?.at(-1);
  return newest !== undefined && newest.siteCommit !== pushedSha;
}

/** The live compare's result in `site.json`: the pushed engine verified or not, and what the compare found. */
function recordInSite(slug: string, pushedSha: string, at: string, differing: number): void {
  const history = readSiteDeploy(slug)?.github?.engineHistory ?? [];
  const identical = differing === 0;
  updateSiteDeploy(slug, {
    github: {
      engineHistory: history.map((entry) => (entry.siteCommit === pushedSha ? { ...entry, verifiedLive: identical } : entry)),
      liveCompare: { sha: pushedSha, at, identical, differing },
    },
  });
}

/**
 * The pushed commit is still what the site serves, and no publish or rollback from here moved the record since the
 * compare was asked for (`publishedBefore`: the last publish then; an upgrade after someone else's publish leaves it
 * as it was, L2). The live state is asked up to `LIVE_RECHECKS` times (`LIVE_RECHECKS`' note).
 */
async function stillServesPush(slug: string, pushedSha: string, publishedBefore: string | null, deps: LiveCompareDeps): Promise<boolean> {
  const deploy = readSiteDeploy(slug);
  if (!deploy || replacedByLaterPush(deploy, pushedSha) || (deploy.github?.lastPublishedSha ?? null) !== publishedBefore) return false;
  for (let asked = 1; ; asked++) {
    const answer = await deps.liveState(slug, pushedSha).catch(() => STILL_BUILDING);
    if (answer.state === "live") return true;
    if (asked >= LIVE_RECHECKS) return false;
    await deps.sleep(LIVE_CHECK_EVERY_MS);
  }
}

async function compareAndRecord(slug: string, pushedSha: string, publishedBefore: string | null, deploy: SiteDeploy, liveAddress: string, deps: LiveCompareDeps): Promise<LiveCompareOutcome> {
  const { afterOut } = compareFolders(slug);
  const pictureDir = livePictureDir(slug);
  // The pictures of an earlier live compare make room for these.
  rmSync(pictureDir, { recursive: true, force: true });
  mkdirSync(pictureDir, { recursive: true });
  // A publish or a rollback during the compare (20+ minutes) would show as a difference that is not one: nothing is saved then.
  if (!(await stillServesPush(slug, pushedSha, publishedBefore, deps))) return skipped("site_changed");
  appendAudit(slug, { operation: "upgrade", action: auditAction.liveCompareStarted(), ok: true });
  const result = await deps.compare({ liveOrigin: new URL(liveAddress).origin, afterOut, pictureDir });
  if (!(await stillServesPush(slug, pushedSha, publishedBefore, deps))) return skipped("site_changed");
  const differing = differingViews(result);
  const entry = deploy.github?.engineHistory?.find((candidate) => candidate.siteCommit === pushedSha);
  const engineSha = entry?.engineSha ?? deploy.github?.engineSha ?? "";
  const at = new Date(deps.now()).toISOString();
  const saved: SavedCompare = { kind: "live", engineSha, at, result, differencesHash: differencesHash(engineSha, differing) };
  saveCompare(slug, saved);
  recordInSite(slug, pushedSha, at, differing.length);
  const differingPages = new Set(differing.map((view) => view.path)).size;
  const action = differing.length === 0 ? auditAction.livePagesIdentical(result.views) : auditAction.liveDifferencesFound(differingPages);
  appendAudit(slug, { operation: "upgrade", action, ok: differing.length === 0 });
  return saved;
}

/**
 * The live compare of one pushed upgrade: the saved compare, or why nothing was compared — the commit did not come
 * online, no upgraded build was kept, the site changed meanwhile, or a later upgrade took its place.
 */
export async function runLiveCompare(slug: string, pushedSha: string, deps: LiveCompareDeps): Promise<LiveCompareOutcome> {
  const compareOfThisPush = startedCompares(slug);
  const publishedBefore = readSiteDeploy(slug)?.github?.lastPublishedSha ?? null;
  // Waiting runs beside other waits; only the compare itself takes its turn.
  const online = await waitUntilLive(slug, pushedSha, deps);
  return inTurn(async () => {
    // A newer upgrade has started its own compare: the folder, its build and its pictures are that one's now.
    if (startedCompares(slug) !== compareOfThisPush) return skipped("replaced");
    return compareKeptBuild(slug, pushedSha, online, publishedBefore, deps);
  });
}

/** The turn's work: the compare when there is something to compare, and the kept build removed. */
async function compareKeptBuild(slug: string, pushedSha: string, online: "live" | LiveCompareSkip, publishedBefore: string | null, deps: LiveCompareDeps): Promise<LiveCompareOutcome> {
  const deploy = readSiteDeploy(slug);
  if (!deploy || replacedByLaterPush(deploy, pushedSha)) {
    // The kept build is a whole built site: nothing will compare it now.
    discardKeptBuild(slug);
    return skipped("replaced");
  }
  const { afterOut } = compareFolders(slug);
  // From here a new upgrade of the site is refused (`busy`) until the folder is let go.
  const release = holdCompare(slug);
  try {
    if (online !== "live") return skipped(online);
    const liveAddress = primaryAddress(deploy);
    if (!liveAddress) return skipped("no_address");
    if (!existsSync(afterOut)) return skipped("no_kept_build");
    return await compareAndRecord(slug, pushedSha, publishedBefore, deploy, liveAddress, deps);
  } finally {
    discardKeptBuild(slug);
    release();
  }
}

/** The kept build served on this computer and compared with the live pages, which are asked past their cache. */
async function compareWithLive({ liveOrigin, afterOut, pictureDir }: LiveCompareInput): Promise<PageCompareResult> {
  const browser = compareBrowser();
  if (!browser) throw new LiveCompareSkippedError("no_browser");
  const paths = sitemapPaths(readFileSync(join(afterOut, "sitemap.xml"), "utf8"));
  const served = await serveStaticFolder(afterOut);
  try {
    return await compareOrigins({ before: liveOrigin, after: served.origin, paths, pictureDir, cacheBypass: "before" }, browser);
  } finally {
    await served.close();
  }
}

function productionDeps(): LiveCompareDeps {
  const operation = { fetch: (url: string, init?: RequestInit) => fetch(url, init), run: runCommand };
  return {
    liveState: (slug, sha) => readUpgradeLiveState(slug, sha, operation),
    compare: compareWithLive,
    sleep: (ms) => sleep(ms),
    now: () => Date.now(),
  };
}

/** What `site.json` records of the live compare of this push; `null` when none compared it. */
function recordedCompareOf(slug: string, pushedSha: string): LiveCompareRecord | null {
  const record = readSiteDeploy(slug)?.github?.liveCompare;
  return record?.sha === pushedSha ? record : null;
}

/** One line of the log for a compare that did not happen; a later upgrade taking its place is no problem. */
function logSkipped(slug: string, reason: LiveCompareSkip): void {
  appendAuditSafely(slug, { operation: "upgrade", action: auditAction.liveCompareSkipped(reason), ok: reason === "replaced" });
}

/** The live compare of one push, its line of the log whatever its end, and its pending mark (a closed editor's trace). */
async function compareAndReport(slug: string, pushedSha: string, deps: LiveCompareDeps): Promise<void> {
  try {
    markLiveComparePending(slug, pushedSha, deps.now());
  } catch {
    // Only a closed editor would go unnoticed.
  }
  try {
    const outcome = await runLiveCompare(slug, pushedSha, deps);
    if ("skipped" in outcome) logSkipped(slug, outcome.skipped);
  } catch (err) {
    logSkipped(slug, err instanceof LiveCompareSkippedError ? err.reason : "error");
  } finally {
    try {
      clearLiveComparePending(slug, pushedSha);
    } catch {
      // The next editor would name it as not checked: its line says the same.
    }
  }
}

/**
 * The compares asked for in this process, one per push (and data folder): a second call for the same push joins the
 * first (`upgrade-queue.ts` asks again once the site is online) and never compares or logs twice.
 */
const comparesOfPushes = new Map<string, Promise<void>>();

/**
 * Starts the live compare in the background; it never throws. It lives only while the editor runs: an editor closed
 * before it ended leaves the engine unchecked (`verifiedLive: null`), and the next editor says so in the log
 * (`reportInterruptedLiveCompares`). It answers what the compare of this push found, also when an earlier call made it.
 */
export async function scheduleLiveCompare(slug: string, pushedSha: string, deps: LiveCompareDeps = productionDeps()): Promise<LiveCompareRecord | null> {
  try {
    const key = pushKey(slug, pushedSha);
    let run = comparesOfPushes.get(key);
    if (!run) {
      run = compareAndReport(slug, pushedSha, deps);
      comparesOfPushes.set(key, run);
    }
    await run;
    return recordedCompareOf(slug, pushedSha);
  } catch {
    appendAuditSafely(slug, { operation: "upgrade", action: auditAction.liveCompareSkipped("error"), ok: false });
    return null;
  }
}

/** The key of one push's compare in `comparesOfPushes`. */
function pushKey(slug: string, sha: string): string {
  return `${compareDir(slug)} ${sha}`;
}

/** `true` when this editor started a compare of the site (before a push, or live): its kept build is this editor's. */
function comparedInThisEditor(slug: string): boolean {
  const prefix = `${compareDir(slug)} `;
  return startedCompares(slug) > 0 || [...comparesOfPushes.keys()].some((key) => key.startsWith(prefix));
}

/**
 * The pushes whose live compare the stored Upgrade all… run still waits for: a sample site (`localBuild`) in `building`
 * with its pushed commit. The run survives a restart and asks for that compare again (`compareLive`), which ends its mark.
 */
function bulkAwaitedPushes(given?: DatabaseSync): Set<string> {
  const database = given ?? getControlPlaneDb();
  migrateControlPlaneDb(database);
  const run = latestRun(database);
  if (!run) return new Set();
  const awaited = sitesInState(database, run.id, "building").filter((site) => site.localBuild && site.pushedSha !== "");
  return new Set(awaited.map((site) => pushKey(site.slug, site.pushedSha)));
}

/**
 * Each live compare an earlier editor asked for and never ended (it was closed, or stopped) gets its line in the
 * site's log («ο επεξεργαστής έκλεισε πριν από τον έλεγχο»), and the build it kept goes unless this editor compares
 * that site. Left alone: a compare this editor asked for, and one the stored Upgrade all… run will ask for again.
 * Called when the dashboard reads its facts (`given`: the database, for a test); a mark is reported once. Never throws.
 */
export function reportInterruptedLiveCompares(given?: DatabaseSync): void {
  try {
    const pendings = pendingLiveCompares().filter((pending) => !comparesOfPushes.has(pushKey(pending.slug, pending.sha)));
    if (pendings.length === 0) return;
    const awaited = bulkAwaitedPushes(given);
    for (const pending of pendings) {
      if (awaited.has(pushKey(pending.slug, pending.sha))) continue;
      clearLiveComparePending(pending.slug, pending.sha);
      logSkipped(pending.slug, "editor_closed");
      if (!comparedInThisEditor(pending.slug)) discardKeptBuild(pending.slug);
    }
  } catch {
    // A folder or run that cannot be read now is read again at the next dashboard load.
  }
}
