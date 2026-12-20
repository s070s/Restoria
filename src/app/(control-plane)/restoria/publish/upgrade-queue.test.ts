import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { COMPARING_LIVE_DETAIL, FIRST_WAVE_SITES, type BulkSite, type BulkSiteState, type UpgradeAllAnswer } from "../lib/bulk-upgrade";
import { getControlPlaneDb } from "../lib/db";
import { SiteError } from "../lib/site-error";
import { createSite, readSite } from "../lib/sites";
import { ENGINE_STATUS, GH_LOGIN } from "../lib/technician-commands";
import { buildSignature } from "../lib/upgrade-sample";
import { registerSecret } from "./redact";
import { claimLease, latestRun } from "../lib/upgrade-runs";
import { readAudit } from "./audit";
import { publishError } from "./errors";
import { deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SHA_NEW, SHA_PUBLISHED, SLUG, TAG, URL_OF_SITE, WORKER, type FakeRoute } from "./operations-fixture";
import { BUILD_FAILED_SENTENCE, BUILD_STOPPED_SENTENCE } from "./site-status";
import type { OperationPlan, StepReport, UpgradeRequest } from "./types";
import type { EngineState, SiteUpgradeOptions, SiteUpgradeOutcome } from "./upgrade";
import {
  beginUpgrades,
  BUSY_RETRY_MS,
  DRIVER_HEARTBEAT_MS,
  driveUpgradeRun,
  ensureUpgradeDriver,
  isRateLimited,
  defaultUpgradeQueueDeps,
  LIVE_DIFFERS_SENTENCE,
  LIVE_DIFFERS_STOP_SENTENCE,
  LIVE_NOT_COMPARED_SENTENCE,
  LOCAL_BUILD_STOP_SENTENCE,
  PAGES_DIFFER_STOP_SENTENCE,
  MAX_BACKOFF_MS,
  RATE_LIMIT_BACKOFF_MS,
  SAMPLE_NOT_PROVEN_SENTENCE,
  SAMPLE_UNCHECKED_STOP_SENTENCE,
  ENGINE_CHANGED_SENTENCE,
  INTERRUPTED_SENTENCE,
  LIVE_TIMEOUT_MS,
  MAX_BUILDING_SITES,
  NOT_LIVE_IN_TIME_SENTENCE,
  NOT_LIVE_STOP_SENTENCE,
  PAGES_DIFFER_SENTENCE,
  parseUpgradeAllAction,
  PAUSE_BETWEEN_SITES_MS,
  pauseUpgradeRun,
  readUpgradeLiveState,
  readUpgradeRun,
  stepUpgradeRun,
  resumeUpgradeRun,
  runUpgradeAllAction,
  siteBuildSignature,
  STALE_RUN_MS,
  startUpgradeRun,
  stopMovingRun,
  type LiveState,
  type LiveVerdict,
  type SampleDeps,
  type UpgradeQueueDeps,
} from "./upgrade-queue";

/**
 * «Αναβάθμιση όλων…» as a run kept in the database (plan 40): checked first, then upgraded in waves with a pause
 * between sites, followed until each new commit is online, stopped by itself when one is not, and resumed after a
 * stop or a restart. The site upgrade, the engine and the live check are fakes on a fake clock; the database is
 * SQLite in memory (or a temp file, for the restart). No git, no network.
 */

const ENGINE_SHA = "e".repeat(40);
/** How long a fake build takes, from its push to its commit online. */
const BUILD_MS = 2 * 60_000;

/** How a fake site answers: an upgrade to make, up to date, a refused check, a destructive plan, a refused push, a refused login. */
type Behaviour = "upgrade" | "current" | "refuse" | "typed" | "push_refused" | "login" | "rate_limited" | "build_failed" | "no_browser" | "differs";

interface Fake {
  readonly deps: UpgradeQueueDeps;
  /** `<slug> check` and `<slug> upgrade`, in order. */
  readonly calls: string[];
  /** The sites the backup queue was told about. */
  readonly changed: string[];
  readonly pushes: { slug: string; at: number }[];
  readonly clock: { now: number };
  readonly behaviours: Record<string, Behaviour>;
  readonly engine: { sha: string; refusal: SiteError | null };
  /** Sites whose build fails, and sites that never come online. */
  readonly failing: Set<string>;
  readonly neverOnline: Set<string>;
  /** Sites whose upgrade reached `main` before the editor stopped, so their row still says «ready» (CP-PUBLISH-11). */
  readonly alreadyPushed: Set<string>;
  /** Each confirmed site's `localBuild` option (RS-SCALE-03): whether the PC built it before its push. */
  readonly localBuilds: Map<string, boolean | undefined>;
  buildMs: number;
}

function sites(count: number): BulkSite[] {
  return Array.from({ length: count }, (_, index) => {
    const letter = String.fromCharCode(97 + index);
    return { slug: `dr-${letter}`, displayName: `Δρ ${letter.toUpperCase()}` };
  });
}

function planOf(slug: string, behaviour: Behaviour): OperationPlan {
  const files: StepReport =
    behaviour === "current"
      ? { id: "U2", title: "Αρχεία μηχανής", state: "exists" }
      : { id: "U2", title: "Αρχεία μηχανής", state: "will_create", detail: "Η μηχανή του ιστότοπου είναι 2 αλλαγές πίσω.\n 3 files changed", destructive: behaviour === "typed" };
  return { operation: "upgrade", slug, steps: [{ id: "U1", title: "Έλεγχος μηχανής", state: "exists" }, files], warnings: [], planHash: `hash-${slug}` };
}

function fakeQueue(behaviours: Record<string, Behaviour> = {}): Fake {
  const calls: string[] = [];
  const changed: string[] = [];
  const pushes: { slug: string; at: number }[] = [];
  const clock = { now: Date.parse("2026-10-07T10:00:00.000Z") };
  const engine = { sha: ENGINE_SHA, refusal: null as SiteError | null };
  const failing = new Set<string>();
  const neverOnline = new Set<string>();
  const alreadyPushed = new Set<string>();
  const localBuilds = new Map<string, boolean | undefined>();

  const upgradeSite = async (slug: string, request: UpgradeRequest, _engine?: EngineState, options?: SiteUpgradeOptions): Promise<SiteUpgradeOutcome> => {
    const behaviour = fake.behaviours[slug] ?? "upgrade";
    const confirmed = request.confirm === true;
    calls.push(`${slug} ${confirmed ? "upgrade" : "check"}`);
    if (confirmed) localBuilds.set(slug, options?.localBuild);
    // As the real producer answers once `main` holds the upgrade: an up-to-date plan, and the old hash no longer fits it.
    if (alreadyPushed.has(slug)) {
      if (confirmed) throw publishError("plan_changed", { plan: planOf(slug, "current") });
      return { answer: { kind: "plan", plan: planOf(slug, "current") }, pushedSha: null, mainSha: `sha-${slug}` };
    }
    if (!confirmed && behaviour === "refuse") throw publishError("checks_failed", {}, "Το περιεχόμενο του ιστότοπου δεν ταιριάζει.");
    if (!confirmed) return { answer: { kind: "plan", plan: planOf(slug, behaviour) }, pushedSha: null };
    if (request.planHash !== `hash-${slug}`) throw publishError("plan_changed");
    if (behaviour === "push_refused") throw publishError("provider_error", {}, "Το GitHub δεν δέχτηκε την αναβάθμιση.");
    if (behaviour === "login") throw publishError("provider_auth");
    if (behaviour === "rate_limited") throw publishError("provider_error", { output: "remote: You have exceeded a secondary rate limit." });
    if (behaviour === "differs") return { answer: { kind: "differences", differences: { operation: "upgrade", slug, planHash: request.planHash ?? "", differencesHash: "d", views: 4, pages: [], allowed: [] } }, pushedSha: null };
    if (behaviour === "build_failed") throw publishError("checks_failed", { reason: "build_failed" }, "Η νέα έκδοση δεν κατασκευάστηκε.");
    if (behaviour === "no_browser") throw publishError("checks_failed", { reason: "no_browser" }, "Δεν υπάρχει Chrome.");
    pushes.push({ slug, at: clock.now });
    return { answer: { kind: "done", operation: "upgrade", slug, steps: [], warnings: [], url: null }, pushedSha: `sha-${slug}` };
  };

  const liveState = async (slug: string): Promise<LiveState> => {
    if (failing.has(slug)) return { state: "failed", sentence: BUILD_FAILED_SENTENCE };
    const push = pushes.find((entry) => entry.slug === slug);
    const online = push !== undefined && !neverOnline.has(slug) && clock.now - push.at >= fake.buildMs;
    return online ? { state: "live" } : { state: "building" };
  };

  const fake: Fake = {
    calls,
    changed,
    pushes,
    clock,
    behaviours,
    engine,
    failing,
    neverOnline,
    alreadyPushed,
    localBuilds,
    buildMs: BUILD_MS,
    deps: {
      readEngine: async () => {
        if (engine.refusal) throw engine.refusal;
        return { path: "/engine", sha: engine.sha };
      },
      upgradeSite,
      liveState,
      siteChanged: (slug) => changed.push(slug),
      now: () => new Date(clock.now),
    },
  };
  return fake;
}

