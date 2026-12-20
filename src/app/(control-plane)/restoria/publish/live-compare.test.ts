import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { createSite, readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { createRun, updateSite } from "../lib/upgrade-runs";
import { auditSentence } from "../lib/publish-copy";
import { readAudit } from "./audit";
import { compareFolders, livePictureDir, markLiveComparePending, pendingLiveCompares, picturePath, readCompare, startCompare } from "./compare-store";
import { LIVE_RECHECKS, LiveCompareSkippedError, reportInterruptedLiveCompares, runLiveCompare, scheduleLiveCompare, type LiveCompareDeps, type LiveCompareInput } from "./live-compare";
import type { PageCompareResult } from "./page-compare";
import { LIVE_CHECK_EVERY_MS, LIVE_TIMEOUT_MS, type LiveState } from "./upgrade-queue";

/** The compare after an upgrade's deploy: temp folders, a fake live state and compare, no network and no browser. */

const ENGINE = "e".repeat(40);
const PUSHED = "a".repeat(40);
const PICTURE = "000-390-light-before.png";
const SAME: PageCompareResult = { views: 4, identical: 4, differences: [], allowed: [], unloaded: [] };
const DIFFERS: PageCompareResult = {
  views: 4,
  identical: 3,
  differences: [{ path: "/el", width: 390, scheme: "light", before: PICTURE, after: "000-390-light-after.png", lines: [] }],
  allowed: [],
  unloaded: [],
};

/** A site just upgraded to `ENGINE` by the commit `PUSHED`, with the upgraded build kept. */
function pushedSite(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-live-compare-"));
  const names = { RESTORIA_SITES_DIR: "sites", RESTORIA_DATA_DIR: "data", RESTORIA_AUDIT_DIR: "audit", RESTORIA_SECRETS_FILE: "secrets.json" };
  const previous = new Map<string, string | undefined>();
  for (const [name, folder] of Object.entries(names)) {
    previous.set(name, process.env[name]);
    process.env[name] = join(base, folder);
  }
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    rmSync(base, { recursive: true, force: true });
  });
  addPushedSite("dr-a");
}

/** `compareStarted: false`: the build was kept by an earlier editor, so this one never started a compare of the site. */
function addPushedSite(slug: string, { compareStarted = true }: { compareStarted?: boolean } = {}): void {
  createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(slug, {
    mode: "operator",
    github: { repo: "RestoriaTest03Oct/dr-a", engineSha: ENGINE, lastPublishedSha: PUSHED, engineHistory: [{ engineSha: ENGINE, siteCommit: PUSHED, at: "2026-11-28T10:00:00.000Z", verifiedLive: null }] },
    url: "https://dr-a.dr-a.workers.dev",
    domain: "dr-a.gr",
  });
  if (compareStarted) startCompare(slug);
  mkdirSync(compareFolders(slug).afterOut, { recursive: true });
}

/** The live state answers `states` in turn (the last one again); every sleep moves the clock. */
function fakeDeps(states: LiveState["state"][], result: PageCompareResult) {
  const clock = { now: Date.parse("2026-11-28T10:00:00.000Z") };
  const compared: LiveCompareInput[] = [];
  const sleeps: number[] = [];
  let asked = 0;
  const deps: LiveCompareDeps = {
    liveState: async () => {
      const state = states[Math.min(asked++, states.length - 1)];
      return state === "failed" ? { state, sentence: "failed" } : { state };
    },
    compare: async (input) => {
      compared.push(input);
      writeFileSync(join(input.pictureDir, PICTURE), "PNG");
      return result;
    },
    sleep: async (ms) => {
      sleeps.push(ms);
      clock.now += ms;
    },
    now: () => clock.now,
  };
  return { deps, compared, sleeps };
}

const lines = () => readAudit("dr-a").map((entry) => entry.action);
const verified = () => readSiteDeploy("dr-a")?.github?.engineHistory?.[0].verifiedLive;

