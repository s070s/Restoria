/**
 * The real `PublishCommandRunner` of the publishing pipeline (plan 35, DESIGN §2, WP1): `git` and `gh` only — the
 * control plane never runs wrangler or npm (every Cloudflare call is `fetch`, `http.ts`).
 *
 * - `spawn` with `shell: false`: arguments go to the program as they are, never through a shell, so a slug or a
 *   commit message cannot inject a command (and a `.cmd`/`.bat` cannot be run at all on Windows — by design);
 * - a secret travels on stdin (`stdinSecret`, e.g. `gh secret set NAME` reads its value there), never in the
 *   arguments or the environment, and is registered with `redact()`;
 * - no prompt can hang a run: stdin is closed (or carries only the secret), `GIT_TERMINAL_PROMPT=0` and
 *   `GH_PROMPT_DISABLED=1`; a run longer than `timeoutMs` is killed with every process it started (`timedOut`,
 *   exit code 124) and answered at once, so a helper still holding the output pipes (git's `git-remote-https`, a
 *   credential helper) cannot keep the run, and the site's lock, waiting;
 * - it never throws for a failed command: a missing program is exit code 127, so callers have one path.
 *
 * `PublishCommand` extends the planners' `CommandInvocation` and `runCommand` is a `PublishCommandRunner`, so the
 * existing plans (`planRepoSeedCommands`, `planCommitCommands`, …) run through it unchanged; tests pass a fake.
 */
import { spawn, type ChildProcess } from "node:child_process";
import type { CommandInvocation, CommandResult } from "../provisioning/types";
import { GH_CREDENTIAL_HELPER_ARG } from "./audit-actions";
import { registerSecret } from "./redact";

export interface PublishCommand extends CommandInvocation {
  /** Written to the program's stdin, then stdin is closed. Never logged. */
  readonly stdinSecret?: string;
  /** Default `DEFAULT_COMMAND_TIMEOUT_MS`. */
  readonly timeoutMs?: number;
  /** Extra environment variables (added to this process's own). Values are never logged or audited (e.g. `GH_TOKEN`). */
  readonly env?: Readonly<Record<string, string>>;
}

export interface PublishCommandResult extends CommandResult {
  readonly timedOut: boolean;
}

export type PublishCommandRunner = (command: PublishCommand) => Promise<PublishCommandResult>;

const DEFAULT_COMMAND_TIMEOUT_MS = 120_000;
/** Output kept per stream; a program printing more is stopped (nothing this pipeline runs prints that much). */
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024;
export const EXIT_TIMED_OUT = 124;
export const EXIT_NOT_STARTED = 127;
/**
 * git signs in to github.com through `gh` for one command only: its own credential helpers are cleared, then
 * `gh auth git-credential` answers with the token in the command's `GH_TOKEN` (the settings' account, set by
 * `githubAccountRunner`), not with whichever account `gh` has as default. No token in an argument, no global git
 * setting changed.
 */
export const GH_CREDENTIAL_ARGS: readonly string[] = ["-c", "credential.helper=", "-c", GH_CREDENTIAL_HELPER_ARG];

/** Collects a stream's chunks up to `MAX_OUTPUT_BYTES`; `onOverflow` once past it. */
function collector(onOverflow: () => void): { add: (chunk: Buffer) => void; text: () => string } {
  const chunks: Buffer[] = [];
  let size = 0;
  return {
    add(chunk: Buffer) {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        onOverflow();
        return;
      }
      chunks.push(chunk);
    },
    text: () => Buffer.concat(chunks).toString("utf8"),
  };
}

/**
 * End `child` and every process it started. On Windows `kill()` ends only the program itself, and the helpers git
 * starts keep running with its output pipes, so the whole tree is ended with `taskkill /T /F` (by process id).
 */
function killTree(child: ChildProcess): void {
  if (process.platform !== "win32" || child.pid === undefined) {
    child.kill();
    return;
  }
  const killer = spawn("taskkill", ["/T", "/F", "/PID", String(child.pid)], { shell: false, windowsHide: true, stdio: "ignore" });
  // taskkill could not start (not on a normal Windows): end at least the program itself.
  killer.on("error", () => child.kill());
}

/** Run `command` to completion (or timeout); see the module comment. */
export function runCommand(command: PublishCommand): Promise<PublishCommandResult> {
  if (command.stdinSecret !== undefined) registerSecret(command.stdinSecret);
  const timeoutMs = command.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;

  return new Promise((resolvePromise) => {
    let settled = false;
    let timedOut = false;
    const finish = (exitCode: number, stdout: string, stderr: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ stdout, stderr, exitCode, timedOut });
    };

    let child: ChildProcess;
    try {
      child = spawn(command.command, [...command.args], {
        cwd: command.cwd,
        shell: false,
        windowsHide: true,
        env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GH_PROMPT_DISABLED: "1", ...command.env },
        stdio: [command.stdinSecret === undefined ? "ignore" : "pipe", "pipe", "pipe"],
      });
    } catch (err) {
      // e.g. EINVAL for a `.cmd` on Windows: not started, like a missing program.
      resolvePromise({ stdout: "", stderr: err instanceof Error ? err.message : String(err), exitCode: EXIT_NOT_STARTED, timedOut: false });
      return;
    }

    // Answer now with the output so far: a helper of the program may hold the pipes open long after (`killTree`).
    const abandon = (exitCode: number, note: string) => {
      if (settled) return;
      killTree(child);
      finish(exitCode, stdout.text(), `${stderr.text()}${note}`);
      child.stdout?.destroy();
      child.stderr?.destroy();
    };
    const stop = () => abandon(1, `\n(output over ${MAX_OUTPUT_BYTES} bytes: stopped)`);
    const stdout = collector(stop);
    const stderr = collector(stop);
    const timer = setTimeout(() => {
      timedOut = true;
      abandon(EXIT_TIMED_OUT, "");
    }, timeoutMs);

    child.stdout?.on("data", stdout.add);
    child.stderr?.on("data", stderr.add);
    child.on("error", (err) => finish(EXIT_NOT_STARTED, stdout.text(), err.message));
    child.on("close", (code) => finish(code ?? 1, stdout.text(), stderr.text()));
    if (child.stdin) {
      // A program that exits before reading its stdin must not crash this process with EPIPE.
      child.stdin.on("error", () => {});
      child.stdin.end(command.stdinSecret);
    }
  });
}
