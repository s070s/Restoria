#!/usr/bin/env node
/**
 * `npm run editor`: the local editor (plan 34) on 127.0.0.1:3200, served from a production build (plan 37, A-1):
 * minified React, every render done once, no development overlay — typing stays quick on a low-spec laptop.
 *
 *   1. Writes the generated inputs the development server has: fonts (its `predev`), media sizes when missing.
 *   2. Builds the editor into `.next-editor/` (`RESTORIA_EDITOR_BUILD=1`, see next.config.ts and
 *      src/lib/editor-mode.ts), only when the content of a source file or a build variable changed since the last
 *      successful editor build (scripts/editor-build-stamp.mjs). The first start, and the first after an engine
 *      update, builds for a few minutes; later starts take seconds. `node scripts/e2e-editor.mjs` never builds: it
 *      tests the editor this script serves.
 *   3. Serves it with `next start` on the loopback address, with `RESTORIA_EDITOR=1` (the bare `/` opens the
 *      dashboard, src/lib/root-target.ts).
 *
 * `npm run editor:dev` (`--dev`) is the development server instead (`npm run dev` on the same port): code changes
 * show without a rebuild, for engine work, but every render is several times slower.
 * `--port <n>` serves on another port (tests use 3300; the operator's editor is always 3200).
 *
 * One editor per port (plan 41): it holds `.restoria-editor-<port>.lock` (scripts/editor-lock.mjs) from the start of
 * the build until it stops, so a second start (a second double-click on the icon) stops at once instead of building
 * next to the first. A lock left by a closed window is taken over. The lock comes first, before QuickEdit is switched
 * off and before anything is built. The build folder `.next-editor/` is one for all ports: `--port` reuses an
 * up-to-date build, but a start that must rebuild stops while an editor on another port runs (`next build` empties
 * the folder that editor serves).
 *
 * The client build (`npm run build`, scripts/build-client.mjs) is not affected: its own `.next`/`out` folders, the
 * control plane stashed, a static export.
 *
 * `npm` is `npm.cmd` on Windows, which Node starts only through a shell; the development command is fixed and the
 * port a checked number, so nothing from outside reaches that shell. `next` itself is started with this same node.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITOR_BUILD_FLAG, EDITOR_DIST_DIR, EDITOR_FLAG } from "../src/lib/editor-mode.ts";
import { clearStamp, needsBuild, sourcesFingerprint, writeStamp } from "./editor-build-stamp.mjs";
import { editorLockFile, otherLiveEditors, releaseEditorLock, takeEditorLock } from "./editor-lock.mjs";

const EDITOR_PORT = 3200;
const LOWEST_PORT = 1024;
const HIGHEST_PORT = 65535;
const LOOPBACK_ADDRESS = "127.0.0.1";
// The double-click launcher (scripts/launch-editor.ps1) names the minimized window through this variable.
const WINDOW_TITLE_VARIABLE = "RESTORIA_WINDOW_TITLE";
const TITLE_REFRESH_MILLISECONDS = 1000;
/**
 * Closing the window sends SIGHUP (Ctrl+Break: SIGBREAK), and Windows ends node soon after without its `exit` event:
 * the lock is let go at once and the server ended (plan 53 CODE-008).
 */
const WINDOW_CLOSE_SIGNALS = ["SIGHUP", "SIGBREAK"];

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const buildFolder = join(root, EDITOR_DIST_DIR);
const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
const tsxCli = join(root, "node_modules", "tsx", "dist", "cli.mjs");
const controlPlaneFolder = join(root, "src", "app", "(control-plane)");
// `next build` rewrites this gitignored file to point at its own folder; put back so `tsc` keeps reading `.next`.
const nextTypesFile = join(root, "next-env.d.ts");

/** Reads `--dev` and `--port <n>`; stops with a message on a bad port. */
function readOptions(argumentsList) {
  const development = argumentsList.includes("--dev");
  const portIndex = argumentsList.indexOf("--port");
  if (portIndex === -1) return { development, port: EDITOR_PORT };

  const port = Number(argumentsList[portIndex + 1]);
  if (!Number.isInteger(port) || port < LOWEST_PORT || port > HIGHEST_PORT) {
    stop(`editor: --port needs a whole number from ${LOWEST_PORT} to ${HIGHEST_PORT}.`);
  }
  return { development, port };
}

