/**
 * «Ανανέωση σύνδεσης GitHub» (RS-AUTO-04-a) through the runner, with a fake `gh` and a fake GitHub: the revoke step
 * waits while the old key still works, the sign-in window opens without waiting, the sign-in step waits until `gh`
 * holds a key GitHub accepts as the settings' account, then `gh auth switch` makes it the default. No key reaches the
 * run's row or the audit log.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { migrateControlPlaneDb } from "../lib/db";
import { latestWorkflowRun } from "../lib/workflow-runs";
import type { HttpFetch } from "./http";
import { deps, GH_TOKEN, GITHUB_LOGIN, operationsWorkspace } from "./operations-fixture";
import type { PublishCommand, PublishCommandRunner } from "./run-command";
import { setSpawnerForTests } from "./visible-window";
import { GITHUB_ROLL_IMPL } from "./workflow-github-roll-impl";
import { planWorkflow, runWorkflow, submitHumanStep, type WorkflowEnv } from "./workflow-runner";

/** What GitHub and `gh` answer now: the test moves it along as the Owner would. */
interface World {
  ghHasKey: boolean;
  githubAccepts: boolean;
  switchExit: number;
}

function setup(t: TestContext) {
  const workspace = operationsWorkspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const world: World = { ghHasKey: true, githubAccepts: true, switchExit: 0 };
  const commands: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    commands.push(command);
    const answer = (stdout: string, exitCode = 0) => ({ stdout, stderr: exitCode ? "no key" : "", exitCode, timedOut: false });
    if (command.args[1] === "token") return world.ghHasKey ? answer(`${GH_TOKEN}\n`) : answer("", 1);
    if (command.args[1] === "switch") return answer("", world.switchExit);
    return answer("", 1);
  };
  const fetch: HttpFetch = async (url) => {
    assert.equal(url, "https://api.github.com/user");
    return world.githubAccepts
      ? new Response(JSON.stringify({ login: GITHUB_LOGIN }), { status: 200, headers: { "content-type": "application/json" } })
      : new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401, headers: { "content-type": "application/json" } });
  };
  const opened: string[][] = [];
  setSpawnerForTests((command, args) => {
    opened.push([command, ...args]);
    return { unref() {} };
  });
  t.after(() => setSpawnerForTests(null));
  const env: WorkflowEnv = { db, deps: deps(fetch, run), accountKey: "business" };
  const auditText = (): string =>
    readdirSync(workspace.audit, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), "utf8"))
      .join("\n");
  return { db, env, world, commands, opened, auditText };
}

const stepStates = (db: DatabaseSync) => latestWorkflowRun(db, GITHUB_ROLL_IMPL.definition.id, "business")?.steps.map((step) => step.state);

test("the plan reads nothing and names the two pages, the window and the switch", async (t) => {
  const { env, commands } = setup(t);
  const plan = await planWorkflow(GITHUB_ROLL_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["needs_you", "needs_you", "will_create", "needs_you", "will_create"]);
  assert.equal(commands.length, 0);
});

test("revoke waits while the old key works; the window opens; sign-in waits until GitHub accepts; then the switch", async (t) => {
  const { db, env, world, commands, opened, auditText } = setup(t);
  const plan = await planWorkflow(GITHUB_ROLL_IMPL, env);
  await runWorkflow(GITHUB_ROLL_IMPL, env, { planHash: plan.planHash });
  assert.deepEqual(stepStates(db), ["waiting_for_you", "pending", "pending", "pending", "pending"]);

  // The old key still answers: the step stays open with its sentence.
  const still = await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "revoke");
  assert.equal(still.steps[0].state, "waiting_for_you");
  assert.match(still.steps[0].detail ?? "", /λειτουργεί ακόμη/);

  // Revoked on GitHub: the key gh holds is refused now.
  world.githubAccepts = false;
  await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "revoke");
  const afterTokens = await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "old-tokens");
  assert.deepEqual(afterTokens.steps.map((step) => step.state), ["done", "done", "done", "waiting_for_you", "pending"]);
  assert.equal(opened.length, 1);
  assert.deepEqual(opened[0].slice(-2), ["-RunStep", "GhLogin"]);

  // Not signed in yet: the step waits.
  const notYet = await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "sign-in");
  assert.equal(notYet.steps[3].state, "waiting_for_you");

  world.githubAccepts = true;
  const finished = await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "sign-in");
  assert.deepEqual(finished.steps.map((step) => step.state), ["done", "done", "done", "done", "done"]);
  const switched = commands.filter((command) => command.args[1] === "switch");
  assert.deepEqual(switched[0]?.args, ["auth", "switch", "--hostname", "github.com", "--user", GITHUB_LOGIN]);

  const row = JSON.stringify(latestWorkflowRun(db, GITHUB_ROLL_IMPL.definition.id, "business"));
  assert.ok(!row.includes(GH_TOKEN));
  assert.ok(!auditText().includes(GH_TOKEN));
});

test("gh holding no key at all counts as revoked; a refused switch fails the last step", async (t) => {
  const { db, env, world } = setup(t);
  const plan = await planWorkflow(GITHUB_ROLL_IMPL, env);
  await runWorkflow(GITHUB_ROLL_IMPL, env, { planHash: plan.planHash });
  world.ghHasKey = false;
  const revoked = await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "revoke");
  assert.equal(revoked.steps[0].state, "done");
  await submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "old-tokens");
  world.ghHasKey = true;
  world.switchExit = 1;
  await assert.rejects(() => submitHumanStep(GITHUB_ROLL_IMPL, env, runIdOf(db), "sign-in"), /κύριο λογαριασμό/);
  assert.deepEqual(stepStates(db), ["done", "done", "done", "done", "failed"]);
});

function runIdOf(db: DatabaseSync): number {
  const run = latestWorkflowRun(db, GITHUB_ROLL_IMPL.definition.id, "business");
  assert.ok(run);
  return run.id;
}

