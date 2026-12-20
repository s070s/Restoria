/**
 * «Google και έλεγχοι» (RS-AUTO-12-b) through the runner: the plan reads and calls nothing, the site's public address
 * (the attached domain, else the workers.dev one) becomes the run's values, every card's filled link or copy value
 * carries it, and no step stores an email.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "../lib/deep-links";
import { updateSiteDeploy } from "../lib/sites";
import { GOOGLE_CHECKS } from "../lib/workflow-google";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { SLUG, URL_OF_SITE } from "./operations-fixture";
import { GOOGLE_CHECKS_IMPL } from "./workflow-google-impl";
import { planWorkflow, runWorkflow, submitHumanStep } from "./workflow-runner";
import { SITE_DOMAIN, workflowSetup } from "./workflow-test-kit";

const HUMAN_STEPS = ["search-console", "restricted-user", "rich-results", "facebook"];

function cardOf(stepId: string) {
  const card = GOOGLE_CHECKS.steps.find((step) => step.id === stepId)?.human;
  assert.ok(card, stepId);
  return card;
}

test("the plan only reads: it names the address, makes no call, and the four pages wait for a person", async (t) => {
  const { env, calls } = workflowSetup(t, [], { site: true });
  const plan = await planWorkflow(GOOGLE_CHECKS_IMPL, env);
  assert.equal(plan.steps[0].detail, `Διεύθυνση: https://${SITE_DOMAIN}/`);
  assert.deepEqual(plan.steps.slice(1).map((step) => step.state), ["needs_you", "needs_you", "needs_you", "needs_you"]);
  assert.deepEqual(calls, []);
});

test("the run reads the attached domain and every card carries it in its link or its copy value", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, [], { site: true });
  const plan = await planWorkflow(GOOGLE_CHECKS_IMPL, env);
  const started = await runWorkflow(GOOGLE_CHECKS_IMPL, env, { planHash: plan.planHash });
  assert.equal(started.steps[0].state, "done");
  assert.equal(started.steps[1].state, "waiting_for_you");

  const inputs = latestWorkflowRun(db, GOOGLE_CHECKS.id, `site:${SLUG}`)?.inputs ?? {};
  assert.equal(inputs.address, SITE_DOMAIN);
  assert.equal(inputs.url, `https://${SITE_DOMAIN}/`);

  const encoded = encodeURIComponent(`https://${SITE_DOMAIN}/`);
  assert.equal(cardLink(cardOf("search-console"), inputs), "https://search.google.com/search-console/welcome");
  assert.equal(cardLink(cardOf("restricted-user"), inputs), "https://search.google.com/search-console/users");
  assert.equal(cardLink(cardOf("rich-results"), inputs), `https://search.google.com/test/rich-results?url=${encoded}`);
  assert.equal(cardLink(cardOf("facebook"), inputs), `https://developers.facebook.com/tools/debug/?q=${encoded}`);
  for (const stepId of ["search-console", "restricted-user"]) {
    assert.deepEqual(cardOf(stepId).copyValues.map((copy) => copy.value), ["{url}"], stepId);
  }

  const runId = latestWorkflowRun(db, GOOGLE_CHECKS.id, `site:${SLUG}`)?.id ?? 0;
  let outcome = started;
  for (const stepId of HUMAN_STEPS) outcome = await submitHumanStep(GOOGLE_CHECKS_IMPL, env, runId, stepId);
  assert.equal(outcome.state, "done");
  assert.deepEqual(calls, []);
  assert.doesNotMatch(auditText(), /@/);
});

test("a site with no attached domain gets its workers.dev address", async (t) => {
  const { db, env } = workflowSetup(t, [], { site: true });
  updateSiteDeploy(SLUG, { domain: null });
  const plan = await planWorkflow(GOOGLE_CHECKS_IMPL, env);
  await runWorkflow(GOOGLE_CHECKS_IMPL, env, { planHash: plan.planHash });
  const inputs = latestWorkflowRun(db, GOOGLE_CHECKS.id, `site:${SLUG}`)?.inputs ?? {};
  assert.equal(inputs.address, new URL(URL_OF_SITE).host);
  assert.equal(cardLink(cardOf("rich-results"), inputs), `https://search.google.com/test/rich-results?url=${encodeURIComponent(`${URL_OF_SITE}/`)}`);
});

test("an account that is not a site is refused", async (t) => {
  const { env } = workflowSetup(t, [], { accountKey: "business" });
  await assert.rejects(planWorkflow(GOOGLE_CHECKS_IMPL, env), /ιστότοπο/);
});

test("no card has a paste box: the editor stores no email or account detail", () => {
  for (const step of GOOGLE_CHECKS.steps.filter((entry) => entry.kind === "human")) assert.equal(step.human?.paste, undefined, step.id);
});
