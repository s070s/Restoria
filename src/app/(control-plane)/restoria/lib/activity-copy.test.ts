import assert from "node:assert/strict";
import { test } from "node:test";
import type { OperationPlan, StepReport } from "../publish/types";
import { ACTIVITY_MAX_AGE_MS, answerOfBuiltRun, CANCELLED_NOTE, closeCancels, DIFFERENCES_WAIT_MESSAGE, NEEDS_YOU_MESSAGE, planForAcceptance, RUN_AGAIN_LABEL, stateAfterCancel, stoppedState, BUILD_POLL_MS, bulkTrayState, DETAILS_LABEL, finishedButtonLabel, RETRYING_BUILD_NOTE, RUNNING_CLOSE_NOTE, trayButtons, stateAfterBuildPoll, stateAfterRetryRefusal, stateOnceBuildEnded, KEEP_WORKING_NOTE, LOST_ANSWER_MESSAGE, parseStoredActivities, parseStoredActivity, refusedState, trayInProgress, trayListWith, traySummary, withoutStoredActivity, withStoredActivity, trayView, USUAL_BUILD_MS, LATER_BUILD_MS, type TrayState } from "./activity-copy";
import { buildStepPosition, buildStillRunning, pendingSteps, planSummary, progressStepIndex, progressStepLine } from "./publish-copy";
import { BUILD_PROBLEM_LABELS } from "./attention-copy";
import type { BulkRunView, BulkSiteView } from "./bulk-upgrade";

/** The activity tray (plan 62 Phase 5, contract §3.10): what survives a page change, and what the box says. */

const NOW = Date.parse("2026-10-14T12:00:00.000Z");

const step = (id: string, title: string): StepReport => ({ id, title, state: "will_create" }) as StepReport;
const PLAN: Pick<OperationPlan, "operation" | "steps"> = {
  operation: "publish",
  steps: [step("U1", "Έλεγχος περιεχομένου"), step("U2", "Αποστολή στο GitHub"), step("U3", "Κατασκευή")],
};

test("the stored activity is followed only when it is whole and young", () => {
  const stored = { slug: "dr-a", kind: "build", startedAt: NOW - 60_000 };
  assert.deepEqual(parseStoredActivity(JSON.stringify(stored), NOW), stored);
  assert.equal(parseStoredActivity(null, NOW), null);
  assert.equal(parseStoredActivity("", NOW), null, "cleared");
  assert.equal(parseStoredActivity("{not json", NOW), null);
  assert.equal(parseStoredActivity(JSON.stringify({ ...stored, kind: "upgrade" }), NOW), null);
  assert.equal(parseStoredActivity(JSON.stringify({ ...stored, slug: "" }), NOW), null);
  assert.equal(parseStoredActivity(JSON.stringify({ ...stored, startedAt: NOW - ACTIVITY_MAX_AGE_MS - 1 }), NOW), null, "too old");
});

test("the tray reads the build every 10 seconds, the status dialog's own rhythm", () => {
  assert.equal(BUILD_POLL_MS, 10_000);
});

test("while the request runs: the step the audit log names, the steps before it done, the clock", () => {
  const before = trayView({ phase: "running", title: "Δημοσίευση", plan: PLAN, startedAt: NOW - 42_000, stepIndex: null }, NOW);
  // E13: the first moment already names its step, with the total every later line has.
  assert.equal(before.title, "Βήμα 1 από 3 · Έλεγχος περιεχομένου");
  assert.equal(before.clock, "0:42");
  // Changed for UXF2-B5-B (B5-14): the note also says when the box can be closed.
  assert.ok(before.note?.startsWith(KEEP_WORKING_NOTE));
  assert.deepEqual(before.steps?.map((item) => item.state), ["now", "todo", "todo"]);

  const second = trayView({ phase: "running", title: "Δημοσίευση", plan: PLAN, startedAt: NOW, stepIndex: 1 }, NOW);
  assert.equal(second.title, "Βήμα 2 από 3 · Αποστολή στο GitHub");
  assert.equal(second.tone, "build");
  assert.deepEqual(second.steps?.map((item) => item.state), ["done", "now", "todo"]);
  assert.equal(second.progress, 1.5 / 3);
});

