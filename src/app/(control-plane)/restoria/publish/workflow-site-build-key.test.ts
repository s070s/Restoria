/**
 * «Κλειδί build του γιατρού» (RS-AUTO-06-b) through the runner, with a fake Cloudflare and a temp keys file: the plan only
 * reads, a stored key that works ends the workflow with no write, a refused key keeps the step open and stores nothing, a
 * good key is stored, registered and connected to the trigger, and no key reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { BUILD_KEY_NAME, buildHandTickedPermissions, buildTemplateKeys } from "../lib/build-key-template";
import { migrateControlPlaneDb } from "../lib/db";
import { cardLink } from "../lib/deep-links";
import { readSiteDeploy } from "../lib/sites";
import { SITE_BUILD_KEY } from "../lib/workflow-site-build-key";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { TRIGGER_SETTINGS } from "./builds";
import { ACCOUNT, deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, TAG, TRIGGER, WORKER, type FakeRoute, type RecordedCall } from "./operations-fixture";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { SITE_BUILD_KEY_IMPL } from "./workflow-site-build-key-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const GOOD = "doctor-build-key-AbCdEf0123456789xyz";
const GOOD_ID = "aaaaaaaa11111111aaaaaaaa11111111";
const BAD = "refused-doctor-build-key-0123456789ab";
const STALE = "stale-stored-build-key-0123456789abc";
const OLD_UUID = "bbbbbbbb-0000-4000-8000-000000000001";
const NEW_UUID = "bbbbbbbb-0000-4000-8000-000000000002";
const REFUSED = JSON.stringify({ success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null });
const NOW = new Date("2026-12-09T10:00:00.000Z");

/** The account's registered build keys and its trigger, which the fake Cloudflare changes like the real one. */
function world() {
  const buildTokens: Record<string, unknown>[] = [];
  const trigger: Record<string, unknown> = { ...TRIGGER_SETTINGS, trigger_uuid: TRIGGER, build_token_uuid: OLD_UUID };
  const patches: Record<string, unknown>[] = [];
  const routes: FakeRoute[] = [
    [
      "GET",
      /^\/user\/tokens\/verify$/,
      (call: RecordedCall) => (call.authorization === `Bearer ${GOOD}` ? { id: GOOD_ID, status: "active" } : new Response(REFUSED, { status: 401 })),
    ],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}$`), () => ({ id: ACCOUNT })],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/workers/scripts$`), () => [{ id: WORKER, tag: TAG }]],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/builds/tokens$`), () => buildTokens],
    [
      "POST",
      new RegExp(`^/accounts/${ACCOUNT}/builds/tokens$`),
      (call: RecordedCall) => {
        const body = call.body as Record<string, string>;
        buildTokens.push({ build_token_uuid: NEW_UUID, build_token_name: body.build_token_name, cloudflare_token_id: body.cloudflare_token_id });
        return { build_token_uuid: NEW_UUID };
      },
    ],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/builds/workers/${TAG}/triggers$`), () => [trigger]],
    [
      "PATCH",
      new RegExp(`^/accounts/${ACCOUNT}/builds/triggers/${TRIGGER}$`),
      (call: RecordedCall) => {
        patches.push(call.body as Record<string, unknown>);
        Object.assign(trigger, call.body);
        return trigger;
      },
    ],
  ];
  return { routes, buildTokens, patches };
}

function setup(t: TestContext, provisioned = true) {
  const workspace = operationsWorkspace(t);
  if (provisioned) provisionedSite(workspace);
  const state = world();
  const fake = fakeFetch(state.routes);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const env: WorkflowEnv = { db, deps: { ...deps(fake.fetch, fakeGit().run), now: () => NOW }, accountKey: `site:${SLUG}` };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, calls: fake.calls, auditText, ...state };
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(SITE_BUILD_KEY_IMPL, env);
  return { plan, outcome: await runWorkflow(SITE_BUILD_KEY_IMPL, env, { planHash: plan.planHash }) };
}

const writes = (calls: readonly RecordedCall[]): RecordedCall[] => calls.filter((call) => call.method !== "GET");

