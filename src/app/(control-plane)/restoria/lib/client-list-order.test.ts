import assert from "node:assert/strict";
import { test } from "node:test";
import { sortClients } from "./client-list-order";
import { nextOpenStep, type ClientTask } from "./client-rules";

const CLIENTS = [
  { id: 1, name: "Ζωή", nextStep: null },
  { id: 2, name: "Αλέξης", nextStep: { title: "Δείγμα", dueDate: "" } },
  { id: 3, name: "Βασίλης", nextStep: { title: "Email", dueDate: "2026-12-05" } },
  { id: 4, name: "Άννα", nextStep: { title: "Κλήση", dueDate: "2026-11-30" } },
  { id: 5, name: "Γιώργος", nextStep: { title: "Άλλο", dueDate: "" } },
];

const ids = (list: readonly { id: number }[]) => list.map((client) => client.id);

test("UXF-03: «Πρόσφατα» keeps the stored order", () => {
  assert.deepEqual(ids(sortClients(CLIENTS, "recent")), [1, 2, 3, 4, 5]);
});

test("UXF-03: «Όνομα» sorts Greek names, accents ignored", () => {
  assert.deepEqual(ids(sortClients(CLIENTS, "name")), [2, 4, 3, 5, 1]);
});

test("UXF-03: «Επόμενο βήμα» puts dated steps first, then undated, then none; ties keep the stored order", () => {
  assert.deepEqual(ids(sortClients(CLIENTS, "nextStep")), [4, 3, 2, 5, 1]);
});

test("UXF-03: sorting never changes the input array", () => {
  const before = ids(CLIENTS);
  sortClients(CLIENTS, "name");
  assert.deepEqual(ids(CLIENTS), before);
});

test("UXF-03: the next open step skips done tasks and counts a step the site answers by its state", () => {
  const tasks: ClientTask[] = [
    { id: 1, title: "Λογαριασμοί", kind: "handoff", dueDate: "", done: false },
    { id: 2, title: "Παλιά", kind: "own", dueDate: "", done: true },
    { id: 3, title: "Νομικές σελίδες", kind: "handoff", dueDate: "", done: false, auto: true },
    { id: 4, title: "Κλήση", kind: "own", dueDate: "2026-12-01", done: false },
  ];
  // UXF2-B12-A: the tasks are the ones the panel shows, so a step the site answers counts by its own state, not skipped.
  assert.deepEqual(nextOpenStep(tasks), { title: "Λογαριασμοί", dueDate: "" });
  assert.deepEqual(nextOpenStep(tasks.map((task) => (task.auto ? { ...task, done: true } : task)).filter((task) => task.title !== "Λογαριασμοί")), { title: "Κλήση", dueDate: "2026-12-01" });
  assert.equal(nextOpenStep([]), null);
});
