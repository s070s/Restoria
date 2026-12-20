/**
 * One editor per port (plan 41, scripts/editor-lock.mjs): a second `npm run editor` (a second double-click on the
 * icon) never builds next to the first; a lock left by a closed window is taken over. The launcher reads the same
 * file name and the editor's marker header.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  editorLockFile,
  editorLockFileName,
  isEditorProcessAlive,
  isProcessAlive,
  otherLiveEditors,
  readLockOwner,
  releaseEditorLock,
  takeEditorLock,
} from "../../scripts/editor-lock.mjs";
import { EDITOR_MARKER_HEADER } from "./editor-mode";

const EDITOR_PORT = 3200;
const FIRST_EDITOR = 4100;
const SECOND_EDITOR = 4200;

let folder = "";
let lockFile = "";
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "restoria-editor-lock-"));
  lockFile = editorLockFile(folder, EDITOR_PORT);
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const alive = () => true;
const gone = () => false;

describe("the editor lock", () => {
  it("is one file per port, outside .next-editor (which next build empties)", () => {
    assert.equal(editorLockFileName(EDITOR_PORT), ".restoria-editor-3200.lock");
    assert.equal(lockFile, join(folder, ".restoria-editor-3200.lock"));
    assert.notEqual(editorLockFileName(3300), editorLockFileName(EDITOR_PORT), "the E2E editor on 3300 has its own");
  });

  it("goes to the first editor, which writes its process id", () => {
    assert.deepEqual(takeEditorLock(lockFile, FIRST_EDITOR, alive), { taken: true });
    assert.equal(readFileSync(lockFile, "utf8"), String(FIRST_EDITOR));
    assert.equal(readLockOwner(lockFile), FIRST_EDITOR);
  });

  it("refuses a second editor while the first one lives", () => {
    takeEditorLock(lockFile, FIRST_EDITOR, alive);
    assert.deepEqual(takeEditorLock(lockFile, SECOND_EDITOR, alive), { taken: false, owner: FIRST_EDITOR });
    assert.equal(readLockOwner(lockFile), FIRST_EDITOR);
  });

  it("takes over a stale lock: its process is gone, or the file holds no number", () => {
    takeEditorLock(lockFile, FIRST_EDITOR, alive);
    assert.deepEqual(takeEditorLock(lockFile, SECOND_EDITOR, gone), { taken: true });
    assert.equal(readLockOwner(lockFile), SECOND_EDITOR);

    writeFileSync(lockFile, "not a number");
    assert.equal(readLockOwner(lockFile), 0);
    assert.deepEqual(takeEditorLock(lockFile, FIRST_EDITOR, alive), { taken: true });
    assert.equal(readLockOwner(lockFile), FIRST_EDITOR);
  });

  it("is released only by its owner", () => {
    takeEditorLock(lockFile, FIRST_EDITOR, alive);
    releaseEditorLock(lockFile, SECOND_EDITOR);
    assert.equal(existsSync(lockFile), true, "another process cannot remove it");
    releaseEditorLock(lockFile, FIRST_EDITOR);
    assert.equal(existsSync(lockFile), false);
    releaseEditorLock(lockFile, FIRST_EDITOR);
  });

  it("knows this process is alive and a made-up one is not", () => {
    assert.equal(isProcessAlive(process.pid), true);
    assert.equal(isProcessAlive(2 ** 30), false);
  });

  it("counts only a live node process as the owner: Windows reuses ids after a restart (plan 53 CODE-008)", () => {
    assert.equal(isEditorProcessAlive(process.pid), true, "this test runs in node");
    assert.equal(isEditorProcessAlive(process.pid, () => "chrome.exe"), false);
    assert.equal(isEditorProcessAlive(process.pid, () => null), true, "a program that cannot be told: alive is enough");
    assert.equal(isEditorProcessAlive(2 ** 30, () => "node.exe"), false);

    writeFileSync(lockFile, String(process.pid));
    const reusedId = (processId: number) => isEditorProcessAlive(processId, () => "chrome.exe");
    assert.deepEqual(takeEditorLock(lockFile, SECOND_EDITOR, reusedId), { taken: true });
    assert.equal(readLockOwner(lockFile), SECOND_EDITOR);
  });

  it("is let go when the editor's window closes (SIGHUP, SIGBREAK), not only on a normal exit", () => {
    const editor = readFileSync("scripts/editor.mjs", "utf8");
    assert.ok(editor.includes('const WINDOW_CLOSE_SIGNALS = ["SIGHUP", "SIGBREAK"];'));
    assert.match(editor, /for \(const signal of WINDOW_CLOSE_SIGNALS\) \{\s+process\.on\(signal, \(\) => releaseEditorLock\(lockFile\)\);/);
  });
});

describe("one build folder for all ports (AUD-17-b-001, AUD-17-b-003)", () => {
  const editor = readFileSync("scripts/editor.mjs", "utf8");

  it("`otherLiveEditors` lists live editors on other ports only", () => {
    writeFileSync(editorLockFile(folder, 3200), String(FIRST_EDITOR));
    writeFileSync(editorLockFile(folder, 3300), String(SECOND_EDITOR));
    writeFileSync(editorLockFile(folder, 3400), String(SECOND_EDITOR + 1));
    writeFileSync(join(folder, "unrelated.lock"), String(SECOND_EDITOR));
    const goneOwner = (processId: number) => processId !== SECOND_EDITOR + 1;

    assert.deepEqual(otherLiveEditors(folder, 3200, goneOwner), [{ port: 3300, owner: SECOND_EDITOR }]);
    assert.deepEqual(otherLiveEditors(folder, 3300, goneOwner), [{ port: 3200, owner: FIRST_EDITOR }]);
    assert.deepEqual(otherLiveEditors(folder, 3500, gone), []);
  });

  it("`main` takes the lock before anything is built, and the refusal names the port and the address", () => {
    const main = editor.slice(editor.indexOf("function main"));
    const lockAt = main.indexOf("holdEditorLock(port)");
    assert.ok(lockAt !== -1, "main holds the lock");
    for (const later of ["ensureMediaSizes(", "writeFonts(", "buildWhenChanged(", "serve("]) {
      assert.ok(lockAt < main.indexOf(later), `the lock comes before ${later}`);
    }
    assert.ok(
      editor.includes("is already starting or running on port ${port}; open http://${LOOPBACK_ADDRESS}:${port}/restoria"),
      "the refusal names the port and the address",
    );
  });

  it("a rebuild is refused while another editor serves the build", () => {
    const build = editor.slice(editor.indexOf("function buildWhenChanged"), editor.indexOf("const ENABLE_EXTENDED_FLAGS"));
    const needsBuildAt = build.indexOf("needsBuild(");
    const otherEditorsAt = build.indexOf("otherLiveEditors(root, port)");
    assert.ok(needsBuildAt !== -1 && otherEditorsAt > needsBuildAt, "checked after needsBuild");
    assert.ok(otherEditorsAt < build.indexOf("clearStamp("), "checked before the stamp is cleared");
  });
});

describe("the editor's console output", () => {
  const editor = readFileSync("scripts/editor.mjs", "utf8");

  it("goes through the launcher (piped and forwarded), so a text selection in the window cannot freeze the server", () => {
    assert.ok(editor.includes('stdio: ["inherit", "pipe", "pipe"]'), "the server's output is piped");
    assert.match(editor, /child\.stdout\?\.on\("data", \(chunk\) => process\.stdout\.write\(chunk\)\)/);
    assert.match(editor, /child\.stderr\?\.on\("data", \(chunk\) => process\.stderr\.write\(chunk\)\)/);
    assert.ok(!editor.slice(editor.indexOf("function main")).includes('stdio: "inherit"'), "no server is started with inherited output");
  });

  it("switches QuickEdit off once at the start (a blocked launcher would stop reading the pipe), and never fails the start for it", () => {
    assert.match(editor, /ENABLE_EXTENDED_FLAGS = 0x80;/);
    assert.match(editor, /ENABLE_QUICK_EDIT_MODE = 0x40;/);
    assert.ok(editor.includes("SetConsoleMode") && editor.includes("GetStdHandle"));
    // The lock comes first (AUD-17-b-002): a refused second start never runs the helper.
    assert.match(editor, /function main\(\) \{\s+applyWindowTitle\(\);[\s\S]*?holdEditorLock\(port\);\s+turnQuickEditOff\(\);/);
    const helper = editor.slice(editor.indexOf("function turnQuickEditOff"), editor.indexOf("function forwardServerOutput"));
    assert.ok(helper.includes('stdio: "inherit"'), "the helper shares this console");
    assert.ok(!helper.includes("process.exit") && !helper.includes("stop("), "a failure is a line, not a stop");
  });

  it("ends with the server's `close`, after its last output was read", () => {
    assert.match(editor, /child\.on\("close", \(code\) => \{\s+process\.exit\(code \?\? 1\);/);
    assert.ok(!/child\.on\("exit"/.test(editor));
  });
});

describe("the launcher's side", () => {
  const launcher = readFileSync("scripts/launch-editor.ps1", "utf8");

  it("reads the same lock file name and checks the editor's marker header", () => {
    assert.ok(launcher.includes(`'${editorLockFileName(EDITOR_PORT)}'`), "the lock file name");
    assert.ok(launcher.includes(`'${EDITOR_MARKER_HEADER}'`), "the marker header");
  });

  it("checks winget's exit code and the installed packages", () => {
    assert.match(launcher, /-Wait -PassThru/);
    assert.match(launcher, /scripts\\installed-packages\.mjs/);
  });
});
