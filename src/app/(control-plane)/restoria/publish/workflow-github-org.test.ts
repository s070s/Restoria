/**
 * «Οργανισμός GitHub» (RS-AUTO-14-a/b/c) through the runner, with a fake GitHub: the plan only reads, a good run fixes
 * the one setting that differs, makes the private backup repository and leaves the click-only settings to a last step
 * that stays open until GitHub shows them right, settings already right cost no write, a public backup repository is
 * refused and left as it is, and neither the saved key nor the gh token reaches the run's row or the audit log.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { cardLink } from "../lib/deep-links";
import { GITHUB_ORG } from "../lib/workflow-github-org";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { GH_TOKEN, TOKEN, type FakeRoute } from "./operations-fixture";
import { GITHUB_ORG_IMPL } from "./workflow-github-org-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";
import { workflowSetup, writesOf } from "./workflow-test-kit";
import { setUiLanguage } from "@/lib/ui-text";

const ORG = "Restoria-Sites";
const BACKUP = "restoria-client-backup";

interface State {
  org: Record<string, string | boolean>;
  /** The backup repository: absent, public or private. */
  repo: "absent" | "public" | "private";
}

const RIGHT_ORG = {
  default_repository_permission: "write",
  members_can_create_repositories: true,
  members_can_create_public_repositories: false,
  members_can_fork_private_repositories: false,
  members_can_delete_repositories: false,
  members_can_change_repo_visibility: false,
  members_can_invite_outside_collaborators: false,
};

/** GitHub's answers are not Cloudflare envelopes, so each is a plain `Response`. */
const answer = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function routes(state: State): FakeRoute[] {
  return [
    ["GET", new RegExp(`^/orgs/${ORG}$`), () => answer(state.org)],
    [
      "PATCH",
      new RegExp(`^/orgs/${ORG}$`),
      (call) => {
        Object.assign(state.org, call.body);
        return answer(state.org);
      },
    ],
    ["GET", new RegExp(`^/repos/${ORG}/${BACKUP}$`), () => (state.repo === "absent" ? answer({ message: "Not Found" }, 404) : answer({ full_name: `${ORG}/${BACKUP}`, private: state.repo === "private" }))],
    [
      "POST",
      new RegExp(`^/orgs/${ORG}/repos$`),
      () => {
        state.repo = "private";
        return answer({ full_name: `${ORG}/${BACKUP}`, private: true }, 201);
      },
    ],
  ];
}

function fresh(): State {
  return { org: { ...RIGHT_ORG, default_repository_permission: "read", members_can_delete_repositories: true }, repo: "absent" };
}

async function start(env: WorkflowEnv) {
  const plan = await planWorkflow(GITHUB_ORG_IMPL, env);
  return { plan, outcome: await runWorkflow(GITHUB_ORG_IMPL, env, { planHash: plan.planHash }) };
}

test("the plan only reads, names what differs and skips the security step with a sentence", async (t) => {
  const { env, calls } = workflowSetup(t, routes(fresh()));
  const plan = await planWorkflow(GITHUB_ORG_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "skipped", "will_create", "needs_you"]);
  assert.equal(plan.steps[1].detail, "Θα αλλάξουν: Βασικά δικαιώματα μελών (τώρα: read, πρέπει: write).");
  assert.equal(plan.steps[4].detail, "Διαγραφή ή μεταφορά αποθετηρίων από μέλη (τώρα: ναι, πρέπει: όχι)");
  assert.deepEqual(writesOf(calls), []);
});

test("in the English editor the plan names the settings in English (live run 2026-12-10)", async (t) => {
  const { env } = workflowSetup(t, routes(fresh()));
  await setUiLanguage("en");
  try {
    const plan = await planWorkflow(GITHUB_ORG_IMPL, env);
    assert.doesNotMatch(`${plan.steps[1].detail} ${plan.steps[4].detail}`, /[Ͱ-Ͽ]/);
  } finally {
    await setUiLanguage("el");
  }
});

test("a good run: one PATCH, one private repository, then the click-only step waits until GitHub shows it right", async (t) => {
  const state = fresh();
  const { db, env, calls, auditText } = workflowSetup(t, routes(state));
  const { outcome } = await start(env);
  assert.equal(outcome.state, "waiting_for_you");
  assert.deepEqual(outcome.steps.map((step) => step.state), ["done", "done", "skipped", "done", "waiting_for_you"]);
  assert.deepEqual(writesOf(calls).map((call) => [call.method, call.path, call.body]), [
    ["PATCH", `/orgs/${ORG}`, { default_repository_permission: "write" }],
    ["POST", `/orgs/${ORG}/repos`, { name: BACKUP, private: true }],
  ]);
  assert.equal(outcome.steps[3].detail, `Το ιδιωτικό αποθετήριο «${ORG}/${BACKUP}» δημιουργήθηκε.`);
  const row = latestWorkflowRun(db, "github-org", "business");
  assert.equal(cardLink(GITHUB_ORG.steps[4].human ?? {}, row?.inputs), `https://github.com/organizations/${ORG}/settings/member_privileges`);

  const notYet = await submitHumanStep(GITHUB_ORG_IMPL, env, outcome.runId, "click-only");
  assert.equal(notYet.steps[4].state, "waiting_for_you");
  assert.match(notYet.steps[4].detail ?? "", /^Ακόμη διαφέρουν: Διαγραφή ή μεταφορά/);

  state.org.members_can_delete_repositories = false;
  const done = await submitHumanStep(GITHUB_ORG_IMPL, env, outcome.runId, "click-only");
  assert.equal(done.state, "done");

  const saved = JSON.stringify(latestWorkflowRun(db, "github-org", "business"));
  for (const secret of [TOKEN, GH_TOKEN]) {
    assert.ok(!saved.includes(secret), "the run's row holds no key");
    assert.ok(!auditText().includes(secret), "the audit log holds no key");
  }
});

test("everything already in place: the run finishes with no write call", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ org: { ...RIGHT_ORG }, repo: "private" }));
  const { plan, outcome } = await start(env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "skipped", "exists", "skipped"]);
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(calls), []);
});

test("a public backup repository is refused with a sentence and left as it is", async (t) => {
  const { env, calls } = workflowSetup(t, routes({ org: { ...RIGHT_ORG }, repo: "public" }));
  const plan = await planWorkflow(GITHUB_ORG_IMPL, env);
  await assert.rejects(runWorkflow(GITHUB_ORG_IMPL, env, { planHash: plan.planHash }), (err: Error) => {
    assert.equal(err.message, `Το αποθετήριο «${ORG}/${BACKUP}» είναι δημόσιο. Δεν άλλαξε τίποτα· κάντε το ιδιωτικό στο GitHub (Settings → Danger Zone) και δοκιμάστε ξανά.`);
    return true;
  });
  assert.deepEqual(writesOf(calls), []);
});
