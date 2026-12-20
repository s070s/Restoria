/**
 * «Αγορά τομέα» (RS-AUTO-08-e) through the runner with fakes: the plan names the domain and reads nothing; the check
 * refuses a domain the public DNS does not know (NXDOMAIN) or cannot read, and accepts a bought one, naming its
 * nameservers; no call ever goes to Cloudflare and none is a write.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute } from "./operations-fixture";
import { DOMAIN_PURCHASE_IMPL } from "./workflow-domain-purchase-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const DOMAIN = "dr-dokimi.gr";

function dnsAnswer(body: unknown): FakeRoute {
  return ["GET", /^\/dns-query$/, () => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/dns-json" } })];
}

function setup(t: TestContext, answer: FakeRoute) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const fake = fakeFetch([answer]);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  return { env, calls: fake.calls };
}

/** Plan, start (the domain step runs, the person step waits), the person presses «Έλεγχος». */
async function throughThePerson(env: WorkflowEnv) {
  const plan = await planWorkflow(DOMAIN_PURCHASE_IMPL, env);
  const started = await runWorkflow(DOMAIN_PURCHASE_IMPL, env, { planHash: plan.planHash });
  return { started, submit: () => submitHumanStep(DOMAIN_PURCHASE_IMPL, env, started.runId, "buy") };
}

const hostsOf = (calls: readonly { url: string }[]): string[] => [...new Set(calls.map((call) => new URL(call.url).host))];

test("the plan names the domain and calls nothing", async (t) => {
  const { env, calls } = setup(t, dnsAnswer({ Status: 0 }));
  const plan = await planWorkflow(DOMAIN_PURCHASE_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "will_create"]);
  assert.equal(plan.steps[0].detail, `Τομέας: ${DOMAIN}`);
  assert.deepEqual(calls, []);
});

test("an unregistered domain (NXDOMAIN) is refused with the sentence", async (t) => {
  const { env, calls } = setup(t, dnsAnswer({ Status: 3 }));
  const { started, submit } = await throughThePerson(env);
  assert.deepEqual(started.steps.map((step) => step.state), ["done", "waiting_for_you", "pending"]);
  await assert.rejects(submit, /Ο τομέας δεν φαίνεται ακόμη αγορασμένος/);
  assert.equal(calls.length, 1);
});

test("a DNS that cannot be read is refused with its own sentence", async (t) => {
  const { env } = setup(t, ["GET", /^\/dns-query$/, () => new Response("down", { status: 500 })]);
  const { submit } = await throughThePerson(env);
  await assert.rejects(submit, /Δεν διαβάστηκε το DNS/);
});

test("a bought domain passes and names its nameservers; only the public DNS is asked, never a write", async (t) => {
  const { env, calls } = setup(t, dnsAnswer({ Status: 0, Answer: [{ type: 2, data: "ns1.registrar.gr." }, { type: 2, data: "NS2.registrar.gr." }] }));
  const { submit } = await throughThePerson(env);
  const outcome = await submit();
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[2].detail, `Ο τομέας ${DOMAIN} υπάρχει· nameservers: ns1.registrar.gr, ns2.registrar.gr`);
  assert.deepEqual(hostsOf(calls), ["cloudflare-dns.com"]);
  assert.deepEqual(calls.filter((call) => call.method !== "GET"), []);
});