test("the form link fills all seven permissions, each with every short key it may go by; nothing is ticked by hand", () => {
  assert.equal(
    buildTemplateKeys(),
    '[{"key":"account_settings","type":"read"},{"key":"workers_scripts","type":"edit"},{"key":"workers_kv_storage","type":"edit"},{"key":"workers_r2","type":"edit"},{"key":"workers_routes","type":"edit"},{"key":"user_details","type":"read"},{"key":"user_detail","type":"read"},{"key":"memberships","type":"read"},{"key":"membership","type":"read"},{"key":"user_memberships","type":"read"}]',
  );
  assert.deepEqual(buildHandTickedPermissions(), []);
  const card = SITE_BUILD_KEY.steps.find((step) => step.id === "make-key")?.human;
  assert.ok(card);
  assert.equal(card.needsDoctor, true);
  assert.match(cardLink(card) ?? "", new RegExp(`^https://dash\\.cloudflare\\.com/profile/api-tokens\\?permissionGroupKeys=%5B.+&accountId=\\*&zoneId=all&name=${BUILD_KEY_NAME}$`));
});

test("the plan only reads: no key stored yet means ask for one", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(SITE_BUILD_KEY_IMPL, env);
  assert.ok(calls.every((call) => call.method === "GET"));
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "will_create"]);
  assert.equal(plan.steps[0].detail, "Δεν υπάρχει αποθηκευμένο κλειδί.");
  assert.equal(plan.steps[1].detail, undefined);
});

test("a refused key waits and stores nothing; a good key is stored, registered and connected to the trigger", async (t) => {
  const { db, env, calls, buildTokens, patches, auditText } = setup(t);
  const { outcome } = await start(env);
  assert.equal(outcome.state, "waiting_for_you");
  assert.deepEqual(outcome.steps.map((step) => step.state), ["done", "waiting_for_you", "pending"]);

  const refused = await submitHumanStep(SITE_BUILD_KEY_IMPL, env, outcome.runId, "make-key", BAD);
  assert.equal(refused.state, "waiting_for_you");
  assert.equal(await readSiteKey(SLUG, "build"), null);
  assert.equal(writes(calls).length, 0);

  const done = await submitHumanStep(SITE_BUILD_KEY_IMPL, env, outcome.runId, "make-key", GOOD);
  assert.equal(done.state, "done");
  assert.equal(await readSiteKey(SLUG, "build"), GOOD);
  assert.deepEqual(buildTokens, [{ build_token_uuid: NEW_UUID, build_token_name: `restoria-build-${SLUG}`, cloudflare_token_id: GOOD_ID }]);
  assert.deepEqual(patches, [{ build_token_uuid: NEW_UUID }]);
  assert.equal(readSiteDeploy(SLUG)?.cloudflare?.deployTokenId, GOOD_ID);

  const row = JSON.stringify(latestWorkflowRun(db, "site-build-key", `site:${SLUG}`));
  for (const key of [GOOD, BAD]) {
    assert.ok(!row.includes(key), "the run's row holds no key");
    assert.ok(!auditText().includes(key), "the audit log holds no key");
  }
});

test("a stored key that Cloudflare accepts ends the workflow: every later step is skipped and nothing is written", async (t) => {
  const { env, calls, buildTokens } = setup(t);
  await writeSiteKey(SLUG, "build", GOOD, NOW);
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "skipped", "skipped"]);
  assert.equal(outcome.state, "done");
  assert.deepEqual(outcome.steps.map((step) => step.state), ["skipped", "skipped", "skipped"]);
  assert.equal(writes(calls).length, 0);
  assert.deepEqual(buildTokens, []);
});

test("a stored key that Cloudflare refuses is said so, and a new key is asked for", async (t) => {
  const { env } = setup(t);
  await writeSiteKey(SLUG, "build", STALE, NOW);
  const plan = await planWorkflow(SITE_BUILD_KEY_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "will_create"]);
  assert.match(plan.steps[0].detail ?? "", /^Το αποθηκευμένο κλειδί δεν γίνεται δεκτό: Το Cloudflare δεν δέχεται αυτό το κλειδί/);
});

test("a site that is not published yet is refused before anything is asked", async (t) => {
  const { env, calls } = setup(t, false);
  await assert.rejects(planWorkflow(SITE_BUILD_KEY_IMPL, env));
  assert.equal(calls.length, 0);
});

test("the stored key's check names no key in the plan's lines", async (t) => {
  const { env, auditText } = setup(t);
  await writeSiteKey(SLUG, "build", STALE, NOW);
  const plan = await planWorkflow(SITE_BUILD_KEY_IMPL, env);
  assert.ok(!JSON.stringify(plan).includes(STALE));
  assert.ok(!auditText().includes(STALE));
});