test("the step index and the dialog's step line come from the same audit lines", () => {
  const entries = [
    { at: "2026-10-14T11:59:00.000Z", operation: "publish", step: "U1" },
    { at: "2026-10-14T11:59:30.000Z", operation: "publish", step: "U2" },
    { at: "2026-10-14T11:59:40.000Z", operation: "upgrade", step: "U3" },
  ];
  assert.equal(progressStepIndex(PLAN, entries, NOW - 120_000), 1, "another operation's line does not count");
  assert.equal(progressStepIndex(PLAN, entries, NOW), null, "lines of an earlier run do not count");
  assert.equal(progressStepLine(PLAN, entries, NOW - 120_000), "Βήμα 2 από 3 · Αποστολή στο GitHub");
});

test("while Cloudflare builds: the clock from the build's own start, the bar never full", () => {
  const building = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 30_000, status: null }, NOW);
  assert.equal(building.title, "Ιατρείο Α: κατασκευάζεται…");
  assert.equal(building.clock, "0:30");
  const cloudflare = trayView(
    { phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 30_000, status: { build: { id: "b", state: "building", startedAt: new Date(NOW - 130_000).toISOString() } } },
    NOW,
  );
  assert.equal(cloudflare.clock, "2:10");
  const long = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 3 * USUAL_BUILD_MS, status: null }, NOW);
  assert.equal(long.progress, 0.95);
});

test("UXF3-O C3-04: a later build fills the bar over its own 2–3 minutes and says so; a first build keeps 4–5", () => {
  const later = (elapsed: number) => trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - elapsed, status: null }, NOW);
  assert.equal(later(LATER_BUILD_MS).progress, 0.95, "a later build at 150 s reaches the limit");
  assert.match(later(30_000).note ?? "", /2–3 λεπτά/);
  const first = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - LATER_BUILD_MS, status: null, firstBuild: true }, NOW);
  assert.ok((first.progress ?? 1) < 0.95, "a first build at 150 s is still short of the limit");
  assert.match(first.note ?? "", /4–5 λεπτά/);
});

test("UXF3-P2 review F1: once a status answered, «no live version yet» decides, also for a build found again after a page change", () => {
  const build = { id: "b", state: "building" as const, startedAt: null };
  const resumedFirst = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - LATER_BUILD_MS, status: { build, liveSha: null } }, NOW);
  assert.match(resumedFirst.note ?? "", /4–5 λεπτά/, "a first publish found again after a page change keeps 4–5");
  assert.ok((resumedFirst.progress ?? 1) < 0.95, "and its bar is not full at 150 s");
  const attached = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 30_000, status: { build, liveSha: "a".repeat(40) }, firstBuild: true }, NOW);
  assert.match(attached.note ?? "", /2–3 λεπτά/, "a site that is live already builds a later build, whatever the flow guessed");
  const beforeStatus = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 30_000, status: { build }, firstBuild: true }, NOW);
  assert.match(beforeStatus.note ?? "", /4–5 λεπτά/, "a status without the live version leaves the flow's word");
});

test("UXF-18: a run whose answer never came is not «Δεν έγινε»: it may have run, and the status is the way to know", () => {
  const lost = refusedState("Δημοσίευση", { status: null, message: "Ο επεξεργαστής δεν απαντά." });
  assert.deepEqual(lost, { phase: "refused", title: "Δημοσίευση", message: "Ο επεξεργαστής δεν απαντά.", unanswered: true }, "the cause stays");
  const view = trayView(lost, NOW);
  assert.equal(view.title, "Δεν ήρθε απάντηση: Δημοσίευση");
  assert.equal(view.tone, "warn");
  assert.equal(view.note, `Ο επεξεργαστής δεν απαντά. ${LOST_ANSWER_MESSAGE}`, "the cause, then that the action may have happened");
  assert.equal(finishedButtonLabel(lost), "Κατάσταση δημοσίευσης…", "no details to show: the status tells whether it ran");
  assert.doesNotMatch(view.title, /Δεν έγινε/);
  // An answer that refused is still a «Δεν έγινε».
  const refused = refusedState("Δημοσίευση", { status: 400, message: "Ο έλεγχος βρήκε προβλήματα." });
  assert.deepEqual(refused, { phase: "refused", title: "Δημοσίευση", message: "Ο έλεγχος βρήκε προβλήματα." });
  assert.equal(trayView(refused, NOW).title, "Δεν έγινε: Δημοσίευση");
  assert.equal(finishedButtonLabel(refused), DETAILS_LABEL);
  assert.equal(finishedButtonLabel({ phase: "done", title: "Δημοσίευση" }), DETAILS_LABEL);
});

