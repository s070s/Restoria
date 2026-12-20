/**
 * «Νέο κλειδί Cloudflare» (RS-AUTO-03-a) through the runner, with a fake Cloudflare and a temp keys file: the GitHub
 * names are asked only without saved settings, a refused key keeps the step open and saves nothing, a good key is
 * saved with the names, two-step sign-in off is a warning, and the key never reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { CP_KEY_NAME, handTickedPermissions, templateKeys } from "../lib/cp-key-template";
import { migrateControlPlaneDb } from "../lib/db";
import { cardLink } from "../lib/deep-links";
import { REQUIRED_KEY_PERMISSIONS } from "../lib/key-permissions";
import { CP_KEY_NEW } from "../lib/workflow-cp-new";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { deps, fakeFetch, fakeGit, operationsWorkspace, TOKEN, type FakeRoute } from "./operations-fixture";
import { readSecrets } from "./secrets";
import { CP_KEY_NEW_IMPL } from "./workflow-cp-new-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const ID = "0123456789abcdef0123456789abcdef";
const GOOD = "new-control-plane-key-AbCdEf0123456789xyz";
const BAD = "refused-control-plane-key-0123456789abcdefg";
const API_LEVEL = { Edit: "Write", Read: "Read", Revoke: "Revoke" } as const;
const ALL_GROUPS = REQUIRED_KEY_PERMISSIONS.map((permission) => ({ id: `g-${permission.name}`, name: `${permission.name} ${API_LEVEL[permission.level]}` }));

function routes(twoStep: boolean): FakeRoute[] {
  const refusedWhenBad = (answer: unknown) => (call: { authorization: string | null }) =>
    call.authorization === `Bearer ${BAD}`
      ? new Response(JSON.stringify({ success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null }), { status: 401 })
      : answer;
  return [
    ["GET", /^\/user\/tokens\/verify$/, refusedWhenBad({ id: ID, status: "active" })],
    ["GET", new RegExp(`^/user/tokens/${ID}$`), () => ({ id: ID, name: CP_KEY_NAME, status: "active", policies: [{ id: "p1", effect: "allow", permission_groups: ALL_GROUPS, resources: { "com.cloudflare.api.account.*": "*" } }] })],
    ["GET", /^\/accounts$/, () => [{ id: "c37183c7ff194115979e93e5b6228d1b", name: "Restoria" }]],
    ["GET", /^\/user$/, () => ({ email: "owner@example.com", two_factor_authentication_enabled: twoStep })],
  ];
}

function setup(t: TestContext, configured: boolean, twoStep = true) {
  const workspace = operationsWorkspace(t, configured);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const fake = fakeFetch(routes(twoStep));
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: "business" };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, auditText };
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(CP_KEY_NEW_IMPL, env);
  return { plan, outcome: await runWorkflow(CP_KEY_NEW_IMPL, env, { planHash: plan.planHash }) };
}

test("the form link fills all twelve permissions, each with every short key it may go by; nothing is ticked by hand", () => {
  assert.equal(
    templateKeys(),
    '[{"key":"workers_scripts","type":"edit"},{"key":"account_settings","type":"edit"},{"key":"workers_ci","type":"edit"},{"key":"workers_builds","type":"edit"},{"key":"workers_builds_configuration","type":"edit"},{"key":"workers_ci_configuration","type":"edit"},{"key":"turnstile","type":"edit"},{"key":"turnstile_sites","type":"edit"},{"key":"challenge_widgets","type":"edit"},{"key":"api_tokens","type":"edit"},{"key":"user_api_tokens","type":"edit"},{"key":"api_token","type":"edit"},{"key":"user_details","type":"read"},{"key":"user_detail","type":"read"},{"key":"memberships","type":"edit"},{"key":"membership","type":"edit"},{"key":"user_memberships","type":"edit"},{"key":"zone","type":"edit"},{"key":"dns","type":"edit"},{"key":"workers_routes","type":"edit"},{"key":"single_redirect","type":"edit"},{"key":"single_redirects","type":"edit"},{"key":"dynamic_url_redirects","type":"edit"},{"key":"dynamic_redirect","type":"edit"},{"key":"redirect_rules","type":"edit"},{"key":"zone_settings","type":"edit"}]',
  );
  assert.deepEqual(handTickedPermissions(), []);
  const card = CP_KEY_NEW.steps.find((step) => step.id === "make-key")?.human;
  assert.ok(card);
  assert.match(cardLink(card) ?? "", /^https:\/\/dash\.cloudflare\.com\/profile\/api-tokens\?permissionGroupKeys=%5B.+&accountId=\*&zoneId=all&name=Restoria%20editor$/);
});

test("without saved settings: names first, a refused key waits and saves nothing, a good key is saved with the names", async (t) => {
  const { db, env, auditText } = setup(t, false, false);
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["needs_you", "needs_you", "needs_you", "will_create", "will_create"]);
  assert.equal(outcome.state, "waiting_for_you");

  await submitHumanStep(CP_KEY_NEW_IMPL, env, outcome.runId, "github-org", "Restoria-Sites");
  await submitHumanStep(CP_KEY_NEW_IMPL, env, outcome.runId, "github-login", "restoria95");
  const refused = await submitHumanStep(CP_KEY_NEW_IMPL, env, outcome.runId, "make-key", BAD);
  assert.equal(refused.state, "waiting_for_you");
  assert.equal(await readSecrets(), null);

  const done = await submitHumanStep(CP_KEY_NEW_IMPL, env, outcome.runId, "make-key", GOOD);
  assert.equal(done.state, "done");
  const saved = await readSecrets();
  assert.equal(saved?.cloudflareApiToken, GOOD);
  assert.equal(saved?.githubOrg, "Restoria-Sites");
  assert.equal(saved?.expectedGithubLogin, "restoria95");
  assert.match(done.steps.find((step) => step.id === "two-step")?.detail ?? "", /^Προσοχή: ο λογαριασμός Cloudflare δεν έχει σύνδεση δύο βημάτων\./);

  const row = JSON.stringify(latestWorkflowRun(db, "cp-key-new", "business"));
  for (const key of [GOOD, BAD]) {
    assert.ok(!row.includes(key), "the run's row holds no key");
    assert.ok(!auditText().includes(key), "the audit log holds no key");
  }
});

test("with saved settings the GitHub names are skipped and the new key replaces the old one", async (t) => {
  const { env } = setup(t, true);
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "exists", "needs_you", "will_create", "will_create"]);
  assert.deepEqual(outcome.steps.map((step) => step.state).slice(0, 3), ["skipped", "skipped", "waiting_for_you"]);
  const done = await submitHumanStep(CP_KEY_NEW_IMPL, env, outcome.runId, "make-key", GOOD);
  assert.equal(done.state, "done");
  const saved = await readSecrets();
  assert.equal(saved?.cloudflareApiToken, GOOD);
  assert.notEqual(saved?.cloudflareApiToken, TOKEN);
  assert.equal(done.steps.find((step) => step.id === "two-step")?.detail, "Η σύνδεση δύο βημάτων του λογαριασμού Cloudflare είναι ενεργή.");
});