test("once the commit is online, identical live pages verify the engine and the kept build goes", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["building", "building", "live"], SAME);
  const saved = await runLiveCompare("dr-a", PUSHED, fake.deps);
  assert.deepEqual(fake.sleeps, [LIVE_CHECK_EVERY_MS, LIVE_CHECK_EVERY_MS]);
  assert.deepEqual(fake.compared, [{ liveOrigin: "https://dr-a.gr", afterOut: compareFolders("dr-a").afterOut, pictureDir: livePictureDir("dr-a") }]);
  assert.ok(saved && "kind" in saved, "the compare ran");
  assert.deepEqual([saved.kind, saved.engineSha], ["live", ENGINE]);
  assert.deepEqual(readCompare("dr-a", "live"), saved);
  assert.equal(readCompare("dr-a"), null, "the compare before the push is another file");
  assert.equal(verified(), true);
  assert.ok(saved && "result" in saved);
  assert.deepEqual(readSiteDeploy("dr-a")?.github?.liveCompare, { sha: PUSHED, at: saved.at, identical: true, differing: 0 });
  // FR-004: the identical end is a line of the activity log too, after the line that says the compare began.
  assert.deepEqual(lines().slice(-2), ["live pages compare started", "live pages compared: 4/4 identical"]);
  const identical = readAudit("dr-a").at(-1);
  assert.ok(identical?.ok);
  assert.equal(auditSentence(identical), "Αναβάθμιση μηχανής: Έλεγχος σελίδων μετά τη δημοσίευση: και οι 4 προβολές είναι ίδιες με τη δοκιμασμένη κατασκευή.");
  assert.ok(!existsSync(compareFolders("dr-a").afterOut));
});

test("FR-004 (2026-12-01): a read of the old version right after the new one came online does not drop the compare", async (t) => {
  pushedSite(t);
  // The live test: «live», then 75 ms later the old commit, then the new one again.
  const fake = fakeDeps(["live", "building", "live"], SAME);
  const saved = await runLiveCompare("dr-a", PUSHED, fake.deps);
  assert.equal(fake.compared.length, 1);
  assert.deepEqual(fake.sleeps, [LIVE_CHECK_EVERY_MS], "asked again after one wait");
  assert.ok(saved && "result" in saved);
  assert.equal(verified(), true);
});

test("FR-004: an upgrade sent after someone else's publish (its record left as it was, L2) is still compared", async (t) => {
  pushedSite(t);
  updateSiteDeploy("dr-a", { github: { lastPublishedSha: "c".repeat(40) } });
  const fake = fakeDeps(["live"], SAME);
  await runLiveCompare("dr-a", PUSHED, fake.deps);
  assert.equal(fake.compared.length, 1);
  assert.equal(verified(), true);
});

