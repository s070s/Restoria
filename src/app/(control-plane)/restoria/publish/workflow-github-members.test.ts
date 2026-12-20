/**
 * «Πρόσθεση συνεργάτη» and «Αφαίρεση συνεργάτη» (RS-AUTO-14-d) through the runner, with a fake GitHub: the plan only
 * reads, an invitation is one POST and only for a user who exists and is not yet a member, a removal needs the name typed
 * twice the same, the organization's owner is refused at every step, a pending invitation is cancelled, and no key
 * reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { GH_TOKEN, GITHUB_LOGIN, TOKEN, type FakeRoute } from "./operations-fixture";
import { COLLEAGUE_GITHUB_ADD_IMPL, COLLEAGUE_GITHUB_REMOVE_IMPL, GITHUB_REMOVE_HANDLERS } from "./workflow-github-members-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv, type WorkflowImplementation } from "./workflow-runner";
import { workflowSetup, writesOf } from "./workflow-test-kit";

const ORG = "Restoria-Sites";

const answer = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const notFound = (): Response => answer({ message: "Not Found" }, 404);

/** What the fake organization holds: user name → membership. */
type Memberships = Record<string, { state: "active" | "pending"; role: "member" | "admin" }>;

function routes(memberships: Memberships): FakeRoute[] {
  const users: Record<string, number> = { alice: 77, bob: 78, [GITHUB_LOGIN]: 1 };
  return [
    ["GET", /^\/users\/([^/]+)$/, (call) => {
      const name = call.path.split("/").pop() ?? "";
      return name in users ? answer({ login: name, id: users[name] }) : notFound();
    }],
    ["GET", new RegExp(`^/orgs/${ORG}/memberships/[^/]+$`), (call) => {
      const found = memberships[call.path.split("/").pop() ?? ""];
      return found ? answer({ state: found.state, role: found.role }) : notFound();
    }],
    ["POST", new RegExp(`^/orgs/${ORG}/invitations$`), () => answer({ id: 5, login: "alice" }, 201)],
    ["DELETE", new RegExp(`^/orgs/${ORG}/members/[^/]+$`), () => new Response(null, { status: 204 })],
    ["GET", new RegExp(`^/orgs/${ORG}/invitations$`), () => answer([{ id: 9, login: "Bob" }])],
    ["DELETE", new RegExp(`^/orgs/${ORG}/invitations/9$`), () => new Response(null, { status: 204 })],
  ];
}

async function startRun(impl: WorkflowImplementation, env: WorkflowEnv, confirmWord?: string) {
  const plan = await planWorkflow(impl, env);
  return { plan, outcome: await runWorkflow(impl, env, { planHash: plan.planHash, ...(confirmWord ? { confirmWord } : {}) }) };
}

test("the plans only read: nothing is written before the Owner confirms", async (t) => {
  const { env, calls } = workflowSetup(t, routes({}), { inputs: { username: "alice" } });
  const add = await planWorkflow(COLLEAGUE_GITHUB_ADD_IMPL, env);
  assert.deepEqual(add.steps.map((step) => [step.state, step.detail]), [["needs_you", undefined], ["will_create", "Θα σταλεί πρόσκληση μέλους στον «alice»."]]);
  const remove = await planWorkflow(COLLEAGUE_GITHUB_REMOVE_IMPL, workflowSetup(t, routes({ alice: { state: "active", role: "member" } }), { inputs: { username: "alice" } }).env);
  assert.deepEqual(remove.steps.map((step) => step.state), ["needs_you", "needs_you", "will_create"]);
  assert.equal(remove.steps[2].destructive, true);
  assert.deepEqual(writesOf(calls), []);
});

test("invite: the user is checked, then one POST invites him as a member", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes({}));
  const { outcome } = await startRun(COLLEAGUE_GITHUB_ADD_IMPL, env);
  assert.equal(outcome.state, "waiting_for_you");
  const done = await submitHumanStep(COLLEAGUE_GITHUB_ADD_IMPL, env, outcome.runId, "username", "alice");
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path, call.body]), [["POST", `/orgs/${ORG}/invitations`, { invitee_id: 77, role: "direct_member" }]]);
  assert.equal(done.steps[1].detail, "Στάλθηκε πρόσκληση στον «alice»· την αποδέχεται από το email του ή από το GitHub.");
  const row = latestWorkflowRun(db, "colleague-github-add", "business");
  assert.equal(row?.inputs.username, "alice");
  for (const secret of [TOKEN, GH_TOKEN]) {
    assert.ok(!JSON.stringify(row).includes(secret), "the run's row holds no key");
    assert.ok(!auditText().includes(secret), "the audit log holds no key");
  }
});

test("invite: a user GitHub does not know keeps the step open; a wrong shape is refused; nothing is written", async (t) => {
  const { env, calls } = workflowSetup(t, routes({}));
  const { outcome } = await startRun(COLLEAGUE_GITHUB_ADD_IMPL, env);
  const refused = await submitHumanStep(COLLEAGUE_GITHUB_ADD_IMPL, env, outcome.runId, "username", "nobody");
  assert.equal(refused.steps[0].state, "waiting_for_you");
  assert.equal(refused.steps[0].detail, "Δεν υπάρχει χρήστης «nobody» στο GitHub. Ελέγξτε το όνομα (όχι το email) και δοκιμάστε ξανά.");
  await assert.rejects(submitHumanStep(COLLEAGUE_GITHUB_ADD_IMPL, env, outcome.runId, "username", "a@b.gr"), { code: "invalid_request" });
  await assert.rejects(submitHumanStep(COLLEAGUE_GITHUB_ADD_IMPL, env, outcome.runId, "username", "-bad-"), { code: "invalid_request" });
  assert.deepEqual(writesOf(calls), []);
});

