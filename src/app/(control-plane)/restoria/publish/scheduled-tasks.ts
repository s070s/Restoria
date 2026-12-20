/**
 * The Windows scheduled tasks the editor's runbook documents (RS-AUTO-15-b, `docs/developer/RUNBOOK` §2n, §2o, §2p):
 * the daily fleet check, its weekly digest, the daily encrypted client backup and the weekly renewals list. Create,
 * check, repair, disable and remove, each through a FIXED list of PowerShell commands (`pwsh -NoProfile -NonInteractive
 * -Command …`) run by `runCommand`.
 *
 * No text from the Owner reaches a command: a command is built only from the constants of `SCHEDULED_TASKS`, the Restoria
 * folder (the server's own working folder, refused when it holds a character that could end a quoted string) and a task
 * id that must be one of the table's. The tasks run as the signed-in user, only while he is signed in, and start as soon
 * as possible after a missed start; the output of each goes to `data\<folder>\last-run.txt`, as the runbook says.
 * The monthly USB backup task («Restoria backup», `docs/owner/OWNER-PC-BACKUP.md`) is not here: its destination is the
 * Owner's own USB drive.
 */
import { ui } from "@/lib/ui-text";
import { publishError } from "./errors";
import type { PublishCommand, PublishCommandRunner } from "./run-command";

export const SCHEDULED_TASK_IDS = ["fleet-health", "fleet-health-digest", "client-backup", "renewals"] as const;
export type ScheduledTaskId = (typeof SCHEDULED_TASK_IDS)[number];

type Schedule = { readonly kind: "daily"; readonly at: string } | { readonly kind: "weekly"; readonly day: "Monday"; readonly at: string };

interface ScheduledTaskSpec {
  readonly id: ScheduledTaskId;
  /** The task's name in Task Scheduler (§2n, §2o); the renewals task's name is this module's choice (§2p names none). */
  readonly name: string;
  /** What `npm run` is given. */
  readonly npmArguments: string;
  /** The folder under `data\` that holds the task's `last-run.txt`. */
  readonly logFolder: string;
  readonly schedule: Schedule;
}

export const SCHEDULED_TASKS: readonly ScheduledTaskSpec[] = [
  { id: "fleet-health", name: "Restoria fleet health", npmArguments: "fleet-health", logFolder: "fleet-health", schedule: { kind: "daily", at: "09:00" } },
  { id: "fleet-health-digest", name: "Restoria fleet health digest", npmArguments: "fleet-health -- --digest", logFolder: "fleet-health", schedule: { kind: "weekly", day: "Monday", at: "09:05" } },
  { id: "client-backup", name: "Restoria client backup", npmArguments: "client-backup", logFolder: "client-backup", schedule: { kind: "daily", at: "09:10" } },
  { id: "renewals", name: "Restoria renewals", npmArguments: "renewals", logFolder: "renewals", schedule: { kind: "weekly", day: "Monday", at: "09:10" } },
];

/** What a task is, as a reader sees it. `changed`: it exists but its action is not the documented one (repair it). */
export type ScheduledTaskState = "ready" | "running" | "disabled" | "missing" | "changed" | "unknown";

export interface ScheduledTaskReport {
  readonly id: ScheduledTaskId;
  readonly name: string;
  readonly state: ScheduledTaskState;
}