test("the end: online, a build problem, another badge, done without a build, refused", () => {
  assert.deepEqual(trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "online", problem: null }, NOW), { title: "Ιατρείο Α: Δημοσιευμένος", tone: "ok", progress: 1 });
  const failed = trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "failed", problem: "not_started" }, NOW);
  assert.equal(failed.title, `Ιατρείο Α: ${BUILD_PROBLEM_LABELS.not_started}`);
  assert.equal(failed.tone, "fail");
  assert.equal(trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "unpublished_changes", problem: null }, NOW).tone, "warn");
  assert.equal(trayView({ phase: "done", title: "Αναβάθμιση μηχανής" }, NOW).title, "Έγινε: Αναβάθμιση μηχανής");
  const refused = trayView({ phase: "refused", title: "Δημοσίευση", message: "Ο έλεγχος βρήκε προβλήματα." }, NOW);
  assert.deepEqual([refused.title, refused.tone, refused.note], ["Δεν έγινε: Δημοσίευση", "fail", "Ο έλεγχος βρήκε προβλήματα."]);
});

test("UXF-24: a second activity is a second row: newest first, and only the same site's earlier one is replaced", () => {
  const row = (slug: string, id: number) => ({ id, site: { slug, displayName: slug }, state: { phase: "done" } });
  const first = trayListWith([], row("dr-a", 1));
  const second = trayListWith(first, row("dr-b", 2));
  assert.deepEqual(second.map((tray) => tray.site.slug), ["dr-b", "dr-a"], "two sites, two rows, the newest on top");
  const again = trayListWith(second, row("dr-a", 3));
  assert.deepEqual(again.map((tray) => tray.id), [3, 2], "the same site's new run replaces its own earlier row only");
});

test("UXF-24: every activity survives a page change, one per site; the old single entry still reads", () => {
  const a = { slug: "dr-a", kind: "build", startedAt: NOW - 60_000 } as const;
  const b = { slug: "dr-b", kind: "publish", startedAt: NOW - 30_000 } as const;
  const stored = withStoredActivity(withStoredActivity([], a), b);
  assert.deepEqual(parseStoredActivities(JSON.stringify(stored), NOW), [b, a]);
  assert.deepEqual(parseStoredActivities(JSON.stringify(a), NOW), [a], "the one-activity entry of the earlier version");
  assert.deepEqual(parseStoredActivities(JSON.stringify([a, { ...b, startedAt: NOW - ACTIVITY_MAX_AGE_MS - 1 }, { slug: 4 }]), NOW), [a], "broken and old entries are dropped");
  assert.deepEqual(parseStoredActivities("", NOW), []);
  assert.deepEqual(withoutStoredActivity(stored, "dr-b"), [a]);
  assert.deepEqual(withStoredActivity(stored, { ...a, startedAt: NOW }).map((entry) => entry.slug), ["dr-a", "dr-b"], "a new run of a site replaces its entry and goes first");
});

test("UXF-24: a request found again after a page change does not claim to build: it says it is being checked", () => {
  const found = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 5000, status: null, unconfirmed: true }, NOW);
  assert.equal(found.title, "Ιατρείο Α: ελέγχεται η δημοσίευση…");
  const building = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 5000, status: { build: null } }, NOW);
  assert.equal(building.title, "Ιατρείο Α: κατασκευάζεται…", "once the status says a build runs, it says so");
  assert.equal(trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 5000, status: null }, NOW).title, "Ιατρείο Α: κατασκευάζεται…");
});

test("E13: the build and the check after a page change name the plan's build step with the run's own total", () => {
  const position = buildStepPosition(PLAN);
  assert.deepEqual(position, { number: 3, total: 3, title: "Κατασκευή" });
  assert.equal(buildStepPosition({ operation: "offline", steps: PLAN.steps }), null, "an operation that builds nothing has no build step");
  const step = position ?? undefined;
  assert.equal(trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 5000, status: null, step }, NOW).title, "Βήμα 3 από 3 · Κατασκευή");
  const found = trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW - 5000, status: null, unconfirmed: true, step }, NOW);
  assert.equal(found.title, "Βήμα 3 από 3 · Κατασκευή");
  assert.equal(found.note, "Ιατρείο Α: ελέγχεται η δημοσίευση…");
  const stored = { slug: "dr-a", kind: "publish", startedAt: NOW - 1000, step };
  assert.deepEqual(parseStoredActivity(JSON.stringify(stored), NOW), stored, "the step survives the page change");
  assert.deepEqual(parseStoredActivity(JSON.stringify({ ...stored, step: { number: 4, total: 3, title: "x" } }), NOW), { slug: "dr-a", kind: "publish", startedAt: NOW - 1000 });
});

