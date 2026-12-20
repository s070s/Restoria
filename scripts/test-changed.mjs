/**
 * `npm run test:changed` (plan 54): runs only the test files a change can affect, for fast iteration. The change is
 * everything that differs from `main` — commits since the branch left it, staged and unstaged edits, and new files.
 * The choice is `scripts/test-impact.mjs`'s; it falls back to the full `npm test` when the packages, tsconfig or a
 * test helper changed. `npm run check` (or `npm test`) stays the final gate.
 *
 *   npm run test:changed                     # versus main
 *   npm run test:changed -- --base <ref>     # versus another branch or commit
 *   npm run test:changed -- --list           # print the choice, run nothing
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isGraphFile, selectTests, testFilesOf } from "./test-impact.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TSX_CLI = fileURLToPath(new URL("../node_modules/tsx/dist/cli.mjs", import.meta.url));
const DEFAULT_BASE = "main";
/** Windows refuses a command line much longer than 32 767 characters; past this many, run `npm test` instead. */
const MAX_ARGUMENT_CHARACTERS = 24_000;

/** Runs git in the repository and returns its output; NUL-separated (`-z`) output comes back as a list. */
function git(args) {
  const result = spawnSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  return result.stdout;
}

const nulList = (output) => output.split("\0").filter((entry) => entry !== "");

/** The command-line options: `--base <ref>` and `--list`. */
function readOptions(argv) {
  const baseAt = argv.indexOf("--base");
  const base = baseAt === -1 ? DEFAULT_BASE : argv[baseAt + 1];
  if (!base) throw new Error("--base needs a branch or commit, e.g. --base main");
  return { base, listOnly: argv.includes("--list") };
}

/** Every file that differs from `base`: committed since the branch point, staged, unstaged, and new (untracked). */
function changedFiles(base) {
  const branchPoint = git(["merge-base", base, "HEAD"]).trim();
  const edited = nulList(git(["diff", "-z", "--name-only", branchPoint]));
  const added = nulList(git(["ls-files", "-z", "--others", "--exclude-standard"]));
  return [...new Set([...edited, ...added])].sort();
}

/** Runs a program with the terminal attached and returns its exit status. */
function run(program, args) {
  const result = spawnSync(program, args, { cwd: ROOT, stdio: "inherit" });
  if (result.error) console.error(`test:changed: ${program} could not start: ${result.error.message}`);
  return result.status ?? 1;
}

/** Runs a package.json script line (`pretest`) through the shell, as npm does. */
function runScriptLine(line) {
  const result = spawnSync(line, { cwd: ROOT, stdio: "inherit", shell: true });
  return result.status ?? 1;
}

function runFullSuite(reason) {
  console.log(`test:changed: ${reason} — running the full npm test.`);
  // Started through `npm run`, npm names its own script: run that with this Node, so no shell is needed.
  const npmScript = process.env.npm_execpath;
  if (npmScript) return run(process.execPath, [npmScript, "test"]);
  return runScriptLine("npm test");
}

function main() {
  const options = readOptions(process.argv.slice(2));
  const changed = changedFiles(options.base);
  const tracked = nulList(git(["ls-files", "-z"]));
  // A deleted file stays in the set, so a test that still imports it is chosen (and fails, as it should).
  const files = new Set([...tracked, ...changed]);
  const present = [...files].filter((file) => existsSync(`${ROOT}/${file}`));
  const texts = new Map(present.filter(isGraphFile).map((file) => [file, readFileSync(`${ROOT}/${file}`, "utf8")]));
  const packageJson = JSON.parse(readFileSync(`${ROOT}/package.json`, "utf8"));
  const tests = testFilesOf(packageJson.scripts.test, new Set(present));
  const choice = selectTests({ changed, tests, texts, files });

  if (options.listOnly) {
    console.log(choice.full ? `full run: ${choice.reason}` : choice.tests.join("\n") || "(no test is affected)");
    return 0;
  }
  if (choice.full) return runFullSuite(choice.reason);
  if (choice.tests.length === 0) {
    console.log(`test:changed: ${changed.length} changed file(s) versus ${options.base}, and no test is affected.`);
    return 0;
  }
  if (choice.tests.length === tests.length) return runFullSuite("every test is affected");
  if (choice.tests.join(" ").length > MAX_ARGUMENT_CHARACTERS) return runFullSuite("too many tests for one command line");

  console.log(`test:changed: ${choice.tests.length} of ${tests.length} test files, for ${changed.length} changed file(s) versus ${options.base}.`);
  // The same preparation `npm test` runs first (`pretest`: the generated files the tests import).
  const prepared = runScriptLine(packageJson.scripts.pretest);
  if (prepared !== 0) return prepared;
  return run(process.execPath, [TSX_CLI, "--test", ...choice.tests]);
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`test:changed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
