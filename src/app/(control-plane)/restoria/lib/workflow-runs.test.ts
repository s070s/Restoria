import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { registerSecret } from "../publish/redact";
import { migrateControlPlaneDb } from "./db";
import { createWorkflowRun, latestRunsByWorkflow, latestWorkflowRun, runById, updateWorkflowRun } from "./workflow-runs";
import type { WorkflowStepRun } from "./workflow-model";

const NOW = "2026-12-09T10:00:00.000Z";
const LATER = "2026-12-09T10:05:00.000Z";
const SECRET = "cf-workflow-runs-test-secret-0123456789";

function database(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  return db;
}

const STEPS: WorkflowStepRun[] = [
  { id: "first", state: "done", detail: "Έτοιμο", endedAt: NOW },
  { id: "second", state: "waiting_for_you" },
  { id: "third", state: "pending" },
];

test("a saved run reads back with the same step states, flag and inputs", () => {
  const db = database();
  const id = createWorkflowRun(db, "cp-key-roll", "business", STEPS, NOW, { accountId: "abc123" });
  const row = runById(db, id);
  assert.deepEqual(row, { id, workflowId: "cp-key-roll", accountKey: "business", steps: STEPS, parked: false, inputs: { accountId: "abc123" }, createdAt: NOW, updatedAt: NOW });
  assert.deepEqual(latestWorkflowRun(db, "cp-key-roll", "business"), row);
  assert.equal(runById(db, id + 1), null);
  assert.equal(latestWorkflowRun(db, "cp-key-roll", "client:7"), null);
});

test("a patch changes only the fields it names and moves updated_at", () => {
  const db = database();
  const id = createWorkflowRun(db, "wf", "business", STEPS, NOW);
  updateWorkflowRun(db, id, { parked: true }, LATER);
  assert.deepEqual(runById(db, id), { id, workflowId: "wf", accountKey: "business", steps: STEPS, parked: true, inputs: {}, createdAt: NOW, updatedAt: LATER });
  const moved: WorkflowStepRun[] = [{ id: "first", state: "done" }];
  updateWorkflowRun(db, id, { steps: moved, inputs: { site: "dr-a" }, parked: false }, LATER);
  const row = runById(db, id);
  assert.deepEqual(row?.steps, moved);
  assert.deepEqual(row?.inputs, { site: "dr-a" });
  assert.equal(row?.parked, false);
});

test("a registered secret in a step detail or in inputs throws and leaves the row unchanged", () => {
  registerSecret(SECRET);
  const db = database();
  const id = createWorkflowRun(db, "wf", "business", STEPS, NOW);
  const before = runById(db, id);
  assert.throws(() => updateWorkflowRun(db, id, { steps: [{ id: "first", state: "failed", detail: `key ${SECRET}` }] }, LATER), /secret/);
  assert.throws(() => updateWorkflowRun(db, id, { inputs: { key: SECRET } }, LATER), /secret/);
  assert.deepEqual(runById(db, id), before);
  assert.throws(() => createWorkflowRun(db, "wf", "site:x", [{ id: "a", state: "failed", detail: SECRET }], NOW), /secret/);
  assert.throws(() => createWorkflowRun(db, "wf", "site:x", STEPS, NOW, { key: SECRET }), /secret/);
  assert.equal(latestWorkflowRun(db, "wf", "site:x"), null);
});

test("the list holds the newest run of each workflow and account", () => {
  const db = database();
  createWorkflowRun(db, "wf-a", "business", STEPS, NOW);
  const newerA = createWorkflowRun(db, "wf-a", "business", [{ id: "first", state: "done" }], LATER);
  const otherAccount = createWorkflowRun(db, "wf-a", "client:3", STEPS, NOW);
  const otherWorkflow = createWorkflowRun(db, "wf-b", "business", STEPS, NOW);
  assert.deepEqual(latestRunsByWorkflow(db).map((row) => row.id), [newerA, otherAccount, otherWorkflow]);
  assert.equal(latestWorkflowRun(db, "wf-a", "business")?.id, newerA);
});
