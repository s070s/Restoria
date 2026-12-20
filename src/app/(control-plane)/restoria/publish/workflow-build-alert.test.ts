/**
 * «Ειδοποίηση για αποτυχημένη δημοσίευση» (RS-AUTO-07-b) through the runner, with a fake Cloudflare and a provisioned test
 * site: the plan only reads, a good run makes the one policy for the business email, an existing policy costs no write,
 * an account that offers no such alert ends the run as done with the Notifications address in the line (never a failure),
 * and the key never reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { ACCOUNT, SLUG, TOKEN, type FakeRoute } from "./operations-fixture";
import { BUILD_ALERT_IMPL } from "./workflow-build-alert-impl";
import { planWorkflow, runWorkflow, type WorkflowEnv } from "./workflow-runner";
import { BUSINESS_EMAIL, workflowSetup, writesOf } from "./workflow-test-kit";

const ALERT_TYPE = "workers_build_failed";
const POLICIES = new RegExp(`^/accounts/${ACCOUNT}/alerting/v3/policies$`);
const AVAILABLE = new RegExp(`^/accounts/${ACCOUNT}/alerting/v3/available_alerts$`);
const POLICY = { id: "p1", name: "Restoria: build failed", enabled: true, alert_type: ALERT_TYPE };

function routes(options: { offered: boolean; policies: unknown[] }): FakeRoute[] {
  return [
    ["GET", AVAILABLE, () => (options.offered ? { workers: [{ type: ALERT_TYPE, display_name: "Workers Build Failed" }] } : { billing: [{ type: "billing_usage_alert", display_name: "Usage" }] })],
    ["GET", POLICIES, () => options.policies],
    ["POST", POLICIES, () => POLICY],
  ];
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(BUILD_ALERT_IMPL, env);
  return { plan, outcome: await runWorkflow(BUILD_ALERT_IMPL, env, { planHash: plan.planHash }) };
}

test("the plan only reads", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ offered: true, policies: [] }), { site: true });
  const plan = await planWorkflow(BUILD_ALERT_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create"]);
  assert.deepEqual(writesOf(calls), []);
});

test("a good run makes one policy that emails the business login", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes({ offered: true, policies: [] }), { site: true });
  const { outcome } = await start(env);
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.body]), [
    ["POST", { alert_type: ALERT_TYPE, name: "Restoria: build failed", enabled: true, mechanisms: { email: [{ id: BUSINESS_EMAIL }] } }],
  ]);
  assert.equal(outcome.steps[0].detail, "Η ειδοποίηση «Restoria: build failed» δημιουργήθηκε.");

  assert.ok(!JSON.stringify(latestWorkflowRun(db, "build-alert", `site:${SLUG}`)).includes(TOKEN), "the run's row holds no key");
  assert.ok(!auditText().includes(TOKEN), "the audit log holds no key");
});

test("an alert that already exists costs no write", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ offered: true, policies: [POLICY] }), { site: true });
  const { plan, outcome } = await start(env);
  assert.equal(plan.steps[0].state, "exists");
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[0].state, "skipped");
  assert.equal(outcome.steps[1].detail, "Η ειδοποίηση «Restoria: build failed» είναι ενεργή.");
  assert.deepEqual(writesOf(calls), []);
});

test("an account that offers no such alert needs nothing: both steps are skipped with the reason, no page to open", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ offered: false, policies: [] }), { site: true });
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["skipped", "skipped"]);
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(calls), []);
  for (const step of outcome.steps) {
    assert.equal(step.state, "skipped");
    assert.match(step.detail ?? "", /^Το Cloudflare δεν προσφέρει ειδοποίηση για αποτυχημένη κατασκευή, οπότε δεν χρειάζεται τίποτα/);
    assert.doesNotMatch(step.detail ?? "", /notifications/);
  }
});