test("FR-004: every compare that does not happen is one line of the log saying why, and the engine stays unchecked", async (t) => {
  const cases: { name: string; reason: string; sentence: string; deps: () => LiveCompareDeps; before?: () => void }[] = [
    { name: "build failed", reason: "build_failed", sentence: "η κατασκευή στο Cloudflare απέτυχε ή σταμάτησε", deps: () => fakeDeps(["failed"], SAME).deps },
    { name: "not online in time", reason: "not_online", sentence: "η νέα έκδοση δεν εμφανίστηκε στον δημοσιευμένο ιστότοπο μέσα σε 15 λεπτά", deps: () => fakeDeps(["building"], SAME).deps },
    {
      name: "no browser",
      reason: "no_browser",
      sentence: "δεν βρέθηκε Chrome ή Edge σε αυτόν τον υπολογιστή",
      deps: () => ({ ...fakeDeps(["live"], SAME).deps, compare: async () => Promise.reject(new LiveCompareSkippedError("no_browser")) }),
    },
    {
      name: "no kept build",
      reason: "no_kept_build",
      sentence: "η δοκιμασμένη κατασκευή δεν βρέθηκε σε αυτόν τον υπολογιστή",
      deps: () => fakeDeps(["live"], SAME).deps,
      before: () => rmSync(compareFolders("dr-a").afterOut, { recursive: true }),
    },
    {
      name: "site changed during the compare",
      reason: "site_changed",
      sentence: "ο δημοσιευμένος ιστότοπος άλλαξε στο μεταξύ (άλλη δημοσίευση ή επαναφορά)",
      deps: () => {
        const fake = fakeDeps(["live"], SAME);
        return { ...fake.deps, liveState: async (slug, sha) => (fake.compared.length > 0 ? { state: "building" } : fake.deps.liveState(slug, sha)) };
      },
    },
  ];
  for (const item of cases) {
    await t.test(item.name, async (inner) => {
      pushedSite(inner);
      item.before?.();
      assert.equal(await scheduleLiveCompare("dr-a", PUSHED, item.deps()), null);
      const entry = readAudit("dr-a").at(-1);
      assert.equal(entry?.action, `live pages not compared: ${item.reason}`);
      assert.equal(entry?.ok, false);
      assert.equal(auditSentence(entry), `Αναβάθμιση μηχανής: Έλεγχος σελίδων μετά τη δημοσίευση: δεν έγινε, γιατί ${item.sentence}. Η νέα έκδοση της μηχανής μένει χωρίς έλεγχο.`);
      assert.equal(verified(), null);
      assert.equal(readSiteDeploy("dr-a")?.github?.liveCompare ?? null, null);
      assert.deepEqual(pendingLiveCompares(), [], "the pending mark goes whatever the end");
      assert.ok(!existsSync(compareFolders("dr-a").afterOut), "the kept build goes");
    });
  }
});

test("FR-004: the site changing during the compare is asked again before it counts", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["live"], SAME);
  const outcome = await runLiveCompare("dr-a", PUSHED, { ...fake.deps, liveState: async (slug, sha) => (fake.compared.length > 0 ? { state: "building" } : fake.deps.liveState(slug, sha)) });
  assert.deepEqual(outcome, { skipped: "site_changed" });
  assert.equal(fake.sleeps.length, LIVE_RECHECKS - 1, "asked LIVE_RECHECKS times, a wait between each");
});

/** The control plane's tables in memory, for the stored Upgrade all… run. */
function memoryDb(t: TestContext): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  t.after(() => db.close());
  return db;
}

const closedLines = (slug: string) => readAudit(slug).filter((entry) => entry.action.endsWith("editor_closed"));

test("FR-004: a compare an earlier editor never ended is named in the log once, and its kept build goes", async (t) => {
  pushedSite(t);
  const db = memoryDb(t);
  // A site this editor never compared: an earlier editor kept its build and was closed before the check.
  addPushedSite("dr-closed", { compareStarted: false });
  markLiveComparePending("dr-closed", PUSHED, 0);
  reportInterruptedLiveCompares(db);
  const entry = readAudit("dr-closed").at(-1);
  assert.equal(entry?.action, "live pages not compared: editor_closed");
  assert.equal(auditSentence(entry), "Αναβάθμιση μηχανής: Έλεγχος σελίδων μετά τη δημοσίευση: δεν έγινε, γιατί ο επεξεργαστής έκλεισε πριν από τον έλεγχο. Η νέα έκδοση της μηχανής μένει χωρίς έλεγχο.");
  assert.ok(!existsSync(compareFolders("dr-closed").afterOut));
  assert.deepEqual(pendingLiveCompares(), []);
  reportInterruptedLiveCompares(db);
  assert.equal(closedLines("dr-closed").length, 1, "said once");

  // A site this editor compared (an upgrade started here): the earlier editor's mark is named, the build stays.
  markLiveComparePending("dr-a", "c".repeat(40), 0);
  reportInterruptedLiveCompares(db);
  assert.equal(closedLines("dr-a").length, 1);
  assert.ok(existsSync(compareFolders("dr-a").afterOut));
});

