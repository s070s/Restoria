import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { ciCommits, ciStateOf, engineCiReader, engineCiRefusal, engineGithubRepo, lastCodeCommit, readEngineCiState } from "./engine-ci";
import { GH_TOKEN, GITHUB_LOGIN, operationsWorkspace } from "./operations-fixture";
import { runCommand, type PublishCommand, type PublishCommandResult, type PublishCommandRunner } from "./run-command";

/** E1 (plan 45): an engine commit reaches a site only after CI passed on it. No network: the runner is a fake. */

const SHA = "0123456789abcdef0123456789abcdef01234567";
const ENGINE = "C:/engine";

function answer(stdout: string, exitCode = 0): PublishCommandResult {
  return { stdout, stderr: exitCode === 0 ? "" : "gh: failed", exitCode, timedOut: false };
}

/**
 * A runner that answers `git remote get-url origin` with `origin`, `git log` (the last code commit) with `codeSha`
 * and `gh api` with `checkRuns`, recording each call.
 */
function fakeRunner(origin: string, checkRuns: unknown, ghExit = 0, codeSha = SHA): { run: PublishCommandRunner; calls: PublishCommand[] } {
  const calls: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    calls.push(command);
    if (command.command === "git" && command.args[0] === "log") return answer(`${codeSha}\n`);
    if (command.command === "git" && command.args[0] === "rev-list") return answer(`${codeSha}\n`);
    if (command.command === "git") return answer(`${origin}\n`);
    // gh's key for the settings' account (`--user`), whichever account is gh's default.
    if (command.command === "gh" && command.args[0] === "auth") return answer(`${GH_TOKEN}\n`);
    if (command.command === "gh") return answer(JSON.stringify(checkRuns), ghExit);
    return answer("", 127);
  };
  return { run, calls };
}

function checkRuns(...runs: { status: string; conclusion: string | null }[]) {
  return { total_count: runs.length, check_runs: runs.map((run, index) => ({ name: `job ${index}`, ...run })) };
}

test("ciStateOf: green only when every check run completed without failing and one succeeded", () => {
  assert.equal(ciStateOf(checkRuns({ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "skipped" })), "green");
  assert.equal(ciStateOf(checkRuns({ status: "completed", conclusion: "success" }, { status: "in_progress", conclusion: null })), "pending");
  assert.equal(ciStateOf(checkRuns({ status: "queued", conclusion: null })), "pending");
  assert.equal(ciStateOf(checkRuns({ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "failure" })), "failed");
  assert.equal(ciStateOf(checkRuns({ status: "completed", conclusion: "cancelled" })), "failed");
  assert.equal(ciStateOf(checkRuns({ status: "completed", conclusion: "timed_out" })), "failed");
  assert.equal(ciStateOf(checkRuns()), "missing");
  assert.equal(ciStateOf(checkRuns({ status: "completed", conclusion: "skipped" })), "missing", "nothing was tested");
  assert.equal(ciStateOf({ message: "Not Found" }), null);
  assert.equal(ciStateOf(null), null);
});

test("engineGithubRepo reads <owner>/<repo> from an https or ssh origin, null for anything else", async () => {
  assert.equal(await engineGithubRepo(fakeRunner("https://github.com/s070s/Restoria.git", {}).run, ENGINE), "s070s/Restoria");
  assert.equal(await engineGithubRepo(fakeRunner("git@github.com:s070s/Restoria", {}).run, ENGINE), "s070s/Restoria");
  assert.equal(await engineGithubRepo(fakeRunner("C:/somewhere/engine-origin.git", {}).run, ENGINE), null);
});

test("readEngineCiState asks GitHub read-only for the commit's check runs, as the settings' account", async (t) => {
  operationsWorkspace(t);
  const fake = fakeRunner("https://github.com/s070s/Restoria.git", checkRuns({ status: "completed", conclusion: "success" }));
  assert.equal(await readEngineCiState(fake.run, ENGINE, SHA), "green");
  const gh = fake.calls.find((call) => call.command === "gh" && call.args[0] === "api");
  assert.ok(gh, "gh was asked");
  assert.equal(gh.args[0], "api");
  assert.ok(gh.args.includes(`repos/s070s/Restoria/commits/${SHA}/check-runs?per_page=100`));
  // A plain GET: no method, no field, nothing written.
  assert.ok(!gh.args.some((arg) => ["-X", "--method", "-f", "-F", "--field", "--input"].includes(arg)), gh.args.join(" "));
  // The call carries the key of the settings' account in GH_TOKEN, never in an argument.
  assert.equal(gh.env?.GH_TOKEN, GH_TOKEN);
  assert.ok(!gh.args.some((arg) => arg.includes(GH_TOKEN)));
  const tokenRead = fake.calls.find((call) => call.command === "gh" && call.args[0] === "auth");
  assert.deepEqual(tokenRead?.args, ["auth", "token", "--hostname", "github.com", "--user", GITHUB_LOGIN]);
});

