/**
 * «Email του τομέα» (RS-AUTO-09-c) through the runner, with a fake Cloudflare and a provisioned test site: the plan only
 * reads, a good run enables routing, adds and confirms the Doctor's address, makes the rule and onboards sending; a
 * domain with another provider's mailbox stops the run before any write; an unconfirmed address keeps its step waiting;
 * an already finished set-up costs no write; and the key never reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "../lib/deep-links";
import { DOMAIN_EMAIL } from "../lib/workflow-domain-email";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { ACCOUNT, SLUG, TOKEN, type FakeRoute } from "./operations-fixture";
import { DOMAIN_EMAIL_IMPL } from "./workflow-domain-email-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";
import { SITE_DOMAIN, workflowSetup, writesOf } from "./workflow-test-kit";

const ZONE = "z".repeat(32);
const DOCTOR = "doctor@example.com";
const ACCOUNT_KEY = `site:${SLUG}`;

interface State {
  routingOn: boolean;
  addressListed: boolean;
  verified: boolean;
  ruleMade: boolean;
  sendingOn: boolean;
  /** MX content of another provider, when the domain has a mailbox. */
  foreignMx?: string;
}

/** A fake Cloudflare whose answers follow `state`, which the writes change. */
function routes(state: State): FakeRoute[] {
  const address = () => ({ id: "addr1", email: DOCTOR, verified: state.verified ? "2026-12-09T10:00:00Z" : null });
  const rule = () => ({ id: "rule1", matchers: [{ type: "literal", field: "to", value: `info@${SITE_DOMAIN}` }], actions: [{ type: "forward", value: [DOCTOR] }] });
  return [
    ["GET", /^\/zones$/, () => [{ id: ZONE, name: SITE_DOMAIN }]],
    ["GET", /^\/zones\/z+$/, () => ({ id: ZONE, name: SITE_DOMAIN })],
    [
      "GET",
      /^\/zones\/z+\/dns_records$/,
      (call) => {
        // The MX listing (`?type=MX`) and the full listing the sending check reads.
        if (call.url.includes("type=MX")) return state.foreignMx ? [{ id: "mx1", name: SITE_DOMAIN, content: state.foreignMx, priority: 10 }] : [];
        return state.sendingOn ? [{ name: `cf-bounce.${SITE_DOMAIN}` }] : [];
      },
    ],
    ["GET", /^\/zones\/z+\/email\/routing$/, () => ({ enabled: state.routingOn, status: "ready" })],
    [
      "POST",
      /^\/zones\/z+\/email\/routing\/dns$/,
      () => {
        state.routingOn = true;
        return {};
      },
    ],
    ["GET", new RegExp(`^/accounts/${ACCOUNT}/email/routing/addresses$`), () => (state.addressListed ? [address()] : [])],
    [
      "POST",
      new RegExp(`^/accounts/${ACCOUNT}/email/routing/addresses$`),
      () => {
        state.addressListed = true;
        return address();
      },
    ],
    ["GET", /^\/zones\/z+\/email\/routing\/rules$/, () => (state.ruleMade ? [rule()] : [])],
    [
      "POST",
      /^\/zones\/z+\/email\/routing\/rules$/,
      () => {
        state.ruleMade = true;
        return rule();
      },
    ],
    ["GET", /^\/zones\/z+\/email\/sending\/subdomains$/, () => (state.sendingOn ? [{ name: SITE_DOMAIN, tag: "t1", enabled: true, return_path_domain: `cf-bounce.${SITE_DOMAIN}` }] : [])],
    [
      "POST",
      /^\/zones\/z+\/email\/sending\/subdomains$/,
      () => {
        state.sendingOn = true;
        return { name: SITE_DOMAIN, tag: "t1", enabled: true, return_path_domain: `cf-bounce.${SITE_DOMAIN}` };
      },
    ],
  ];
}

const FRESH: State = { routingOn: false, addressListed: false, verified: false, ruleMade: false, sendingOn: false };

async function startRun(env: WorkflowEnv) {
  const plan = await planWorkflow(DOMAIN_EMAIL_IMPL, env);
  return { plan, outcome: await runWorkflow(DOMAIN_EMAIL_IMPL, env, { planHash: plan.planHash }) };
}

