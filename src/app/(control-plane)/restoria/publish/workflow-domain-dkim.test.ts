/**
 * «Εγγραφές DKIM» (RS-AUTO-08-a) through the runner with a fake Cloudflare: the plan reads only; a bad line keeps the paste
 * step open with its number; the confirm step shows the records; the records are added with the right bodies; records
 * already in the zone are not written again; a CNAME on a name that holds another record stops before any write.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute } from "./operations-fixture";
import { DOMAIN_DKIM_IMPL } from "./workflow-domain-dkim-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const DOMAIN = "dr-dokimi.gr";
const ZONE = "zone-0001";
const TXT_NAME = `mail._domainkey.${DOMAIN}`;
const CNAME_NAME = `s1._domainkey.${DOMAIN}`;
const PASTE = [`mail._domainkey TXT "v=DKIM1; k=rsa; " "p=ABCD"`, `s1._domainkey 300 IN CNAME s1.domainkey.example.net.`].join("\n");

type ZoneRecord = { id: string; type: string; name: string; content: string };

function setup(t: TestContext, existing: readonly ZoneRecord[] = []) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const routes: FakeRoute[] = [
    ["GET", /^\/zones$/, () => [{ id: ZONE, name: DOMAIN, status: "active" }]],
    ["GET", new RegExp(`^/zones/${ZONE}/dns_records$`), (call) => existing.filter((record) => record.name === new URL(call.url).searchParams.get("name"))],
    ["POST", new RegExp(`^/zones/${ZONE}/dns_records$`), () => ({ id: "new" })],
  ];
  const fake = fakeFetch(routes);
  const env: WorkflowEnv = { db, deps: deps(fake.fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  return { env, calls: fake.calls };
}

const writes = <T extends { method: string }>(calls: readonly T[]): T[] => calls.filter((call) => call.method !== "GET");

/** Plan, confirm, paste, confirm the list; the outcome of the last submit. */
async function runThrough(env: WorkflowEnv, pasted: string) {
  const plan = await planWorkflow(DOMAIN_DKIM_IMPL, env);
  const started = await runWorkflow(DOMAIN_DKIM_IMPL, env, { planHash: plan.planHash });
  const afterPaste = await submitHumanStep(DOMAIN_DKIM_IMPL, env, started.runId, "paste", pasted);
  return { started, afterPaste, runId: started.runId };
}

test("the plan reads the zone only and says what waits for a person", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(DOMAIN_DKIM_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["exists", "needs_you", "needs_you", "will_create"]);
  assert.equal(plan.steps[0].detail, `Ο τομέας ${DOMAIN} είναι στο Cloudflare.`);
  assert.deepEqual(writes(calls), []);
});

test("a bad line keeps the paste step open and names the line", async (t) => {
  const { env, calls } = setup(t);
  const { afterPaste } = await runThrough(env, `mail._domainkey TXT abc\nnot a record`);
  assert.equal(afterPaste.steps[1].state, "waiting_for_you");
  assert.equal(afterPaste.steps[1].detail, "Η γραμμή 2 δεν είναι εγγραφή DKIM: not a record");
  assert.deepEqual(writes(calls), []);
});

test("the confirm step lists the records; the records are then added with the exact bodies", async (t) => {
  const { env, calls } = setup(t);
  const { afterPaste, runId } = await runThrough(env, PASTE);
  assert.deepEqual(afterPaste.steps.map((step) => step.state), ["skipped", "done", "waiting_for_you", "pending"]);
  assert.equal(afterPaste.steps[2].detail, `Θα προστεθούν: TXT ${TXT_NAME} → v=DKIM1; k=rsa; p=ABCD, CNAME ${CNAME_NAME} → s1.domainkey.example.net`);
  assert.deepEqual(writes(calls), []);
  const outcome = await submitHumanStep(DOMAIN_DKIM_IMPL, env, runId, "confirm");
  assert.equal(outcome.state, "done");
  assert.deepEqual(
    writes(calls).map((call) => [call.method, call.path, call.body]),
    [
      ["POST", `/zones/${ZONE}/dns_records`, { type: "TXT", name: TXT_NAME, content: "v=DKIM1; k=rsa; p=ABCD", ttl: 1 }],
      ["POST", `/zones/${ZONE}/dns_records`, { type: "CNAME", name: CNAME_NAME, content: "s1.domainkey.example.net", ttl: 1, proxied: false }],
    ],
  );
});

test("records already in the zone are not written again (a TXT value in quotes counts as the same)", async (t) => {
  const { env, calls } = setup(t, [
    { id: "r1", type: "TXT", name: TXT_NAME, content: '"v=DKIM1; k=rsa; p=ABCD"' },
    { id: "r2", type: "CNAME", name: CNAME_NAME, content: "s1.domainkey.example.net" },
  ]);
  const { runId } = await runThrough(env, PASTE);
  const outcome = await submitHumanStep(DOMAIN_DKIM_IMPL, env, runId, "confirm");
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[3].detail, "Οι εγγραφές υπήρχαν ήδη στο Cloudflare· δεν άλλαξε τίποτα.");
  assert.deepEqual(writes(calls), []);
});

test("a CNAME on a name that holds another record stops the step before any write", async (t) => {
  const { env, calls } = setup(t, [{ id: "r3", type: "A", name: CNAME_NAME, content: "192.0.2.1" }]);
  const { runId } = await runThrough(env, PASTE);
  await assert.rejects(() => submitHumanStep(DOMAIN_DKIM_IMPL, env, runId, "confirm"), new RegExp(`Στο ${CNAME_NAME} υπάρχει ήδη άλλη εγγραφή`));
  assert.deepEqual(writes(calls), []);
});
