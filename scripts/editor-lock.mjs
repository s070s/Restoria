/**
 * One editor per port (plan 41): `npm run editor` holds a small lock file while it builds and serves, so a second
 * double-click on the «Restoria» icon never starts a second build next to the first one.
 *
 * The file is `.restoria-editor-<port>.lock` in the program folder (gitignored) and holds only the process id of
 * the editor that owns it. Not inside `.next-editor/`: `next build` empties that folder when it starts. The
 * launcher (scripts/launch-editor.ps1) reads the same file: a live owner means «the editor is on its way, wait for
 * it». A file whose process is gone (the window was closed, the computer restarted) is stale and taken over, and so
 * is one whose process id now belongs to another program (Windows reuses ids after a restart; plan 53 CODE-008):
 * only a node process counts as the owner, the launcher's own rule.
 *
 * Plain node; `src/lib/editor-lock.test.ts` runs it on a temp folder with a fake «is this process alive» check.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** The lock file's name for one port; the launcher spells out the same name for port 3200. */
export function editorLockFileName(port) {
  return `.restoria-editor-${port}.lock`;
}

export function editorLockFile(root, port) {
  return join(root, editorLockFileName(port));
}

/** True while the process exists. `EPERM` means it exists but belongs to someone else, which still counts. */
export function isProcessAlive(processId) {
  try {
    process.kill(processId, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** The program name of a node process, as `tasklist` ("node.exe") or `ps` ("node") prints it. */
const NODE_PROGRAM_NAME = /^node(\.exe)?$/i;

/**
 * The program running as `processId` («node.exe», «chrome.exe»), "" when none runs, or null when it cannot be told
 * (the listing program failed). Windows: `tasklist`; elsewhere: `ps`.
 */
function processProgramName(processId) {
  const windows = process.platform === "win32";
  const listing = windows
    ? spawnSync("tasklist", ["/FI", `PID eq ${processId}`, "/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true })
    : spawnSync("ps", ["-p", String(processId), "-o", "args="], { encoding: "utf8" });
  if (listing.error || typeof listing.stdout !== "string") return null;
  const output = listing.stdout.trim();
  // `args`, not `comm`: on Linux `comm` is the main thread's name («MainThread» under recent Node), not the program.
  if (!windows) return (output.split(/\s+/)[0] ?? "").split("/").at(-1) ?? "";
  // A row is `"node.exe","4100",…`; with no such process tasklist prints an «INFO:» line instead.
  const row = /^"([^"]*)","(\d+)"/.exec(output);
  return row && Number(row[2]) === processId ? row[1] : "";
}

/**
 * True while `processId` is a live node process: the only kind that can own the lock. A live process of another
 * program holds an id Windows reused, so its lock is stale. When the program cannot be told, alive is enough.
 */
export function isEditorProcessAlive(processId, programName = processProgramName) {
  if (!isProcessAlive(processId)) return false;
  const name = programName(processId);
  if (name === null) return true;
  return NODE_PROGRAM_NAME.test(name);
}

/** The process id written in the lock file, or 0 when there is no file or it holds no number. */
export function readLockOwner(lockFile) {
  let text;
  try {
    text = readFileSync(lockFile, "utf8").trim();
  } catch {
    return 0;
  }
  if (!/^\d+$/.test(text)) return 0;
  return Number(text);
}

/** Creates the lock file only when none exists (`wx`), so two editors starting at once cannot both win. */
function tryCreateLock(lockFile, processId) {
  try {
    writeFileSync(lockFile, String(processId), { flag: "wx" });
    return true;
  } catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  }
}

/**
 * Takes the lock for `processId`. `{ taken: true }`, or `{ taken: false, owner }` when another live editor holds it.
 * A stale lock (its process is gone or is no node process, or the file holds no number) is removed and taken over.
 */
export function takeEditorLock(lockFile, processId = process.pid, isAlive = isEditorProcessAlive) {
  if (tryCreateLock(lockFile, processId)) return { taken: true };

  const owner = readLockOwner(lockFile);
  if (owner === processId) return { taken: true };
  if (owner !== 0 && isAlive(owner)) return { taken: false, owner };

  rmSync(lockFile, { force: true });
  if (tryCreateLock(lockFile, processId)) return { taken: true };
  // Another editor took the stale lock in the same moment.
  return { taken: false, owner: readLockOwner(lockFile) };
}

const LOCK_FILE_PATTERN = /^\.restoria-editor-(\d+)\.lock$/;

/**
 * The live editors on other ports than `port`: `{ port, owner }` for each lock file in `root` whose owner is alive.
 * The lock is per port but `.next-editor/` is one folder for all of them (AUD-17-b-001).
 */
export function otherLiveEditors(root, port, isAlive = isEditorProcessAlive) {
  const editors = [];
  for (const name of readdirSync(root)) {
    const match = LOCK_FILE_PATTERN.exec(name);
    if (!match) continue;
    const otherPort = Number(match[1]);
    if (otherPort === port) continue;
    const owner = readLockOwner(join(root, name));
    if (owner !== 0 && isAlive(owner)) editors.push({ port: otherPort, owner });
  }
  return editors;
}

/** Removes the lock file, but only while it is still this process's own. */
export function releaseEditorLock(lockFile, processId = process.pid) {
  if (readLockOwner(lockFile) !== processId) return;
  rmSync(lockFile, { force: true });
}