test("E13: a site that went online ends on the run's end screen when its answer is known", () => {
  const online: TrayState = { phase: "built", siteName: "Ιατρείο Α", badge: "online", problem: null };
  assert.deepEqual(trayButtons(online, { retrying: false, offersHandover: false, hasAnswer: true }).map((button) => button.action), ["answer"]);
  assert.deepEqual(trayButtons(online, { retrying: false, offersHandover: false }).map((button) => button.action), ["status"], "a build found again has no answer");
});

test("E13: «Λεπτομέρειες» of a built site shows the build step done and offers no follow-the-build action", () => {
  for (const [operation, buildStep] of [["publish", "U3"], ["provision", "P7"]] as const) {
    const running = { ...step("U1", "Έλεγχος"), state: "done" } as StepReport;
    const build = { ...step(buildStep, "Κατασκευή"), state: "running" } as StepReport;
    const answered = { ok: true as const, value: { kind: "done" as const, operation, slug: "dr-a", steps: [running, build], warnings: [], url: "https://example.gr" } };
    assert.equal(buildStillRunning(answered.value), true, "as written when the request answered");
    const replayed = answerOfBuiltRun(answered);
    assert.ok(replayed.ok && replayed.value.kind === "done");
    assert.deepEqual(replayed.value.steps.map((s) => s.state), ["done", "done"], operation);
    assert.equal(buildStillRunning(replayed.value), false, "no «Κατάσταση δημοσίευσης…» to follow");
    assert.equal(answered.value.steps[1].state, "running", "the stored answer is not changed");
  }
  const refusal = { ok: false as const, status: 409, message: "x", body: null } as unknown as Parameters<typeof answerOfBuiltRun>[0];
  assert.equal(answerOfBuiltRun(refusal), refusal);
});

test("UXF-24 review M1: a second run of a site whose request still runs keeps the running row; only finished rows of that site are replaced", () => {
  const row = (id: number, phase: "running" | "refused") => ({ id, site: { slug: "dr-a", displayName: "dr-a" }, state: { phase } });
  const first = trayListWith([], row(1, "running"));
  const second = trayListWith(first, row(2, "running"));
  assert.deepEqual(second.map((tray) => tray.id), [2, 1], "both runs keep their row, the newest on top");
  const finished = trayListWith([row(1, "refused")], row(2, "running"));
  assert.deepEqual(finished.map((tray) => tray.id), [2], "a row that ended is still replaced by the site's next run");
});

const building = (extra: object = {}) => ({ phase: "building" as const, siteName: "Ιατρείο Α", startedAt: NOW - 5000, status: null, ...extra });
const statusOf = (badge: "online" | "unpublished_changes" | "failed", extra: object = {}) =>
  ({ badge, revision: 4, publishedRevision: 4, building: false, build: null, ...extra }) as Parameters<typeof stateOnceBuildEnded>[1];

test("UXF-24 review L1: a request found again whose first status shows no build does not claim a final state, unless the site is online on the current revision", () => {
  const lost = stateOnceBuildEnded(building({ unconfirmed: true }), statusOf("unpublished_changes", { publishedRevision: 3 }));
  assert.equal(lost.phase, "refused");
  assert.equal(lost.phase === "refused" && lost.unanswered, true);
  const view = trayView(lost, NOW);
  assert.equal(view.title, "Δεν ήρθε απάντηση: Δημοσίευση");
  assert.equal(view.note, LOST_ANSWER_MESSAGE, "no leading blank where the cause is empty");
  const online = stateOnceBuildEnded(building({ unconfirmed: true }), statusOf("online"));
  assert.deepEqual([online.phase, online.phase === "built" && online.badge], ["built", "online"]);
  const behind = stateOnceBuildEnded(building({ unconfirmed: true }), statusOf("online", { publishedRevision: 3 }));
  assert.equal(behind.phase, "refused", "online, but not on the revision that was published");
  const followed = stateOnceBuildEnded(building({ unconfirmed: true, status: { build: null } }), statusOf("unpublished_changes"));
  assert.equal(followed.phase, "built", "a build that was seen running ended: its badge is the result");
  assert.equal(stateOnceBuildEnded(building(), statusOf("failed", { build: { state: "failed" } })).phase, "built", "a known build ends in its badge");
});

