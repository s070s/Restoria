/**
 * Open a file with this computer's default program for its kind (plan 39 task 6: an `.eml` draft opens in the
 * Owner's mail program). Windows: `cmd /c start "" "<file>"`; macOS `open`; Linux `xdg-open`. Each hands the file
 * to its program and ends: an error or an exit code other than 0 means it did not open. The program is left running
 * on its own (`detached`). The starter is a parameter, so a test starts nothing.
 */
import { spawn } from "node:child_process";

export interface OpenCommand {
  readonly command: string;
  readonly args: readonly string[];
  /** Windows: the command line is passed as written (`start` needs its own quotes). */
  readonly verbatim: boolean;
}

/** Whether the file was handed to its program; `reason` (for the log only) when it was not. */
type OpenResult = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export type CommandStarter = (command: OpenCommand) => Promise<OpenResult>;

/** A starter still running after this long has handed the file over (an `open` that waits for its program). */
const OPEN_WAIT_MS = 10_000;

/** The command that opens `file`; the path comes from the editor's own data folder, which never holds a `"`. */
export function openCommand(file: string, platform: NodeJS.Platform = process.platform): OpenCommand {
  if (file.includes('"')) throw new Error("open-file: a path with a quote is refused");
  // `cmd /c` expands `%NAME%` even inside quotes, so a path with a `%` would reach another file (AUD-17-e-001).
  if (platform === "win32" && file.includes("%")) throw new Error("open-file: a path with a percent sign is refused on Windows");
  if (platform === "win32") return { command: "cmd.exe", args: ["/d", "/s", "/c", `start "" "${file}"`], verbatim: true };
  if (platform === "darwin") return { command: "open", args: [file], verbatim: false };
  return { command: "xdg-open", args: [file], verbatim: false };
}

const startDetached: CommandStarter = (command) =>
  new Promise((resolve) => {
    const child = spawn(command.command, [...command.args], { detached: true, stdio: "ignore", windowsHide: true, windowsVerbatimArguments: command.verbatim });
    child.unref();
    const timer = setTimeout(() => resolve({ ok: true }), OPEN_WAIT_MS);
    child.once("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, reason: err.message });
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0 ? { ok: true } : { ok: false, reason: `exit code ${code}` });
    });
  });

export async function openWithDefaultProgram(file: string, start: CommandStarter = startDetached, platform: NodeJS.Platform = process.platform): Promise<OpenResult> {
  let command: OpenCommand;
  try {
    command = openCommand(file, platform);
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
  return start(command);
}