/** One step of the run (`stepUpgradeRun`), answered with the run as the dialog shows it and the step's own `nextInMs`. */
async function advanceUpgradeRun(deps: UpgradeQueueDeps, db: DatabaseSync): Promise<UpgradeAllAnswer> {
  const step = await stepUpgradeRun(deps, db);
  return { ...readUpgradeRun(deps, db), nextInMs: step.nextInMs };
}

function memoryDb(t: TestContext): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  return db;
}

/**
 * Like the background job (`driveUpgradeRun`): wait each answer's `nextInMs` on the fake clock, at most a heartbeat at
 * a time, and ask again, until the run stops moving.
 */
async function runToEnd(fake: Fake, db: DatabaseSync, seen: UpgradeAllAnswer[] = []): Promise<UpgradeAllAnswer> {
  let answer = readUpgradeRun(fake.deps, db);
  for (let count = 0; count < 5000; count++) {
    seen.push(answer);
    if (answer.nextInMs === null) return answer;
    fake.clock.now += Math.min(answer.nextInMs, DRIVER_HEARTBEAT_MS);
    answer = await advanceUpgradeRun(fake.deps, db);
  }
  assert.fail("the run never stopped moving");
}

function states(answer: UpgradeAllAnswer): BulkSiteState[] {
  return (answer.run?.sites ?? []).map((site) => site.state);
}

/** Start a run over `count` sites, check them all and start the upgrades. */
async function checkedAndStarted(fake: Fake, db: DatabaseSync, count: number): Promise<void> {
  startUpgradeRun(sites(count), fake.deps, db);
  const checked = await runToEnd(fake, db);
  assert.equal(checked.run?.phase, "ready");
  beginUpgrades(fake.deps, db);
}

test("the check: one site per step, every line kept, nothing changed, and only a site to upgrade gets a plan hash", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue({ "dr-b": "current", "dr-c": "refuse", "dr-d": "typed" });
  const started = startUpgradeRun(sites(4), fake.deps, db);
  assert.equal(started.run?.phase, "checking");
  assert.deepEqual(started.run?.next, { kind: "check", name: "Δρ A" });
  assert.equal(started.nextInMs, 0);

  const first = await advanceUpgradeRun(fake.deps, db);
  assert.deepEqual(fake.calls, ["dr-a check"], "one site per step");
  assert.deepEqual(first.run?.next, { kind: "check", name: "Δρ B" });

  const ready = await runToEnd(fake, db);
  assert.equal(ready.run?.phase, "ready");
  assert.equal(ready.nextInMs, null, "the Owner presses «Αναβάθμιση» first");
  assert.deepEqual(states(ready), ["ready", "up_to_date", "refused", "needs_typed"]);
  assert.equal(ready.run?.sites[0].detail, "Η μηχανή του ιστότοπου είναι 2 αλλαγές πίσω. 3 files changed");
  assert.equal(ready.run?.sites[2].detail, "Το περιεχόμενο του ιστότοπου δεν ταιριάζει.");
  assert.ok(fake.calls.every((call) => call.endsWith(" check")), "a check never upgrades");
  assert.deepEqual(fake.pushes, []);
  assert.equal(latestRun(db)?.engineSha, ENGINE_SHA, "the run remembers the engine it was checked against");
});

test("a run survives a restart: a new connection to the same file shows it stopped, and «Συνέχεια» checks only the rest", async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "restoria-upgrade-run-"));
  const file = join(folder, "control-plane.db");
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const fake = fakeQueue();
  const before = new DatabaseSync(file);
  startUpgradeRun(sites(4), fake.deps, before);
  await advanceUpgradeRun(fake.deps, before);
  await advanceUpgradeRun(fake.deps, before);
  before.close();

  // The editor restarts a while later.
  fake.clock.now += STALE_RUN_MS + 1_000;
  const after = new DatabaseSync(file);
  try {
    const reopened = readUpgradeRun(fake.deps, after);
    assert.equal(reopened.run?.paused, true);
    assert.equal(reopened.run?.stopReason, INTERRUPTED_SENTENCE);
    assert.equal(reopened.nextInMs, null, "it waits for «Συνέχεια»");
    assert.deepEqual(states(reopened), ["ready", "ready", "pending", "pending"]);
    await advanceUpgradeRun(fake.deps, after);
    assert.deepEqual(fake.calls, ["dr-a check", "dr-b check"], "a stopped run does nothing by itself");

    const resumed = resumeUpgradeRun(fake.deps, after);
    assert.equal(resumed.run?.paused, false);
    assert.equal(resumed.nextInMs, 0);
    const ready = await runToEnd(fake, after);
    assert.equal(ready.run?.phase, "ready");
    assert.deepEqual(fake.calls, ["dr-a check", "dr-b check", "dr-c check", "dr-d check"], "the first two are not checked again");
  } finally {
    // Closed before the temp folder goes (Windows keeps an open file).
    after.close();
  }
});

test("«Διακοπή» stops the run where it is; «Συνέχεια» goes on from there", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(3), fake.deps, db);
  await advanceUpgradeRun(fake.deps, db);
  const stopped = pauseUpgradeRun(fake.deps, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, "", "the Owner's own stop has no reason to show");
  assert.equal(stopped.nextInMs, null);
  assert.equal((await advanceUpgradeRun(fake.deps, db)).nextInMs, null);
  assert.deepEqual(fake.calls, ["dr-a check"]);
  resumeUpgradeRun(fake.deps, db);
  await runToEnd(fake, db);
  assert.deepEqual(fake.calls, ["dr-a check", "dr-b check", "dr-c check"]);
});