test("UXF-24 review M6: the bulk upgrade is a row: its activity while it ticks, its progress from the counts, its tally when it ends", () => {
  const sites = (states: BulkSiteView["state"][]): BulkSiteView[] => states.map((state, index) => ({ slug: `s${index}`, displayName: `S${index}`, state, detail: "" }));
  const run = (states: BulkSiteView["state"][], extra: Partial<BulkRunView> = {}): BulkRunView => ({
    phase: "upgrading",
    paused: false,
    stopReason: "",
    firstWave: 3,
    working: true,
    sites: sites(states),
    next: { kind: "upgrade", name: "Ιατρείο Β" },
    ...extra,
  });
  const ticking = trayView(bulkTrayState(run(["live", "building", "ready", "ready"]), true), NOW);
  assert.equal(ticking.title, "Αναβαθμίζεται ο «Ιατρείο Β»…");
  assert.equal(ticking.tone, "build");
  assert.equal(ticking.progress, 0.25, "one of four is online");
  assert.match(ticking.note ?? "", /Δημοσιευμένοι: 1/);
  const done = trayView(bulkTrayState(run(["live", "live"], { phase: "done", working: false, next: { kind: "none" } }), false), NOW);
  assert.deepEqual([done.title, done.tone, done.progress], ["Η αναβάθμιση ολοκληρώθηκε.", "ok", 1]);
  const failed = trayView(bulkTrayState(run(["live", "not_live"], { phase: "done", working: false, next: { kind: "none" } }), false), NOW);
  assert.equal(failed.tone, "warn", "a site that did not come online is not hidden behind green");
  const stopped = trayView(bulkTrayState(run(["live", "ready"], { paused: true, working: false }), false), NOW);
  assert.equal(stopped.tone, "warn");
});

test("UXF-24 re-review N6 (L1): the poll's end step is what the row takes: a lost request is not called built; a row that moved on is left alone", () => {
  const lost = stateAfterBuildPoll(building({ unconfirmed: true }), statusOf("unpublished_changes", { publishedRevision: 3 }));
  assert.equal(lost.phase, "refused");
  assert.equal(stateAfterBuildPoll(building(), statusOf("online")).phase, "built");
  const done = { phase: "done" as const, title: "Δημοσίευση" };
  assert.equal(stateAfterBuildPoll(done, statusOf("online")), done, "a late answer changes nothing else");
});

test("UXF-24 re-review N4: after «Διακοπή» the bulk row says it stops after the current site while that one is built", () => {
  const stopped: BulkRunView = {
    phase: "upgrading",
    paused: true,
    stopReason: "",
    firstWave: 3,
    working: true,
    sites: [{ slug: "s0", displayName: "S0", state: "building", detail: "" }],
    next: { kind: "none" },
  };
  const view = trayView(bulkTrayState(stopped, true), NOW);
  assert.equal(view.title, "Η αναβάθμιση σταματά μετά τον τρέχοντα ιστότοπο…");
  assert.match(view.note ?? "", /Κατασκευάζονται: 1/, "the tally keeps following");
  assert.equal(trayView(bulkTrayState({ ...stopped, working: false }, false), NOW).title, "Η αναβάθμιση σταμάτησε. Με τη «Συνέχεια» προχωρά από εκεί που έμεινε.");
});

// Changed in the UXF2-B12-F review (F4): the line is worked out from the boxes' states, so an ended box is not called «σε εξέλιξη».
test("UXF2-B12-F B1-31: two or more boxes on a phone fold into one summary line", () => {
  const running: TrayState = { phase: "running", title: "Δημοσίευση", plan: PLAN, startedAt: NOW, stepIndex: null };
  const building: TrayState = { phase: "building", siteName: "Ιατρείο Α", startedAt: NOW, status: null };
  const refused: TrayState = { phase: "refused", title: "Δημοσίευση", message: "Ο έλεγχος βρήκε προβλήματα." };
  const done: TrayState = { phase: "done", title: "Απόκρυψη από το κοινό" };
  assert.equal(traySummary([running, building]), "2 δημοσιεύσεις σε εξέλιξη");
  assert.equal(traySummary([running, running, building, running, building]), "5 δημοσιεύσεις σε εξέλιξη");
  assert.equal(traySummary([running, refused]), "Σε εξέλιξη: 1 · Τελείωσαν: 1", "a refused box is not hidden behind «σε εξέλιξη»");
  assert.equal(traySummary([refused, done]), "Σε εξέλιξη: 0 · Τελείωσαν: 2");
  assert.equal(trayInProgress(refused), false);
  assert.equal(trayInProgress(building), true);
});

