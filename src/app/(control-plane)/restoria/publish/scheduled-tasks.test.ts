/**
 * The scheduled tasks of the runbook (RS-AUTO-15-b) with a fake task scheduler: the exact command strings, that every
 * command run comes from the fixed list, that the check reports each task's state, and that a refused command or an
 * unsafe folder stops with a sentence before anything runs.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { fakeTaskScheduler, scriptOf } from "./scheduled-tasks-fake";
import { SCHEDULED_TASK_IDS, checkTasks, disableTasks, removeTasks, setUpTasks, taskArguments, taskCommand, type ScheduledTaskId } from "./scheduled-tasks";

const ROOT = "C:\\Doc Sites\\Restoria";

test("the commands are exactly these, run by pwsh with no profile and no prompt", () => {
  const fleet = taskCommand("create", "fleet-health", ROOT);
  assert.equal(fleet.command, "pwsh");
  assert.deepEqual(fleet.args.slice(0, 3), ["-NoProfile", "-NonInteractive", "-Command"]);
  assert.equal(
    scriptOf(fleet),
    `New-Item -ItemType Directory -Force -Path 'C:\\Doc Sites\\Restoria\\data\\fleet-health' | Out-Null; $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c cd /d "C:\\Doc Sites\\Restoria" && npm run fleet-health >> data\\fleet-health\\last-run.txt 2>&1'; $trigger = New-ScheduledTaskTrigger -Daily -At 09:00; $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable; Register-ScheduledTask -TaskName 'Restoria fleet health' -Action $action -Trigger $trigger -Settings $settings | Out-Null`,
  );
  assert.equal(
    scriptOf(taskCommand("repair", "fleet-health-digest", ROOT)),
    `New-Item -ItemType Directory -Force -Path 'C:\\Doc Sites\\Restoria\\data\\fleet-health' | Out-Null; $action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '/c cd /d "C:\\Doc Sites\\Restoria" && npm run fleet-health -- --digest >> data\\fleet-health\\last-run.txt 2>&1'; $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At 09:05; $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable; Register-ScheduledTask -TaskName 'Restoria fleet health digest' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null`,
  );
  assert.equal(
    scriptOf(taskCommand("check", "client-backup", ROOT)),
    "$task = Get-ScheduledTask -TaskName 'Restoria client backup' -ErrorAction SilentlyContinue; if ($task) { $task.State.ToString() + '|' + $task.Actions[0].Arguments } else { 'Missing|' }",
  );
  assert.equal(scriptOf(taskCommand("disable", "client-backup", ROOT)), "Disable-ScheduledTask -TaskName 'Restoria client backup' | Out-Null");
  assert.equal(scriptOf(taskCommand("remove", "renewals", ROOT)), "Unregister-ScheduledTask -TaskName 'Restoria renewals' -Confirm:$false");
  assert.equal(taskArguments("renewals", ROOT), '/c cd /d "C:\\Doc Sites\\Restoria" && npm run renewals >> data\\renewals\\last-run.txt 2>&1');
});

test("every command a full set-up, disable and removal runs is one of the fixed list", async () => {
  const fixed = new Set(SCHEDULED_TASK_IDS.flatMap((id) => (["check", "create", "repair", "disable", "remove"] as const).map((action) => scriptOf(taskCommand(action, id, ROOT)))));
  const fake = fakeTaskScheduler(ROOT, { "fleet-health": "Ready", "client-backup": "Changed", renewals: "Disabled" });
  const current = await checkTasks(fake.run, ROOT);
  await setUpTasks(fake.run, ROOT, current);
  await disableTasks(fake.run, await checkTasks(fake.run, ROOT), ROOT);
  await removeTasks(fake.run, await checkTasks(fake.run, ROOT), ROOT);
  assert.ok(fake.commands.length > 10);
  for (const command of fake.commands) {
    assert.ok(fixed.has(scriptOf(command)), `not from the list: ${scriptOf(command)}`);
    assert.equal(command.command, "pwsh");
  }
});

test("the check reports each task's state: ready, disabled, missing, or changed when its action is not the documented one", async () => {
  const fake = fakeTaskScheduler(ROOT, { "fleet-health": "Ready", "fleet-health-digest": "Disabled", "client-backup": "Changed" });
  const reports = await checkTasks(fake.run, ROOT);
  assert.deepEqual(reports.map((report) => [report.id, report.state]), [
    ["fleet-health", "ready"],
    ["fleet-health-digest", "disabled"],
    ["client-backup", "changed"],
    ["renewals", "missing"],
  ]);
  assert.ok(fake.commands.every((command) => scriptOf(command).startsWith("$task = Get-ScheduledTask")), "the check only reads");
});

test("set-up creates the missing, repairs the changed and disabled, and leaves the ready ones alone", async () => {
  const fake = fakeTaskScheduler(ROOT, { "fleet-health": "Ready", "fleet-health-digest": "Disabled", "client-backup": "Changed" });
  const touched = await setUpTasks(fake.run, ROOT, await checkTasks(fake.run, ROOT));
  assert.deepEqual(touched, ["fleet-health-digest", "client-backup", "renewals"]);
  const writes = fake.commands.filter((command) => !scriptOf(command).startsWith("$task")).map(scriptOf);
  assert.equal(writes.length, 3);
  assert.ok(writes[0].endsWith("-Force | Out-Null") && writes[1].endsWith("-Force | Out-Null") && !writes[2].includes("$settings -Force"));
  assert.deepEqual((await checkTasks(fake.run, ROOT)).map((report) => report.state), ["ready", "ready", "ready", "ready"]);
});

test("a refused command stops with a Greek sentence; an unsafe folder or an unknown task is refused before any command runs", async () => {
  const fake = fakeTaskScheduler(ROOT, {}, /Register-ScheduledTask/);
  await assert.rejects(setUpTasks(fake.run, ROOT, await checkTasks(fake.run, ROOT)), (err: Error) => {
    assert.equal(err.message, "Τα Windows δεν εκτέλεσαν την εντολή για την προγραμματισμένη εργασία «Restoria fleet health». Δεν άλλαξε τίποτα που να φαίνεται· ελέγξτε την εργασία στο Task Scheduler.");
    return true;
  });
  assert.throws(() => taskCommand("create", "fleet-health", "C:\\a'; Remove-Item x; '"), /not allowed in a task command/);
  assert.throws(() => taskCommand("create", "fleet-health", 'C:\\a" & calc & "'), /not allowed/);
  // PowerShell reads the typographic quotes as quote marks too.
  assert.throws(() => taskCommand("create", "fleet-health", "C:\\Dr \u2018Name"), /not allowed/);
  assert.throws(() => taskCommand("create", "fleet-health", "C:\\Dr \u201CName\u201D"), /not allowed/);
  assert.throws(() => taskCommand("remove", "not-a-task" as ScheduledTaskId, ROOT), /unknown id/);
});