test("the upgrades: the first wave first, a pause between sites, the rest only once the first wave is online", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  await checkedAndStarted(fake, db, 6);
  const seen: UpgradeAllAnswer[] = [];
  const done = await runToEnd(fake, db, seen);

  assert.equal(done.run?.phase, "done");
  assert.deepEqual(states(done), ["live", "live", "live", "live", "live", "live"]);
  assert.deepEqual(fake.pushes.map((push) => push.slug), ["dr-a", "dr-b", "dr-c", "dr-d", "dr-e", "dr-f"], "one at a time, in order");
  for (let index = 1; index < fake.pushes.length; index++) {
    assert.ok(fake.pushes[index].at - fake.pushes[index - 1].at >= PAUSE_BETWEEN_SITES_MS, `a pause before ${fake.pushes[index].slug}`);
  }
  const lastOfFirstWave = fake.pushes[FIRST_WAVE_SITES - 1];
  assert.ok(fake.pushes[FIRST_WAVE_SITES].at >= lastOfFirstWave.at + BUILD_MS, "the rest wait until the first wave is online");
  assert.ok(seen.some((answer) => answer.run?.next.kind === "wait" && answer.run.next.reason === "first_wave"), "the dialog said why it waited");
  assert.deepEqual(fake.changed, ["dr-a", "dr-b", "dr-c", "dr-d", "dr-e", "dr-f"], "each upgraded site goes to the backup queue");
  assert.ok(fake.calls.filter((call) => call.endsWith(" upgrade")).length === 6);
});

const SAME_LIVE: LiveVerdict = { identical: true, differing: 0 };
const DIFFERENT_LIVE: LiveVerdict = { identical: false, differing: 3 };

/** `fake` with a live compare that answers `verdicts` by site (identical otherwise) and notes each call. */
function withLiveCompare(fake: Fake, verdicts: Record<string, LiveVerdict | null> = {}) {
  const compared: string[] = [];
  const compareLive = async (slug: string, sha: string) => {
    compared.push(`${slug} ${sha}`);
    return slug in verdicts ? verdicts[slug] : SAME_LIVE;
  };
  const wrapped: Fake = { ...fake, deps: { ...fake.deps, compareLive } };
  return { wrapped, compared };
}

/** Every ready site but those in `outside` has a look of its own, so exactly `outside` (and no first-wave site) is skipped. */
function sampleWithout(...outside: string[]): SampleDeps {
  return { signatureOf: (slug) => (outside.includes(slug) ? [] : [slug]), random: () => 0 };
}

test("each site the run sends gets its live compare started with the pushed commit, also one pushed just before a stop, and asked again once online; no other does", async (t) => {
  const { wrapped, compared } = withLiveCompare(fakeQueue({ "dr-b": "differs", "dr-c": "current" }));
  const db = memoryDb(t);
  await checkedAndStarted(wrapped, db, 4);
  assert.equal(compared.length, 0, "a check compares nothing");
  wrapped.alreadyPushed.add("dr-d");
  await runToEnd(wrapped, db);
  assert.deepEqual(compared, ["dr-a sha-dr-a"], "started at the push, before the run stopped on dr-b");
  resumeUpgradeRun(wrapped.deps, db);
  await runToEnd(wrapped, db);
  assert.deepEqual([...new Set(compared)].sort(), ["dr-a sha-dr-a", "dr-d sha-dr-d"]);
  assert.equal(compared.filter((call) => call.startsWith("dr-a ")).length, 2, "at the push and once online");
});

test("RS-UPG-SAFE-m: a live difference is «live_differs» and stops the run before the next wave", async (t) => {
  const { wrapped } = withLiveCompare(fakeQueue(), { "dr-c": DIFFERENT_LIVE });
  const db = memoryDb(t);
  await checkedAndStarted(wrapped, db, 5);
  const stopped = await runToEnd(wrapped, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, LIVE_DIFFERS_STOP_SENTENCE);
  assert.deepEqual(states(stopped), ["live", "live", "live_differs", "ready", "ready"]);
  assert.equal(stopped.run?.sites[2].detail, LIVE_DIFFERS_SENTENCE);
  assert.deepEqual(wrapped.pushes.map((push) => push.slug), ["dr-a", "dr-b", "dr-c"], "the next wave never started");
});

test("RS-UPG-SAFE-m: a sample site that is online while its live compare could not run says so", async (t) => {
  const { wrapped } = withLiveCompare(fakeQueue(), { "dr-a": null });
  const db = memoryDb(t);
  await checkedAndStarted(wrapped, db, 1);
  const done = await runToEnd(wrapped, db);
  assert.deepEqual(states(done), ["live"]);
  assert.equal(done.run?.sites[0].detail, LIVE_NOT_COMPARED_SENTENCE);
});

test("RS-UPG-SAFE-m: the check chooses the compared sample; a site outside it is sent without a build or a live compare", async (t) => {
  const base = fakeQueue();
  const sampled: Fake = { ...base, deps: { ...base.deps, ...sampleWithout("dr-d", "dr-e") } };
  const { wrapped, compared } = withLiveCompare(sampled);
  const db = memoryDb(t);
  const started = startUpgradeRun(sites(5), wrapped.deps, db);
  assert.ok(started.run?.sites.every((site) => site.compared === undefined), "no sample before the check ends");
  const ready = await runToEnd(wrapped, db);
  // The random share (2 percent, at least one) brings one of the two skipped sites back in.
  assert.deepEqual(ready.run?.sites.map((site) => site.compared), [true, true, true, true, false], "said before the Owner starts");

  beginUpgrades(wrapped.deps, db);
  const done = await runToEnd(wrapped, db);
  assert.deepEqual(states(done), ["live", "live", "live", "live", "live"]);
  assert.deepEqual([...wrapped.localBuilds.values()], [true, true, true, true, false]);
  assert.ok(!compared.some((call) => call.startsWith("dr-e ")), "no live compare for a site outside the sample");
  assert.equal(done.run?.sites[4].detail, "");
});

test("RS-UPG-SAFE-m: while a live compare runs the run says so, decides nothing, and «Διακοπή» pressed meanwhile holds", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  const during: UpgradeAllAnswer[] = [];
  const deps: UpgradeQueueDeps = {
    ...fake.deps,
    compareLive: async (slug) => {
      const shown = readUpgradeRun(fake.deps, db);
      // The first call, at the push, runs beside the run; the one the run waits for finds the row marked.
      if (shown.run?.sites.some((site) => site.slug === slug && site.detail === COMPARING_LIVE_DETAIL)) {
        during.push(shown);
        pauseUpgradeRun(fake.deps, db);
      }
      return SAME_LIVE;
    },
  };
  const watched: Fake = { ...fake, deps };
  await checkedAndStarted(watched, db, 5);
  const stopped = await runToEnd(watched, db);
  assert.equal(during.length, 1);
  assert.deepEqual(during[0].run?.next, { kind: "wait", reason: "live_compare", ms: 30_000, count: 1 });
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.sites[0].state, "live");
  assert.ok(!states(stopped).slice(3).some((state) => state !== "ready"), "no further site was sent");
});

test("at most MAX_BUILDING_SITES build at once; the next waits for one of them", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  fake.buildMs = 10 * 60_000;
  await checkedAndStarted(fake, db, FIRST_WAVE_SITES + MAX_BUILDING_SITES + 2);
  const seen: UpgradeAllAnswer[] = [];
  const done = await runToEnd(fake, db, seen);
  assert.equal(done.run?.phase, "done");
  const mostBuilding = Math.max(...seen.map((answer) => states(answer).filter((state) => state === "building").length));
  assert.equal(mostBuilding, MAX_BUILDING_SITES);
  assert.ok(seen.some((answer) => answer.run?.next.kind === "wait" && answer.run.next.reason === "builds" && answer.run.next.count === MAX_BUILDING_SITES));
});

test("a failed build stops the run by itself; the next sites are not upgraded until «Συνέχεια»", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  fake.failing.add("dr-b");
  await checkedAndStarted(fake, db, 5);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, NOT_LIVE_STOP_SENTENCE);
  assert.deepEqual(fake.pushes.map((push) => push.slug), ["dr-a", "dr-b"], "stopped before the third site");
  assert.deepEqual(stopped.run?.sites[1], { slug: "dr-b", displayName: "Δρ B", state: "not_live", detail: BUILD_FAILED_SENTENCE, compared: true });

  // The Owner reads the reason and goes on: the next site takes the failed one's place in the first wave.
  const resumed = resumeUpgradeRun(fake.deps, db);
  assert.equal(resumed.run?.stopReason, "");
  const done = await runToEnd(fake, db);
  assert.equal(done.run?.phase, "done");
  assert.deepEqual(states(done), ["live", "not_live", "live", "live", "live"]);
});