test("the plan only reads: the five working steps will be done, the Doctor's two wait", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ ...FRESH }), { site: true });
  const plan = await planWorkflow(DOMAIN_EMAIL_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "needs_you", "will_create", "needs_you", "will_create", "will_create"]);
  assert.deepEqual(writesOf(calls), []);
  assert.equal(ACCOUNT_KEY, env.accountKey);
});

test("a good run: routing on, the Doctor's address added and confirmed, the rule made, sending onboarded", async (t) => {
  const state = { ...FRESH };
  const { db, env, calls, auditText } = workflowSetup(t, routes(state), { site: true });
  const { outcome } = await startRun(env);
  assert.equal(outcome.state, "waiting_for_you");
  assert.equal(outcome.steps[2].state, "waiting_for_you");

  const afterAddress = await submitHumanStep(DOMAIN_EMAIL_IMPL, env, outcome.runId, "doctor-email", DOCTOR);
  assert.equal(afterAddress.steps[3].detail, `Το Cloudflare έστειλε μήνυμα επιβεβαίωσης στη διεύθυνση ${DOCTOR}.`);
  assert.equal(afterAddress.steps[4].state, "waiting_for_you");
  const row = latestWorkflowRun(db, "domain-email", ACCOUNT_KEY);
  assert.equal(cardLink(DOMAIN_EMAIL.steps[4].human ?? {}, row?.inputs), `https://dash.cloudflare.com/${ACCOUNT}/${SITE_DOMAIN}/email/routing/overview`);

  const notYet = await submitHumanStep(DOMAIN_EMAIL_IMPL, env, outcome.runId, "verify");
  assert.equal(notYet.steps[4].state, "waiting_for_you");
  assert.match(notYet.steps[4].detail ?? "", /δεν έχει επιβεβαιωθεί ακόμη/);

  state.verified = true;
  const done = await submitHumanStep(DOMAIN_EMAIL_IMPL, env, outcome.runId, "verify");
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path]), [
    ["POST", `/zones/${ZONE}/email/routing/dns`],
    ["POST", `/accounts/${ACCOUNT}/email/routing/addresses`],
    ["POST", `/zones/${ZONE}/email/routing/rules`],
    ["POST", `/zones/${ZONE}/email/sending/subdomains`],
  ]);
  assert.equal(done.steps[5].detail, `Το info@${SITE_DOMAIN} προωθείται πλέον στο ${DOCTOR}.`);

  const saved = JSON.stringify(latestWorkflowRun(db, "domain-email", ACCOUNT_KEY));
  assert.ok(!saved.includes(TOKEN), "the run's row holds no key");
  assert.ok(!auditText().includes(TOKEN), "the audit log holds no key");
});

test("everything already in place: the run goes through with no write call", async (t) => {
  const state: State = { routingOn: true, addressListed: true, verified: true, ruleMade: true, sendingOn: true };
  const { env, calls } = workflowSetup(t, routes(state), { site: true, inputs: { "doctor-email": DOCTOR } });
  const { plan, outcome } = await startRun(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "needs_you", "exists", "needs_you", "will_create", "exists"]);
  const afterAddress = await submitHumanStep(DOMAIN_EMAIL_IMPL, env, outcome.runId, "doctor-email", DOCTOR);
  assert.equal(afterAddress.steps[4].state, "waiting_for_you");
  const done = await submitHumanStep(DOMAIN_EMAIL_IMPL, env, outcome.runId, "verify");
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls), []);
});

test("a domain with another provider's mailbox stops the run at the first step, before any write", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ ...FRESH, foreignMx: "mx.other-provider.example" }), { site: true });
  const plan = await planWorkflow(DOMAIN_EMAIL_IMPL, env);
  await assert.rejects(runWorkflow(DOMAIN_EMAIL_IMPL, env, { planHash: plan.planHash }), (err: Error) => {
    assert.match(err.message, /^Stop: ο τομέας έχει ήδη γραμματοκιβώτιο \(mx\.other-provider\.example\)\./);
    return true;
  });
  assert.deepEqual(writesOf(calls), []);
});
