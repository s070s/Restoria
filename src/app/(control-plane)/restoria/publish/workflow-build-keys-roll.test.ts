/**
 * «Ανανέωση κλειδιών build» (RS-AUTO-04-b) through the runner with two sites, a fake Cloudflare and a temp keys file: the
 * plan only reads, each pasted key is stored for the NEXT site that has none (a key for the wrong site or the current key
 * is refused), the sites are switched in order, a failure names the site and a retry skips the ones already switched, a
 * switched site is not written again, nothing is ever deleted by the editor, and no key reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { createSite, readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { TRIGGER_SETTINGS } from "./builds";
import { ACCOUNT, deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, TAG, TOKEN, TRIGGER, URL_OF_SITE, WORKER, type FakeRoute, type RecordedCall } from "./operations-fixture";
import { readSiteKey, writeSiteKey } from "./site-keys";
import { BUILD_KEYS_ROLL_IMPL, listBuildSites } from "./workflow-build-keys-roll-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv, type WorkflowStepContext } from "./workflow-runner";

const SLUG_TWO = "dr-allos";
const ACCOUNT_TWO = "0123456789abcdef0123456789abcde0";
const TAG_TWO = "fedcba9876543210fedcba9876543210";
const TRIGGER_TWO = "5f1c2d3e-0000-4000-8000-00000000abce";
const NOW = new Date("2026-12-09T10:00:00.000Z");
const REFUSED = JSON.stringify({ success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null });

/** Per site: its account, Worker, tag, trigger, the current key (id) and the new key (id, value). */
interface SiteFacts {
  readonly slug: string;
  readonly account: string;
  readonly worker: string;
  readonly tag: string;
  readonly trigger: string;
  readonly oldKey: string;
  readonly oldId: string;
  readonly newKey: string;
  readonly newId: string;
  readonly newUuid: string;
}

const FACTS: readonly SiteFacts[] = [
  { slug: SLUG, account: ACCOUNT, worker: WORKER, tag: TAG, trigger: TRIGGER, oldKey: "old-build-key-one-0123456789abcdefghijk", oldId: "01d00000000000000000000000000001", newKey: "new-build-key-one-AbCdEf0123456789xyzQ", newId: "0e100000000000000000000000000001", newUuid: "cccccccc-0000-4000-8000-000000000001" },
  { slug: SLUG_TWO, account: ACCOUNT_TWO, worker: SLUG_TWO, tag: TAG_TWO, trigger: TRIGGER_TWO, oldKey: "old-build-key-two-0123456789abcdefghijk", oldId: "01d00000000000000000000000000002", newKey: "new-build-key-two-AbCdEf0123456789xyzQ", newId: "0e100000000000000000000000000002", newUuid: "cccccccc-0000-4000-8000-000000000002" },
];
const factsOf = (slug: string): SiteFacts => FACTS.find((facts) => facts.slug === slug) ?? FACTS[0];
const ALL_KEYS = FACTS.flatMap((facts) => [facts.oldKey, facts.newKey]);

