import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { BACKUP_BRANCH, backupGitDir, backupSite, trimBackupHistory } from "./backup";
import { backupKit, blankSite, gitSync } from "./backup-test-kit";

/**
 * RS-SCALE-06: the site's backup history `data/repos/<slug>.backup.git` is packed after a backup (`git gc`), so a long
 * history of saves does not stay as thousands of loose files. Nothing a commit reaches is ever removed (AC-003).
 */

function looseObjects(gitDir: string): number {
  const line = gitSync(["--git-dir", gitDir, "count-objects", "-v"]).split("\n").find((entry) => entry.startsWith("count:"));
  return Number(line?.split(":")[1]);
}

test("RS-SCALE-06: a backup leaves its history packed, with the same tip as GitHub and no broken object", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const media = join(kit.sitesDir, "dr-a", "content", "media");
  mkdirSync(media, { recursive: true });
  for (let index = 0; index < 30; index++) writeFileSync(join(media, `photo-${index}.txt`), `photo ${index}\n`);

  const result = await backupSite("dr-a", kit.deps);
  assert.equal(result.outcome, "pushed");
  const gitDir = backupGitDir("dr-a");
  assert.equal(looseObjects(gitDir), 0, "every object is in the pack");
  assert.equal(gitSync(["--git-dir", gitDir, "rev-parse", "HEAD"]), result.sha);
  assert.equal(gitSync(["--git-dir", kit.remoteGitDir("dr-a"), "rev-parse", `refs/heads/${BACKUP_BRANCH}`]), result.sha);
  assert.doesNotThrow(() => gitSync(["--git-dir", gitDir, "fsck", "--strict"]));
});

test("RS-SCALE-06 AC-003: trimming keeps a backup commit GitHub does not have (the only copy)", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  await backupSite("dr-a", kit.deps);
  const gitDir = backupGitDir("dr-a");
  const folder = join(kit.sitesDir, "dr-a");
  writeFileSync(join(folder, "content", "only-here.txt"), "not pushed yet\n");
  const settings = ["-c", "user.name=T", "-c", "user.email=t@example.test", "--git-dir", gitDir, "--work-tree", folder];
  gitSync([...settings, "add", "-A"]);
  gitSync([...settings, "commit", "--quiet", "-m", "local backup, push failed"]);
  const unpushed = gitSync(["--git-dir", gitDir, "rev-parse", "HEAD"]);

  await trimBackupHistory(kit.deps.run ?? (() => Promise.reject(new Error("no runner"))), gitDir);

  assert.equal(gitSync(["--git-dir", gitDir, "rev-parse", "HEAD"]), unpushed);
  assert.equal(gitSync(["--git-dir", gitDir, "cat-file", "-t", unpushed]), "commit");
  assert.equal(gitSync(["--git-dir", gitDir, "show", `${unpushed}:content/only-here.txt`]).trim(), "not pushed yet");
  assert.equal(looseObjects(gitDir), 0);
});

test("RS-SCALE-06: trimming packs the loose objects and runs git's own `gc --auto`, never a full `gc` after every backup", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  await backupSite("dr-a", kit.deps);
  const seen: string[] = [];
  const real = kit.deps.run ?? (() => Promise.reject(new Error("no runner")));
  await trimBackupHistory(async (command) => {
    seen.push(command.args.join(" "));
    return real(command);
  }, backupGitDir("dr-a"));
  assert.equal(seen.length, 2);
  assert.match(seen[0], /\brepack -d -q$/);
  assert.match(seen[1], /\bgc --auto --quiet$/);
  assert.ok(!seen.some((args) => /\bgc --quiet$/.test(args)));
});

test("RS-SCALE-06: trimming a history that does not exist does nothing and does not fail", async (t) => {
  const kit = backupKit(t);
  await trimBackupHistory(kit.deps.run ?? (() => Promise.reject(new Error("no runner"))), backupGitDir("dr-none"));
});
