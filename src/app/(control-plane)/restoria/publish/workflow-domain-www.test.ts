/**
 * «Παλιά εγγραφή www» (RS-AUTO-08-b) through the runner with a fake Cloudflare: the plan lists the old record and
 * deletes nothing; without the typed word nothing runs; with it the record is deleted; a record that changed since the
 * plan is left alone; `www` already the site's means nothing to delete.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { ACCOUNT, deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, WORKER, type FakeRoute } from "./operations-fixture";
import { DOMAIN_WWW_IMPL } from "./workflow-domain-www-impl";
import { planWorkflow, runWorkflow, type WorkflowEnv } from "./workflow-runner";

const DOMAIN = "dr-dokimi.gr";
const ZONE = "zone-0001";
const OLD = { id: "rec-www", type: "CNAME", name: `www.${DOMAIN}`, content: "old-host.example.net", meta: {} };

const ADDED = { id: "rec-added", type: "A", name: `www.${DOMAIN}`, content: "203.0.113.9", meta: {} };

function setup(t: TestContext, options: { attached?: boolean; changed?: boolean; added?: boolean } = {}) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const routes: FakeRoute[] = [
    ["GET", /^\/zones$/, () => [{ id: ZONE, name: DOMAIN, status: "active" }]],
    ["GET", /^\/accounts\/[^/]+\/workers\/domains$/, () => (options.attached ? [{ id: "d1", hostname: `www.${DOMAIN}`, service: WORKER }] : [])],
    ["GET", new RegExp(`^/zones/${ZONE}/dns_records$`), () => [OLD, ...(options.added ? [ADDED] : []), { id: "rec-mx", type: "MX", name: DOMAIN, content: "mx.example.net" }, { id: "rec-cf", type: "AAAA", name: `www.${DOMAIN}`, content: "100::", meta: { read_only: true } }]],
    ["GET", new RegExp(`^/zones/${ZONE}/dns_records/rec-added$`), () => ADDED],
    ["DELETE", new RegExp(`^/zones/${ZONE}/dns_records/rec-added$`), () => ({ id: "rec-added" })],
    ["GET", new RegExp(`^/zones/${ZONE}/dns_records/rec-www$`), () => (options.changed ? { ...OLD, content: "new-host.example.net" } : OLD)],
    ["DELETE", new RegExp(`^/zones/${ZONE}/dns_records/rec-www$`), () => ({ id: "rec-www" })],
  ];
  const fake = fakeFetch(routes);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  return { env, calls: fake.calls };
}

const writes = <T extends { method: string }>(calls: readonly T[]): T[] => calls.filter((call) => call.method !== "GET");

test("the plan names the old record (not Cloudflare's own) and writes nothing", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(DOMAIN_WWW_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create"]);
  assert.equal(plan.steps[1].detail, `Θα διαγραφούν: CNAME www.${DOMAIN} → old-host.example.net`);
  assert.equal(calls[0].url.includes(`account.id=${ACCOUNT}`), true);
  assert.deepEqual(writes(calls), []);
});

test("without the typed word nothing is deleted; with it the old record goes", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(DOMAIN_WWW_IMPL, env);
  await assert.rejects(() => runWorkflow(DOMAIN_WWW_IMPL, env, { planHash: plan.planHash }));
  assert.deepEqual(writes(calls), []);
  const outcome = await runWorkflow(DOMAIN_WWW_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.equal(outcome.state, "done");
  assert.deepEqual(writes(calls).map((call) => call.path), [`/zones/${ZONE}/dns_records/rec-www`]);
});

test("a record that changed since the plan is left alone and stops the step", async (t) => {
  const { env, calls } = setup(t, { changed: true });
  const plan = await planWorkflow(DOMAIN_WWW_IMPL, env);
  await assert.rejects(() => runWorkflow(DOMAIN_WWW_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD }), /άλλαξε στο Cloudflare/);
  assert.deepEqual(writes(calls), []);
});

/** The delete step's work with the run's values `inputs`, as the runner would call it. */
function deleteWith(env: WorkflowEnv, inputs: Record<string, string>) {
  const run = DOMAIN_WWW_IMPL.handlers.delete.run;
  assert.ok(run);
  return run({ deps: env.deps, accountKey: env.accountKey, inputs, readOnly: false, audit: () => undefined });
}

test("a record added after the find step is not deleted; only the listed one is", async (t) => {
  const { env, calls } = setup(t, { added: true });
  const planned = JSON.stringify([{ id: OLD.id, type: OLD.type, name: OLD.name, content: OLD.content }]);
  await deleteWith(env, { planned });
  assert.deepEqual(writes(calls).map((call) => call.path), [`/zones/${ZONE}/dns_records/rec-www`]);
});

test("the find step saves the listed records in the run, and the whole run deletes only those", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(DOMAIN_WWW_IMPL, env);
  const found = await DOMAIN_WWW_IMPL.handlers.find.run?.({ deps: env.deps, accountKey: env.accountKey, inputs: {}, readOnly: false, audit: () => undefined });
  assert.deepEqual(JSON.parse(found?.outputs?.planned ?? "null"), [{ id: OLD.id, type: OLD.type, name: OLD.name, content: OLD.content }]);
  assert.equal((await runWorkflow(DOMAIN_WWW_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD })).state, "done");
  assert.deepEqual(writes(calls).map((call) => call.path), [`/zones/${ZONE}/dns_records/rec-www`]);
});

test("without the find step's list nothing is deleted", async (t) => {
  const { env, calls } = setup(t);
  await assert.rejects(deleteWith(env, {}), /Δεν υπάρχει η λίστα των εγγραφών www/);
  assert.deepEqual(writes(calls), []);
});

test("www already the site's: nothing to delete", async (t) => {
  const { env, calls } = setup(t, { attached: true });
  const plan = await planWorkflow(DOMAIN_WWW_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["skipped", "skipped"]);
  assert.equal(plan.steps[1].detail, `Το www.${DOMAIN} είναι ήδη συνδεδεμένο με τον ιστότοπο.`);
  assert.deepEqual(writes(calls), []);
});
