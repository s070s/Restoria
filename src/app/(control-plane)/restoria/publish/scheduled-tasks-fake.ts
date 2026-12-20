/**
 * A fake Windows Task Scheduler for tests (RS-AUTO-15-b): a command runner that answers the fixed commands of
 * `scheduled-tasks.ts` from a table of task states, changes the table the way the real command would, and records every
 * command it was given. Nothing is run; only tests import it.
 */
import { SCHEDULED_TASKS, taskArguments, type ScheduledTaskId } from "./scheduled-tasks";
import type { PublishCommand, PublishCommandResult, PublishCommandRunner } from "./run-command";

export type FakeTaskState = "Ready" | "Disabled" | "Missing" | "Changed";

const ok = (stdout = ""): PublishCommandResult => ({ stdout, stderr: "", exitCode: 0, timedOut: false });

/** The script of a command, which is the last argument of `pwsh … -Command <script>`. */
export const scriptOf = (command: PublishCommand): string => command.args[command.args.length - 1];

export function fakeTaskScheduler(root: string, initial: Partial<Record<ScheduledTaskId, FakeTaskState>> = {}, failOn?: RegExp): { run: PublishCommandRunner; commands: PublishCommand[]; states: Record<string, FakeTaskState> } {
  const commands: PublishCommand[] = [];
  const states: Record<string, FakeTaskState> = Object.fromEntries(SCHEDULED_TASKS.map((spec) => [spec.name, initial[spec.id] ?? "Missing"]));
  const run: PublishCommandRunner = async (command) => {
    commands.push(command);
    const script = scriptOf(command);
    if (failOn?.test(script)) return { stdout: "", stderr: "denied", exitCode: 1, timedOut: false };
    const spec = SCHEDULED_TASKS.find((entry) => script.includes(`-TaskName '${entry.name}'`));
    if (!spec) throw new Error(`unexpected command: ${script}`);
    const state = states[spec.name];
    if (script.startsWith("$task = Get-ScheduledTask")) {
      if (state === "Missing") return ok("Missing|\r\n");
      const args = state === "Changed" ? "/c something else" : taskArguments(spec.id, root);
      return ok(`${state === "Changed" ? "Ready" : state}|${args}\r\n`);
    }
    if (script.includes("Register-ScheduledTask")) states[spec.name] = "Ready";
    else if (script.startsWith("Disable-ScheduledTask")) states[spec.name] = "Disabled";
    else if (script.startsWith("Unregister-ScheduledTask")) states[spec.name] = "Missing";
    else throw new Error(`unexpected command: ${script}`);
    return ok();
  };
  return { run, commands, states };
}