test("UXF2-B5-B (B5-14): a running box has no ✕ and says it closes when the action ends; the other boxes close as before", () => {
  const running = trayView({ phase: "running", title: "Δημοσίευση", plan: PLAN, startedAt: NOW, stepIndex: 1 }, NOW);
  assert.equal(running.closable, false);
  assert.ok(running.note?.includes(RUNNING_CLOSE_NOTE));
  assert.equal(RUNNING_CLOSE_NOTE, "Η ενέργεια συνεχίζει· το κουτί κλείνει με ✕ όταν τελειώσει.");
  const built = trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "online", problem: null }, NOW);
  assert.notEqual(built.closable, false);
  assert.notEqual(trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW, status: null }, NOW).closable, false);
});

test("UXF2-B5-B (B5-31), RS-UI-E13-c: an online box has the full bar, a failed build's a full red one; any other not online has none", () => {
  assert.equal(trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "local_only", problem: null }, NOW).progress, null);
  assert.equal(trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "unpublished_changes", problem: null }, NOW).progress, null);
  const broken = trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "failed", problem: "not_started" }, NOW);
  assert.deepEqual([broken.tone, broken.progress], ["fail", 1]);
  assert.equal(trayView({ phase: "built", siteName: "Ιατρείο Α", badge: "online", problem: null }, NOW).progress, 1);
});

test("UXF2-B5-B (B5-28): «Νέα κατασκευή» is disabled and the box says the build starts again, until the answer", () => {
  const problem: TrayState = { phase: "built", siteName: "Ιατρείο Α", badge: "failed", problem: "not_started" };
  const idle = trayButtons(problem, { retrying: false, offersHandover: false });
  const retry = idle.find((button) => button.action === "retry");
  assert.equal(retry?.label, "Νέα κατασκευή");
  assert.notEqual(retry?.disabled, true);
  const busy = trayButtons(problem, { retrying: true, offersHandover: false });
  assert.equal(busy.find((button) => button.action === "retry")?.disabled, true);
  assert.equal(trayView(problem, NOW, { retrying: true }).note, RETRYING_BUILD_NOTE);
  assert.equal(RETRYING_BUILD_NOTE, "Η κατασκευή ξεκινά ξανά…");
  assert.equal(trayView(problem, NOW).note, undefined);
});

test("UXF2-B5-B review F2: a refused «Νέα κατασκευή» keeps the box with its reason and the button; a lost answer points to the status", () => {
  const problem: TrayState = { phase: "built", siteName: "Ιατρείο Α", badge: "failed", problem: "not_started" };
  const refused = stateAfterRetryRefusal(problem, { status: 409, message: "Τρέχει ήδη μια κατασκευή." });
  assert.equal(refused.phase, "built");
  const retry = trayButtons(refused, { retrying: false, offersHandover: false }).find((button) => button.action === "retry");
  assert.ok(retry && retry.disabled !== true, "the retry works again");
  assert.equal(trayView(refused, NOW).note, "Δεν έγινε: Νέα κατασκευή. Τρέχει ήδη μια κατασκευή.");
  assert.equal(trayView(refused, NOW, { retrying: true }).note, RETRYING_BUILD_NOTE, "a new press says it starts again");
  const lost = stateAfterRetryRefusal(problem, { status: null, message: "Ο επεξεργαστής δεν απαντά." });
  assert.deepEqual(lost, { phase: "refused", title: "Νέα κατασκευή", message: "Ο επεξεργαστής δεν απαντά.", unanswered: true });
  assert.deepEqual(trayButtons(lost, { retrying: false, offersHandover: false }).map((button) => button.label), ["Κατάσταση δημοσίευσης…"]);
});

