/**
 * «Αποχώρηση πελάτη» (RS-AUTO-16-a) through the runner: the plan only reads, the repository's transfer stays a human step
 * and no call at all reaches GitHub or Cloudflare, the new build key counts only when it is newer than the run's start,
 * a wrong site name is refused, and no key reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "../lib/deep-links";
import { CLIENT_OFFBOARD } from "../lib/workflow-offboard";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { GH_TOKEN, REPO, SLUG, TOKEN } from "./operations-fixture";
import { writeSiteKey } from "./site-keys";
import { CLIENT_OFFBOARD_IMPL } from "./workflow-offboard-impl";
import { planWorkflow, runWorkflow, submitHumanStep } from "./workflow-runner";
import { workflowSetup } from "./workflow-test-kit";

const ACCOUNT_KEY = "client:7";
/** The fixed «now» of `deps` in `operations-fixture.ts`. */
const RUN_START = "2026-10-03T12:00:00.000Z";
const OLD_KEY = "an-old-fake-build-key-0000000000001";
const NEW_KEY = "a-new-fake-build-key-0000000000002";

function setup(t: Parameters<typeof workflowSetup>[0]) {
  const kit = workflowSetup(t, [], { site: true });
  return { ...kit, env: { ...kit.env, accountKey: ACCOUNT_KEY } };
}

async function start(kit: ReturnType<typeof setup>) {
  const plan = await planWorkflow(CLIENT_OFFBOARD_IMPL, kit.env);
  return { plan, outcome: await runWorkflow(CLIENT_OFFBOARD_IMPL, kit.env, { planHash: plan.planHash }) };
}

test("the transfer is a human step: no definition step transfers, and a whole run makes no outside call", async (t) => {
  const kit = setup(t);
  const transfer = CLIENT_OFFBOARD.steps.find((step) => step.id === "transfer");
  assert.equal(transfer?.kind, "human");
  assert.equal(transfer?.human?.linkId, "gh-repo-settings");
  assert.deepEqual(CLIENT_OFFBOARD.steps.filter((step) => step.kind === "api").map((step) => step.id), ["started", "repo"]);

  const { plan, outcome } = await start(kit);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "will_create", "needs_you", "needs_you", "needs_you", "needs_you"]);
  assert.equal(outcome.steps[0].state, "done");
  assert.equal(outcome.steps[1].state, "waiting_for_you");
  await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "site", SLUG);
  const row = latestWorkflowRun(kit.db, "client-offboard", ACCOUNT_KEY);
  assert.deepEqual([row?.inputs.startedAt, row?.inputs.owner, row?.inputs.repo], [RUN_START, REPO.split("/")[0], REPO.split("/")[1]]);
  assert.equal(cardLink(transfer?.human ?? {}, row?.inputs), `https://github.com/${REPO}/settings`);
  assert.equal(row?.steps[3].state, "waiting_for_you");
  assert.deepEqual(kit.calls.filter((call) => /transfer/.test(call.path) || call.method !== "GET"), []);
  assert.deepEqual(kit.calls.filter((call) => call.url !== "https://api.github.com/user"), []);
});

test("a site the editor does not know is refused and the step stays open", async (t) => {
  const kit = setup(t);
  const { outcome } = await start(kit);
  const refused = await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "site", "no-such-site");
  assert.equal(refused.steps[1].state, "waiting_for_you");
  assert.equal(refused.steps[1].detail, "Δεν βρέθηκε ιστότοπος με όνομα «no-such-site» στον επεξεργαστή.");
  await assert.rejects(submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "site", "Bad Name"), { code: "invalid_request" });
});

test("the new-key step agrees only for a build key stored after the run started", async (t) => {
  const kit = setup(t);
  const { outcome } = await start(kit);
  await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "site", SLUG);
  await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "transfer");

  const none = await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "new-key");
  assert.equal(none.steps[4].state, "waiting_for_you");
  assert.match(none.steps[4].detail ?? "", /^Ο ιστότοπος «dr-dokimi» δεν έχει ακόμη νέο κλειδί build/);

  await writeSiteKey(SLUG, "build", OLD_KEY, new Date("2026-10-03T11:00:00.000Z"));
  const old = await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "new-key");
  assert.equal(old.steps[4].state, "waiting_for_you");

  await writeSiteKey(SLUG, "build", NEW_KEY, new Date("2026-10-03T12:30:00.000Z"));
  const fresh = await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "new-key");
  assert.equal(fresh.steps[4].state, "done");
  assert.equal(fresh.steps[4].detail, "Ο ιστότοπος «dr-dokimi» έχει νέο κλειδί build.");

  await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "cf-seat");
  const done = await submitHumanStep(CLIENT_OFFBOARD_IMPL, kit.env, outcome.runId, "gh-seat");
  assert.equal(done.state, "done");
  const saved = JSON.stringify(latestWorkflowRun(kit.db, "client-offboard", ACCOUNT_KEY));
  for (const secret of [TOKEN, GH_TOKEN, OLD_KEY, NEW_KEY]) {
    assert.ok(!saved.includes(secret) && !kit.auditText().includes(secret), "no key in the row or the audit log");
  }
});

test("a client with a site: the site step is filled from the client's record and the run goes on to the transfer", async (t) => {
  const kit = setup(t);
  const env = { ...kit.env, inputs: { clientSite: SLUG } };
  const plan = await planWorkflow(CLIENT_OFFBOARD_IMPL, env);
  assert.equal(plan.steps[1].state, "exists");
  assert.equal(plan.steps[1].detail, `Ο ιστότοπος «${SLUG}» έχει το αποθετήριο ${REPO}.`);
  const outcome = await runWorkflow(CLIENT_OFFBOARD_IMPL, env, { planHash: plan.planHash });
  assert.deepEqual(outcome.steps.slice(0, 4).map((step) => step.state), ["done", "skipped", "done", "waiting_for_you"]);
});