/**
 * Puts the launcher's title on this console window. `next build` and `next start` rename the shared window
 * themselves, so it is set again after each build and every second while the server runs.
 */
function applyWindowTitle() {
  const title = process.env[WINDOW_TITLE_VARIABLE];
  if (title) process.title = title;
}

function stop(message) {
  console.error(message);
  process.exit(1);
}

/** Runs one node script to the end in this checkout; stops the launcher when it fails. */
function runNode(argumentsList, environment, label) {
  const result = spawnSync(process.execPath, argumentsList, { cwd: root, stdio: "inherit", env: environment });
  if (result.error) throw result.error;
  applyWindowTitle();
  if (result.status !== 0) stop(`editor: ${label} failed (exit code ${result.status}).`);
}

/** The media sizes file every build imports (normally made by the install's `postinstall`; only when missing). */
function ensureMediaSizes(environment) {
  runNode([join(root, "scripts", "ensure-generated-media-dimensions.mjs")], environment, "media sizes");
}

/** The fonts file `npm run dev` writes in its `predev`. */
function writeFonts(environment) {
  runNode([tsxCli, join(root, "scripts", "generate-fonts.mjs")], environment, "font generation");
}

/** Builds the editor when its sources changed since the last build. */
function buildWhenChanged(environment, port) {
  // An interrupted client build leaves the control plane in `.control-plane-stash/` (scripts/build-client.mjs).
  if (!existsSync(controlPlaneFolder)) {
    stop("editor: src/app/(control-plane) is missing — move .control-plane-stash back to src/app/(control-plane) first.");
  }

  const fingerprint = sourcesFingerprint(root, environment);
  if (!needsBuild(buildFolder, fingerprint)) {
    console.log("editor: the build in .next-editor is up to date.");
    return;
  }

  // The lock is per port but `.next-editor/` is one folder, and `next build` empties it under a running editor (AUD-17-b-001).
  const [servingEditor] = otherLiveEditors(root, port);
  if (servingEditor) {
    stop(`editor: the editor build in .next-editor must be rebuilt, but the editor on port ${servingEditor.port} (process ${servingEditor.owner}) is serving it; stop that editor first, then start this one again.`);
  }

  console.log("editor: building the editor (the first time takes a few minutes; later starts reuse the build)…");
  // No stamp while building: a build that fails or is closed halfway is built again on the next start.
  clearStamp(buildFolder);
  const savedTypesFile = existsSync(nextTypesFile) ? readFileSync(nextTypesFile) : null;
  try {
    runNode([nextBin, "build"], environment, "the editor build");
  } finally {
    if (savedTypesFile) writeFileSync(nextTypesFile, savedTypesFile);
  }
  writeStamp(buildFolder, fingerprint);
}

const ENABLE_EXTENDED_FLAGS = 0x80;
const ENABLE_QUICK_EDIT_MODE = 0x40;
const STD_INPUT_HANDLE = -10;
const QUICK_EDIT_SWITCH_TIMEOUT_MILLISECONDS = 20_000;
/** PowerShell that clears QuickEdit on the console it shares (`GetStdHandle(-10)` is its inherited console input). */
const QUICK_EDIT_OFF_SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  "$api = '[DllImport(\"kernel32.dll\")] public static extern IntPtr GetStdHandle(int n); [DllImport(\"kernel32.dll\")] public static extern bool GetConsoleMode(IntPtr h, out uint m); [DllImport(\"kernel32.dll\")] public static extern bool SetConsoleMode(IntPtr h, uint m);'",
  "Add-Type -MemberDefinition $api -Name Console -Namespace Restoria",
  `$handle = [Restoria.Console]::GetStdHandle(${STD_INPUT_HANDLE})`,
  "$mode = [uint32]0",
  "if (-not [Restoria.Console]::GetConsoleMode($handle, [ref]$mode)) { exit 2 }",
  `$wanted = [uint32](([int64]$mode -band (0xFFFFFFFFL -bxor ${ENABLE_QUICK_EDIT_MODE})) -bor ${ENABLE_EXTENDED_FLAGS})`,
  "if (-not [Restoria.Console]::SetConsoleMode($handle, $wanted)) { exit 3 }",
].join("; ");

/**
 * Turns QuickEdit off for this console window, once, at the start. With it on, a click in the window starts a text
 * selection and every write to that console blocks until Esc: Node's own stdout/stderr are blocking on a Windows
 * console, so the launcher stops reading the server's output pipe, the pipe (about 64 KB) fills and the server stops
 * too. One async PowerShell run shares this console (`stdio: "inherit"`) and clears the mode. It never fails the
 * start: a problem is one line on the console. Not Windows: nothing to do.
 */