const SEPARATOR = "|";
const PWSH_ARGUMENTS = ["-NoProfile", "-NonInteractive", "-Command"] as const;
const COMMAND_TIMEOUT_MS = 60_000;
/** A folder name that cannot end a quoted string or start a variable in cmd or PowerShell (which also reads the Unicode quotes U+2018 to U+201F as quote marks). */
const SAFE_ROOT = /^[^"'`$%\r\n\0‘-‟]+$/;

function specOf(id: ScheduledTaskId): ScheduledTaskSpec {
  const spec = SCHEDULED_TASKS.find((entry) => entry.id === id);
  if (!spec) throw new Error(`scheduled task: unknown id "${String(id)}"`);
  return spec;
}

function checkedRoot(root: string): string {
  if (!SAFE_ROOT.test(root)) throw new Error("scheduled task: the Restoria folder holds a character that is not allowed in a task command");
  return root;
}

/** What the task's action is given: the runbook's `/c cd /d "<folder>" && npm run … >> data\…\last-run.txt 2>&1`. */
export function taskArguments(id: ScheduledTaskId, root: string): string {
  const spec = specOf(id);
  return `/c cd /d "${checkedRoot(root)}" && npm run ${spec.npmArguments} >> data\\${spec.logFolder}\\last-run.txt 2>&1`;
}

function triggerOf(schedule: Schedule): string {
  return schedule.kind === "daily" ? `New-ScheduledTaskTrigger -Daily -At ${schedule.at}` : `New-ScheduledTaskTrigger -Weekly -DaysOfWeek ${schedule.day} -At ${schedule.at}`;
}

function pwsh(purpose: string, script: string): PublishCommand {
  return { command: "pwsh", args: [...PWSH_ARGUMENTS, script], purpose, timeoutMs: COMMAND_TIMEOUT_MS };
}

/** Register (or, with `replace`, re-register) the task and make sure the folder of its log exists. */
function registerCommand(id: ScheduledTaskId, root: string, replace: boolean): PublishCommand {
  const spec = specOf(id);
  const script = [
    `New-Item -ItemType Directory -Force -Path '${checkedRoot(root)}\\data\\${spec.logFolder}' | Out-Null`,
    `$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument '${taskArguments(id, root)}'`,
    `$trigger = ${triggerOf(spec.schedule)}`,
    "$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable",
    `Register-ScheduledTask -TaskName '${spec.name}' -Action $action -Trigger $trigger -Settings $settings${replace ? " -Force" : ""} | Out-Null`,
  ].join("; ");
  return pwsh(replace ? `repair the scheduled task ${spec.name}` : `create the scheduled task ${spec.name}`, script);
}

/** The five commands of one task, built only from the table and `root`. */
export function taskCommand(action: "check" | "create" | "repair" | "disable" | "remove", id: ScheduledTaskId, root: string): PublishCommand {
  const { name } = specOf(id);
  switch (action) {
    case "check":
      return pwsh(
        `check the scheduled task ${name}`,
        `$task = Get-ScheduledTask -TaskName '${name}' -ErrorAction SilentlyContinue; if ($task) { $task.State.ToString() + '${SEPARATOR}' + $task.Actions[0].Arguments } else { 'Missing${SEPARATOR}' }`,
      );
    case "create":
      return registerCommand(id, root, false);
    case "repair":
      return registerCommand(id, root, true);
    case "disable":
      return pwsh(`disable the scheduled task ${name}`, `Disable-ScheduledTask -TaskName '${name}' | Out-Null`);
    case "remove":
      return pwsh(`remove the scheduled task ${name}`, `Unregister-ScheduledTask -TaskName '${name}' -Confirm:$false`);
  }
}

const STATE_OF_WORD: Readonly<Record<string, ScheduledTaskState>> = { ready: "ready", running: "running", queued: "ready", disabled: "disabled", missing: "missing" };

/** One line of the check command (`State|Arguments`) as a state; an action that is not the documented one is `changed`. */
export function stateOfCheckLine(line: string, id: ScheduledTaskId, root: string): ScheduledTaskState {
  const separator = line.indexOf(SEPARATOR);
  if (separator < 0) return "unknown";
  const state = STATE_OF_WORD[line.slice(0, separator).trim().toLowerCase()] ?? "unknown";
  if (state === "missing" || state === "unknown") return state;
  return line.slice(separator + 1).trim() === taskArguments(id, root) ? state : "changed";
}

const COMMAND_FAILED_SENTENCE = "Τα Windows δεν εκτέλεσαν την εντολή για την προγραμματισμένη εργασία «{name}». Δεν άλλαξε τίποτα που να φαίνεται· ελέγξτε την εργασία στο Task Scheduler.";

async function runChecked(run: PublishCommandRunner, command: PublishCommand, name: string): Promise<string> {
  const result = await run(command);
  if (result.exitCode !== 0 || result.timedOut) throw publishError("checks_failed", { reason: "scheduled_task_command", exitCode: result.exitCode }, ui(COMMAND_FAILED_SENTENCE, { name }));
  return result.stdout;
}

/** Each task's state, read only. */
export async function checkTasks(run: PublishCommandRunner, root: string): Promise<ScheduledTaskReport[]> {
  const reports: ScheduledTaskReport[] = [];
  for (const spec of SCHEDULED_TASKS) {
    const stdout = await runChecked(run, taskCommand("check", spec.id, root), spec.name);
    reports.push({ id: spec.id, name: spec.name, state: stateOfCheckLine(stdout.trim().split(/\r?\n/)[0] ?? "", spec.id, root) });
  }
  return reports;
}

/** Create the missing tasks and re-register the changed or disabled ones; the others are left alone. Returns the ids touched. */
export async function setUpTasks(run: PublishCommandRunner, root: string, current: readonly ScheduledTaskReport[]): Promise<ScheduledTaskId[]> {
  const touched: ScheduledTaskId[] = [];
  for (const report of current) {
    if (report.state === "missing") await runChecked(run, taskCommand("create", report.id, root), report.name);
    else if (report.state === "changed" || report.state === "disabled" || report.state === "unknown") await runChecked(run, taskCommand("repair", report.id, root), report.name);
    else continue;
    touched.push(report.id);
  }
  return touched;
}

/** Disable every task that exists (a missing one has nothing to disable). Returns the ids touched. */
export async function disableTasks(run: PublishCommandRunner, current: readonly ScheduledTaskReport[], root: string): Promise<ScheduledTaskId[]> {
  const present = current.filter((report) => report.state !== "missing" && report.state !== "disabled");
  for (const report of present) await runChecked(run, taskCommand("disable", report.id, root), report.name);
  return present.map((report) => report.id);
}

/** Remove every task that exists. Returns the ids removed. */
export async function removeTasks(run: PublishCommandRunner, current: readonly ScheduledTaskReport[], root: string): Promise<ScheduledTaskId[]> {
  const present = current.filter((report) => report.state !== "missing");
  for (const report of present) await runChecked(run, taskCommand("remove", report.id, root), report.name);
  return present.map((report) => report.id);
}

/** The Restoria folder the tasks run in: the server's own working folder. */
export function restoriaRoot(): string {
  return process.cwd();
}