test("a documentation-only commit is judged by the CI of the last commit that changed code (OPS-015)", async (t) => {
  operationsWorkspace(t);
  const codeSha = "fedcba9876543210fedcba9876543210fedcba98";
  const fake = fakeRunner("https://github.com/s070s/Restoria.git", checkRuns({ status: "completed", conclusion: "failure" }), 0, codeSha);
  assert.equal(await readEngineCiState(fake.run, ENGINE, SHA), "failed", "a docs commit on top of failed code is not green");
  const gh = fake.calls.find((call) => call.command === "gh" && call.args[0] === "api");
  assert.ok(gh?.args.includes(`repos/s070s/Restoria/commits/${codeSha}/check-runs?per_page=100`));
});

/**
 * A runner for a push of several main commits: `chain` (newest first, `chain[0]` is the head) all hold the code of
 * `chain[chain.length - 1]`; `runsBySha` is what GitHub answers per commit (none listed: no check runs).
 */
function pushRunner(chain: string[], runsBySha: Record<string, unknown>): { run: PublishCommandRunner; asked: string[] } {
  const asked: string[] = [];
  const run: PublishCommandRunner = async (command) => {
    if (command.command === "git" && command.args[0] === "log") return answer(`${chain[chain.length - 1]}\n`);
    if (command.command === "git" && command.args[0] === "rev-list") return answer(`${chain.join("\n")}\n`);
    if (command.command === "git") return answer("https://github.com/s070s/Restoria.git\n");
    if (command.args[0] === "auth") return answer(`${GH_TOKEN}\n`);
    const sha = chain.find((candidate) => command.args.some((arg) => arg.includes(`/commits/${candidate}/`)));
    assert.ok(sha, command.args.join(" "));
    asked.push(sha);
    return answer(JSON.stringify(runsBySha[sha] ?? checkRuns()));
  };
  return { run, asked };
}

test("several commits pushed together: the newest commit with check runs answers (GitHub checks only the push's head)", async (t) => {
  operationsWorkspace(t);
  const head = "a".repeat(40);
  const middle = "b".repeat(40);
  const code = "c".repeat(40);
  const chain = [head, middle, code];
  const green = checkRuns({ status: "completed", conclusion: "success" });
  const failed = checkRuns({ status: "completed", conclusion: "failure" });
  const pending = checkRuns({ status: "in_progress", conclusion: null });

  const headOnly = pushRunner(chain, { [head]: green });
  assert.equal(await readEngineCiState(headOnly.run, ENGINE, head), "green", "the code commit has no runs, the head has");
  assert.deepEqual(headOnly.asked, [head]);

  const codeOnly = pushRunner(chain, { [code]: failed });
  assert.equal(await readEngineCiState(codeOnly.run, ENGINE, head), "failed", "the code commit's own runs answer");
  assert.deepEqual(codeOnly.asked, [head, middle, code]);

  const none = pushRunner(chain, {});
  assert.equal(await readEngineCiState(none.run, ENGINE, head), "missing");
  assert.deepEqual(none.asked, [head, middle, code]);

  const newestPending = pushRunner(chain, { [head]: pending, [code]: green });
  assert.equal(await readEngineCiState(newestPending.run, ENGINE, head), "pending", "the newest answer wins");
  assert.deepEqual(newestPending.asked, [head]);
});