test("CP-PUBLISH-11: a site pushed just before the editor stopped is followed to its commit, not refused as «plan changed»", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(3), fake.deps, db);
  assert.equal((await runToEnd(fake, db)).run?.phase, "ready");
  // dr-a's upgrade reached main, then the editor stopped before its row moved to «building».
  fake.alreadyPushed.add("dr-a");
  fake.pushes.push({ slug: "dr-a", at: fake.clock.now });
  beginUpgrades(fake.deps, db);
  const done = await runToEnd(fake, db);
  assert.deepEqual(states(done), ["live", "live", "live"], "its commit was followed until it was online; the rest went on");
  assert.equal(done.run?.sites[0].detail, "", "no «plan changed» sentence");
});

test("CP-PUBLISH-11: a site pushed before the stop whose build failed stops the run, as a failed build always does", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(3), fake.deps, db);
  await runToEnd(fake, db);
  fake.alreadyPushed.add("dr-a");
  fake.pushes.push({ slug: "dr-a", at: fake.clock.now });
  fake.failing.add("dr-a");
  beginUpgrades(fake.deps, db);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.stopReason, NOT_LIVE_STOP_SENTENCE);
  assert.equal(stopped.run?.sites[0].state, "not_live");
});

test("a site whose live /build-info.json does not show the new commit in time stops the run", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  fake.neverOnline.add("dr-a");
  await checkedAndStarted(fake, db, 4);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.stopReason, NOT_LIVE_STOP_SENTENCE);
  assert.deepEqual(stopped.run?.sites[0].state, "not_live");
  assert.equal(stopped.run?.sites[0].detail, NOT_LIVE_IN_TIME_SENTENCE);
  const firstPush = fake.pushes[0].at;
  assert.ok(fake.clock.now - firstPush >= LIVE_TIMEOUT_MS, "only after the timeout");
  assert.deepEqual(fake.pushes.map((push) => push.slug), ["dr-a", "dr-b", "dr-c"], "the rest waited for the first wave");
});

/** A fake run whose sites in `outside` are outside the sample; the random share brings the first of them back in. */
function sampledQueue(behaviours: Record<string, Behaviour>, ...outside: string[]): Fake {
  const base = fakeQueue(behaviours);
  return { ...base, deps: { ...base.deps, ...sampleWithout(...outside) } };
}

test("a site outside the sample refused on its own never stops the rest; a refused login stops the run and keeps the site to do", async (t) => {
  const db = memoryDb(t);
  const fake = sampledQueue({ "dr-e": "push_refused", "dr-f": "login" }, "dr-d", "dr-e");
  await checkedAndStarted(fake, db, 7);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, LOCAL_SENTENCES.provider_auth);
  assert.equal(stopped.run?.stopTechnician, GH_LOGIN, "UXF2-B5-E review: the fold under the reason holds the sign-in command");
  assert.deepEqual(states(stopped), ["live", "live", "live", "building", "refused", "ready", "ready"]);
  assert.equal(stopped.run?.sites[4].detail, "Το GitHub δεν δέχτηκε την αναβάθμιση.");

  fake.behaviours["dr-f"] = "upgrade";
  resumeUpgradeRun(fake.deps, db);
  const done = await runToEnd(fake, db);
  assert.deepEqual(states(done), ["live", "live", "live", "live", "refused", "live", "live"]);
});

test("RS-SCALE-03: a sample site that cannot be checked is refused and stops the run; no site outside the sample is sent", async (t) => {
  const db = memoryDb(t);
  const fake = sampledQueue({ "dr-a": "no_browser" }, "dr-d", "dr-e");
  await checkedAndStarted(fake, db, 5);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, SAMPLE_UNCHECKED_STOP_SENTENCE);
  assert.deepEqual(states(stopped), ["refused", "ready", "ready", "ready", "ready"]);
  assert.equal(stopped.run?.sites[0].detail, "Δεν υπάρχει Chrome.");
  assert.deepEqual(fake.pushes, [], "nothing was pushed");

  // After «Συνέχεια» the rest of the sample fills the first wave; the site outside it waits for them to be online.
  resumeUpgradeRun(fake.deps, db);
  const seen: UpgradeAllAnswer[] = [];
  const done = await runToEnd(fake, db, seen);
  assert.deepEqual(states(done), ["refused", "live", "live", "live", "live"]);
  const sentEarly = seen.some((answer) => states(answer)[4] !== "ready" && states(answer).slice(1, 4).some((state) => state !== "live"));
  assert.ok(!sentEarly, "dr-e went only after the three compared sites were online");
});

test("RS-SCALE-03: when no sample site was checked, the refused rows never open the first wave to the others", async (t) => {
  const db = memoryDb(t);
  const sample = ["dr-a", "dr-b", "dr-c", "dr-d"];
  const fake = sampledQueue(Object.fromEntries(sample.map((slug): [string, Behaviour] => [slug, "no_browser"])), "dr-d", "dr-e");
  await checkedAndStarted(fake, db, 5);
  for (const slug of sample) {
    const stopped = await runToEnd(fake, db);
    assert.equal(stopped.run?.stopReason, SAMPLE_UNCHECKED_STOP_SENTENCE, slug);
    resumeUpgradeRun(fake.deps, db);
  }
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, SAMPLE_NOT_PROVEN_SENTENCE);
  assert.deepEqual(states(stopped), ["refused", "refused", "refused", "refused", "ready"]);
  assert.deepEqual(fake.pushes, []);
  assert.ok(!fake.calls.includes("dr-e upgrade"));
});

test("RS-UPG-SAFE-m: a sample site whose pages differ is «differs», sends nothing and stops the run; «Συνέχεια» goes on with the rest", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue({ "dr-b": "differs" });
  await checkedAndStarted(fake, db, 3);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, PAGES_DIFFER_STOP_SENTENCE);
  assert.deepEqual(states(stopped), ["building", "differs", "ready"]);
  assert.equal(stopped.run?.sites[1].detail, PAGES_DIFFER_SENTENCE);
  assert.deepEqual(fake.pushes.map((push) => push.slug), ["dr-a"], "nothing of the differing site or after it");

  resumeUpgradeRun(fake.deps, db);
  assert.deepEqual(states(await runToEnd(fake, db)), ["live", "differs", "live"]);
});

test("an engine that refuses its checks stops the run with its sentence; nothing is marked failed", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(3), fake.deps, db);
  await advanceUpgradeRun(fake.deps, db);
  fake.engine.refusal = publishError("engine_dirty", { reason: "dirty" });
  const stopped = await advanceUpgradeRun(fake.deps, db);
  assert.equal(stopped.run?.stopReason, LOCAL_SENTENCES.engine_dirty);
  assert.equal(stopped.run?.stopTechnician, ENGINE_STATUS, "UXF2-B5-E review: the fold under the reason holds git status");
  assert.deepEqual(states(stopped), ["ready", "pending", "pending"]);
  fake.engine.refusal = null;
  resumeUpgradeRun(fake.deps, db);
  const resumed = await runToEnd(fake, db);
  assert.equal(resumed.run?.phase, "ready");
  assert.equal(resumed.run?.stopTechnician, undefined, "no stop, no fold");
});

