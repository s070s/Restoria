import assert from "node:assert/strict";
import { test } from "node:test";
import { HANDOFF_TASKS, nextOpenStep, ONLINE_TASK, taskDisplayTitle, type ClientTask } from "./client-rules";

/** UXF2-B12-A: the row of «Πελάτες» names the same next step as the panel and the board. */

function task(id: number, title: string, done: boolean, auto = false): ClientTask {
  return { id, title, kind: "handoff", dueDate: "", done, ...(auto ? { auto } : {}) };
}

test("UXF2-B12-A B2-01: a step the site answers (auto) and has not done is the next step, not skipped", () => {
  const tasks = [task(1, "Λογαριασμός Cloudflare", false, true), task(2, "Λογαριασμοί", false, true), task(3, ONLINE_TASK, false, true)];
  assert.deepEqual(nextOpenStep(tasks), { title: "Λογαριασμός Cloudflare", dueDate: "" });
});

test("UXF2-B12-A B2-01: a step the site answers and has done is passed over", () => {
  const tasks = [task(1, "Λογαριασμός Cloudflare", true, true), task(2, "Λογαριασμοί", false, true)];
  assert.deepEqual(nextOpenStep(tasks), { title: "Λογαριασμοί", dueDate: "" });
});

test("UXF2-B12-A review R1: «Έλεγχος online» while the site answers it is the editor's own check, never the next step (as on the board)", () => {
  const unpublished = [task(1, "Πρώτη δημοσίευση", false, true), task(2, ONLINE_TASK, false, true), task(3, "Νομικές σελίδες", false)];
  assert.deepEqual(nextOpenStep(unpublished), { title: "Πρώτη δημοσίευση", dueDate: "" });
  const published = [task(1, "Πρώτη δημοσίευση", true, true), task(2, ONLINE_TASK, false, true), task(3, "Νομικές σελίδες", false)];
  assert.deepEqual(nextOpenStep(published), { title: "Νομικές σελίδες", dueDate: "" });
});

test("UXF2-B12-A: without a site that answers it, «Έλεγχος online» is a task like any other", () => {
  const tasks = [task(1, ONLINE_TASK, false), task(2, "Νομικές σελίδες", false)];
  assert.equal(nextOpenStep(tasks)?.title, ONLINE_TASK);
});

test("UXF2-B12-A B2-01: every site step done leaves the first hand-ticked step", () => {
  const tasks = [task(1, "Λογαριασμός Cloudflare", true, true), task(2, "Πρώτη δημοσίευση", true, true), task(3, ONLINE_TASK, true, true), task(4, "Νομικές σελίδες", false)];
  assert.deepEqual(nextOpenStep(tasks), { title: "Νομικές σελίδες", dueDate: "" });
  assert.equal(nextOpenStep([]), null);
});

test("UXF2-B8-C B8-04: the stored titles keep their words, and the screens show «Έλεγχος δημοσιευμένου ιστότοπου» and «Νομικά στοιχεία»", () => {
  assert.equal(taskDisplayTitle("Έλεγχος online"), "Έλεγχος δημοσιευμένου ιστότοπου");
  assert.equal(taskDisplayTitle("Στοιχεία επιχείρησης"), "Νομικά στοιχεία");
  // Other titles (the other handover tasks and the Owner's own tasks) pass through.
  assert.equal(taskDisplayTitle("Στοιχεία ιστότοπου"), "Στοιχεία ιστότοπου");
  assert.equal(taskDisplayTitle("Κλήση στον ιατρό"), "Κλήση στον ιατρό");
  // The stored titles are the key of every client record already saved: they do not change.
  assert.equal(ONLINE_TASK, "Έλεγχος online");
  assert.ok(HANDOFF_TASKS.includes("Στοιχεία επιχείρησης"));
  assert.equal(HANDOFF_TASKS.length, 11);
});
