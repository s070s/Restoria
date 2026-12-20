/**
 * «Newsletter με Brevo» (RS-AUTO-10) through the runner, with a fake Cloudflare, a fake Brevo and a fake public DNS: the
 * plan only reads; the domain step waits until Brevo's code is in DNS; a refused key keeps its step open and saves
 * nothing; a good key reaches the Worker and the encrypted store (the reminder's start) and never the run's row or the
 * audit log; the numbers land in the site's document; the test sign-up passes only when the contact is in the list.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { readSite, saveSiteContent } from "../lib/sites";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { ACCOUNT, deps, fakeFetch, fakeGit, operationsWorkspace, provisionedSite, SLUG, type FakeRoute } from "./operations-fixture";
import { readSiteKey, siteKeyDates } from "./site-keys";
import { TURNSTILE_SECRET_NAME } from "./turnstile-widget";
import { BREVO_NEWSLETTER_IMPL } from "./workflow-brevo-newsletter-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

const DOMAIN = "iatreio-dokimi.gr";
const KEY = "xkeysib-0123456789abcdef0123456789abcdef0123456789abcdef0123456789ab-TestOnly12345678";
const BAD_KEY = "xkeysib-refused0123456789abcdef0123456789abcdef0123456789abcdef-TestOnly1234567";
const SITE_KEY = "0x4AAAAAAATestOnlySiteKey00";
const WIDGET = { sitekey: SITE_KEY, name: `${DOMAIN} forms`, domains: [DOMAIN], mode: "managed", created_on: "2026-10-01T00:00:00Z" };
const TEST_EMAIL = "owner-test@example.invalid";

interface World {
  brevoCode: boolean;
  contactLists: number[] | null;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function setup(t: TestContext) {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { domain: DOMAIN });
  const { meta, content } = readSite(SLUG);
  saveSiteContent(SLUG, { ...content, identity: { ...content.identity, domain: DOMAIN } }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const world: World = { brevoCode: false, contactLists: null };
  // The `api-key` of each Brevo call, newest last (the fixture's fake keeps only the Authorization header).
  const keys: (string | null)[] = [];
  const routes: FakeRoute[] = [
    ["GET", /^\/dns-query$/, () => json({ Status: 0, Answer: world.brevoCode ? [{ name: DOMAIN, type: 16, data: '"brevo-code:0123abcd"' }] : [] })],
    ["GET", /^\/v3\/account$/, () => (keys.at(-1) === BAD_KEY ? json({ message: "Key not found" }, 401) : json({ companyName: "Ιατρείο Δοκιμή", plan: [{ type: "free" }] }))],
    ["GET", /^\/v3\/contacts\/.+$/, () => (world.contactLists === null ? json({ message: "Contact does not exist" }, 404) : json({ email: TEST_EMAIL, listIds: world.contactLists }))],
    ["GET", /\/challenges\/widgets$/, () => [WIDGET]],
    ["GET", /\/challenges\/widgets\/[^/]+$/, () => ({ ...WIDGET, secret: "0x4AAAAAAATestOnlyWidgetSecretXYZ0123456789" })],
    ["GET", /\/workers\/scripts\/[^/]+\/secrets$/, () => [{ name: TURNSTILE_SECRET_NAME, type: "secret_text" }]],
    ["PUT", /\/workers\/scripts\/[^/]+\/secrets$/, (call) => ({ name: (call.body as { name: string }).name, type: "secret_text" })],
  ];
  const fake = fakeFetch(routes);
  const fetch: typeof fake.fetch = (url, init) => {
    if (url.startsWith("https://api.brevo.com/")) keys.push(new Headers(init.headers).get("api-key"));
    return fake.fetch(url, init);
  };
  const env: WorkflowEnv = { db, deps: deps(fetch, fakeGit().run), accountKey: `site:${SLUG}` };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, world, calls: fake.calls, keys, auditText };
}

const runId = (db: DatabaseSync): number => {
  const run = latestWorkflowRun(db, BREVO_NEWSLETTER_IMPL.definition.id, `site:${SLUG}`);
  assert.ok(run);
  return run.id;
};

test("the plan only reads: the domain is named and every Brevo page waits for a person", async (t) => {
  const { env, calls } = setup(t);
  const plan = await planWorkflow(BREVO_NEWSLETTER_IMPL, env);
  assert.equal(plan.steps[0].detail, `Τομέας: ${DOMAIN}`);
  assert.deepEqual(plan.steps.map((step) => step.state).slice(1, 7), ["needs_you", "needs_you", "needs_you", "needs_you", "needs_you", "needs_you"]);
  assert.deepEqual(calls.filter((call) => call.method !== "GET"), []);
});

test("the whole run: code in DNS, a refused then a good key, the numbers in the site, the test contact in the list", async (t) => {
  const { db, env, world, calls, auditText } = setup(t);
  const plan = await planWorkflow(BREVO_NEWSLETTER_IMPL, env);
  const started = await runWorkflow(BREVO_NEWSLETTER_IMPL, env, { planHash: plan.planHash });
  assert.equal(started.steps[1].state, "waiting_for_you");
  assert.equal(latestWorkflowRun(db, BREVO_NEWSLETTER_IMPL.definition.id, `site:${SLUG}`)?.inputs.domain, DOMAIN);

  await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "brevo-account");
  const noCode = await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "domain-auth");
  assert.equal(noCode.steps[2].state, "waiting_for_you");
  assert.match(noCode.steps[2].detail ?? "", /δεν φαίνεται ακόμη/);
  world.brevoCode = true;
  await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "domain-auth");
  await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "sender");
  await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "list", "7");
  await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "template", "12");

  const refused = await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "api-key", BAD_KEY);
  assert.equal(refused.steps[6].state, "waiting_for_you");
  assert.equal(await readSiteKey(SLUG, "brevo"), null);
  assert.equal(calls.filter((call) => call.method === "PUT").length, 0);

  const saved = await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "api-key", KEY);
  assert.deepEqual(saved.steps.map((step) => step.state).slice(6), ["done", "done", "done", "waiting_for_you"]);
  assert.equal(await readSiteKey(SLUG, "brevo"), KEY);
  assert.ok((await siteKeyDates(SLUG)).brevo, "the key's date starts the four-month reminder");
  assert.match(saved.steps[7].detail ?? "", /Ιατρείο Δοκιμή · πλάνο: free/);
  const brevo = readSite(SLUG).content.integrations.brevo;
  assert.equal(Number(brevo.listId), 7);
  assert.equal(brevo.doiTemplateId, 12);

  const notYet = await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "test-signup", TEST_EMAIL);
  assert.match(notYet.steps[9].detail ?? "", /δεν έφτασε ακόμη/);
  world.contactLists = [3];
  const wrongList = await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "test-signup", TEST_EMAIL);
  assert.match(wrongList.steps[9].detail ?? "", /όχι ακόμη στη λίστα 7/);
  world.contactLists = [3, 7];
  const done = await submitHumanStep(BREVO_NEWSLETTER_IMPL, env, runId(db), "test-signup", TEST_EMAIL);
  assert.equal(done.state, "done");

  const row = JSON.stringify(latestWorkflowRun(db, BREVO_NEWSLETTER_IMPL.definition.id, `site:${SLUG}`));
  for (const secret of [KEY, BAD_KEY]) {
    assert.ok(!row.includes(secret), "no key in the run's row");
    assert.ok(!auditText().includes(secret), "no key in the audit log");
  }
  assert.ok(calls.some((call) => call.path === `/accounts/${ACCOUNT}/workers/scripts/${SLUG}/secrets` && call.method === "PUT"));
});