test("an engine that changed after the check stops the run before any push: the plans no longer hold", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  await checkedAndStarted(fake, db, 2);
  fake.engine.sha = "f".repeat(40);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.stopReason, ENGINE_CHANGED_SENTENCE);
  assert.deepEqual(fake.pushes, []);
  // «Νέος έλεγχος»: a new run checks every site again against the new engine.
  startUpgradeRun(sites(2), fake.deps, db);
  assert.equal((await runToEnd(fake, db)).run?.phase, "ready");
  assert.equal(latestRun(db)?.engineSha, "f".repeat(40));
});

test("two windows never work at once: while one holds the run, the other is told to ask again", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(2), fake.deps, db);
  const run = latestRun(db);
  assert.ok(run);
  const now = fake.clock.now;
  assert.ok(claimLease(db, run.id, new Date(now).toISOString(), new Date(now + 60_000).toISOString()), "the other window holds it");
  const busy = await advanceUpgradeRun(fake.deps, db);
  assert.equal(busy.nextInMs, BUSY_RETRY_MS);
  assert.deepEqual(fake.calls, []);
  assert.throws(() => startUpgradeRun(sites(2), fake.deps, db), (err: unknown) => err instanceof SiteError && err.code === "busy");
  fake.clock.now += 60_001;
  await advanceUpgradeRun(fake.deps, db);
  assert.deepEqual(fake.calls, ["dr-a check"], "a hold that ran out is taken over");
});

test("a new check replaces a stopped run; the upgrades start only after the check, and with no site the run is done at once", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(3), fake.deps, db);
  assert.throws(() => beginUpgrades(fake.deps, db), (err: unknown) => err instanceof SiteError && err.code === "invalid_request");
  assert.throws(() => startUpgradeRun(sites(1), fake.deps, db), (err: unknown) => err instanceof SiteError && err.code === "busy", "it is moving");
  pauseUpgradeRun(fake.deps, db);
  const replaced = startUpgradeRun(sites(1), fake.deps, db);
  assert.equal(replaced.run?.sites.length, 1);

  const empty = startUpgradeRun([], fake.deps, memoryDb(t));
  assert.equal(empty.run?.phase, "done");
  assert.equal(empty.nextInMs, null);
});

test("the dialog's request body names one of the five actions", () => {
  for (const action of ["start", "advance", "upgrade", "stop", "resume"]) assert.equal(parseUpgradeAllAction({ action }), action);
  for (const body of [null, {}, { action: "delete" }, { action: 3 }]) {
    assert.throws(() => parseUpgradeAllAction(body), (err: unknown) => err instanceof SiteError && err.code === "invalid_request");
  }
});

/** The Worker's build list holding one build of `SHA_NEW` with `status` and `outcome`. */
function buildRoutes(status: string, outcome: string | null): FakeRoute[] {
  const build = { build_uuid: "build-1", status, build_outcome: outcome, created_on: "2026-10-07T10:00:00Z", build_trigger_metadata: { commit_hash: SHA_NEW, branch: "main" } };
  return [
    ["GET", /\/workers\/scripts$/, () => [{ id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`/builds/workers/${TAG}/builds$`), () => [build]],
  ];
}

test("readUpgradeLiveState: online once /build-info.json names the commit; a failed or cancelled build says so; else building", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace);
  const ask = (routes: FakeRoute[], liveSha: string | null) => readUpgradeLiveState(SLUG, SHA_NEW, deps(fakeFetch(routes, liveSha).fetch, fakeGit().run));
  assert.deepEqual(await ask([], SHA_NEW), { state: "live" });
  assert.deepEqual(await ask(buildRoutes("stopped", "fail"), SHA_PUBLISHED), { state: "failed", sentence: BUILD_FAILED_SENTENCE });
  assert.deepEqual(await ask(buildRoutes("stopped", "cancelled"), SHA_PUBLISHED), { state: "failed", sentence: BUILD_STOPPED_SENTENCE });
  assert.deepEqual(await ask(buildRoutes("running", null), SHA_PUBLISHED), { state: "building" });
  assert.deepEqual(await ask(buildRoutes("stopped", "success"), null), { state: "building" }, "built, but not online yet");
  assert.ok(readAudit(SLUG).some((entry) => entry.operation === "upgrade" && entry.action === "site GET /build-info.json"));
});

test("readUpgradeLiveState reads the site at its connected domain first, so a workers.dev address turned off is no failure", async (t) => {
  const workspace = operationsWorkspace(t);
  const domainUrl = "https://dr-dokimi.gr";
  provisionedSite(workspace, { domain: "dr-dokimi.gr" });
  const ask = async (domainSha: string | null, workersDevSha: string | null) => {
    const inner = fakeFetch(buildRoutes("running", null), workersDevSha);
    const asked: string[] = [];
    const fetch: typeof inner.fetch = async (url, init) => {
      if (url.startsWith(`${domainUrl}/`) || url.startsWith(`${URL_OF_SITE}/`)) asked.push(url);
      if (!url.startsWith(`${domainUrl}/`)) return inner.fetch(url, init);
      // `null`: the domain's certificate is not ready yet.
      if (domainSha === null) return new Response("", { status: 525 });
      return new Response(JSON.stringify({ commitSha: domainSha, builtAt: "2026-10-07T10:00:00.000Z" }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const state = await readUpgradeLiveState(SLUG, SHA_NEW, deps(fetch, fakeGit().run));
    return { state, asked };
  };
  const workersDevOff = await ask(SHA_NEW, null);
  assert.deepEqual(workersDevOff.state, { state: "live" }, "the new commit is online at the domain");
  assert.deepEqual(workersDevOff.asked, [`${domainUrl}/build-info.json`], "workers.dev is not asked when the domain answers");
  const certificateOnItsWay = await ask(null, SHA_NEW);
  assert.deepEqual(certificateOnItsWay.state, { state: "live" }, "a domain that does not answer yet falls back to workers.dev");
  assert.deepEqual(certificateOnItsWay.asked, [`${domainUrl}/build-info.json`, `${URL_OF_SITE}/build-info.json`]);
  assert.deepEqual((await ask(SHA_PUBLISHED, null)).state, { state: "building" }, "the old commit at the domain is not the new one");
});

test("readUpgradeLiveState without publishing settings asks only the live site", async (t) => {
  const workspace = operationsWorkspace(t, false);
  provisionedSite(workspace);
  const http = fakeFetch([], SHA_PUBLISHED);
  assert.deepEqual(await readUpgradeLiveState(SLUG, SHA_NEW, deps(http.fetch, fakeGit().run)), { state: "building" });
  assert.deepEqual(
    http.calls.map((call) => call.path),
    ["/build-info.json"],
  );
});

/** Like the background job during a wait: `ms` passes a heartbeat at a time, the run asked to go on after each. */
async function waitAsTheJob(fake: Fake, db: DatabaseSync, ms: number): Promise<UpgradeAllAnswer> {
  let answer = readUpgradeRun(fake.deps, db);
  for (let waited = 0; waited < ms; waited += DRIVER_HEARTBEAT_MS) {
    fake.clock.now += Math.min(DRIVER_HEARTBEAT_MS, ms - waited);
    answer = await advanceUpgradeRun(fake.deps, db);
  }
  return answer;
}

test("A-08: GitHub's rate limit makes the run wait, longer each time, then try the same site again; never failed", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue({ "dr-a": "rate_limited" });
  await checkedAndStarted(fake, db, 2);
  const first = await advanceUpgradeRun(fake.deps, db);
  assert.equal(first.run?.paused, false, "a limit is no stop");
  assert.deepEqual(first.run?.next, { kind: "wait", reason: "rate_limit", ms: RATE_LIMIT_BACKOFF_MS, count: 0 });
  assert.equal(first.nextInMs, RATE_LIMIT_BACKOFF_MS);
  assert.deepEqual(states(first), ["ready", "ready"], "the site stays to do");

  // Asked again (each heartbeat) before the wait is over: nothing is tried, and the run never looks abandoned.
  const halfway = await waitAsTheJob(fake, db, RATE_LIMIT_BACKOFF_MS / 2);
  assert.equal(fake.calls.filter((call) => call === "dr-a upgrade").length, 1);
  assert.equal(halfway.run?.paused, false);

  const second = await waitAsTheJob(fake, db, RATE_LIMIT_BACKOFF_MS / 2);
  assert.equal(fake.calls.filter((call) => call === "dr-a upgrade").length, 2, "the same site is tried again");
  assert.equal(second.nextInMs, 2 * RATE_LIMIT_BACKOFF_MS, "twice as long the second time in a row");

  fake.behaviours["dr-a"] = "upgrade";
  const done = await runToEnd(fake, db);
  assert.equal(done.run?.phase, "done");
  assert.deepEqual(states(done), ["live", "live"]);
  assert.equal(latestRun(db)?.backoffCount, 0, "an answered step starts the waits again from the shortest");
});

test("A-08: the waits stop growing at MAX_BACKOFF_MS; a limited engine check waits too instead of stopping", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue({ "dr-a": "rate_limited" });
  await checkedAndStarted(fake, db, 1);
  let answer = await advanceUpgradeRun(fake.deps, db);
  for (let count = 0; count < 10; count++) answer = await waitAsTheJob(fake, db, answer.nextInMs ?? 0);
  assert.equal(answer.nextInMs, MAX_BACKOFF_MS);

  const checking = memoryDb(t);
  const other = fakeQueue();
  startUpgradeRun(sites(2), other.deps, checking);
  other.engine.refusal = publishError("provider_error", { stderr: "gh: API rate limit exceeded for user." });
  const waiting = await advanceUpgradeRun(other.deps, checking);
  assert.equal(waiting.run?.paused, false);
  assert.equal(waiting.run?.next.kind === "wait" && waiting.run.next.reason, "rate_limit");
  assert.deepEqual(states(waiting), ["pending", "pending"]);
});

test("A-08: isRateLimited reads git's and gh's answers, and nothing else", () => {
  assert.ok(isRateLimited(publishError("provider_error", { output: "remote: You have exceeded a secondary rate limit" })));
  assert.ok(isRateLimited(publishError("provider_error", { stderr: "HTTP 429: Too Many Requests" })));
  assert.ok(!isRateLimited(publishError("provider_error", { output: "remote: Repository not found." })));
  assert.ok(!isRateLimited(new Error("rate limit")), "only a refusal of ours");
});

test("E2: a site that does not build on this computer stops the run, marked failed; «Συνέχεια» goes on with the next", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue({ "dr-a": "build_failed" });
  await checkedAndStarted(fake, db, 3);
  const stopped = await runToEnd(fake, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, LOCAL_BUILD_STOP_SENTENCE);
  assert.deepEqual(states(stopped), ["refused", "ready", "ready"]);
  assert.deepEqual(fake.pushes, [], "nothing was pushed");
  resumeUpgradeRun(fake.deps, db);
  assert.deepEqual(states(await runToEnd(fake, db)), ["refused", "live", "live"]);
});

