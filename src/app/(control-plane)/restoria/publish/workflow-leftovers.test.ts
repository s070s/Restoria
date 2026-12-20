/**
 * «Υπολείμματα δοκιμαστικού λογαριασμού» (RS-AUTO-13-b) through the runner, with a fake Cloudflare: only items no site of the
 * editor uses are offered (a site's build key, before or after a roll, and the key behind a site's Builds token never), the
 * plan only reads, nothing is deleted without the typed word, the editor deletes every chosen item (a Worker with its
 * trigger, then the Builds token, then the keys), an item a site starts to use is not deleted, and the last step proves
 * everything chosen is gone. The editor's key is nowhere in the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { updateSiteDeploy } from "../lib/sites";
import { ACCOUNT_LEFTOVERS } from "../lib/workflow-leftovers";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { ACCOUNT, provisionedSite, SLUG, TAG, TOKEN, WORKER, type FakeRoute, type RecordedCall } from "./operations-fixture";
import { createClient } from "../lib/clients";
import { ACCOUNT_LEFTOVERS_IMPL } from "./workflow-leftovers-impl";
import { clientStartInputs } from "./workflow-clients";
import { planWorkflow, runWorkflow, submitHumanStep } from "./workflow-runner";
import { workflowSetup, writesOf } from "./workflow-test-kit";

const OWN = "00000000000000000000000000000000";
const SITE_KEY = "11111111111111111111111111111111";
const OLD_KEY = "22222222222222222222222222222222";
const OTHER_KEY = "33333333333333333333333333333333";
const OLD_BUILD_KEY = "44444444444444444444444444444444";
const SITE_BUILD_KEY = "55555555555555555555555555555555";
const ROLLED_BUILD_KEY = "66666666666666666666666666666666";
const UUID_SITE = "bbbbbbbb-0000-4000-8000-000000000001";
const UUID_TRIGGER = "bbbbbbbb-0000-4000-8000-000000000002";
const UUID_OLD = "bbbbbbbb-0000-4000-8000-000000000003";
const TRIGGER_UUID = "cccccccc-0000-4000-8000-000000000001";
const OLD_TRIGGER_UUID = "cccccccc-0000-4000-8000-000000000002";
const OLD_TAG = "fedcba9876543210fedcba9876543210";
const ACCOUNT_KEY = "client:7";
const NOT_FOUND = JSON.stringify({ success: false, errors: [{ code: 1003, message: "not found" }], messages: [], result: null });

interface World {
  keys: Map<string, string>;
  workers: string[];
  buildTokens: Record<string, string>[];
}

const buildToken = (uuid: string, name: string, keyId: string): Record<string, string> => ({ build_token_uuid: uuid, build_token_name: name, cloudflare_token_id: keyId });

function newWorld(): World {
  return {
    keys: new Map([
      [OWN, "Restoria editor"],
      [SITE_KEY, `restoria-deploy-${SLUG}`],
      [OLD_KEY, "restoria-deploy-dr-palio"],
      // A build key of no site's name, but the key behind the site's trigger's Builds token: never offered.
      [OTHER_KEY, "restoria-build-dr-allos"],
      [OLD_BUILD_KEY, "restoria-build-dr-palio"],
      [SITE_BUILD_KEY, `restoria-build-${SLUG}`],
      [ROLLED_BUILD_KEY, `restoria-build-${SLUG}-mxhj39nh`],
    ]),
    workers: [WORKER, "palios-worker"],
    buildTokens: [buildToken(UUID_SITE, "site key token", SITE_KEY), buildToken(UUID_TRIGGER, "trigger token", OTHER_KEY), buildToken(UUID_OLD, "palio token", OLD_KEY)],
  };
}

function routes(world: World): FakeRoute[] {
  const last = (call: RecordedCall): string => call.path.split("/").at(-1) ?? "";
  const keyBody = (id: string) => ({ id, name: world.keys.get(id), status: "active", policies: [] });
  return [
    ["GET", /^\/accounts$/, () => [{ id: ACCOUNT, name: "Δοκιμαστικός" }]],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/workers/scripts$`), () => world.workers.map((name) => ({ id: name, tag: name === WORKER ? TAG : OLD_TAG }))],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/builds/tokens$`), () => world.buildTokens],
    [
      "GET",
      new RegExp(`^/accounts/${ACCOUNT}/builds/workers/${TAG}/triggers$`),
      () => [{ trigger_uuid: TRIGGER_UUID, trigger_name: "Restoria", build_token_uuid: UUID_TRIGGER, repo_connection_uuid: "dddddddd-0000-4000-8000-000000000001" }],
    ],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/builds/workers/${OLD_TAG}/triggers$`), () => [{ trigger_uuid: OLD_TRIGGER_UUID, trigger_name: "Palio" }]],
    ["DELETE", new RegExp(`^/accounts/${ACCOUNT}/builds/triggers/${OLD_TRIGGER_UUID}$`), () => null],
    [
      "DELETE",
      /^\/accounts\/[0-9a-f]{32}\/workers\/scripts\/[a-z-]+$/,
      (call) => {
        world.workers = world.workers.filter((name) => name !== last(call));
        return null;
      },
    ],
    [
      "DELETE",
      /^\/accounts\/[0-9a-f]{32}\/builds\/tokens\/[0-9a-f-]{36}$/,
      (call) => {
        world.buildTokens = world.buildTokens.filter((token) => token.build_token_uuid !== last(call));
        return null;
      },
    ],
    ["GET", /^\/user\/tokens\/verify$/, () => ({ id: OWN, status: "active" })],
    ["GET", /^\/user\/tokens$/, () => [...world.keys.keys()].map(keyBody)],
    ["GET", /^\/user\/tokens\/[0-9a-f]{32}$/, (call) => (world.keys.has(last(call)) ? keyBody(last(call)) : new Response(NOT_FOUND, { status: 404 }))],
    [
      "DELETE",
      /^\/user\/tokens\/[0-9a-f]{32}$/,
      (call) => {
        world.keys.delete(last(call));
        return { id: last(call) };
      },
    ],
  ];
}

function setup(t: TestContext, inputs?: Record<string, string>) {
  const world = newWorld();
  const kit = workflowSetup(t, routes(world), { accountKey: ACCOUNT_KEY, ...(inputs ? { inputs } : {}) });
  provisionedSite({ base: "", sites: "", repos: process.env.RESTORIA_REPOS_DIR ?? "", audit: "" }, { cloudflare: { deployTokenId: SITE_KEY } });
  return { ...kit, world };
}

const deletes = (calls: readonly RecordedCall[]): string[] => writesOf(calls).map((call) => `${call.method} ${call.path}`);
const runIdOf = (db: Parameters<typeof latestWorkflowRun>[0]): number => latestWorkflowRun(db, ACCOUNT_LEFTOVERS.id, ACCOUNT_KEY)?.id ?? 0;
const confirmed = (planHash: string) => ({ planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });

test("the plan only reads and lists only what no site uses: not the site's key or Worker, nor a Builds token a site or its trigger uses", async (t) => {
  const { env, calls } = setup(t, { account: ACCOUNT });
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  assert.equal(plan.steps[1].detail, "1. κλειδί API restoria-deploy-dr-palio · 2. κλειδί API restoria-build-dr-palio · 3. Worker palios-worker · 4. κλειδί build palio token");
  assert.ok(calls.length > 0);
  assert.deepEqual(writesOf(calls), []);
  assert.deepEqual(plan.steps.map((step) => step.destructive === true), [false, false, false, false, true, false]);
});

test("two Builds tokens with the same name are told apart by the end of their id", async (t) => {
  const { env, world } = setup(t, { account: ACCOUNT });
  world.buildTokens.push(buildToken("aaaaaaaa-0000-0000-0000-00000000b0b0", "palio token", OLD_KEY));
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  assert.match(plan.steps[1].detail ?? "", / · 4\. κλειδί build palio token \(…[0-9a-f]{6}\) · 5\. κλειδί build palio token \(…00b0b0\)$/);
});

test("without the account the plan says the list waits for it and calls nothing", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  assert.match(plan.steps[1].detail ?? "", /αφού γράψετε τον λογαριασμό/);
  assert.deepEqual(calls, []);
});

test("nothing is deleted without the typed word", async (t) => {
  const { env, calls, db } = setup(t);
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  await assert.rejects(runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, { planHash: plan.planHash }), /ΔΙΑΓΡΑΦΗ/);
  assert.deepEqual(writesOf(calls), []);
  assert.equal(latestWorkflowRun(db, ACCOUNT_LEFTOVERS.id, ACCOUNT_KEY), null);
});

test("an account the key does not reach keeps the first step open", async (t) => {
  const { env, db } = setup(t);
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, confirmed(plan.planHash));
  const refused = await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runIdOf(db), "account", "9".repeat(32));
  assert.equal(refused.steps[0].state, "waiting_for_you");
  assert.match(refused.steps[0].detail ?? "", /δεν φτάνει στον λογαριασμό/);
});

test("the whole run: the editor deletes the Worker with its trigger, the Builds token and the keys, and the last read proves all gone", async (t) => {
  const { env, db, calls, world, auditText } = setup(t);
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  const started = await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, confirmed(plan.planHash));
  assert.equal(started.steps[0].state, "waiting_for_you");
  const runId = runIdOf(db);

  const listed = await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "account", ACCOUNT);
  assert.deepEqual(listed.steps.map((step) => step.state), ["done", "done", "waiting_for_you", "pending", "pending", "pending"]);
  assert.deepEqual(writesOf(calls), []);

  assert.deepEqual((await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "choose", "7")).steps[2].state, "waiting_for_you");
  const afterChoose = await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "choose", "1, 2, 3, 4");
  assert.deepEqual(afterChoose.steps.map((step) => step.state), ["done", "done", "done", "waiting_for_you", "pending", "pending"]);
  assert.equal(afterChoose.steps[3].detail, "Θα αφαιρεθούν: 1. κλειδί API restoria-deploy-dr-palio · 2. κλειδί API restoria-build-dr-palio · 3. Worker palios-worker · 4. κλειδί build palio token");
  assert.deepEqual(writesOf(calls), [], "the delete waits for the typed word");

  const finished = await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "confirm", DESTRUCTIVE_CONFIRM_WORD);
  assert.equal(finished.state, "done");
  assert.deepEqual(deletes(calls), [
    `DELETE /accounts/${ACCOUNT}/builds/triggers/${OLD_TRIGGER_UUID}`,
    `DELETE /accounts/${ACCOUNT}/workers/scripts/palios-worker`,
    `DELETE /accounts/${ACCOUNT}/builds/tokens/${UUID_OLD}`,
    `DELETE /user/tokens/${OLD_KEY}`,
    `DELETE /user/tokens/${OLD_BUILD_KEY}`,
  ]);
  assert.equal(finished.steps[4].detail, "Διαγράφηκαν: palios-worker, palio token, restoria-deploy-dr-palio, restoria-build-dr-palio.");
  assert.match(finished.steps[5].detail ?? "", /^Τίποτα από όσα διαλέξατε δεν υπάρχει πια\. .*KV/);
  for (const kept of [SITE_KEY, OTHER_KEY, OWN, SITE_BUILD_KEY, ROLLED_BUILD_KEY]) assert.ok(world.keys.has(kept), "no other key was touched");
  assert.deepEqual(world.workers, [WORKER]);

  const rowText = JSON.stringify(latestWorkflowRun(db, ACCOUNT_LEFTOVERS.id, ACCOUNT_KEY));
  for (const text of [rowText, auditText()]) assert.ok(!text.includes(TOKEN), "the editor's key is nowhere in the row or the audit log");
});

test("an item already gone when the delete runs is passed over; a Worker a site starts to use stops the delete", async (t) => {
  const { env, db, calls, world } = setup(t, { account: ACCOUNT });
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, confirmed(plan.planHash));
  const runId = runIdOf(db);
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "account", ACCOUNT);
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "choose", "3, 4");
  world.buildTokens = world.buildTokens.filter((token) => token.build_token_uuid !== UUID_OLD);
  updateSiteDeploy(SLUG, { cloudflare: { workerName: "palios-worker" } });
  await assert.rejects(submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "confirm", DESTRUCTIVE_CONFIRM_WORD), /«palios-worker» άλλαξε ή το χρησιμοποιεί πια ιστότοπος/);
  assert.deepEqual(writesOf(calls), []);
  assert.ok(world.workers.includes("palios-worker"));
});

test("a key a site starts to use after the list is not deleted", async (t) => {
  const { env, db, calls, world } = setup(t, { account: ACCOUNT });
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, confirmed(plan.planHash));
  const runId = runIdOf(db);
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "account", ACCOUNT);
  updateSiteDeploy(SLUG, { cloudflare: { deployTokenId: OLD_KEY } });
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "choose", "1");
  await assert.rejects(submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "confirm", DESTRUCTIVE_CONFIRM_WORD), /χρησιμοποιεί πια ιστότοπος/);
  assert.deepEqual(writesOf(calls), []);
  assert.ok(world.keys.has(OLD_KEY));
});

test("a wrong word leaves «Επιβεβαίωση διαγραφής» waiting and the delete makes no call", async (t) => {
  const { env, db, calls } = setup(t);
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, confirmed(plan.planHash));
  const runId = runIdOf(db);
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "account", ACCOUNT);
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "choose", "1");
  // The paste box's pattern refuses a wrong word; the handler's own check says so too if it were ever reached.
  for (const word of ["διαγραφη", "ΔΙΑΓΡΑΦΗ ΟΛΑ", ""]) {
    await assert.rejects(submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "confirm", word));
  }
  const waiting = latestWorkflowRun(db, ACCOUNT_LEFTOVERS.id, ACCOUNT_KEY);
  assert.deepEqual(waiting?.steps.map((step) => step.state), ["done", "done", "done", "waiting_for_you", "pending", "pending"]);
  const handler = ACCOUNT_LEFTOVERS_IMPL.handlers.confirm;
  const ctx = { deps: env.deps, accountKey: ACCOUNT_KEY, inputs: {}, readOnly: false, audit: () => undefined };
  assert.deepEqual(await handler.check?.(ctx, "x"), { ok: false, detail: "Γράψτε τη λέξη «ΔΙΑΓΡΑΦΗ»." });
  assert.deepEqual(writesOf(calls), []);
});

test("«0» chooses nothing: no delete, and the last read passes", async (t) => {
  const { env, db, calls } = setup(t);
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, confirmed(plan.planHash));
  const runId = runIdOf(db);
  await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "account", ACCOUNT);
  const afterChoose = await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "choose", "0");
  assert.equal(afterChoose.steps[3].detail, "Δεν διαλέξατε τίποτα.");
  const finished = await submitHumanStep(ACCOUNT_LEFTOVERS_IMPL, env, runId, "confirm", DESTRUCTIVE_CONFIRM_WORD);
  assert.equal(finished.state, "done");
  assert.equal(finished.steps[4].detail, "Δεν διαγράφηκε τίποτα.");
  assert.deepEqual(writesOf(calls), []);
});

test("a client whose site names its account: the account step needs no typing and the list reads that account", async (t) => {
  const world = newWorld();
  const { env } = workflowSetup(t, routes(world), { accountKey: ACCOUNT_KEY, inputs: { clientSite: SLUG, clientAccount: ACCOUNT } });
  const plan = await planWorkflow(ACCOUNT_LEFTOVERS_IMPL, env);
  assert.equal(plan.steps[0].state, "exists");
  assert.equal(plan.steps[0].detail, `Ο λογαριασμός του ιστότοπου «${SLUG}»: ${ACCOUNT}.`);
  const outcome = await runWorkflow(ACCOUNT_LEFTOVERS_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.deepEqual(outcome.steps.slice(0, 3).map((step) => step.state), ["skipped", "done", "waiting_for_you"]);
});

test("clientStartInputs: a client's site and its Cloudflare account; nothing for another key, an unknown client or no site", (t) => {
  const { db } = workflowSetup(t, [], { site: true });
  const fields = { name: "Δρ. Δοκιμή", email: "", status: "client" as const, specialtyId: "Urologic", city: "Αθήνα", phone: "", notes: "" };
  const withSite = createClient({ ...fields, siteSlug: SLUG }, db).client.id;
  const withoutSite = createClient({ ...fields, name: "Δρ. Χωρίς", siteSlug: "" }, db).client.id;
  assert.deepEqual(clientStartInputs(db, `client:${withSite}`), { clientSite: SLUG, clientAccount: ACCOUNT });
  assert.deepEqual(clientStartInputs(db, `client:${withoutSite}`), {});
  assert.deepEqual(clientStartInputs(db, "client:999"), {});
  assert.deepEqual(clientStartInputs(db, "business"), {});
  assert.deepEqual(clientStartInputs(db, `site:${SLUG}`), {});
});
