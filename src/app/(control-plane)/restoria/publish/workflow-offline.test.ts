/**
 * «Εργασίες εκτός υπολογιστή» (RS-AUTO-15-c) through the runner: the one command is the fixed read-only one and any
 * failure of it is «άγνωστη» (never a failed run), a clear «on» passes over the encryption tick, a tick the Owner gives is
 * saved in the run's row in the database and read back, a clear «off» refuses the encryption tick, and no key reaches the row.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { OFFLINE_WORK } from "../lib/workflow-offline";
import { latestWorkflowRun } from "../lib/workflow-runs";
import { TOKEN } from "./operations-fixture";
import type { PublishCommand, PublishCommandResult, PublishCommandRunner } from "./run-command";
import { DEVICE_ENCRYPTION_COMMAND, OFFLINE_WORK_IMPL, readDeviceEncryption } from "./workflow-offline-impl";
import { planWorkflow, runWorkflow, submitHumanStep } from "./workflow-runner";
import { workflowSetup } from "./workflow-test-kit";

function fakeWindows(answer: Partial<PublishCommandResult>): { run: PublishCommandRunner; commands: PublishCommand[] } {
  const commands: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    commands.push(command);
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false, ...answer };
  };
  return { run, commands };
}

function setup(t: Parameters<typeof workflowSetup>[0], windows: ReturnType<typeof fakeWindows>) {
  const kit = workflowSetup(t, []);
  return { ...kit, env: { ...kit.env, deps: { ...kit.env.deps, run: windows.run } } };
}

test("the one command is the fixed read-only one; any failure or unclear answer is unknown", async () => {
  const on = fakeWindows({ stdout: "1\r\n" });
  assert.equal(await readDeviceEncryption(on.run), "on");
  assert.deepEqual(on.commands.map((command) => [command.command, command.args]), [["pwsh", ["-NoProfile", "-NonInteractive", "-Command", DEVICE_ENCRYPTION_COMMAND]]]);
  assert.equal(
    DEVICE_ENCRYPTION_COMMAND,
    "(New-Object -ComObject Shell.Application).NameSpace($env:SystemDrive).Self.ExtendedProperty('System.Volume.BitLockerProtection')",
  );
  assert.equal(await readDeviceEncryption(fakeWindows({ stdout: "6" }).run), "on");
  assert.equal(await readDeviceEncryption(fakeWindows({ stdout: "2" }).run), "off");
  assert.equal(await readDeviceEncryption(fakeWindows({ exitCode: 1, stderr: "Access denied" }).run), "unknown");
  assert.equal(await readDeviceEncryption(fakeWindows({ exitCode: 127 }).run), "unknown");
  assert.equal(await readDeviceEncryption(fakeWindows({ timedOut: true, exitCode: 124 }).run), "unknown");
  for (const unclear of ["0", "3", "5", ""]) assert.equal(await readDeviceEncryption(fakeWindows({ stdout: unclear }).run), "unknown", unclear);
});

test("the plan runs only the read command; an unreadable state is said as unknown and the run still reaches the first tick", async (t) => {
  const windows = fakeWindows({ exitCode: 1, stderr: "Access denied" });
  const { env } = setup(t, windows);
  const plan = await planWorkflow(OFFLINE_WORK_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "needs_you", "needs_you", "needs_you", "needs_you"]);
  assert.equal(windows.commands.length, 1);
  const outcome = await runWorkflow(OFFLINE_WORK_IMPL, env, { planHash: plan.planHash });
  assert.equal(outcome.steps[0].state, "done");
  assert.equal(outcome.steps[0].detail, "Τα Windows δεν δίνουν σαφή απάντηση: η κατάσταση είναι άγνωστη. Δείτε τη στις «Ρυθμίσεις» των Windows.");
  assert.equal(outcome.steps[1].state, "waiting_for_you");
  assert.ok(windows.commands.every((command) => command.args.at(-1) === DEVICE_ENCRYPTION_COMMAND));
});

test("when Windows says the encryption is on, its tick is passed over: the first wait is the USB copy", async (t) => {
  const { env } = setup(t, fakeWindows({ stdout: "1" }));
  const plan = await planWorkflow(OFFLINE_WORK_IMPL, env);
  assert.deepEqual(plan.steps.map((step) => step.state), ["will_create", "exists", "needs_you", "needs_you", "needs_you"]);
  const outcome = await runWorkflow(OFFLINE_WORK_IMPL, env, { planHash: plan.planHash });
  assert.deepEqual(outcome.steps.map((step) => step.state), ["done", "skipped", "waiting_for_you", "pending", "pending"]);
  assert.equal(outcome.steps[1].detail, "Τα Windows λένε: η κρυπτογράφηση του δίσκου των Windows είναι ενεργή.");
});

test("ticks are saved in the run's row: each confirmed step is done with its time, read back from the database", async (t) => {
  const { db, env } = setup(t, fakeWindows({ stdout: "3" }));
  const plan = await planWorkflow(OFFLINE_WORK_IMPL, env);
  const { runId } = await runWorkflow(OFFLINE_WORK_IMPL, env, { planHash: plan.planHash });

  await submitHumanStep(OFFLINE_WORK_IMPL, env, runId, "device-encryption");
  await submitHumanStep(OFFLINE_WORK_IMPL, env, runId, "usb-backup");
  const partial = latestWorkflowRun(db, "offline-work", "business");
  assert.deepEqual(partial?.steps.map((step) => step.state), ["done", "done", "done", "waiting_for_you", "pending"]);
  assert.equal(partial?.steps[1].detail, "Σημειώθηκε ότι η κρυπτογράφηση της συσκευής είναι ενεργή.");

  await submitHumanStep(OFFLINE_WORK_IMPL, env, runId, "lawyer");
  const finished = await submitHumanStep(OFFLINE_WORK_IMPL, env, runId, "accountant");
  assert.equal(finished.state, "done");
  const row = latestWorkflowRun(db, "offline-work", "business");
  assert.deepEqual(row?.steps.map((step) => [step.id, step.state]), OFFLINE_WORK.steps.map((step) => [step.id, "done"]));
  assert.ok(row?.steps.every((step) => typeof step.endedAt === "string"));
  assert.ok(!JSON.stringify(row).includes(TOKEN));
});

test("a clear «off» refuses the encryption tick and keeps the step open; no card holds a web address or a command", async (t) => {
  const { env } = setup(t, fakeWindows({ stdout: "2" }));
  const plan = await planWorkflow(OFFLINE_WORK_IMPL, env);
  const { runId } = await runWorkflow(OFFLINE_WORK_IMPL, env, { planHash: plan.planHash });
  const refused = await submitHumanStep(OFFLINE_WORK_IMPL, env, runId, "device-encryption");
  assert.equal(refused.steps[1].state, "waiting_for_you");
  assert.equal(refused.steps[1].detail, "Τα Windows λένε ότι η κρυπτογράφηση είναι ανενεργή. Ενεργοποιήστε την και πατήστε ξανά «Έλεγχος».");
  for (const step of OFFLINE_WORK.steps) {
    assert.equal(step.human?.linkId, undefined, step.id);
    assert.ok(!/https?:|ms-settings|pwsh|powershell/i.test(JSON.stringify(step.human ?? {})), step.id);
  }
});