function addSecondSite(): void {
  createSite({ slug: SLUG_TWO, displayName: "Δρ Άλλος", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(SLUG_TWO, {
    mode: "operator",
    github: { repo: "RestoriaTest03Oct/dr-allos", lastPublishedSha: "1111111111111111111111111111111111111111", lastPublishedContentBlob: "3333333333333333333333333333333333333333", publishedRevision: 0 },
    cloudflare: { accountId: ACCOUNT_TWO, workerName: SLUG_TWO, buildTriggerId: TRIGGER_TWO },
    url: URL_OF_SITE.replace("dr-dokimi", SLUG_TWO),
  });
}

/** The fake Cloudflare of both accounts: a key reaches only its own account; the editor's own key reaches both. */
function world(fail: { slug: string | null }) {
  const keyFacts = new Map<string, { id: string; account: string }>(FACTS.flatMap((facts) => [[facts.oldKey, { id: facts.oldId, account: facts.account }], [facts.newKey, { id: facts.newId, account: facts.account }]] as const));
  const bearer = (call: RecordedCall): string => (call.authorization ?? "").replace("Bearer ", "");
  const reaches = (call: RecordedCall, account: string): boolean => bearer(call) === TOKEN || keyFacts.get(bearer(call))?.account === account;
  const forbidden = new Response(REFUSED, { status: 403 });
  const buildTokens = new Map<string, Record<string, unknown>[]>(FACTS.map((facts) => [facts.account, []]));
  const triggers = new Map<string, Record<string, unknown>>(
    FACTS.map((facts) => [facts.trigger, { ...TRIGGER_SETTINGS, trigger_uuid: facts.trigger, build_token_uuid: `old-${facts.slug}` }]),
  );
  const factsOfAccount = (account: string): SiteFacts => FACTS.find((facts) => facts.account === account) ?? FACTS[0];
  const routes: FakeRoute[] = [
    ["GET", /^\/user\/tokens\/verify$/, (call: RecordedCall) => (keyFacts.has(bearer(call)) ? { id: keyFacts.get(bearer(call))?.id, status: "active" } : new Response(REFUSED, { status: 401 }))],
    ["GET", /^\/accounts\/([0-9a-f]{32})$/, (call: RecordedCall) => (reaches(call, call.path.split("/")[2]) ? { id: call.path.split("/")[2] } : forbidden)],
    ["GET", /^\/accounts\/[0-9a-f]{32}\/workers\/scripts$/, (call: RecordedCall) => {
      const facts = factsOfAccount(call.path.split("/")[2]);
      return reaches(call, facts.account) ? [{ id: facts.worker, tag: facts.tag }] : forbidden;
    }],
    ["GET", /^\/accounts\/[0-9a-f]{32}\/builds\/tokens$/, (call: RecordedCall) => buildTokens.get(call.path.split("/")[2]) ?? []],
    ["POST", /^\/accounts\/[0-9a-f]{32}\/builds\/tokens$/, (call: RecordedCall) => {
      const facts = factsOfAccount(call.path.split("/")[2]);
      if (fail.slug === facts.slug) return new Response(REFUSED, { status: 403 });
      const body = call.body as Record<string, string>;
      buildTokens.get(facts.account)?.push({ build_token_uuid: facts.newUuid, build_token_name: body.build_token_name, cloudflare_token_id: body.cloudflare_token_id });
      return { build_token_uuid: facts.newUuid };
    }],
    ["GET", /^\/accounts\/[0-9a-f]{32}\/builds\/workers\/[0-9a-f]{32}\/triggers$/, (call: RecordedCall) => {
      const facts = FACTS.find((entry) => entry.tag === call.path.split("/")[5]) ?? FACTS[0];
      return [triggers.get(facts.trigger)];
    }],
    ["PATCH", /^\/accounts\/[0-9a-f]{32}\/builds\/triggers\/[0-9a-f-]{36}$/, (call: RecordedCall) => {
      const trigger = triggers.get(call.path.split("/")[5]);
      Object.assign(trigger ?? {}, call.body);
      return trigger;
    }],
  ];
  return { routes, buildTokens, triggers };
}

function setup(t: TestContext, options: { sites?: boolean } = {}) {
  const workspace = operationsWorkspace(t);
  if (options.sites !== false) {
    provisionedSite(workspace);
    addSecondSite();
    for (const facts of FACTS) updateSiteDeploy(facts.slug, { cloudflare: { accountId: facts.account, deployTokenId: facts.oldId } });
  }
  const fail: { slug: string | null } = { slug: null };
  const state = world(fail);
  const fake = fakeFetch(state.routes);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const env: WorkflowEnv = { db, deps: { ...deps(fake.fetch, fakeGit().run), now: () => NOW }, accountKey: "business" };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, calls: fake.calls, auditText, fail, ...state };
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(BUILD_KEYS_ROLL_IMPL, env);
  return { plan, outcome: await runWorkflow(BUILD_KEYS_ROLL_IMPL, env, { planHash: plan.planHash }) };
}

const writes = (calls: readonly RecordedCall[]): RecordedCall[] => calls.filter((call) => call.method !== "GET");
const stepState = (steps: readonly { id: string; state: string }[], id: string): string | undefined => steps.find((step) => step.id === id)?.state;

test("the plan only reads: both sites need a new key, then a switch, then the Doctors' own deletes", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(BUILD_KEYS_ROLL_IMPL, env);
  assert.ok(calls.every((call) => call.method === "GET"));
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "will_create", "needs_you"]);
  const order = listBuildSites();
  assert.deepEqual([...order].sort(), [SLUG_TWO, SLUG].sort());
  assert.equal(plan.steps[0].detail, order.join(", "));
  assert.equal(plan.steps[1].detail, `Επόμενος ιστότοπος: ${order[0]}. Μετά: ${order[1]}.`);
});