function turnQuickEditOff() {
  if (process.platform !== "win32") return;
  const systemRoot = process.env.SystemRoot || "C:\\Windows";
  const powershell = join(systemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const encoded = Buffer.from(QUICK_EDIT_OFF_SCRIPT, "utf16le").toString("base64");
  const arguments_ = ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded];
  try {
    const helper = spawn(powershell, arguments_, { stdio: "inherit", windowsHide: true, timeout: QUICK_EDIT_SWITCH_TIMEOUT_MILLISECONDS });
    helper.on("error", (error) => console.error(`editor: text selection in this window could not be switched off (${error.message}).`));
    helper.on("exit", (code) => {
      if (code !== 0) console.error(`editor: text selection in this window could not be switched off (exit code ${code}).`);
    });
  } catch (error) {
    console.error(`editor: text selection in this window could not be switched off (${error.message}).`);
  }
}

/**
 * What the server prints is piped through this launcher, not written to the console by the server itself, so a
 * blocked console never blocks the server's own writes directly (RS-FIX-DRAFT-LOAD-HANG). A blocked launcher would
 * still stop reading the pipe, which is why `turnQuickEditOff` removes the cause (the selection mode) at the start.
 */
function forwardServerOutput(child) {
  child.stdout?.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr?.on("data", (chunk) => process.stderr.write(chunk));
}

/** Starts the server and ties its life to this launcher (Ctrl+C or the preview tool stop both). */
function serve(command, argumentsList, options) {
  // The input stays the console's; the two output streams go through `forwardServerOutput`.
  const child = spawn(command, argumentsList, { ...options, stdio: ["inherit", "pipe", "pipe"] });
  forwardServerOutput(child);
  setInterval(applyWindowTitle, TITLE_REFRESH_MILLISECONDS).unref();
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => child.kill(signal));
  }
  for (const signal of WINDOW_CLOSE_SIGNALS) {
    process.on(signal, () => child.kill());
  }
  // `close`, not `exit`: it comes after the output pipes ended, so the server's last lines (a crash, a busy port) are shown.
  child.on("close", (code) => {
    process.exit(code ?? 1);
  });
}

/** The server's environment; its colours stay on when this console shows them (a pipe alone would turn them off). */
function serverEnvironment(environment) {
  return process.stdout.isTTY ? { ...environment, FORCE_COLOR: "1" } : environment;
}

/** Holds this port's editor lock until the process ends; stops when another live editor already holds it. */
function holdEditorLock(port) {
  const lockFile = editorLockFile(root, port);
  const lock = takeEditorLock(lockFile);
  if (!lock.taken) {
    stop(`editor: another editor (process ${lock.owner}) is already starting or running on port ${port}; open http://${LOOPBACK_ADDRESS}:${port}/restoria once it is ready.`);
  }
  // `exit` runs on every normal end, process.exit() included (Ctrl+C reaches it through the server's own exit).
  process.on("exit", () => releaseEditorLock(lockFile));
  for (const signal of WINDOW_CLOSE_SIGNALS) {
    process.on(signal, () => releaseEditorLock(lockFile));
  }
}

function main() {
  applyWindowTitle();
  const { development, port } = readOptions(process.argv.slice(2));
  // The refusal of a second start is the first thing it does, before the QuickEdit helper (AUD-17-b-002).
  holdEditorLock(port);
  turnQuickEditOff();

  if (development) {
    const environment = { ...process.env, [EDITOR_FLAG]: "1" };
    delete environment[EDITOR_BUILD_FLAG];
    ensureMediaSizes(environment);
    // `npm run dev` writes the fonts itself (its `predev`).
    serve(`npm run dev -- -p ${port}`, [], { cwd: root, shell: true, env: serverEnvironment(environment) });
    return;
  }

  const environment = { ...process.env, [EDITOR_FLAG]: "1", [EDITOR_BUILD_FLAG]: "1" };
  ensureMediaSizes(environment);
  writeFonts(environment);
  buildWhenChanged(environment, port);
  const startArguments = [nextBin, "start", "-H", LOOPBACK_ADDRESS, "-p", String(port)];
  serve(process.execPath, startArguments, { cwd: root, env: serverEnvironment(environment) });
}

main();