test("UXF2-B5-B: the box's buttons by phase (same as before the move out of the component)", () => {
  const labels = (state: TrayState, offersHandover = false) => trayButtons(state, { retrying: false, offersHandover }).map((button) => button.label);
  const online: TrayState = { phase: "built", siteName: "Ιατρείο Α", badge: "online", problem: null };
  assert.deepEqual(labels(online), [DETAILS_LABEL]);
  assert.deepEqual(labels(online, true), ["Οδηγός παράδοσης…", DETAILS_LABEL]);
  assert.deepEqual(labels({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW, status: null }), ["Κατάσταση δημοσίευσης…"]);
  assert.deepEqual(labels({ phase: "refused", title: "Δημοσίευση", message: "x" }), [DETAILS_LABEL]);
  assert.deepEqual(labels({ phase: "refused", title: "Δημοσίευση", message: "x", unanswered: true }), ["Κατάσταση δημοσίευσης…"]);
  assert.deepEqual(labels({ phase: "running", title: "Δημοσίευση", plan: PLAN, startedAt: NOW, stepIndex: null }), []);
  // RS-UI-E13-g: an answered refusal can be run again; a lost answer never, since the run may have happened.
  const again = (state: TrayState, canRunAgain: boolean) => trayButtons(state, { retrying: false, offersHandover: false, canRunAgain });
  const refused: TrayState = { phase: "refused", title: "Δημοσίευση", message: "x" };
  assert.deepEqual(again(refused, true), [{ label: "Ξανά", action: "again" }, { label: "Λεπτομέρειες", action: "answer" }]);
  assert.deepEqual(again(refused, false).map((button) => button.action), ["answer"]);
  assert.deepEqual(again({ ...refused, unanswered: true }, true).map((button) => button.action), ["status"]);
});

test("E13 (2026-12-01): an upgrade stopped on page differences waits calmly for the Owner's choice, no red and no «Ξανά»", () => {
  const differences = { kind: "differences", differences: {} } as unknown as Parameters<typeof stoppedState>[1];
  const stopped = stoppedState("Αναβάθμιση μηχανής", differences);
  assert.deepEqual(stopped, { phase: "stopped", title: "Αναβάθμιση μηχανής", message: DIFFERENCES_WAIT_MESSAGE });
  const view = trayView(stopped, NOW);
  assert.equal(view.title, "Αναβάθμιση μηχανής: περιμένει την επιλογή σας");
  assert.equal(view.tone, "warn");
  assert.equal(view.note, DIFFERENCES_WAIT_MESSAGE);
  const buttons = trayButtons(stopped, { retrying: false, offersHandover: false, canRunAgain: true, hasAnswer: true });
  assert.deepEqual(buttons, [{ label: DETAILS_LABEL, action: "answer" }]);
  assert.ok(!buttons.some((button) => button.label === RUN_AGAIN_LABEL));
  assert.equal(trayInProgress(stopped), false);
  // A plan answered again (a step that needs the Owner) is the same calm stop, with its own sentence.
  const plan = { kind: "plan", plan: {} } as unknown as Parameters<typeof stoppedState>[1];
  assert.equal(stoppedState("Δημοσίευση", plan).message, NEEDS_YOU_MESSAGE);
});

test("E13 (2026-12-01): «Άκυρο» on the differences ends the row as cancelled, nothing sent; any other row is left as it is", () => {
  const stopped: TrayState = { phase: "stopped", title: "Αναβάθμιση μηχανής", message: DIFFERENCES_WAIT_MESSAGE };
  const cancelled = stateAfterCancel(stopped);
  assert.deepEqual(cancelled, { phase: "cancelled", title: "Αναβάθμιση μηχανής" });
  const view = trayView(cancelled, NOW);
  assert.deepEqual([view.title, view.tone, view.note, view.progress], ["Ακυρώθηκε: Αναβάθμιση μηχανής", "local", CANCELLED_NOTE, null]);
  assert.notEqual(view.closable, false, "it closes with ✕");
  assert.deepEqual(trayButtons(cancelled, { retrying: false, offersHandover: false, canRunAgain: true }), []);
  const done: TrayState = { phase: "done", title: "Αναβάθμιση μηχανής" };
  assert.equal(stateAfterCancel(done), done);
});

