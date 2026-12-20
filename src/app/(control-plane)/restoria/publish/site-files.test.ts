import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { runCommand, type PublishCommand, type PublishCommandRunner } from "./run-command";
import { STRIP_BATCH, stripNonSiteFiles } from "./site-files";

/**
 * `stripNonSiteFiles` on a real temporary git repository, through the real command runner (git only, no network).
 */

const PAGE = 'import { used } from "@/lib/used";\nexport default used;\n';

/** A temporary repository with `files` (path → text) tracked; `git rm` calls are recorded. */
async function repoWith(t: TestContext, files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "restoria-site-files-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  const removals: PublishCommand[] = [];
  const run: PublishCommandRunner = (command) => {
    if (command.args.includes("rm")) removals.push(command);
    return runCommand(command);
  };
  await runCommand({ command: "git", args: ["init", "-q"], cwd: dir, purpose: "test" });
  await runCommand({ command: "git", args: ["add", "-A"], cwd: dir, purpose: "test" });
  const tracked = async () => {
    const listed = await runCommand({ command: "git", args: ["ls-files"], cwd: dir, purpose: "test" });
    return listed.stdout.split("\n").filter((line) => line !== "").sort();
  };
  return { dir, run, removals, tracked };
}

test("removes the tracked files the site does not need, from the index and the folder", async (t) => {
  const repo = await repoWith(t, {
    "package.json": JSON.stringify({ scripts: {} }),
    "src/app/[locale]/page.tsx": PAGE,
    "src/lib/used.ts": "export const used = 1;\n",
    "src/lib/admin-only.ts": "export const adminOnly = 1;\n",
    "src/app/admin/x.tsx": 'import { adminOnly } from "@/lib/admin-only";\nexport const x = adminOnly;\n',
  });
  const result = await stripNonSiteFiles(repo.run, repo.dir);
  assert.deepEqual(result, { removed: 2 });
  assert.deepEqual(await repo.tracked(), ["package.json", "src/app/[locale]/page.tsx", "src/lib/used.ts"]);
});

test("more than STRIP_BATCH dropped files go in several git rm runs of at most STRIP_BATCH paths", async (t) => {
  const orphans: Record<string, string> = {};
  const total = STRIP_BATCH * 2 + 20;
  for (let index = 0; index < total; index += 1) orphans[`src/lib/orphan-${index}.ts`] = `export const orphan${index} = ${index};\n`;
  const repo = await repoWith(t, { "package.json": JSON.stringify({ scripts: {} }), "src/app/[locale]/page.tsx": PAGE, "src/lib/used.ts": "export const used = 1;\n", ...orphans });
  const result = await stripNonSiteFiles(repo.run, repo.dir);
  assert.deepEqual(result, { removed: total });
  assert.equal(repo.removals.length, 3);
  for (const removal of repo.removals) assert.ok(removal.args.filter((argument) => argument.startsWith("src/")).length <= STRIP_BATCH);
  assert.deepEqual(await repo.tracked(), ["package.json", "src/app/[locale]/page.tsx", "src/lib/used.ts"]);
});

test("a repository with nothing to drop runs no git rm", async (t) => {
  const repo = await repoWith(t, { "package.json": JSON.stringify({ scripts: {} }), "src/app/[locale]/page.tsx": PAGE, "src/lib/used.ts": "export const used = 1;\n" });
  assert.deepEqual(await stripNonSiteFiles(repo.run, repo.dir), { removed: 0 });
  assert.equal(repo.removals.length, 0);
});

test("a failing git command throws the checks_failed refusal in Greek", async (t) => {
  const repo = await repoWith(t, { "package.json": "{}", "src/lib/orphan.ts": "export {};\n" });
  const failing: PublishCommandRunner = async (command) => (command.args.includes("rm") ? { stdout: "", stderr: "boom", exitCode: 1, timedOut: false } : repo.run(command));
  await assert.rejects(stripNonSiteFiles(failing, repo.dir), (error: Error & { code?: string }) => {
    assert.equal(error.code, "checks_failed");
    assert.match(error.message, /Δεν στάλθηκε τίποτα/);
    return true;
  });
});
