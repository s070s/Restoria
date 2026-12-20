import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";
import {
  currentRoute,
  logEditorError,
  NO_ROUTE,
  rememberRoute,
  reportIfSlow,
  setSlowLogForTests,
  SLOW_THRESHOLD_MS,
  slowLine,
  startEventLoopWatchdog,
  timed,
  timedSync,
} from "./slow-log";

/**
 * The slow-request log (RS-FIX-DRAFT-LOAD-HANG): a line only for a step of a second or more, in the file first and then
 * on the console, and never in the real data folder under a test run. Temp folders only.
 */

const folders: string[] = [];
const previousDataDir = process.env.RESTORIA_DATA_DIR;

function tempFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), "restoria-slow-log-"));
  folders.push(folder);
  return folder;
}

afterEach(() => {
  setSlowLogForTests(null);
  if (previousDataDir === undefined) delete process.env.RESTORIA_DATA_DIR;
  else process.env.RESTORIA_DATA_DIR = previousDataDir;
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

const sleep = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

test("a step under the threshold writes nothing; one at or over it writes one line to the file, then to the console", async () => {
  const file = join(tempFolder(), "logs", "editor-slow.log");
  const consoleLines: string[] = [];
  // The file must hold the line already when the console gets it: the file is written first.
  const fileWhenConsoleWrote: string[] = [];
  setSlowLogForTests({
    file,
    thresholdMs: 40,
    writeConsole: (line) => {
      consoleLines.push(line);
      fileWhenConsoleWrote.push(existsSync(file) ? readFileSync(file, "utf8") : "");
    },
  });

  assert.equal(await timed("GET /restoria/api/x", "fast", () => 7), 7, "the step's value comes back");
  assert.equal(existsSync(file), false, "a fast step leaves no file");
  assert.deepEqual(consoleLines, []);

  await timed("GET /restoria/api/x", "slow-phase", () => sleep(60));
  const lines = readFileSync(file, "utf8").trimEnd().split("\n");
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^\d{4}-\d\d-\d\dT[\d:.]+Z GET \/restoria\/api\/x slow-phase \d+ms$/);
  assert.deepEqual(consoleLines, [lines[0]]);
  assert.equal(fileWhenConsoleWrote[0], `${lines[0]}\n`, "the file was written before the console");
});

test("a slow step that throws is still logged, and its error goes on", async () => {
  const file = join(tempFolder(), "editor-slow.log");
  setSlowLogForTests({ file, thresholdMs: 20, writeConsole: () => undefined });
  await assert.rejects(
    () =>
      timed("POST /restoria/api/y", "failing", async () => {
        await sleep(40);
        throw new Error("boom");
      }),
    /boom/,
  );
  assert.match(readFileSync(file, "utf8"), / POST \/restoria\/api\/y failing \d+ms\n$/);
});

test("timedSync measures a step that is not async", () => {
  const file = join(tempFolder(), "editor-slow.log");
  setSlowLogForTests({ file, thresholdMs: 0, writeConsole: () => undefined });
  assert.equal(timedSync("-", "db-open", () => "opened"), "opened");
  assert.match(readFileSync(file, "utf8"), / - db-open \d+ms\n$/);
});

test("under a test run nothing reaches the real data folder", () => {
  const dataDir = tempFolder();
  process.env.RESTORIA_DATA_DIR = dataDir;
  reportIfSlow("GET /restoria/api/x", "very-slow", SLOW_THRESHOLD_MS * 10);
  assert.equal(existsSync(join(dataDir, "logs")), false);
});

test("the log line names the time, route, phase and rounded milliseconds", () => {
  assert.match(slowLine("GET /a", "dpapi", 1234.6), /^\d{4}-\d\d-\d\dT\S+Z GET \/a dpapi 1235ms$/);
});

test("a route remembered at the start of a request is known deeper down, across awaits", async () => {
  assert.equal(currentRoute(), NO_ROUTE);
  await Promise.resolve().then(async () => {
    rememberRoute("GET /restoria/api/sites/x/backup");
    await sleep(1);
    assert.equal(currentRoute(), "GET /restoria/api/sites/x/backup");
  });
});

test("the watchdog reports a timer that came late, and starts once", async () => {
  const file = join(tempFolder(), "editor-slow.log");
  setSlowLogForTests({ file, thresholdMs: 100, writeConsole: () => undefined });
  const stop = startEventLoopWatchdog();
  try {
    const second = startEventLoopWatchdog();
    second();
    // Hold the event loop still for longer than the threshold, like a blocking call would.
    const until = Date.now() + 750;
    while (Date.now() < until) {
      // busy wait (test only)
    }
    await sleep(700);
    assert.match(readFileSync(file, "utf8"), / - event-loop-stall \d+ms\n/);
  } finally {
    stop();
  }
});

test("logEditorError appends a stamped line to editor-errors.log beside the slow log (AUD-17-d-004)", () => {
  const folder = tempFolder();
  setSlowLogForTests({ file: join(folder, "logs", "editor-slow.log") });
  logEditorError("[restoria/net] youtube unreachable: ECONNREFUSED");
  logEditorError("[restoria/sites] second");
  const lines = readFileSync(join(folder, "logs", "editor-errors.log"), "utf8").split("\n");
  assert.match(lines[0], /^\d{4}-\d\d-\d\dT\S+Z \[restoria\/net\] youtube unreachable: ECONNREFUSED$/);
  assert.match(lines[1], /^\d{4}-\d\d-\d\dT\S+Z \[restoria\/sites\] second$/);
  assert.equal(existsSync(join(folder, "logs", "editor-slow.log")), false);
});

test("logEditorError never throws when the folder cannot be written", () => {
  const folder = tempFolder();
  const blocker = join(folder, "not-a-folder");
  writeFileSync(blocker, "a file where the log folder should be");
  setSlowLogForTests({ file: join(blocker, "editor-slow.log") });
  assert.doesNotThrow(() => logEditorError("nothing can be written"));
});
