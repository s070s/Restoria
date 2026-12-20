/**
 * «Συνεργάτης: ένταξη» / «Συνεργάτης: αποχώρηση» (RS-AUTO-18-a) through the runner, with a fake GitHub: joining is one
 * invitation and the Owner's own steps (his email reaches the Doctor's card as a copy value), leaving takes the steps back
 * and removes the GitHub member only after the name is typed twice the same, the organization's owner is refused, and no
 * key reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { filledCopyValues } from "../lib/workflow-run-model";
import { COLLEAGUE_ADD, COLLEAGUE_REMOVE } from "../lib/workflow-colleague";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { GH_TOKEN, GITHUB_LOGIN, TOKEN, type FakeRoute } from "./operations-fixture";
import { COLLEAGUE_ADD_IMPL, COLLEAGUE_REMOVE_IMPL } from "./workflow-colleague-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowImplementation, type WorkflowEnv } from "./workflow-runner";
import { workflowSetup, writesOf } from "./workflow-test-kit";

const ORG = "Restoria-Sites";
const EMAIL = "ana@example.gr";
const answer = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function routes(member: "active" | "none"): FakeRoute[] {
  return [
    ["GET", /^\/users\/alice$/, () => answer({ login: "alice", id: 77 })],
    ["GET", new RegExp(`^/orgs/${ORG}/memberships/alice$`), () => (member === "active" ? answer({ state: "active", role: "member" }) : answer({}, 404))],
    ["GET", new RegExp(`^/orgs/${ORG}/memberships/${GITHUB_LOGIN}$`), () => answer({ state: "active", role: "admin" })],
    ["POST", new RegExp(`^/orgs/${ORG}/invitations$`), () => answer({ id: 5 }, 201)],
    ["DELETE", new RegExp(`^/orgs/${ORG}/members/alice$`), () => new Response(null, { status: 204 })],
  ];
}

async function start(impl: WorkflowImplementation, env: WorkflowEnv, confirmWord?: string) {
  const plan = await planWorkflow(impl, env);
  return runWorkflow(impl, env, { planHash: plan.planHash, ...(confirmWord ? { confirmWord } : {}) });
}

test("joining: the plan only reads; the run goes through the five steps with one POST", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes("none"));
  const plan = await planWorkflow(COLLEAGUE_ADD_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["needs_you", "will_create", "needs_you", "needs_you", "needs_you"]);
  assert.deepEqual(writesOf(calls), []);
  const { runId } = await start(COLLEAGUE_ADD_IMPL, env);
  await submitHumanStep(COLLEAGUE_ADD_IMPL, env, runId, "gh-username", "alice");
  await submitHumanStep(COLLEAGUE_ADD_IMPL, env, runId, "editor-copy");
  const waitingForEmail = latestWorkflowRun(db, "colleague-add", "business");
  assert.equal(waitingForEmail?.steps[4].state, "pending");
  await submitHumanStep(COLLEAGUE_ADD_IMPL, env, runId, "cf-email", EMAIL);
  const row = latestWorkflowRun(db, "colleague-add", "business");
  assert.deepEqual(filledCopyValues(COLLEAGUE_ADD.steps[4].human?.copyValues ?? [], row?.inputs ?? {}), [{ label: "Email του συνεργάτη", value: EMAIL }, { label: "Ρόλος", value: "Administrator" }]);
  const done = await submitHumanStep(COLLEAGUE_ADD_IMPL, env, runId, "cf-invite");
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path, call.body]), [["POST", `/orgs/${ORG}/invitations`, { invitee_id: 77, role: "direct_member" }]]);
  for (const secret of [TOKEN, GH_TOKEN]) assert.ok(!JSON.stringify(row).includes(secret) && !auditText().includes(secret));
});

test("leaving: the Doctor's account and the copy first, then the name twice; one DELETE removes the member", async (t) => {
  const { env, calls } = workflowSetup(t, routes("active"));
  const { runId } = await start(COLLEAGUE_REMOVE_IMPL, env, DESTRUCTIVE_CONFIRM_WORD);
  await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "cf-email", EMAIL);
  await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "cf-remove");
  await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "editor-copy-back");
  assert.deepEqual(writesOf(calls), []);
  await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "gh-username", "alice");
  const refused = await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "gh-confirm-name", "alicia");
  assert.equal(refused.steps[4].state, "waiting_for_you");
  assert.deepEqual(writesOf(calls), []);
  const done = await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "gh-confirm-name", "alice");
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path]), [["DELETE", `/orgs/${ORG}/members/alice`]]);
});

test("leaving refuses the organization's owner at the name step", async (t) => {
  const { env, calls } = workflowSetup(t, routes("active"));
  const { runId } = await start(COLLEAGUE_REMOVE_IMPL, env, DESTRUCTIVE_CONFIRM_WORD);
  for (const step of ["cf-email", "cf-remove", "editor-copy-back"]) await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, step, step === "cf-email" ? EMAIL : undefined);
  const refused = await submitHumanStep(COLLEAGUE_REMOVE_IMPL, env, runId, "gh-username", GITHUB_LOGIN);
  assert.equal(refused.steps[3].state, "waiting_for_you");
  assert.match(refused.steps[3].detail ?? "", /δεν αφαιρείται ποτέ/);
  assert.deepEqual(writesOf(calls), []);
});
