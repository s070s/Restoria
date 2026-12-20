import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTIVITY_STORAGE_KEY, BULK_SLUG, bulkRunEnded, cancelStoppedRun, closeTray, currentTrays, followBulkRun, readStoredActivities, resumeStoredActivities, startLiveRun, subscribeAnswers } from "../components/activity-store";
import type { BulkRunView, BulkSiteView } from "./bulk-upgrade";
import { writeStorage } from "@/lib/safe-storage";
import type { ApiResultWithBody } from "../components/site-api";
import { UNPUBLISHED_INFO } from "./publish-copy";
import type { OperationPlan, OperationResponse, StepReport } from "../publish/types";

/**
 * The activity store (UXF-24): every confirmed run keeps its own row, whatever starts after it. No browser here:
 * `safe-storage` keeps the page's entries in memory when `sessionStorage` is missing, which is what these tests read.
 */

const PLAN: Pick<OperationPlan, "operation" | "steps"> = {
  operation: "publish",
  steps: [{ id: "U1", title: "Έλεγχος περιεχομένου", state: "will_create" } as StepReport],
};

/** A request the test answers by hand. */
function pendingRequest() {
  let answer: (value: ApiResultWithBody<OperationResponse>) => void = () => {};
  const request = new Promise<ApiResultWithBody<OperationResponse>>((resolve) => {
    answer = resolve;
  });
  return { request, answer };
}

function run(slug: string, request: Promise<ApiResultWithBody<OperationResponse>>) {
  startLiveRun({ site: { slug, displayName: slug }, flowKind: "publish", info: UNPUBLISHED_INFO, title: "Δημοσίευση", plan: PLAN as OperationPlan, startedAt: Date.now(), request });
}

test("UXF-24: a second publish is a second row; the first row keeps running and keeps its own answer", async (t) => {
  const first = pendingRequest();
  const second = pendingRequest();
  const answers: string[] = [];
  const stop = subscribeAnswers((slug) => answers.push(slug));
  t.after(() => {
    stop();
    for (const tray of currentTrays()) closeTray(tray.id);
  });

  run("dr-a", first.request);
  run("dr-b", second.request);
  assert.deepEqual(currentTrays().map((tray) => [tray.site.slug, tray.state.phase]), [["dr-b", "running"], ["dr-a", "running"]], "two rows, the newest on top");
  assert.deepEqual(readStoredActivities().map((entry) => entry.slug).sort(), ["dr-a", "dr-b"], "both survive a page change");

  // The first run's answer is not dropped because a newer run started.
  first.answer({ ok: false, status: 409, message: "Ο έλεγχος βρήκε προβλήματα." } as ApiResultWithBody<OperationResponse>);
  await first.request;
  const afterFirst = currentTrays();
  assert.equal(afterFirst.find((tray) => tray.site.slug === "dr-a")?.state.phase, "refused");
  assert.equal(afterFirst.find((tray) => tray.site.slug === "dr-b")?.state.phase, "running", "the other row is untouched");
  assert.deepEqual(answers, ["dr-a"]);

  // A new run of the same site replaces that site's row only.
  run("dr-a", pendingRequest().request);
  assert.deepEqual(currentTrays().map((tray) => tray.site.slug), ["dr-a", "dr-b"]);
  assert.equal(currentTrays()[0].state.phase, "running");
});

test("UXF-24: closing one row leaves the others and their stored entries; a request found after a page change says it is checked", (t) => {
  t.after(() => {
    for (const tray of currentTrays()) closeTray(tray.id);
  });
  for (const tray of currentTrays()) closeTray(tray.id);
  run("dr-a", pendingRequest().request);
  run("dr-b", pendingRequest().request);
  const [newest] = currentTrays();
  closeTray(newest.id);
  assert.deepEqual(currentTrays().map((tray) => tray.site.slug), ["dr-a"]);
  assert.deepEqual(readStoredActivities().map((entry) => entry.slug), ["dr-a"]);

  // The page changes: the memory is gone, two stored entries are found again; a request does not claim a build.
  for (const tray of currentTrays()) closeTray(tray.id);
  assert.deepEqual(readStoredActivities(), [], "a closed row is no longer followed");
  resumeStoredActivities(() => null);
  assert.deepEqual(currentTrays(), [], "nothing stored, nothing resumed");
  const startedAt = Date.now();
  writeStorage("session", ACTIVITY_STORAGE_KEY, JSON.stringify([{ slug: "dr-c", kind: "publish", startedAt }, { slug: "dr-d", kind: "build", startedAt }]));
  resumeStoredActivities((slug) => (slug === "dr-c" ? "Ιατρείο Γ" : null));
  const [request, build] = currentTrays();
  assert.deepEqual([request.site.slug, request.site.displayName, request.state.phase], ["dr-c", "Ιατρείο Γ", "building"]);
  assert.equal(request.state.phase === "building" && request.state.unconfirmed, true, "a request found again may already be online");
  assert.equal(build.state.phase === "building" && build.state.unconfirmed, false, "a build is known to run");
  resumeStoredActivities(() => null);
  assert.equal(currentTrays().length, 2, "a second arrival does not add the same rows again");
  assert.deepEqual(currentTrays().map((tray) => tray.expanded), [true, false], "after a page change only the newest box is open");
});