test("invite: a member or an invited user is `exists`: no write", async (t) => {
  for (const [state, line] of [["active", "Ο «alice» είναι ήδη μέλος του οργανισμού."], ["pending", "Ο «alice» έχει ήδη πρόσκληση που περιμένει."]] as const) {
    const { env, calls } = workflowSetup(t, routes({ alice: { state, role: "member" } }), { inputs: { username: "alice" } });
    const { plan, outcome } = await startRun(COLLEAGUE_GITHUB_ADD_IMPL, env);
    assert.deepEqual([plan.steps[1].state, plan.steps[1].detail], ["exists", line]);
    const done = await submitHumanStep(COLLEAGUE_GITHUB_ADD_IMPL, env, outcome.runId, "username", "alice");
    assert.equal(done.state, "done");
    // The pasted name made the step read its plan again at its turn: still «exists», so it is skipped with that line.
    assert.equal(done.steps[1].state, "skipped");
    assert.equal(done.steps[1].detail, line);
    assert.deepEqual(writesOf(calls), []);
  }
});

test("remove: asks for the word, then the name twice; one DELETE removes the member", async (t) => {
  const { db, env, calls, auditText } = workflowSetup(t, routes({ alice: { state: "active", role: "member" } }));
  const plan = await planWorkflow(COLLEAGUE_GITHUB_REMOVE_IMPL, env);
  await assert.rejects(runWorkflow(COLLEAGUE_GITHUB_REMOVE_IMPL, env, { planHash: plan.planHash }), { code: "invalid_request" });
  const { outcome } = await startRun(COLLEAGUE_GITHUB_REMOVE_IMPL, env, DESTRUCTIVE_CONFIRM_WORD);
  await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "username", "alice");
  const done = await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "confirm-name", "Alice");
  assert.equal(done.state, "done");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path]), [["DELETE", `/orgs/${ORG}/members/alice`]]);
  assert.equal(done.steps[2].detail, "Ο «alice» αφαιρέθηκε από τον οργανισμό.");
  const row = latestWorkflowRun(db, "colleague-github-remove", "business");
  for (const secret of [TOKEN, GH_TOKEN]) {
    assert.ok(!JSON.stringify(row).includes(secret) && !auditText().includes(secret), "no key in the row or the audit log");
  }
});

test("remove refuses a wrong typed name: the step stays open and nothing is removed", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ alice: { state: "active", role: "member" } }));
  const { outcome } = await startRun(COLLEAGUE_GITHUB_REMOVE_IMPL, env, DESTRUCTIVE_CONFIRM_WORD);
  await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "username", "alice");
  const refused = await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "confirm-name", "bob");
  assert.equal(refused.state, "waiting_for_you");
  assert.equal(refused.steps[1].state, "waiting_for_you");
  assert.equal(refused.steps[2].state, "pending");
  assert.equal(refused.steps[1].detail, "Το όνομα δεν είναι το ίδιο με το προηγούμενο· δεν έγινε τίποτα. Γράψτε ξανά ακριβώς το όνομα του συνεργάτη που φεύγει.");
  assert.deepEqual(writesOf(calls), []);
});

test("remove never removes the organization's owner: the editor's own account and an admin are refused", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ [GITHUB_LOGIN]: { state: "active", role: "admin" }, bob: { state: "active", role: "admin" } }));
  const { outcome } = await startRun(COLLEAGUE_GITHUB_REMOVE_IMPL, env, DESTRUCTIVE_CONFIRM_WORD);
  const own = await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "username", GITHUB_LOGIN.toUpperCase());
  assert.equal(own.steps[0].state, "waiting_for_you");
  assert.match(own.steps[0].detail ?? "", /^Ο «S070S» είναι ο λογαριασμός του ίδιου του επεξεργαστή/);
  const admin = await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "username", "bob");
  assert.match(admin.steps[0].detail ?? "", /^Ο «bob» είναι ιδιοκτήτης του οργανισμού/);
  assert.deepEqual(writesOf(calls), []);
});

test("remove: the last step refuses the owner too, even when its inputs were forged", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ [GITHUB_LOGIN]: { state: "active", role: "admin" } }));
  const ctx = { deps: env.deps, accountKey: "business", inputs: { username: GITHUB_LOGIN, "confirm-name": GITHUB_LOGIN }, readOnly: false, audit: () => undefined };
  await assert.rejects(GITHUB_REMOVE_HANDLERS.remove.run?.(ctx) ?? Promise.resolve(), { code: "invalid_request" });
  await assert.rejects(GITHUB_REMOVE_HANDLERS.remove.run?.({ ...ctx, inputs: { username: "alice", "confirm-name": "bob" } }) ?? Promise.resolve(), { code: "invalid_request" });
  assert.deepEqual(writesOf(calls).filter((call) => call.method === "DELETE"), []);
});

test("remove: a pending invitation is cancelled, a user who is neither is refused at the first step", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ bob: { state: "pending", role: "member" } }));
  const { outcome } = await startRun(COLLEAGUE_GITHUB_REMOVE_IMPL, env, DESTRUCTIVE_CONFIRM_WORD);
  const stranger = await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "username", "alice");
  assert.equal(stranger.steps[0].detail, "Ο «alice» δεν είναι μέλος του οργανισμού και δεν έχει πρόσκληση που περιμένει.");
  await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "username", "bob");
  const done = await submitHumanStep(COLLEAGUE_GITHUB_REMOVE_IMPL, env, outcome.runId, "confirm-name", "bob");
  assert.equal(done.steps[2].detail, "Η πρόσκληση του «bob» ακυρώθηκε.");
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path]), [["DELETE", `/orgs/${ORG}/invitations/9`]]);
});
