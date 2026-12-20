/**
 * «Ανανέωση κλειδιού Cloudflare» (RS-AUTO-03-c) end to end through the runner, with a fake Cloudflare and a temp keys
 * file: the new value is saved and used from the next call on, the old one is never sent after the roll, the value
 * never reaches the run's row or the audit log, and a refused roll leaves the stored key as it was.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { REQUIRED_KEY_PERMISSIONS } from "../lib/key-permissions";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { deps, fakeFetch, fakeGit, operationsWorkspace, TOKEN, type FakeRoute } from "./operations-fixture";
import { readSecrets } from "./secrets";
import { CP_KEY_ROLL_IMPL } from "./workflow-cp-roll-impl";
import { planWorkflow, runWorkflow, type WorkflowEnv } from "./workflow-runner";

const ID = "0123456789abcdef0123456789abcdef";
const NEW_VALUE = "rolled-control-plane-value-AbCdEf0123456789xyz";
const API_LEVEL = { Edit: "Write", Read: "Read", Revoke: "Revoke" } as const;
const ALL_GROUPS = REQUIRED_KEY_PERMISSIONS.map((permission) => ({ id: `g-${permission.name}`, name: `${permission.name} ${API_LEVEL[permission.level]}` }));

function routes(groups: readonly { id: string; name: string }[], rollAnswer: () => unknown): FakeRoute[] {
  return [
    ["GET", /^\/user\/tokens\/verify$/, () => ({ id: ID, status: "active" })],
    ["PUT", new RegExp(`^/user/tokens/${ID}/value$`), rollAnswer],
    ["GET", new RegExp(`^/user/tokens/${ID}$`), () => ({ id: ID, name: "restoria-control-plane", status: "active", policies: [{ id: "p1", effect: "allow", permission_groups: groups, resources: { "com.cloudflare.api.account.*": "*" } }] })],
    ["GET", /^\/accounts$/, () => [{ id: "c37183c7ff194115979e93e5b6228d1b", name: "Restoria" }]],
    ["GET", /^\/user$/, () => ({ email: "owner@example.com" })],
  ];
}

function setup(t: TestContext, groups = ALL_GROUPS, rollAnswer: () => unknown = () => NEW_VALUE) {
  const workspace = operationsWorkspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const fake = fakeFetch(routes(groups, rollAnswer));
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: "business" };
  const auditText = (): string => readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
    .join("\n");
  return { db, env, calls: fake.calls, auditText };
}

async function planAndRun(env: WorkflowEnv) {
  const plan = await planWorkflow(CP_KEY_ROLL_IMPL, env);
  return { plan, outcome: await runWorkflow(CP_KEY_ROLL_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD }) };
}

test("the plan only reads, names the key and warns that the old value stops working", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(CP_KEY_ROLL_IMPL, env);
  assert.ok(calls.every((call) => call.method === "GET"));
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "will_create", "will_create"]);
  assert.match(plan.steps[0]?.detail ?? "", /restoria-control-plane/);
});

test("a roll saves the new value, uses it from then on and proves it with every permission ticked", async (t) => {
  const { db, env, calls, auditText } = setup(t);
  const { outcome } = await planAndRun(env);
  assert.equal(outcome.state, "done");
  assert.equal((await readSecrets())?.cloudflareApiToken, NEW_VALUE);
  const rollIndex = calls.findIndex((call) => call.method === "PUT");
  assert.ok(rollIndex > 0);
  assert.ok(calls.slice(0, rollIndex + 1).every((call) => call.authorization === `Bearer ${TOKEN}`));
  assert.ok(calls.slice(rollIndex + 1).every((call) => call.authorization === `Bearer ${NEW_VALUE}`));
  const proof = outcome.steps.find((step) => step.id === "proof");
  assert.match(proof?.detail ?? "", new RegExp(`${REQUIRED_KEY_PERMISSIONS.length} από ${REQUIRED_KEY_PERMISSIONS.length}`));
  const row = JSON.stringify(latestWorkflowRun(db, "cp-key-roll", "business"));
  assert.ok(!row.includes(NEW_VALUE) && !row.includes(TOKEN));
  assert.ok(!auditText().includes(NEW_VALUE) && !auditText().includes(TOKEN));
});

test("a rolled key that lacks a permission fails the proof step and names what is missing", async (t) => {
  const { db, env } = setup(t, ALL_GROUPS.slice(1));
  await assert.rejects(planAndRun(env), /Λείπουν: Account → Workers Scripts → Edit\./);
  assert.equal((await readSecrets())?.cloudflareApiToken, NEW_VALUE);
  const steps = latestWorkflowRun(db, "cp-key-roll", "business")?.steps ?? [];
  assert.deepEqual(steps.map((step) => step.state), ["skipped", "done", "failed"]);
});

test("a refused roll leaves the stored key as it was and points to a new key by hand", async (t) => {
  const refused = () => new Response(JSON.stringify({ success: false, errors: [{ code: 9109, message: "Unauthorized to access requested resource" }], messages: [], result: null }), { status: 403 });
  const { db, env } = setup(t, ALL_GROUPS, refused);
  await assert.rejects(planAndRun(env), /το παλιό κλειδί λειτουργεί ακόμη\. Φτιάξτε νέο κλειδί με τη ροή «Νέο κλειδί Cloudflare»\./);
  assert.equal((await readSecrets())?.cloudflareApiToken, TOKEN);
  const steps = latestWorkflowRun(db, "cp-key-roll", "business")?.steps ?? [];
  assert.deepEqual(steps.map((step) => step.state), ["skipped", "failed", "pending"]);
});