test("E13 review: «Αποδοχή αυτών των διαφορών» from the tray's «Λεπτομέρειες» runs the stopped run's plan, so the tray takes it with its steps", () => {
  const stoppedRunPlan = { operation: "upgrade", planHash: "a", steps: [] } as unknown as OperationPlan;
  const confirmedHere = { operation: "upgrade", planHash: "b", steps: [] } as unknown as OperationPlan;
  const answered = { ok: true, status: 200, value: { kind: "differences" } };
  // The root cause: opened from the tray, nothing was confirmed in this dialog, so there was no plan to hand over.
  assert.equal(planForAcceptance(null, { answered, answeredPlan: stoppedRunPlan }), stoppedRunPlan);
  assert.equal(planForAcceptance(confirmedHere, { answered, answeredPlan: stoppedRunPlan }), confirmedHere, "a plan confirmed here wins");
  assert.equal(planForAcceptance(confirmedHere, {}), confirmedHere);
  assert.equal(planForAcceptance(null, { answeredPlan: stoppedRunPlan }), null, "a plan without a run's answer is not one the Owner confirmed");
  assert.equal(planForAcceptance(null, { answered }), null, "no plan known: the acceptance runs in the dialog");
});

test("E13 review: «Άκυρο» on a stopped run's plan or its differences cancels it; «Κλείσιμο» elsewhere does not", () => {
  assert.equal(closeCancels("plan", false), true, "a run stopped on a plan answer");
  assert.equal(closeCancels("differences", false), true);
  assert.equal(closeCancels("differences", true), false, "the live pages' differences are only looked at");
  for (const phase of ["done", "error", "loading"]) assert.equal(closeCancels(phase, false), false, phase);
});

test("E13 (2026-12-01): the upgrade's progress moves with its phases, with the plan's own count, and its build is the last step", () => {
  const titles: [string, string][] = [
    ["U1", "Έλεγχος μηχανής"],
    ["U2", "Αρχεία μηχανής"],
    ["U4", "Κατασκευή του ιστότοπου όπως είναι τώρα"],
    ["U5", "Κατασκευή της νέας έκδοσης"],
    ["U6", "Σύγκριση των σελίδων"],
    ["U3", "Αποστολή των αλλαγών στο GitHub"],
    ["U7", "Κατασκευή Cloudflare"],
  ];
  const upgrade = { operation: "upgrade" as const, steps: titles.map(([id, title]) => step(id, title)) };
  // The plan dialog says «θα γίνουν 7 βήματα»: the tray counts the same 7.
  assert.equal(pendingSteps(upgrade).length, 7);
  assert.match(planSummary(upgrade, "Αναβάθμιση"), /θα γίνουν 7 βήματα/);
  const since = NOW - 600_000;
  const at = (minutes: number) => new Date(since + minutes * 60_000).toISOString();
  const lines = [
    { at: at(1), operation: "upgrade", step: "U2" },
    { at: at(2), operation: "upgrade", step: "U4" },
    { at: at(5), operation: "upgrade", step: "U5" },
    { at: at(8), operation: "upgrade", step: "U6" },
  ];
  const lineAfter = (count: number) => {
    const stepIndex = progressStepIndex(upgrade, lines.slice(0, count), since);
    return trayView({ phase: "running", title: "Αναβάθμιση μηχανής", plan: upgrade, startedAt: since, stepIndex }, NOW).title;
  };
  assert.equal(lineAfter(0), "Βήμα 1 από 7 · Έλεγχος μηχανής");
  assert.equal(lineAfter(2), "Βήμα 3 από 7 · Κατασκευή του ιστότοπου όπως είναι τώρα");
  assert.equal(lineAfter(3), "Βήμα 4 από 7 · Κατασκευή της νέας έκδοσης");
  assert.equal(lineAfter(4), "Βήμα 5 από 7 · Σύγκριση των σελίδων");
  // After the push the tray follows the site's build: «Βήμα 7 από 7 · Κατασκευή Cloudflare».
  const buildStep = buildStepPosition(upgrade);
  assert.deepEqual(buildStep, { number: 7, total: 7, title: "Κατασκευή Cloudflare" });
  assert.equal(trayView({ phase: "building", siteName: "Ιατρείο Α", startedAt: NOW, status: null, step: buildStep ?? undefined }, NOW).title, "Βήμα 7 από 7 · Κατασκευή Cloudflare");
  assert.equal(buildStillRunning({ operation: "upgrade", steps: [{ id: "U7", title: "Κατασκευή Cloudflare", state: "running" }] }), true);
});
