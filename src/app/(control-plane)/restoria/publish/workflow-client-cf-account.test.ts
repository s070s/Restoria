/**
 * «Λογαριασμός Cloudflare του γιατρού» (RS-AUTO-05) through the runner, with a fake Cloudflare: the plan only reads, a
 * good run accepts the one invitation and reads the account's facts, an account that is already accepted costs no write,
 * a wrong name keeps the step waiting with the names that do wait, and the key never reaches the run's row or the audit.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "../lib/deep-links";
import { CLIENT_CF_ACCOUNT } from "../lib/workflow-client-cf-account";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { TOKEN, type FakeRoute } from "./operations-fixture";
import { CLIENT_CF_ACCOUNT_IMPL } from "./workflow-client-cf-account-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";
import { BUSINESS_EMAIL, workflowSetup, writesOf } from "./workflow-test-kit";

const ACCOUNT_ID = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const MEMBERSHIP = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const NAME = "Dr Example Account";
const PENDING = { id: MEMBERSHIP, status: "pending", account: { id: ACCOUNT_ID, name: NAME } };

/** A fake whose `/accounts` lists the Doctor's account once the invitation was accepted (or from the start). */
function routes(acceptedAtStart: boolean): FakeRoute[] {
  let accepted = acceptedAtStart;
  return [
    ["GET", /^\/accounts$/, () => (accepted ? [{ id: ACCOUNT_ID, name: NAME }] : [{ id: "own", name: "Business" }])],
    ["GET", /^\/memberships$/, () => (accepted ? [{ ...PENDING, status: "accepted" }] : [PENDING])],
    [
      "PUT",
      /^\/memberships\/b+$/,
      () => {
        accepted = true;
        return { ...PENDING, status: "accepted" };
      },
    ],
    ["GET", /^\/accounts\/a+$/, () => ({ id: ACCOUNT_ID, name: NAME })],
    ["GET", /^\/accounts\/a+\/workers\/subdomain$/, () => ({ subdomain: "dr-example" })],
  ];
}

async function startRun(env: WorkflowEnv) {
  const plan = await planWorkflow(CLIENT_CF_ACCOUNT_IMPL, env);
  return { plan, outcome: await runWorkflow(CLIENT_CF_ACCOUNT_IMPL, env, { planHash: plan.planHash }) };
}

async function doctorSteps(env: WorkflowEnv, runId: number, name: string) {
  await submitHumanStep(CLIENT_CF_ACCOUNT_IMPL, env, runId, "signup");
  await submitHumanStep(CLIENT_CF_ACCOUNT_IMPL, env, runId, "invite");
  return submitHumanStep(CLIENT_CF_ACCOUNT_IMPL, env, runId, "account-name", name);
}

test("the plan only reads and shows the business e-mail on the invitation step; the sign-up opens Cloudflare's page", async (t) => {
  const { env, calls } = workflowSetup(t, routes(false), { accountKey: "client:7" });
  const plan = await planWorkflow(CLIENT_CF_ACCOUNT_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["needs_you", "needs_you", "needs_you", "will_create", "will_create"]);
  assert.equal(plan.steps[1].detail, `Το email της επιχείρησης: ${BUSINESS_EMAIL}`);
  assert.deepEqual(writesOf(calls), []);
  const signup = CLIENT_CF_ACCOUNT.steps[0].human;
  assert.equal(cardLink(signup ?? {}), "https://dash.cloudflare.com/sign-up");
  assert.equal(signup?.needsDoctor, true);
});

test("a good run: the Doctor's steps, one PUT accepting the invitation, the account's facts in the run's values", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes(false), { accountKey: "client:7" });
  const { outcome } = await startRun(env);
  assert.equal(outcome.state, "waiting_for_you");

  const done = await doctorSteps(env, outcome.runId, NAME);
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path, call.body]), [["PUT", `/memberships/${MEMBERSHIP}`, { status: "accepted" }]]);
  const row = latestWorkflowRun(db, "client-cf-account", "client:7");
  assert.equal(row?.inputs.accountId, ACCOUNT_ID);
  assert.equal(row?.inputs.workersSubdomain, "dr-example");
  assert.equal(done.steps[4].detail, "Λογαριασμός «Dr Example Account», υποτομέας workers.dev: dr-example.");

  assert.ok(!JSON.stringify(row).includes(TOKEN), "the run's row holds no key");
  assert.ok(!auditText().includes(TOKEN), "the audit log holds no key");
});

test("an account that is already accepted costs no write", async (t) => {
  const { env, calls } = workflowSetup(t, routes(true), { accountKey: "client:7", inputs: { "account-name": NAME } });
  const { plan, outcome } = await startRun(env);
  assert.equal(plan.steps[3].state, "exists");
  const done = await doctorSteps(env, outcome.runId, NAME);
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls), []);
  // The Doctor's steps took a paste, so the step read its plan again at its turn: still «exists», it is skipped.
  assert.deepEqual([done.steps[3].state, done.steps[3].detail], ["skipped", "Ο λογαριασμός «Dr Example Account» είναι ήδη δεκτός."]);
});

test("a wrong name keeps the step waiting, names the invitations that wait and writes nothing", async (t) => {
  const { env, calls } = workflowSetup(t, routes(false), { accountKey: "client:7" });
  const { outcome } = await startRun(env);
  await submitHumanStep(CLIENT_CF_ACCOUNT_IMPL, env, outcome.runId, "signup");
  await submitHumanStep(CLIENT_CF_ACCOUNT_IMPL, env, outcome.runId, "invite");
  const refused = await submitHumanStep(CLIENT_CF_ACCOUNT_IMPL, env, outcome.runId, "account-name", "Another Account");
  assert.equal(refused.state, "waiting_for_you");
  assert.equal(refused.steps[2].state, "waiting_for_you");
  assert.equal(refused.steps[2].detail, "Δεν βρέθηκε πρόσκληση με όνομα «Another Account». Περιμένουν πρόσκληση οι λογαριασμοί: «Dr Example Account». Ελέγξτε το όνομα.");
  assert.deepEqual(writesOf(calls), []);
});
