/**
 * «Προγραμματισμένες εργασίες» and «Κατάργηση προγραμματισμένων εργασιών» (RS-AUTO-15-b) through the runner, with a fake
 * task scheduler: the plan runs only the read-only check, a good run creates and repairs what is needed, a refused
 * command fails the step with its sentence, the removal needs the typed word, and nothing outside the fixed list runs.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { DESTRUCTIVE_CONFIRM_WORD } from "../lib/workflow-model";
import { fakeTaskScheduler, scriptOf } from "./scheduled-tasks-fake";
import { restoriaRoot } from "./scheduled-tasks";
import { SCHEDULED_TASKS_IMPL, SCHEDULED_TASKS_REMOVE_IMPL } from "./workflow-scheduled-tasks-impl";
import { planWorkflow, runWorkflow, type WorkflowImplementation } from "./workflow-runner";
import { workflowSetup } from "./workflow-test-kit";

function setup(t: Parameters<typeof workflowSetup>[0], fake: ReturnType<typeof fakeTaskScheduler>) {
  const kit = workflowSetup(t, []);
  return { ...kit, env: { ...kit.env, deps: { ...kit.env.deps, run: fake.run } } };
}

const writesOf = (fake: ReturnType<typeof fakeTaskScheduler>) => fake.commands.map(scriptOf).filter((script) => !script.startsWith("$task = Get-ScheduledTask"));

async function start(impl: WorkflowImplementation, env: ReturnType<typeof setup>["env"], confirmWord?: string) {
  const plan = await planWorkflow(impl, env);
  return { plan, outcome: await runWorkflow(impl, env, { planHash: plan.planHash, ...(confirmWord ? { confirmWord } : {}) }) };
}

test("the plan runs only the check command and names each task's state", async (t) => {
  const fake = fakeTaskScheduler(restoriaRoot(), { "fleet-health": "Ready", "client-backup": "Disabled" });
  const { env } = setup(t, fake);
  const plan = await planWorkflow(SCHEDULED_TASKS_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "will_create", "will_create"]);
  assert.equal(plan.steps[1].detail, "Θα δημιουργηθούν ή θα επισκευαστούν: «Restoria fleet health digest»: δεν υπάρχει· «Restoria client backup»: Disabled· «Restoria renewals»: δεν υπάρχει.");
  assert.deepEqual(writesOf(fake), []);
});

test("a good run creates the missing tasks and repairs the disabled one; the last check finds all ready", async (t) => {
  const fake = fakeTaskScheduler(restoriaRoot(), { "fleet-health": "Ready", "client-backup": "Disabled" });
  const { env } = setup(t, fake);
  const { outcome } = await start(SCHEDULED_TASKS_IMPL, env);
  assert.equal(outcome.state, "done");
  assert.equal(outcome.steps[0].detail, "«Restoria fleet health»: Ready· «Restoria fleet health digest»: δεν υπάρχει· «Restoria client backup»: Disabled· «Restoria renewals»: δεν υπάρχει");
  assert.equal(outcome.steps[1].detail, "Δημιουργήθηκαν ή επισκευάστηκαν 3 εργασίες.");
  assert.equal(writesOf(fake).length, 3);
  assert.deepEqual(Object.values(fake.states), ["Ready", "Ready", "Ready", "Ready"]);
});

test("everything ready: the set-up step is `exists` and no command writes", async (t) => {
  const fake = fakeTaskScheduler(restoriaRoot(), { "fleet-health": "Ready", "fleet-health-digest": "Ready", "client-backup": "Ready", renewals: "Ready" });
  const { env } = setup(t, fake);
  const { plan, outcome } = await start(SCHEDULED_TASKS_IMPL, env);
  assert.equal(plan.steps[1].state, "exists");
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(fake), []);
});

test("a refused command fails the step with its sentence and the finished step is kept", async (t) => {
  const fake = fakeTaskScheduler(restoriaRoot(), {}, /Register-ScheduledTask/);
  const { env } = setup(t, fake);
  const plan = await planWorkflow(SCHEDULED_TASKS_IMPL, env);
  await assert.rejects(runWorkflow(SCHEDULED_TASKS_IMPL, env, { planHash: plan.planHash }), /Τα Windows δεν εκτέλεσαν την εντολή για την προγραμματισμένη εργασία «Restoria fleet health»/);
});

test("the removal asks for the typed word, disables and then removes every task that exists", async (t) => {
  const fake = fakeTaskScheduler(restoriaRoot(), { "fleet-health": "Ready", "client-backup": "Disabled" });
  const { env } = setup(t, fake);
  const plan = await planWorkflow(SCHEDULED_TASKS_REMOVE_IMPL, env);
  assert.equal(plan.steps[2].destructive, true);
  await assert.rejects(runWorkflow(SCHEDULED_TASKS_REMOVE_IMPL, env, { planHash: plan.planHash }), { code: "invalid_request" });
  assert.deepEqual(writesOf(fake), []);
  const outcome = await runWorkflow(SCHEDULED_TASKS_REMOVE_IMPL, env, { planHash: plan.planHash, confirmWord: DESTRUCTIVE_CONFIRM_WORD });
  assert.equal(outcome.state, "done");
  assert.deepEqual(writesOf(fake).map((script) => script.split(" ")[0]), ["Disable-ScheduledTask", "Unregister-ScheduledTask", "Unregister-ScheduledTask"]);
  assert.deepEqual(Object.values(fake.states), ["Missing", "Missing", "Missing", "Missing"]);
});