test("new keys go to the next site in order, a wrong or current key waits, then every site is switched and no delete is made", async (t) => {
  const { db, env, calls, buildTokens, triggers, auditText } = setup(t);
  const [first, second] = listBuildSites().map(factsOf);
  const { outcome } = await start(env);
  assert.equal(outcome.state, "waiting_for_you");
  assert.deepEqual([stepState(outcome.steps, "list"), stepState(outcome.steps, "new-keys")], ["done", "waiting_for_you"]);

  // The other site's key does not reach the first site's account; the first site's current key is not new.
  const wrongSite = await submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "new-keys", second.newKey);
  assert.equal(wrongSite.state, "waiting_for_you");
  assert.match(wrongSite.steps.find((step) => step.id === "new-keys")?.detail ?? "", new RegExp(`^Ιστότοπος ${first.slug}: `));
  const current = await submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "new-keys", first.oldKey);
  assert.equal(current.steps.find((step) => step.id === "new-keys")?.detail, `Αυτό είναι το τωρινό κλειδί του ${first.slug}· φτιάξτε νέο.`);
  assert.equal(await readSiteKey(first.slug, "build"), null);
  assert.equal(writes(calls).length, 0);

  const one = await submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "new-keys", first.newKey);
  assert.equal(one.state, "waiting_for_you");
  assert.equal(one.steps.find((step) => step.id === "new-keys")?.detail, `Αποθηκεύτηκε για ${first.slug}· επικολλήστε το κλειδί για τον ${second.slug}.`);
  assert.equal(await readSiteKey(first.slug, "build"), first.newKey);
  assert.equal(readSiteDeploy(first.slug)?.cloudflare?.deployTokenId, first.oldId, "nothing is switched before every site has its key");

  const two = await submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "new-keys", second.newKey);
  assert.deepEqual([stepState(two.steps, "new-keys"), stepState(two.steps, "switch"), stepState(two.steps, "delete-old")], ["done", "done", "waiting_for_you"]);
  for (const facts of [first, second]) {
    assert.equal(readSiteDeploy(facts.slug)?.cloudflare?.deployTokenId, facts.newId);
    assert.equal(triggers.get(facts.trigger)?.build_token_uuid, facts.newUuid);
    assert.deepEqual(buildTokens.get(facts.account), [{ build_token_uuid: facts.newUuid, build_token_name: `restoria-build-${facts.slug}`, cloudflare_token_id: facts.newId }]);
  }
  assert.deepEqual(writes(calls).map((call) => call.method), ["POST", "PATCH", "POST", "PATCH"], "one registration and one trigger change per site, in the list's order");

  const finished = await submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "delete-old");
  assert.equal(finished.state, "done");
  assert.equal(calls.some((call) => call.method === "DELETE"), false, "the editor deletes no key");

  const row = JSON.stringify(latestWorkflowRun(db, "build-keys-roll", "business"));
  for (const key of ALL_KEYS) {
    assert.ok(!row.includes(key), "the run's row holds no key");
    assert.ok(!auditText().includes(key), "the audit log holds no key");
  }
});

test("a failure names the site, keeps the ones already switched, and a retry continues from the first one not switched", async (t) => {
  const { env, calls, buildTokens, fail } = setup(t);
  const [first, second] = listBuildSites().map(factsOf);
  fail.slug = second.slug;
  const { outcome } = await start(env);
  await submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "new-keys", first.newKey);
  await assert.rejects(submitHumanStep(BUILD_KEYS_ROLL_IMPL, env, outcome.runId, "new-keys", second.newKey), new RegExp(`Ο ιστότοπος ${second.slug} δεν άλλαξε κλειδί build`));
  assert.equal(readSiteDeploy(first.slug)?.cloudflare?.deployTokenId, first.newId);
  assert.equal(readSiteDeploy(second.slug)?.cloudflare?.deployTokenId, second.oldId);
  assert.deepEqual(writes(calls).map((call) => call.method), ["POST", "PATCH", "POST"], "first site: registration and trigger; second site: the refused registration");

  // Cloudflare answers again: the retry passes over the first site (no write for it) and switches the second.
  fail.slug = null;
  const retried = await runWorkflow(BUILD_KEYS_ROLL_IMPL, env, { fromStepId: "switch" });
  assert.deepEqual([stepState(retried.steps, "switch"), stepState(retried.steps, "delete-old")], ["done", "waiting_for_you"]);
  assert.deepEqual(writes(calls).map((call) => call.method), ["POST", "PATCH", "POST", "POST", "PATCH"]);
  assert.equal(buildTokens.get(first.account)?.length, 1, "the first site is not registered twice");
  assert.equal(readSiteDeploy(second.slug)?.cloudflare?.deployTokenId, second.newId);
});

test("a site that already holds its stored key as its build key is not written again", async (t) => {
  const { env, calls } = setup(t);
  const sites = listBuildSites().map(factsOf);
  for (const facts of sites) await writeSiteKey(facts.slug, "build", facts.newKey, NOW);
  const plan = await planWorkflow(BUILD_KEYS_ROLL_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "exists", "will_create", "needs_you"]);
  const { outcome } = await start(env);
  assert.deepEqual([stepState(outcome.steps, "new-keys"), stepState(outcome.steps, "switch")], ["skipped", "done"]);
  const writesAfterSwitch = writes(calls).length;
  assert.equal(writesAfterSwitch, 4);

  const ctx: WorkflowStepContext = { deps: env.deps, accountKey: "business", inputs: {}, readOnly: false, audit: () => {} };
  const again = await BUILD_KEYS_ROLL_IMPL.handlers.switch.run?.(ctx);
  assert.equal(again?.outputs?.switched, JSON.stringify(sites.map((facts) => facts.slug)));
  assert.equal(writes(calls).length, writesAfterSwitch, "a second pass makes no write call");
});

test("with no site that builds on Workers Builds nothing is asked and nothing is called", async (t) => {
  const { env, calls } = setup(t, { sites: false });
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "skipped", "skipped", "skipped"]);
  assert.equal(outcome.state, "done");
  assert.equal(calls.length, 0);
});