test("A-08: the background job moves the run to its end with no window open, and a long wait never looks abandoned", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue({ "dr-b": "rate_limited" });
  const slept: number[] = [];
  const sleep = async (ms: number) => {
    slept.push(ms);
    fake.clock.now += ms;
    // Halfway through the long wait GitHub lets the site through again.
    if (slept.length === 40) fake.behaviours["dr-b"] = "upgrade";
    const shown = readUpgradeRun(fake.deps, db);
    assert.equal(shown.run?.paused, false, "a run the job moves never shows as stopped");
  };
  startUpgradeRun(sites(3), fake.deps, db);
  await driveUpgradeRun(fake.deps, sleep, db);
  assert.equal(readUpgradeRun(fake.deps, db).run?.phase, "ready", "the job stops where the Owner decides");
  beginUpgrades(fake.deps, db);
  await driveUpgradeRun(fake.deps, sleep, db);
  const done = readUpgradeRun(fake.deps, db);
  assert.equal(done.run?.phase, "done");
  assert.deepEqual(states(done), ["live", "live", "live"]);
  assert.ok(slept.every((ms) => ms <= DRIVER_HEARTBEAT_MS), "each wait is at most a heartbeat");
  assert.ok(DRIVER_HEARTBEAT_MS < STALE_RUN_MS);
});

test("A-08: «Διακοπή» ends the background job; the view says when a site is still being worked on", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(3), fake.deps, db);
  const sleep = async () => {
    pauseUpgradeRun(fake.deps, db);
  };
  await driveUpgradeRun(fake.deps, sleep, db);
  assert.deepEqual(fake.calls, ["dr-a check"], "stopped after the first step");

  const run = latestRun(db);
  assert.ok(run);
  assert.equal(readUpgradeRun(fake.deps, db).run?.working, false);
  const now = fake.clock.now;
  claimLease(db, run.id, new Date(now).toISOString(), new Date(now + 60_000).toISOString());
  assert.equal(readUpgradeRun(fake.deps, db).run?.working, true);
});

test("A-08: a background job that cannot start (no publishing settings) stops the run with that refusal, and can start later", () => {
  const fake = fakeQueue();
  // The editor's own database (in memory under a test run), as the route uses it.
  startUpgradeRun(sites(1), fake.deps);
  const noSettings = () => {
    throw publishError("not_configured");
  };
  ensureUpgradeDriver(noSettings);
  const stopped = readUpgradeRun(fake.deps);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, LOCAL_SENTENCES.not_configured);
  // Not left marked as running: «Συνέχεια» tries again.
  resumeUpgradeRun(fake.deps);
  ensureUpgradeDriver(noSettings);
  assert.equal(readUpgradeRun(fake.deps).run?.paused, true);
});

test("CP-PUBLISH-14: the background job's unexpected error is logged through redact()", async (t) => {
  registerSecret("driver-secret-abcdef123456");
  const logged: string[] = [];
  const reported = new Promise<void>((resolve) => {
    t.mock.method(console, "error", (...args: unknown[]) => {
      logged.push(args.map((arg) => (arg instanceof Error ? (arg.stack ?? arg.message) : String(arg))).join(" "));
      resolve();
    });
  });
  const fake = fakeQueue();
  startUpgradeRun(sites(1), fake.deps);
  // A clock that fails with a plain Error: not a refusal of a site, so it ends the job.
  const broken: UpgradeQueueDeps = {
    ...fake.deps,
    now: () => {
      throw new Error("the clock said driver-secret-abcdef123456");
    },
  };
  ensureUpgradeDriver(() => broken);
  await reported;
  assert.ok(logged.length > 0 && logged.every((line) => !line.includes("driver-secret-abcdef123456")));
  // Left stopped, not running: the next test's job can start.
  await new Promise((resolve) => setImmediate(resolve));
});

