/**
 * «Διευθύνσεις του Turnstile» (RS-AUTO-11-a) through the runner, with a fake Cloudflare and a provisioned test site: the
 * plan only reads, a missing address is added with one PUT that keeps the widget's other fields, a widget that already
 * lists everything costs no write, a Worker without the secret fails the check with a sentence, and neither the key nor
 * the widget's secret (which Cloudflare's read answers) reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readSite, saveSiteContent } from "../lib/sites";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { ACCOUNT, SLUG, TOKEN, URL_OF_SITE, WORKER, type FakeRoute } from "./operations-fixture";
import { TURNSTILE_HOSTS_IMPL } from "./workflow-turnstile-hosts-impl";
import { planWorkflow, runWorkflow, type WorkflowEnv } from "./workflow-runner";
import { SITE_DOMAIN, workflowSetup, writesOf } from "./workflow-test-kit";

const SITEKEY = "0x4AAAAAAAtestsitekey";
const WIDGET_SECRET = "0x4AAAAAAA-widget-secret-for-tests-XyZ0123456789";
const WORKERS_DEV = new URL(URL_OF_SITE).hostname;
const WIDGET_PATH = new RegExp(`^/accounts/${ACCOUNT}/challenges/widgets/${SITEKEY}$`);

function widget(domains: string[]) {
  return { sitekey: SITEKEY, secret: WIDGET_SECRET, name: SITE_DOMAIN, domains, mode: "managed", offlabel: false, created_on: "2026-12-01T10:00:00Z" };
}

function routes(domains: string[], secretNames: string[]): FakeRoute[] {
  return [
    ["GET", WIDGET_PATH, () => widget(domains)],
    ["PUT", WIDGET_PATH, () => widget(domains)],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/workers/scripts/${WORKER}/secrets$`), () => secretNames.map((name) => ({ name, type: "secret_text" }))],
  ];
}

/** The test site's document names the widget, as «Μόνο έλεγχος Turnstile» leaves it. */
function setSiteKey(): void {
  const { meta, content } = readSite(SLUG);
  const integrations = { ...content.integrations, turnstile: { ...content.integrations.turnstile, siteKey: SITEKEY } };
  saveSiteContent(SLUG, { ...content, integrations }, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(TURNSTILE_HOSTS_IMPL, env);
  return { plan, outcome: await runWorkflow(TURNSTILE_HOSTS_IMPL, env, { planHash: plan.planHash }) };
}

test("the plan only reads and names the address that will be added", async (t) => {
  const { env, calls } = workflowSetup(t, routes([SITE_DOMAIN], ["TURNSTILE_SECRET_KEY"]), { site: true });
  setSiteKey();
  const plan = await planWorkflow(TURNSTILE_HOSTS_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => [step.state, step.detail]), [["will_create", `Θα προστεθούν: ${WORKERS_DEV}.`], ["will_create", undefined]]);
  assert.deepEqual(writesOf(calls), []);
});

test("a good run adds the missing address with one PUT that keeps the other fields, and the secret is there", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes([SITE_DOMAIN], ["TURNSTILE_SECRET_KEY"]), { site: true });
  setSiteKey();
  const { outcome } = await start(env);
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.body]), [
    ["PUT", { name: SITE_DOMAIN, mode: "managed", offlabel: false, domains: [SITE_DOMAIN, WORKERS_DEV] }],
  ]);
  assert.equal(outcome.steps[1].detail, "Το Worker έχει το μυστικό κλειδί του Turnstile.");

  const row = JSON.stringify(latestWorkflowRun(db, "turnstile-hosts", `site:${SLUG}`));
  for (const secret of [TOKEN, WIDGET_SECRET]) {
    assert.ok(!row.includes(secret), "the run's row holds no secret");
    assert.ok(!auditText().includes(secret), "the audit log holds no secret");
  }
});

test("a widget that already lists both addresses costs no write", async (t) => {
  const { env, calls } = workflowSetup(t, routes([SITE_DOMAIN, WORKERS_DEV], ["TURNSTILE_SECRET_KEY"]), { site: true });
  setSiteKey();
  const { plan, outcome } = await start(env);
  assert.equal(plan.steps[0].state, "exists");
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[0].state, "skipped");
  assert.deepEqual(writesOf(calls), []);
});

test("a Worker without the secret fails the check and the sentence names the commands that put it there", async (t) => {
  const { env } = workflowSetup(t, routes([SITE_DOMAIN, WORKERS_DEV], ["BREVO_API_KEY"]), { site: true });
  setSiteKey();
  const plan = await planWorkflow(TURNSTILE_HOSTS_IMPL, env);
  await assert.rejects(runWorkflow(TURNSTILE_HOSTS_IMPL, env, { planHash: plan.planHash }), (err: Error) => {
    assert.match(err.message, /^Το Worker του ιστότοπου δεν έχει το μυστικό κλειδί του Turnstile \(TURNSTILE_SECRET_KEY\)\. .*«Μόνο έλεγχος Turnstile».*«Κλειδί Brevo…»/);
    return true;
  });
});

test("a site with no Turnstile widget is refused at the plan, before any call that writes", async (t) => {
  const { env, calls } = workflowSetup(t, routes([], []), { site: true });
  await assert.rejects(planWorkflow(TURNSTILE_HOSTS_IMPL, env), /δεν έχει ακόμη έλεγχο Turnstile/);
  assert.deepEqual(writesOf(calls), []);
});