test("lastCodeCommit skips commits that change only .md files, docs/ or plans/ (real git)", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-ci-paths-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], { cwd: base, encoding: "utf8" }).trim();
  const commit = (files: Record<string, string>, message: string) => {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(dirname(join(base, name)), { recursive: true });
      writeFileSync(join(base, name), text);
    }
    git("add", "-A");
    git("commit", "-q", "-m", message);
    return git("rev-parse", "HEAD");
  };
  git("init", "-q", "-b", "main");
  const code = commit({ "src/app.ts": "1\n" }, "code");
  const docs = commit({ "README.md": "r\n", "docs/developer/RUNBOOK.md": "d\n", "src/notes.md": "n\n", "plans/p.txt": "p\n" }, "docs");
  assert.equal(await lastCodeCommit(runCommand, base, docs), code);
  const next = commit({ "package.json": "{}\n" }, "code again");
  assert.equal(await lastCodeCommit(runCommand, base, next), next);

  // A --no-ff merge of a branch whose tip holds the merged tree: CI ran on the merge (pushed to main), never on the
  // branch commit, so the merge itself is the answer, and a docs-only commit after it still points at the merge.
  git("checkout", "-q", "-b", "feature");
  const branchTip = commit({ "src/feature.ts": "f\n" }, "feature");
  git("checkout", "-q", "main");
  git("merge", "-q", "--no-ff", "-m", "merge feature", "feature");
  const merge = git("rev-parse", "HEAD");
  assert.notEqual(merge, branchTip);
  assert.equal(await lastCodeCommit(runCommand, base, merge), merge);
  const docsAfterMerge = commit({ "docs/after.md": "a\n" }, "docs after merge");
  assert.equal(await lastCodeCommit(runCommand, base, docsAfterMerge), merge);

  // A docs-only branch merged --no-ff: its merge commit and branch commit change only docs, so the code is still the
  // earlier merge (the search follows main's first-parent line, not the branch's commits).
  git("checkout", "-q", "-b", "docs-branch");
  commit({ "docs/branch.md": "b\n" }, "docs branch");
  git("checkout", "-q", "main");
  git("merge", "-q", "--no-ff", "-m", "merge docs branch", "docs-branch");
  const docsMerge = git("rev-parse", "HEAD");
  assert.notEqual(docsMerge, docsAfterMerge);
  assert.equal(await lastCodeCommit(runCommand, base, docsMerge), merge);

  // The commits asked about are main's first-parent ones from the head down to the code commit, newest first.
  assert.deepEqual(await ciCommits(runCommand, base, docsMerge, merge), [docsMerge, docsAfterMerge, merge]);
  assert.deepEqual(await ciCommits(runCommand, base, code, code), [code], "a root commit has no parent to stop at");
});

test("readEngineCiState refuses when GitHub cannot be asked or the engine is not on GitHub", async (t) => {
  operationsWorkspace(t);
  const offline = fakeRunner("https://github.com/s070s/Restoria.git", {}, 1);
  const unreadable = await readEngineCiState(offline.run, ENGINE, SHA).catch((err: unknown) => err);
  assert.ok(unreadable instanceof SiteError && unreadable.code === "provider_error");
  assert.match(unreadable.message, /Τίποτα δεν άλλαξε/);

  const local = fakeRunner("C:/engine-origin.git", {});
  const unknown = await readEngineCiState(local.run, ENGINE, SHA).catch((err: unknown) => err);
  assert.ok(unknown instanceof SiteError && unknown.code === "engine_dirty");
  assert.equal(unknown.details.reason, "ci_unknown");
  assert.equal(local.calls.filter((call) => call.command === "gh").length, 0, "gh is never asked about a non-GitHub engine");
});

test("engineCiRefusal: engine_dirty with a plain Greek sentence naming the commit", () => {
  for (const [state, reason] of [["pending", "ci_pending"], ["failed", "ci_failed"], ["missing", "ci_missing"]] as const) {
    const refusal = engineCiRefusal(state, SHA);
    assert.equal(refusal.code, "engine_dirty");
    assert.equal(refusal.details.reason, reason);
    assert.match(refusal.message, /0123456/);
    assert.match(refusal.message, /Τίποτα δεν άλλαξε/);
  }
});

test("engineCiReader asks again while CI is not green and keeps a green answer", async (t) => {
  operationsWorkspace(t);
  let state = checkRuns({ status: "in_progress", conclusion: null });
  let asked = 0;
  const run: PublishCommandRunner = async (command) => {
    if (command.command === "git") return answer("https://github.com/s070s/Restoria.git\n");
    if (command.args[0] === "auth") return answer(`${GH_TOKEN}\n`);
    asked++;
    return answer(JSON.stringify(state));
  };
  const read = engineCiReader(run);
  assert.equal(await read(ENGINE, SHA), "pending");
  state = checkRuns({ status: "completed", conclusion: "success" });
  assert.equal(await read(ENGINE, SHA), "green");
  assert.equal(await read(ENGINE, SHA), "green");
  assert.equal(asked, 2, "a green commit is not asked about again");
});