test("no write transaction is open while a site's dry run or upgrade runs (another window's write never waits for it), and a step's writes land in one commit", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  const openDuringWork: boolean[] = [];
  const leaseHeldDuringWork: boolean[] = [];
  const upgradeSite = fake.deps.upgradeSite;
  const watched: UpgradeQueueDeps = {
    ...fake.deps,
    readEngine: async () => {
      openDuringWork.push(db.isTransaction);
      return fake.deps.readEngine();
    },
    upgradeSite: async (slug, request, engine) => {
      openDuringWork.push(db.isTransaction);
      leaseHeldDuringWork.push(latestRun(db)?.leaseUntil !== null);
      return upgradeSite(slug, request, engine);
    },
  };
  startUpgradeRun(sites(2), watched, db);
  await advanceUpgradeRun(watched, db);
  await advanceUpgradeRun(watched, db);
  await advanceUpgradeRun(watched, db);
  beginUpgrades(watched, db);
  await advanceUpgradeRun(watched, db);
  assert.deepEqual(fake.calls, ["dr-a check", "dr-b check", "dr-a upgrade"]);
  assert.ok(openDuringWork.length >= 3, "the dry runs and the upgrade ran");
  assert.ok(openDuringWork.every((open) => !open), "no transaction was open during the awaited work");
  assert.ok(leaseHeldDuringWork.every(Boolean), "the lease stays held during the work");

  // After the work the writes (the site's line, the run moved, the lease let go) are one commit.
  const execute = db.exec.bind(db);
  const statements: string[] = [];
  db.exec = (sql: string) => {
    statements.push(sql);
    return execute(sql);
  };
  fake.clock.now += PAUSE_BETWEEN_SITES_MS;
  await advanceUpgradeRun(watched, db);
  assert.equal(statements.filter((sql) => sql.startsWith("BEGIN")).length, 1);
  assert.equal(statements.filter((sql) => sql === "COMMIT").length, 1);
  assert.equal(latestRun(db)?.leaseUntil, null, "the lease is let go in that commit");
});

test("a step whose write transaction fails rolls back, leaves the site pending and lets go of the lease", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(1), fake.deps, db);
  const prepare = db.prepare.bind(db);
  db.prepare = (sql: string) => {
    if (sql.includes("UPDATE upgrade_run_sites")) throw new Error("disk full");
    return prepare(sql);
  };
  await assert.rejects(advanceUpgradeRun(fake.deps, db), /disk full/);
  db.prepare = prepare;
  const siteStates = (db.prepare("SELECT state FROM upgrade_run_sites").all() as { state: string }[]).map((row) => row.state);
  assert.deepEqual(siteStates, ["pending"]);
  assert.equal(db.isTransaction, false, "the failed transaction was rolled back");
  assert.equal(latestRun(db)?.leaseUntil, null, "the lease is let go after the failure");
});

// ---------------------------------------------------------------------------------------------------------
// RS-SCALE-03: a fleet of thousands builds a sample on the PC; every other site is checked by its own Cloudflare build.

const FLEET = 2000;
/** The failing site of the failed-build test: far from the first wave, so the PC did not build it. */
const FAILING_POSITION = 500;
/** Sites 0 to 2 (the first wave) show layouts 0 to 2; one lone site far down has a layout of its own. */
const LAYOUTS = 5;
const LONE_LAYOUT_POSITION = 1337;
const SAMPLE_SEED = 11;
const RANDOM_SHARE = 0.02;

function fleet(): BulkSite[] {
  return Array.from({ length: FLEET }, (_, position) => ({ slug: `site-${String(position).padStart(4, "0")}`, displayName: `Ιατρός ${position}` }));
}

function layoutOf(slug: string): string[] {
  const position = Number(slug.slice("site-".length));
  return [position === LONE_LAYOUT_POSITION ? "layout-lone" : `layout-${position % LAYOUTS}`];
}

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/** Thrown by the fake sleep to end the background job at once, as a closed editor, a sleep or a reboot does. */
class EditorClosed extends Error {}

/**
 * The background job on the fake clock over a 2,000-site fleet: each wait moves the clock (at most a heartbeat), and
 * `closeAfterPushes` ends the job after that many pushes, between two steps.
 */
async function drive(fake: Fake, db: DatabaseSync, closeAfterPushes?: number): Promise<void> {
  await driveUpgradeRun(
    fake.deps,
    async (ms) => {
      if (closeAfterPushes !== undefined && fake.pushes.length >= closeAfterPushes) throw new EditorClosed();
      fake.clock.now += ms;
    },
    db,
  );
}

/** A 2,000-site fleet checked, which chooses the sample, and started. */
async function checkedFleetAndStarted(fake: Fake, db: DatabaseSync): Promise<void> {
  startUpgradeRun(fleet(), fake.deps, db);
  await drive({ ...fake, deps: { ...fake.deps, signatureOf: layoutOf, random: seededRandom(SAMPLE_SEED) } }, db);
  assert.equal(latestRun(db)?.phase, "ready");
  beginUpgrades(fake.deps, db);
}

function upgradeCalls(fake: Fake): string[] {
  return fake.calls.filter((call) => call.endsWith(" upgrade"));
}

function inState(db: DatabaseSync, state: BulkSiteState): number {
  const row = db.prepare("SELECT COUNT(*) AS count FROM upgrade_run_sites WHERE state = ?").get(state) as { count: number };
  return row.count;
}

test("RS-SCALE-03: at 2,000 sites the PC builds the first wave, one site per layout and 2 percent at random; every site is upgraded in order with the 30 s pause", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  await checkedFleetAndStarted(fake, db);
  await drive(fake, db);

  const run = latestRun(db);
  assert.equal(run?.phase, "done");
  assert.equal(run?.paused, false);
  assert.equal(fake.pushes.length, FLEET, "every site was upgraded");
  assert.deepEqual(fake.pushes.map((push) => push.slug), fleet().map((site) => site.slug), "one at a time, in order");
  for (let index = 1; index < fake.pushes.length; index++) {
    if (fake.pushes[index].at - fake.pushes[index - 1].at < PAUSE_BETWEEN_SITES_MS) assert.fail(`no 30 s pause before ${fake.pushes[index].slug}`);
  }

  const built = [...fake.localBuilds].filter(([, local]) => local).map(([slug]) => slug);
  // The first wave (layouts 0, 1, 2), the layouts 3 and 4 and the lone one, and 2 percent of the fleet.
  assert.equal(built.length, FIRST_WAVE_SITES + 3 + Math.ceil(FLEET * RANDOM_SHARE));
  assert.ok(["site-0000", "site-0001", "site-0002"].every((slug) => fake.localBuilds.get(slug) === true), "the first wave is built on the PC");
  assert.equal(fake.localBuilds.get("site-0003"), true, "the first site of layout 3");
  assert.equal(fake.localBuilds.get("site-0004"), true, "the first site of layout 4");
  assert.equal(fake.localBuilds.get(`site-${LONE_LAYOUT_POSITION}`), true, "the only site of its layout");
  assert.equal(fake.localBuilds.size, FLEET);
  assert.equal(inState(db, "live"), FLEET);
});

test("RS-SCALE-03: without a way to read the sites' layouts every site is still built on the PC, as before", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  startUpgradeRun(sites(4), fake.deps, db);
  await runToEnd(fake, db);
  beginUpgrades(fake.deps, db);
  await runToEnd(fake, db);
  assert.deepEqual([...fake.localBuilds.values()], [true, true, true, true]);
});

test("RS-SCALE-03: a site whose layout cannot be read is built on the PC, never skipped", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  const signatureOf = (slug: string): string[] => {
    if (slug === "dr-f") throw new Error("content.json is broken");
    return ["one-layout"];
  };
  startUpgradeRun(sites(6), fake.deps, db);
  await runToEnd({ ...fake, deps: { ...fake.deps, signatureOf, random: seededRandom(1) } }, db);
  beginUpgrades(fake.deps, db);
  await runToEnd(fake, db);
  assert.equal(fake.localBuilds.get("dr-f"), true);
});

