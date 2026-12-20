/**
 * The GitHub sign-in window (RS-AUTO-04-a): the launcher's own visible step (`scripts/launch-editor.ps1 -RunStep
 * GhLogin`, which runs `gh auth login --web` with Greek instructions), opened from the editor so the Owner signs in
 * again after revoking the old access. The window is the Owner's: the editor neither reads nor waits for it; a later
 * step checks the login. On Windows a detached child gets its own console window.
 */
import { spawn } from "node:child_process";
import { join } from "node:path";
import { engineRoot } from "../lib/sites";

type Spawner = (command: string, args: readonly string[], options: { detached: boolean; stdio: "ignore"; windowsHide: boolean }) => { unref(): void };

let spawner: Spawner = (command, args, options) => spawn(command, args, options);

/** Tests replace the process start (`null` = the real one). */
export function setSpawnerForTests(fake: Spawner | null): void {
  spawner = fake ?? ((command, args, options) => spawn(command, args, options));
}

/** Windows PowerShell, which the launcher itself uses for its visible steps. */
function windowsPowerShell(): string {
  return join(process.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
}

/** Open the visible «Σύνδεση με το GitHub» window and return at once. */
export function openGithubSignInWindow(): void {
  const script = join(engineRoot(), "scripts", "launch-editor.ps1");
  const child = spawner(windowsPowerShell(), ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script, "-RunStep", "GhLogin"], {
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  child.unref();
}
