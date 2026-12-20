/**
 * «Nameservers του τομέα» (RS-AUTO-08-c) through the runner with a fake Cloudflare: the plan reads only; an active zone
 * skips every step; a pending zone gives the nameservers and the wait turns active on the third read; one still pending
 * after six reads fails with the sentence; nothing is ever written.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { afterEach, test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { runById } from "../lib/workflow-runs";
import { deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute } from "./operations-fixture";
import { DOMAIN_NAMESERVERS_IMPL, setNameserverSleepForTests } from "./workflow-domain-nameservers-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const DOMAIN = "dr-dokimi.gr";
const ZONE = "zone-0001";
const NAME_SERVERS = ["ada.ns.cloudflare.com", "bob.ns.cloudflare.com"];
const ZONE_READ = new RegExp(`^/zones/${ZONE}$`);

afterEach(() => setNameserverSleepForTests(null));

/** `statuses[i]` is the status the i-th `GET /zones/{id}` answers (the last one repeats); the list says `listed`. */
function setup(t: TestContext, listed: string, statuses: readonly string[] = [listed]) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  let reads = 0;
  const routes: FakeRoute[] = [
    ["GET", /^\/zones$/, () => [{ id: ZONE, name: DOMAIN, status: listed, name_servers: NAME_SERVERS }]],
    ["GET", ZONE_READ, () => ({ id: ZONE, name: DOMAIN, status: statuses[Math.min(reads++, statuses.length - 1)], name_servers: NAME_SERVERS })],
  ];
  const fake = fakeFetch(routes);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  const sleeps: number[] = [];
  setNameserverSleepForTests(async (ms) => {
    sleeps.push(ms);
  });
  return { env, calls: fake.calls, sleeps };
}

const writes = <T extends { method: string }>(calls: readonly T[]): T[] => calls.filter((call) => call.method !== "GET");
const zoneReads = <T extends { method: string; path: string }>(calls: readonly T[]): number => calls.filter((call) => call.method === "GET" && call.path === `/zones/${ZONE}`).length;

test("the plan reads only: a pending zone will be read, waited for and needs the person", async (t) => {
  const { env, calls } = setup(t, "pending");
  const plan = await planWorkflow(DOMAIN_NAMESERVERS_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "will_create"]);
  assert.deepEqual(writes(calls), []);
});

test("an active zone skips every step", async (t) => {
  const { env, calls } = setup(t, "active");
  const plan = await planWorkflow(DOMAIN_NAMESERVERS_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "skipped", "skipped"]);
  assert.equal(plan.steps[0].detail, "Ο τομέας είναι ήδη ενεργός στο Cloudflare.");
  const outcome = await runWorkflow(DOMAIN_NAMESERVERS_IMPL, env, { planHash: plan.planHash });
  assert.deepEqual(outcome.steps.map((step) => step.state), ["skipped", "skipped", "skipped"]);
  assert.equal(outcome.state, "done");
  assert.deepEqual(writes(calls), []);
  assert.equal(zoneReads(calls), 0);
});

test("a pending zone: the nameservers become inputs, the person waits, then the wait turns active on the third read", async (t) => {
  const { env, calls, sleeps } = setup(t, "pending", ["pending", "pending", "active"]);
  const plan = await planWorkflow(DOMAIN_NAMESERVERS_IMPL, env);
  const started = await runWorkflow(DOMAIN_NAMESERVERS_IMPL, env, { planHash: plan.planHash });
  assert.deepEqual(started.steps.map((step) => step.state), ["done", "waiting_for_you", "pending"]);
  assert.deepEqual(runById(env.db, started.runId)?.inputs, { ns1: NAME_SERVERS[0], ns2: NAME_SERVERS[1] });
  const outcome = await submitHumanStep(DOMAIN_NAMESERVERS_IMPL, env, started.runId, "change");
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[2].detail, "Ο τομέας είναι ενεργός· συνεχίστε με «Σύνδεση τομέα…».");
  assert.equal(zoneReads(calls), 3);
  assert.deepEqual(sleeps, [10_000, 10_000]);
  assert.deepEqual(writes(calls), []);
});

test("still pending after six reads: the step fails with the sentence after exactly six reads", async (t) => {
  const { env, calls, sleeps } = setup(t, "pending");
  const plan = await planWorkflow(DOMAIN_NAMESERVERS_IMPL, env);
  const started = await runWorkflow(DOMAIN_NAMESERVERS_IMPL, env, { planHash: plan.planHash });
  await assert.rejects(
    () => submitHumanStep(DOMAIN_NAMESERVERS_IMPL, env, started.runId, "change"),
    /Ο τομέας δεν είναι ακόμη ενεργός\. Η αλλαγή φτάνει σε λίγα λεπτά έως 48 ώρες· πατήστε «Επανάληψη βήματος» αργότερα\./,
  );
  assert.equal(zoneReads(calls), 6);
  assert.equal(sleeps.length, 5);
  assert.deepEqual(writes(calls), []);
  assert.equal(runById(env.db, started.runId)?.steps[2].state, "failed");
});