test("UXF-24 review M1: a second publish of a site whose request still runs keeps the first row and its answer", async (t) => {
  for (const tray of currentTrays()) closeTray(tray.id);
  const first = pendingRequest();
  const second = pendingRequest();
  const answers: string[] = [];
  const stop = subscribeAnswers((slug) => answers.push(slug));
  t.after(() => {
    stop();
    for (const tray of currentTrays()) closeTray(tray.id);
  });
  run("dr-a", first.request);
  run("dr-a", second.request);
  assert.deepEqual(currentTrays().map((tray) => [tray.site.slug, tray.state.phase]), [["dr-a", "running"], ["dr-a", "running"]], "both runs keep a row");

  // The server refuses the second as busy; the first goes on and ends.
  second.answer({ ok: false, status: 409, message: "Άλλη ενέργεια τρέχει ήδη." } as ApiResultWithBody<OperationResponse>);
  await second.request;
  assert.deepEqual(readStoredActivities().map((entry) => entry.slug), ["dr-a"], "N1: the refusal did not erase the entry of the run that still goes on");
  first.answer({ ok: true, status: 200, value: { kind: "done", operation: "publish", steps: [] } } as unknown as ApiResultWithBody<OperationResponse>);
  await first.request;
  assert.deepEqual(currentTrays().map((tray) => tray.state.phase), ["refused", "done"], "the refusal did not take the first run's result");
  assert.deepEqual(answers, ["dr-a", "dr-a"], "both answers reached the page");
});

test("UXF-24 re-review N1: closing the refused row keeps the stored entry of the first run's build", async (t) => {
  for (const tray of currentTrays()) closeTray(tray.id);
  const first = pendingRequest();
  const second = pendingRequest();
  t.after(() => {
    for (const tray of currentTrays()) closeTray(tray.id);
  });
  run("dr-a", first.request);
  run("dr-a", second.request);
  first.answer({ ok: true, status: 200, value: { kind: "done", operation: "publish", steps: [{ id: "U3", state: "running" }] } } as unknown as ApiResultWithBody<OperationResponse>);
  await first.request;
  second.answer({ ok: false, status: 409, message: "Άλλη ενέργεια τρέχει ήδη." } as ApiResultWithBody<OperationResponse>);
  await second.request;
  assert.deepEqual(currentTrays().map((tray) => tray.state.phase), ["refused", "building"]);
  const refused = currentTrays()[0];
  closeTray(refused.id);
  assert.deepEqual(readStoredActivities().map((entry) => [entry.slug, entry.kind]), [["dr-a", "build"]], "the build is still followed after the page changes");
  closeTray(currentTrays()[0].id);
  assert.deepEqual(readStoredActivities(), [], "the last row of the site clears it");
});

test("UXF-24 review M3: a new row folds the boxes already shown, so a stack never covers the page", () => {
  for (const tray of currentTrays()) closeTray(tray.id);
  run("dr-a", pendingRequest().request);
  assert.equal(currentTrays()[0].expanded, true);
  run("dr-b", pendingRequest().request);
  run("dr-c", pendingRequest().request);
  assert.deepEqual(currentTrays().map((tray) => [tray.site.slug, tray.expanded]), [["dr-c", true], ["dr-b", false], ["dr-a", false]]);
  for (const tray of currentTrays()) closeTray(tray.id);
});

test("UXF-24 review M6: the bulk upgrade is one row of its own while it runs, found again from the editor's answer, updated in place", () => {
  for (const tray of currentTrays()) closeTray(tray.id);
  const bulkRun = (states: BulkSiteView["state"][], extra: Partial<BulkRunView> = {}): BulkRunView => ({
    phase: "upgrading",
    paused: false,
    stopReason: "",
    firstWave: 3,
    working: true,
    sites: states.map((state, index) => ({ slug: `s${index}`, displayName: `S${index}`, state, detail: "" })),
    next: { kind: "upgrade", name: "S1" },
    ...extra,
  });
  followBulkRun({ run: bulkRun(["live"], { phase: "done", working: false, next: { kind: "none" } }), nextInMs: null });
  assert.deepEqual(currentTrays(), [], "an ended or absent run opens no row");
  followBulkRun({ run: null, nextInMs: null });
  assert.deepEqual(currentTrays(), []);
  followBulkRun({ run: bulkRun(["live", "ready"]), nextInMs: 3000 });
  assert.equal(currentTrays().length, 1);
  const [row] = currentTrays();
  assert.deepEqual([row.site.slug, row.state.phase, row.state.phase === "bulk" && row.state.ticking], [BULK_SLUG, "bulk", true]);
  followBulkRun({ run: bulkRun(["live", "live"], { phase: "done", working: false, next: { kind: "none" } }), nextInMs: null });
  assert.equal(currentTrays().length, 1, "the same row, not a second one");
  assert.equal(currentTrays()[0].id, row.id);
  const [updated] = currentTrays();
  assert.equal(updated.state.phase === "bulk" && updated.state.ticking, false);
  closeTray(row.id);
  assert.deepEqual(currentTrays(), []);
});