test("FR-004 review: a compare this editor runs is never named as interrupted, whatever its mark's time", async (t) => {
  pushedSite(t);
  const db = memoryDb(t);
  let answer: (state: LiveState) => void = () => {};
  const fake = fakeDeps(["live"], SAME);
  const deps: LiveCompareDeps = { ...fake.deps, liveState: () => new Promise<LiveState>((resolve) => (answer = resolve)) };
  const running = scheduleLiveCompare("dr-a", PUSHED, deps);
  assert.deepEqual(pendingLiveCompares().map((pending) => pending.sha), [PUSHED]);
  reportInterruptedLiveCompares(db);
  assert.deepEqual(closedLines("dr-a"), [], "no «editor closed» line for this editor's own compare");
  assert.deepEqual(pendingLiveCompares().map((pending) => pending.sha), [PUSHED], "its mark stays");
  answer({ state: "failed", sentence: "failed" });
  await running;
  assert.equal(lines().at(-1), "live pages not compared: build_failed");
  assert.deepEqual(pendingLiveCompares(), []);
});

test("FR-004 review: a sample site the stored Upgrade all… run still waits for keeps its mark and its build", (t) => {
  pushedSite(t);
  const db = memoryDb(t);
  addPushedSite("dr-bulk", { compareStarted: false });
  const runId = createRun(db, [{ slug: "dr-bulk", displayName: "dr-bulk" }], "upgrading", "2026-11-28T10:00:00.000Z");
  updateSite(db, runId, 0, { state: "building", pushedSha: PUSHED, localBuild: true });
  markLiveComparePending("dr-bulk", PUSHED, 0);
  reportInterruptedLiveCompares(db);
  assert.deepEqual(closedLines("dr-bulk"), [], "the resumed run's compare writes the only line");
  assert.ok(existsSync(compareFolders("dr-bulk").afterOut), "the resumed run compares this build");
  assert.deepEqual(pendingLiveCompares().map((pending) => pending.slug), ["dr-bulk"]);

  // Once the run no longer waits for it (the site is online, or another push), the mark is named and the build goes.
  updateSite(db, runId, 0, { state: "live" });
  reportInterruptedLiveCompares(db);
  assert.equal(closedLines("dr-bulk").length, 1);
  assert.ok(!existsSync(compareFolders("dr-bulk").afterOut));
});

test("FR-004: a second call for the same push joins the first: one compare, one line", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["failed"], SAME);
  await Promise.all([scheduleLiveCompare("dr-a", PUSHED, fake.deps), scheduleLiveCompare("dr-a", PUSHED, fake.deps)]);
  await scheduleLiveCompare("dr-a", PUSHED, fake.deps);
  assert.equal(lines().filter((action) => action.startsWith("live pages not compared")).length, 1);
});

test("a live difference is saved with its pictures and the engine is marked not verified", async (t) => {
  pushedSite(t);
  await runLiveCompare("dr-a", PUSHED, fakeDeps(["live"], DIFFERS).deps);
  assert.equal(readCompare("dr-a", "live")?.kind, "live");
  assert.ok(picturePath("dr-a", PICTURE, "live"));
  assert.equal(verified(), false);
  const record = readSiteDeploy("dr-a")?.github?.liveCompare;
  assert.deepEqual([record?.sha, record?.identical, record?.differing], [PUSHED, false, 1]);
  const line = readAudit("dr-a").find((entry) => entry.action === "pages different on the live site: 1, the upgrade was sent");
  assert.ok(line && !line.ok, lines().join("\n"));
  assert.equal(auditSentence(line), "Αναβάθμιση μηχανής: Η αναβάθμιση στάλθηκε· ο δημοσιευμένος ιστότοπος διαφέρει από τη δοκιμασμένη κατασκευή (σελίδες με διαφορές: 1).");
  assert.ok(!lines().some((action) => action.endsWith("nothing sent")));
});