test("RS-SCALE-03: a run of 2,000 sites stopped by a closed editor shows as stopped, and «Συνέχεια» goes on without redoing a finished site", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  await checkedFleetAndStarted(fake, db);
  const finishedBeforeStop = 700;
  await assert.rejects(drive(fake, db, finishedBeforeStop), EditorClosed);
  const doneBefore = upgradeCalls(fake).length;
  assert.equal(doneBefore, finishedBeforeStop);

  // The PC slept, rebooted or the editor closed: nobody moved the run for longer than STALE_RUN_MS.
  fake.clock.now += STALE_RUN_MS + 1_000;
  const shown = readUpgradeRun(fake.deps, db);
  assert.equal(shown.run?.paused, true, "shown as stopped");
  assert.equal(shown.run?.stopReason, INTERRUPTED_SENTENCE);
  assert.equal(shown.nextInMs, null, "it waits for «Συνέχεια»");
  assert.equal(shown.run?.phase, "upgrading");
  assert.equal(states(shown).filter((state) => state === "ready").length, FLEET - finishedBeforeStop, "the rest is still to do");
  await drive(fake, db);
  assert.equal(upgradeCalls(fake).length, doneBefore, "a stopped run does nothing by itself");

  const resumed = resumeUpgradeRun(fake.deps, db);
  assert.equal(resumed.run?.paused, false);
  assert.equal(resumed.nextInMs, 0);
  await drive(fake, db);

  const confirmed = upgradeCalls(fake);
  assert.equal(confirmed.length, FLEET, "each site upgraded exactly once");
  assert.equal(new Set(confirmed).size, FLEET, "no finished site was upgraded again");
  assert.equal(fake.pushes.length, FLEET);
  assert.equal(latestRun(db)?.phase, "done");
  assert.equal(inState(db, "live"), FLEET);
});

test("RS-SCALE-03: at 2,000 sites a failed Cloudflare build of a site the PC did not build pauses the run; «Συνέχεια» goes on after the fix", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  const failingSlug = fleet()[FAILING_POSITION].slug;
  fake.failing.add(failingSlug);
  await checkedFleetAndStarted(fake, db);
  await drive(fake, db);

  const stopped = readUpgradeRun(fake.deps, db);
  assert.equal(stopped.run?.paused, true);
  assert.equal(stopped.run?.stopReason, NOT_LIVE_STOP_SENTENCE);
  assert.equal(stopped.nextInMs, null);
  assert.equal(fake.localBuilds.get(failingSlug), false, "its commit went to Cloudflare without a build on this PC");
  assert.equal(states(stopped)[FAILING_POSITION], "not_live");
  assert.ok(fake.pushes.length <= FAILING_POSITION + 1 + MAX_BUILDING_SITES, "stopped within the sites still building");

  fake.failing.delete(failingSlug);
  resumeUpgradeRun(fake.deps, db);
  await drive(fake, db);
  const confirmed = upgradeCalls(fake);
  assert.equal(confirmed.length, FLEET, "every site upgraded, none twice");
  assert.equal(new Set(confirmed).size, FLEET);
  assert.equal(latestRun(db)?.phase, "done");
  assert.equal(inState(db, "not_live"), 1, "the failed site keeps its line for the Owner");
  assert.equal(inState(db, "live"), FLEET - 1);
});

test("RS-SCALE-03: the sites' looks are read before the write transaction opens, never inside it", async (t) => {
  const db = memoryDb(t);
  const fake = fakeQueue();
  const openWhenRead: boolean[] = [];
  const signatureOf = (): string[] => {
    openWhenRead.push(db.isTransaction);
    return ["one-layout"];
  };
  startUpgradeRun(sites(4), fake.deps, db);
  await runToEnd({ ...fake, deps: { ...fake.deps, signatureOf, random: seededRandom(1) } }, db);
  assert.deepEqual(openWhenRead, [false, false, false, false]);
});

test("RS-SCALE-03: the production «Αναβάθμιση όλων…» reads each site's look from its working copy, so same-look sites beyond the first wave skip the PC build", async (t) => {
  const reposFolder = mkdtempSync(join(tmpdir(), "restoria-upgrade-sample-"));
  const holder = globalThis as unknown as Record<symbol, { running: boolean } | undefined>;
  const driverKey = Symbol.for("restoria.upgrade-all.driver");
  const previousRepos = process.env.RESTORIA_REPOS_DIR;
  const previousDriver = holder[driverKey];
  process.env.RESTORIA_REPOS_DIR = reposFolder;
  // The background job stays off: this test drives the run itself, with the fake engine.
  holder[driverKey] = { running: true };
  t.after(() => {
    if (previousRepos === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previousRepos;
    holder[driverKey] = previousDriver;
    rmSync(reposFolder, { recursive: true, force: true });
  });
  const total = 8;
  const fixture = readFileSync(new URL("../../../../lib/test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8");
  for (const site of sites(total)) {
    mkdirSync(join(reposFolder, site.slug, "content"), { recursive: true });
    writeFileSync(join(reposFolder, site.slug, "content", "content.json"), fixture, "utf8");
  }

  const db = getControlPlaneDb();
  const fake = fakeQueue();
  // The shared in-memory database may still hold a run an earlier test left moving.
  stopMovingRun("a new test run", fake.deps, db);
  startUpgradeRun(sites(total), fake.deps, db);
  const { signatureOf } = defaultUpgradeQueueDeps();
  await runToEnd({ ...fake, deps: { ...fake.deps, signatureOf } }, db);
  await runUpgradeAllAction("upgrade");

  const rows = db.prepare(`SELECT local_build AS localBuild FROM upgrade_run_sites WHERE run_id = ? ORDER BY position`).all(latestRun(db)?.id ?? 0) as { localBuild: number }[];
  assert.equal(rows.length, total);
  assert.deepEqual(rows.slice(0, FIRST_WAVE_SITES).map((row) => row.localBuild), [1, 1, 1], "the first wave is built on the PC");
  assert.ok(rows.some((row) => row.localBuild === 0), "a site of the same look skips the PC build");
});

/** Temp sites and repositories folders for the signature tests; the environment is put back when the test ends. */
function signatureFolders(t: TestContext): { reposFolder: string; sitesFolder: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-signature-"));
  const previous = { repos: process.env.RESTORIA_REPOS_DIR, sites: process.env.RESTORIA_SITES_DIR };
  const reposFolder = join(base, "repos");
  const sitesFolder = join(base, "sites");
  process.env.RESTORIA_REPOS_DIR = reposFolder;
  process.env.RESTORIA_SITES_DIR = sitesFolder;
  t.after(() => {
    if (previous.repos === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previous.repos;
    if (previous.sites === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous.sites;
    rmSync(base, { recursive: true, force: true });
  });
  return { reposFolder, sitesFolder };
}

test("RS-SCALE-06: a site whose working copy was removed (idle cleanup) is read from its local document, not built on this PC", (t) => {
  signatureFolders(t);
  createSite({ slug: "dr-a", displayName: "Dr A", source: { kind: "blank", vertical: "doctor" } });
  assert.deepEqual(siteBuildSignature("dr-a"), buildSignature(readSite("dr-a").content));
});

test("RS-SCALE-06: the working copy is read first when it exists, and one that cannot be parsed still throws", (t) => {
  const { reposFolder } = signatureFolders(t);
  createSite({ slug: "dr-a", displayName: "Dr A", source: { kind: "blank", vertical: "doctor" } });
  const copyContent = join(reposFolder, "dr-a", "content");
  mkdirSync(copyContent, { recursive: true });
  const fixture = readFileSync(new URL("../../../../lib/test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8");
  writeFileSync(join(copyContent, "content.json"), fixture, "utf8");
  assert.notDeepEqual(siteBuildSignature("dr-a"), buildSignature(readSite("dr-a").content), "the document of the copy, not the local one");
  writeFileSync(join(copyContent, "content.json"), "{ not json", "utf8");
  assert.throws(() => siteBuildSignature("dr-a"), "a copy that exists but is unreadable is built on this PC");
});

test("RS-SCALE-06: neither a working copy nor a local document throws, so the site is built on this PC", (t) => {
  signatureFolders(t);
  assert.throws(() => siteBuildSignature("dr-gone"));
});