test("UXF-24 re-review N4 and N3: a stopped run is followed while a site is still built; only a finished run tells the page", () => {
  for (const tray of currentTrays()) closeTray(tray.id);
  const bulkRun = (extra: Partial<BulkRunView>): BulkRunView => ({
    phase: "upgrading",
    paused: true,
    stopReason: "",
    firstWave: 3,
    working: true,
    sites: [{ slug: "s0", displayName: "S0", state: "building", detail: "" }],
    next: { kind: "none" },
    ...extra,
  });
  followBulkRun({ run: bulkRun({}), nextInMs: null });
  assert.equal(currentTrays().length, 1, "a stopped run that still works on a site gets its row");
  const [row] = currentTrays();
  assert.equal(row.state.phase === "bulk" && row.state.ticking, true, "the row keeps polling");
  followBulkRun({ run: bulkRun({ working: false }), nextInMs: null });
  const [after] = currentTrays();
  assert.equal(after.state.phase === "bulk" && after.state.ticking, false, "when that site is done the row stops");

  assert.equal(bulkRunEnded({ run: bulkRun({ phase: "done", paused: false, working: false }), nextInMs: null }), true);
  assert.equal(bulkRunEnded({ run: bulkRun({ phase: "done", paused: false, working: false }), nextInMs: 3000 }), false);
  assert.equal(bulkRunEnded({ run: bulkRun({}), nextInMs: null }), false, "a stopped run is not an ended one");
  assert.equal(bulkRunEnded({ run: null, nextInMs: null }), false);
  for (const tray of currentTrays()) closeTray(tray.id);
});

const UPGRADE_PLAN: Pick<OperationPlan, "operation" | "steps"> = {
  operation: "upgrade",
  steps: ["U1", "U2", "U4", "U5", "U6", "U3", "U7"].map((id) => ({ id, title: id === "U7" ? "Κατασκευή Cloudflare" : id, state: "will_create" }) as StepReport),
};

function upgrade(slug: string, request: Promise<ApiResultWithBody<OperationResponse>>) {
  startLiveRun({ site: { slug, displayName: slug }, flowKind: "upgrade", info: UNPUBLISHED_INFO, title: "Αναβάθμιση μηχανής", plan: UPGRADE_PLAN as OperationPlan, startedAt: Date.now(), request });
}

test("E13 (2026-12-01): an upgrade stopped on page differences waits for the Owner; «Άκυρο» ends it as cancelled, «Αποδοχή» replaces it with the run", async (t) => {
  for (const tray of currentTrays()) closeTray(tray.id);
  t.after(() => {
    for (const tray of currentTrays()) closeTray(tray.id);
  });
  const stoppedRun = pendingRequest();
  upgrade("dr-a", stoppedRun.request);
  assert.deepEqual(currentTrays()[0].plan, UPGRADE_PLAN, "the row keeps the plan, so «Λεπτομέρειες» can hand an acceptance back to it");
  stoppedRun.answer({ ok: true, status: 200, value: { kind: "differences", differences: {} } } as unknown as ApiResultWithBody<OperationResponse>);
  await stoppedRun.request;
  const [stopped] = currentTrays();
  assert.equal(stopped.state.phase, "stopped", "not the red «Δεν ολοκληρώθηκε»");

  cancelStoppedRun(stopped.id);
  assert.deepEqual(currentTrays()[0].state, { phase: "cancelled", title: "Αναβάθμιση μηχανής" });
  cancelStoppedRun(stopped.id);
  assert.equal(currentTrays()[0].state.phase, "cancelled", "a second cancel changes nothing");

  // The acceptance from the same «Λεπτομέρειες» runs as a new row of the site, in place of the stopped one, and ends green.
  const accepted = pendingRequest();
  upgrade("dr-a", accepted.request);
  assert.deepEqual(currentTrays().map((tray) => [tray.site.slug, tray.state.phase]), [["dr-a", "running"]]);
  accepted.answer({ ok: true, status: 200, value: { kind: "done", operation: "upgrade", steps: [{ id: "U7", title: "Κατασκευή Cloudflare", state: "running" }] } } as unknown as ApiResultWithBody<OperationResponse>);
  await accepted.request;
  const [building] = currentTrays();
  assert.equal(building.state.phase, "building");
  assert.deepEqual(building.state.phase === "building" && building.state.step, { number: 7, total: 7, title: "Κατασκευή Cloudflare" }, "the build line says «Βήμα 7 από 7»");
});