test("the live log line counts pages, not views", async (t) => {
  pushedSite(t);
  const [difference] = DIFFERS.differences;
  const differences = [difference, { ...difference, scheme: "dark" as const }, { ...difference, path: "/el/about" }];
  await runLiveCompare("dr-a", PUSHED, fakeDeps(["live"], { ...DIFFERS, identical: 1, differences }).deps);
  assert.ok(lines().includes("pages different on the live site: 2, the upgrade was sent"));
});

test("a failed build, or no commit online in 15 minutes, stops without a compare", async (t) => {
  for (const state of ["failed", "building"] as const) {
    await t.test(state, async (inner) => {
      pushedSite(inner);
      const fake = fakeDeps([state], SAME);
      assert.deepEqual(await runLiveCompare("dr-a", PUSHED, fake.deps), { skipped: state === "failed" ? "build_failed" : "not_online" });
      assert.deepEqual(fake.compared, []);
      assert.equal(fake.sleeps.length, state === "failed" ? 0 : LIVE_TIMEOUT_MS / LIVE_CHECK_EVERY_MS);
      assert.equal(verified(), null);
    });
  }
});

test("a commit a later push replaced is not compared, and the build kept for it goes", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["live"], SAME);
  assert.deepEqual(await runLiveCompare("dr-a", "b".repeat(40), fake.deps), { skipped: "replaced" });
  assert.deepEqual(fake.compared, []);
  assert.ok(!existsSync(compareFolders("dr-a").afterOut), "nobody compares it now: a whole built site is not left on disk");
});

test("a publish or a rollback that moves the site during the compare saves nothing", async (t) => {
  for (const moves of ["publish", "rollback"] as const) {
    await t.test(moves, async (inner) => {
      pushedSite(inner);
      const fake = fakeDeps(["live"], DIFFERS);
      const moved = () => {
        if (moves === "publish") updateSiteDeploy("dr-a", { github: { lastPublishedSha: "c".repeat(40) } });
      };
      const asked: string[] = [];
      const deps: LiveCompareDeps = {
        ...fake.deps,
        liveState: async (slug, sha) => {
          asked.push(sha);
          // After the compare the live site no longer serves the pushed commit.
          return fake.compared.length > 0 && moves !== "publish" ? { state: "building" } : fake.deps.liveState(slug, sha);
        },
        compare: async (input) => {
          const result = await fake.deps.compare(input);
          moved();
          return result;
        },
      };
      assert.deepEqual(await runLiveCompare("dr-a", PUSHED, deps), { skipped: "site_changed" });
      assert.equal(readCompare("dr-a", "live"), null);
      assert.equal(readSiteDeploy("dr-a")?.github?.liveCompare ?? null, null);
      assert.equal(verified(), null);
      assert.ok(!lines().some((action) => action.includes("pages different") || action.includes("pages compared")));
      assert.ok(asked.length >= 2, "the live state is read again right before the compare, not only while waiting");
    });
  }
});

test("live compares run one at a time: the next starts only when the one before it ended, also after a failure", async (t) => {
  pushedSite(t);
  addPushedSite("dr-b");
  const events: string[] = [];
  const slowly = (label: string, fails: boolean) => async (): Promise<PageCompareResult> => {
    events.push("start " + label);
    await new Promise((done) => setTimeout(done, 20));
    events.push("end " + label);
    if (fails) throw new Error("no browser");
    return SAME;
  };
  await Promise.all([
    scheduleLiveCompare("dr-a", PUSHED, { ...fakeDeps(["live"], SAME).deps, compare: slowly("first", true) }),
    scheduleLiveCompare("dr-b", PUSHED, { ...fakeDeps(["live"], SAME).deps, compare: slowly("second", false) }),
  ]);
  assert.deepEqual(events, ["start first", "end first", "start second", "end second"]);
  assert.ok(!existsSync(compareFolders("dr-a").afterOut) && !existsSync(compareFolders("dr-b").afterOut));
});

