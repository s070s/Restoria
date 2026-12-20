/**
 * «Καθαρισμός παλιών κλειδιών Cloudflare» (RS-AUTO-03-e): the editor's own key and the sites' build keys are never
 * offered, only the chosen numbers are deleted, a renamed key stops the step, and nothing to delete skips the rest.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { updateSiteDeploy } from "../lib/sites";
import { deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute, type RecordedCall } from "./operations-fixture";
import type { UserToken } from "./user-tokens";
import { CP_KEY_CLEANUP_IMPL } from "./workflow-cp-cleanup-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const OWN = "00000000000000000000000000000000";

function token(id: string, name: string, groupNames: readonly string[] = ["DNS Write"]): UserToken {
  return { id, name, status: "active", policies: [{ effect: "allow", permission_groups: groupNames.map((groupName, index) => ({ id: `g${index}`, name: groupName })), resources: {} }] };
}

const TOKENS: UserToken[] = [
  token(OWN, "Restoria editor"),
  token("11111111111111111111111111111111", "old laptop key"),
  token("22222222222222222222222222222222", "dr-dokimi build token"),
  token("33333333333333333333333333333333", "unnamed", ["Memberships Read", "Workers Scripts Write"]),
  token("44444444444444444444444444444444", "wrangler test"),
];

function setup(t: TestContext, tokens: UserToken[] = [...TOKENS], siteKeyId?: string) {
  const workspace = operationsWorkspace(t);
  if (siteKeyId) provisionedSite(workspace, { cloudflare: { deployTokenId: siteKeyId } });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const live = new Map(tokens.map((entry) => [entry.id, entry]));
  const routes: FakeRoute[] = [
    ["GET", /^\/user\/tokens\/verify$/, () => ({ id: OWN, status: "active" })],
    ["GET", /^\/user\/tokens$/, () => [...live.values()]],
    ["GET", /^\/user\/tokens\/[0-9a-f]{32}$/, (call: RecordedCall) => live.get(call.path.split("/").at(-1) ?? "") ?? new Response(JSON.stringify({ success: false, errors: [{ code: 1003, message: "not found" }], messages: [], result: null }), { status: 404 })],
    ["DELETE", /^\/user\/tokens\/[0-9a-f]{32}$/, (call: RecordedCall) => {
      const id = call.path.split("/").at(-1) ?? "";
      live.delete(id);
      return { id };
    }],
  ];
  const fake = fakeFetch(routes);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: "business" };
  return { env, calls: fake.calls, live };
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(CP_KEY_CLEANUP_IMPL, env);
  return { plan, outcome: await runWorkflow(CP_KEY_CLEANUP_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD }) };
}

test("the list numbers only the other keys that are not build keys, and says how many build keys it hides", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(CP_KEY_CLEANUP_IMPL, env);
  assert.ok(calls.every((call) => call.method === "GET"));
  assert.equal(plan.steps[0]?.detail, "1. old laptop key · 2. wrangler test · Δεν εμφανίζονται 2 κλειδιά build των ιστότοπων.");
});

test("only the chosen numbers are deleted, and the last check proves they are gone", async (t) => {
  const { env, calls, live } = setup(t);
  const { outcome } = await start(env);
  assert.equal(outcome.state, "waiting_for_you");
  const wrong = await submitHumanStep(CP_KEY_CLEANUP_IMPL, env, outcome.runId, "choose", "7");
  assert.equal(wrong.steps.find((step) => step.id === "choose")?.state, "waiting_for_you");
  const done = await submitHumanStep(CP_KEY_CLEANUP_IMPL, env, outcome.runId, "choose", "2");
  assert.equal(done.state, "done");
  assert.deepEqual(calls.filter((call) => call.method === "DELETE").map((call) => call.path), ["/user/tokens/44444444444444444444444444444444"]);
  assert.ok(live.has(OWN) && live.has("11111111111111111111111111111111") && live.has("22222222222222222222222222222222"));
});

test("a key renamed since the list stops the step before any delete", async (t) => {
  const { env, calls, live } = setup(t);
  const { outcome } = await start(env);
  live.set("11111111111111111111111111111111", token("11111111111111111111111111111111", "now in use"));
  await assert.rejects(submitHumanStep(CP_KEY_CLEANUP_IMPL, env, outcome.runId, "choose", "1, 2"), /άλλαξε από την ώρα της λίστας/);
  assert.equal(calls.filter((call) => call.method === "DELETE").length, 0);
});

const DEPLOY_KEY = "55555555555555555555555555555555";
const SITE_KEY = "66666666666666666666666666666666";

test("a site's deploy key is never listed: not a «restoria-deploy-» key, nor one a site's record names", async (t) => {
  const tokens = [...TOKENS, token(DEPLOY_KEY, "restoria-deploy-dr-dokimi"), token(SITE_KEY, "renamed by hand")];
  const { env } = setup(t, tokens, SITE_KEY);
  const plan = await planWorkflow(CP_KEY_CLEANUP_IMPL, env);
  assert.equal(plan.steps[0]?.detail, "1. old laptop key · 2. wrangler test · Δεν εμφανίζονται 4 κλειδιά build των ιστότοπων.");
});

test("a key a site starts to use after the list is not deleted", async (t) => {
  const { env, calls, live } = setup(t, [...TOKENS], SITE_KEY);
  const { outcome } = await start(env);
  updateSiteDeploy(SLUG, { cloudflare: { deployTokenId: "11111111111111111111111111111111" } });
  await assert.rejects(submitHumanStep(CP_KEY_CLEANUP_IMPL, env, outcome.runId, "choose", "1"), /χρησιμοποιεί πια ιστότοπος/);
  assert.equal(calls.filter((call) => call.method === "DELETE").length, 0);
  assert.ok(live.has("11111111111111111111111111111111"));
});

test("«0» chooses nothing: nothing is deleted and the run finishes", async (t) => {
  const { env, calls } = setup(t);
  const { outcome } = await start(env);
  const done = await submitHumanStep(CP_KEY_CLEANUP_IMPL, env, outcome.runId, "choose", "0");
  assert.equal(done.state, "done");
  assert.equal(calls.filter((call) => call.method === "DELETE").length, 0);
});

test("with no other key the run skips the choice and deletes nothing", async (t) => {
  const { env, calls } = setup(t, [TOKENS[0], TOKENS[2]]);
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "skipped", "skipped", "skipped"]);
  assert.equal(outcome.state, "done");
  assert.equal(calls.filter((call) => call.method === "DELETE").length, 0);
});
