#!/usr/bin/env node
/**
 * `npm run check`: the whole check chain in one command, faster than running it by hand, with nothing dropped.
 *
 *   1. delete a stale tsconfig.tsbuildinfo, make the generated files, `next typegen`
 *   2. at the same time: tsc, lint, lint:editor-labels, test
 *   3. `npm run build`
 *   4. at the same time: audit-headings, audit-routes, bundle-budget
 *
 * Each step writes its output to `<temp folder>/check-<step>.log`. The console gets one line per step
 * (`ok|FAIL <step> <seconds>s`). When a step fails, the steps still running are stopped, the last 40 lines of the
 * failed step's log are printed, and the exit code is 1. Exit code 0 means every step passed.
 *
 *   npm run check                 the full chain
 *   npm run check -- --skip-build quick run without the build and its checks; exits 2, never 0, so it cannot be
 *                                 mistaken for a full pass
 *
 * The order of the steps is in `scripts/check-plan.mjs` (unit-tested). This file only starts processes.
 */
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildCheckPlan, exitCodeFor, formatResultLine, lastLines, skippedStepNames } from "./check-plan.mjs";

const PROJECT_ROOT = fileURLToPath(new URL("..", import.meta.url));
const STALE_TYPE_CACHE = join(PROJECT_ROOT, "tsconfig.tsbuildinfo");
const IS_WINDOWS = process.platform === "win32";
const MILLISECONDS_PER_SECOND = 1000;

const logFolder = tmpdir();
const skipBuild = process.argv.includes("--skip-build");

function logPathOf(step) {
  return join(logFolder, `check-${step.name}.log`);
}

/** `node` steps run without a shell. `npm` and `npx` are .cmd files on Windows, which only a shell can start. */
function startProcess(step) {
  const options = { cwd: PROJECT_ROOT, stdio: ["ignore", "pipe", "pipe"] };
  if (step.program === "node") return spawn(process.execPath, step.args, options);
  if (IS_WINDOWS) return spawn([step.program, ...step.args].join(" "), { ...options, shell: true });
  return spawn(step.program, step.args, options);
}

/** On Windows a shell hides the real process, so the whole process tree is stopped. */
function stopProcess(child) {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (IS_WINDOWS) {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    return;
  }
  child.kill("SIGTERM");
}

/** Runs one step. Resolves with its result; never rejects. `onStarted` hands the process to the stage. */
function runStep(step, onStarted) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const logStream = createWriteStream(logPathOf(step));
    const child = startProcess(step);
    onStarted(child);
    child.stdout.pipe(logStream, { end: false });
    child.stderr.pipe(logStream, { end: false });

    const finish = (passed) => {
      logStream.end();
      resolve({ step, passed, seconds: (Date.now() - startedAt) / MILLISECONDS_PER_SECOND });
    };
    child.on("error", (error) => {
      logStream.write(`The command could not start: ${error.message}\n`);
      finish(false);
    });
    child.on("close", (exitCode) => finish(exitCode === 0));
  });
}

/**
 * Runs the steps of one stage at the same time. The first failure stops the others.
 * Returns the finished results and the names of the steps that were stopped.
 */
async function runStage(stage) {
  const runningProcesses = [];
  let stageFailed = false;
  const finishedResults = [];

  const runAndReport = async (step) => {
    const result = await runStep(step, (child) => runningProcesses.push(child));
    if (stageFailed && !result.passed) return; // stopped by the first failure: reported as "stopped" below
    console.log(formatResultLine({ name: step.name, passed: result.passed, seconds: result.seconds }));
    finishedResults.push(result);
    if (!result.passed) {
      stageFailed = true;
      runningProcesses.forEach(stopProcess);
    }
  };

  await Promise.all(stage.steps.map(runAndReport));
  const finishedNames = finishedResults.map((result) => result.step.name);
  const stoppedNames = stage.steps.map((step) => step.name).filter((name) => !finishedNames.includes(name));
  return { finishedResults, stoppedNames };
}

function printFailure(failedStep) {
  const logPath = logPathOf(failedStep);
  console.log(`\nLast lines of ${logPath}:`);
  console.log(lastLines(readFileSync(logPath, "utf8")).join("\n"));
}

function removeStaleTypeCache() {
  if (!existsSync(STALE_TYPE_CACHE)) return;
  rmSync(STALE_TYPE_CACHE);
  console.log("Removed tsconfig.tsbuildinfo, so the type check starts fresh.");
}

async function main() {
  mkdirSync(logFolder, { recursive: true });
  removeStaleTypeCache();
  console.log(`Logs: ${join(logFolder, "check-<step>.log")}`);

  const startedAt = Date.now();
  const hasEditorLabels = existsSync(join(PROJECT_ROOT, "scripts", "lint-editor-labels.mjs"));
  const hasPinnedPages = existsSync(join(PROJECT_ROOT, "scripts", "pinned-pages.mjs"));
  for (const stage of buildCheckPlan({ skipBuild, hasEditorLabels, hasPinnedPages })) {
    const { finishedResults, stoppedNames } = await runStage(stage);
    const failedResult = finishedResults.find((result) => !result.passed);
    if (failedResult) {
      if (stoppedNames.length > 0) console.log(`stopped ${stoppedNames.join(", ")}`);
      printFailure(failedResult.step);
      return exitCodeFor({ allStepsPassed: false, skippedBuild: skipBuild });
    }
  }

  const totalSeconds = (Date.now() - startedAt) / MILLISECONDS_PER_SECOND;
  console.log(`All steps passed in ${totalSeconds.toFixed(1)}s.`);
  if (skipBuild) console.log(`SKIPPED (--skip-build): ${skippedStepNames().join(", ")}. This is not a full check; exit code 2.`);
  return exitCodeFor({ allStepsPassed: true, skippedBuild: skipBuild });
}

process.exitCode = await main();