const isBusy = (err: unknown) => (err as { code?: string }).code === "busy";

test("while a live compare runs, a new compare of that site is refused as busy and the kept build stays", async (t) => {
  pushedSite(t);
  addPushedSite("dr-b");
  const fake = fakeDeps(["live"], SAME);
  await runLiveCompare("dr-a", PUSHED, {
    ...fake.deps,
    compare: async () => {
      assert.throws(() => startCompare("dr-a"), isBusy);
      assert.ok(existsSync(compareFolders("dr-a").afterOut), "the folder being served stays");
      startCompare("dr-b");
      return SAME;
    },
  });
  assert.equal(readCompare("dr-a", "live")?.kind, "live");
  startCompare("dr-a");
});

test("a live compare that failed lets the site go", async (t) => {
  pushedSite(t);
  await assert.rejects(runLiveCompare("dr-a", PUSHED, { ...fakeDeps(["live"], SAME).deps, compare: async () => Promise.reject(new Error("no browser")) }));
  startCompare("dr-a");
});

test("a waiting live compare leaves the folder alone once a newer upgrade started its own compare", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["building", "live"], SAME);
  const saved = await runLiveCompare("dr-a", PUSHED, {
    ...fake.deps,
    sleep: async (ms) => {
      mkdirSync(startCompare("dr-a").afterOut);
      await fake.deps.sleep(ms);
    },
  });
  assert.deepEqual(saved, { skipped: "replaced" });
  assert.deepEqual(fake.compared, []);
  assert.ok(existsSync(compareFolders("dr-a").afterOut), "the newer run's build stays");
});

test("RS-UPG-SAFE-m: the background run answers what compared this push, also to a second call; without a kept build, nothing", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["live"], DIFFERS);
  const [first, second] = await Promise.all([scheduleLiveCompare("dr-a", PUSHED, fake.deps), scheduleLiveCompare("dr-a", PUSHED, fake.deps)]);
  assert.equal(fake.compared.length, 1, "compared once");
  assert.deepEqual([first?.identical, first?.differing], [false, 1]);
  assert.deepEqual(second, first);
  assert.deepEqual(await scheduleLiveCompare("dr-a", PUSHED, fake.deps), first, "a later call reads the record");
  assert.equal(await scheduleLiveCompare("dr-a", "b".repeat(40), fake.deps), null, "a push nothing compared");
});

test("the background run never throws: an error is one line of the log", async (t) => {
  pushedSite(t);
  const fake = fakeDeps(["live"], SAME);
  await scheduleLiveCompare("dr-a", PUSHED, { ...fake.deps, compare: async () => Promise.reject(new Error("browser crashed")) });
  assert.ok(lines().includes("live pages not compared: error"));
  assert.equal(auditSentence(readAudit("dr-a").at(-1)!), "Αναβάθμιση μηχανής: Έλεγχος σελίδων μετά τη δημοσίευση: δεν έγινε, γιατί παρουσιάστηκε ένα απρόσμενο σφάλμα. Η νέα έκδοση της μηχανής μένει χωρίς έλεγχο.");
});

test("the upgrade route starts it after a pushed upgrade, without waiting for it", () => {
  const route = readFileSync(resolve(process.cwd(), "src/app/(control-plane)/restoria/api/sites/[slug]/upgrade/route.ts"), "utf8");
  assert.match(route, /const \{ answer, pushedSha \} = await upgradeSiteOutcome\(slug, parseUpgradeRequest\(read\.body\)\);/);
  assert.match(route, /if \(answer\.kind === "done" && pushedSha\) void scheduleLiveCompare\(slug, pushedSha\);/);
});
