import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createSite, readSite, readSiteDeploy, readSiteId, renameSite, saveSiteContent, trashSite, updateSiteDeploy } from "../lib/sites";
import { SiteError } from "../lib/site-error";
import { wrongLoginSentence } from "./github-login";
import { PUBLIC_REPO_SENTENCE } from "./site-repo";
import { BACKUP_BRANCH, BACKUP_SENTENCES, backupGitDir, backupSite, describeBackupFailure, gitFailure, isUnbackedSampleSlug, siteJsonForBackup } from "./backup";
import { backupKit, blankSite, GH_TOKEN, gitSync, ORG } from "./backup-test-kit";
import { acquireSiteLock } from "./lock";
import { restoreFromGithub } from "./backup-restore";
import { createBackupQueue, resumeBackups } from "./backup-queue";
import type { PublishCommand } from "./run-command";

/**
 * The GitHub backup of one site (plan 35 WP9): real git on temp folders, pushing to a temp bare repository that
 * stands in for GitHub; `gh` and the GitHub API are fakes (`backup-test-kit.ts`). No real network call is made.
 */

async function rejection(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError, `expected a SiteError, got ${String(err)}`);
    return err;
  }
  assert.fail("expected a refusal");
}

function remoteTip(remote: string): string {
  return gitSync(["--git-dir", remote, "rev-parse", `refs/heads/${BACKUP_BRANCH}`]);
}

test("first backup: the private repository is created and the whole site folder reaches restoria-draft, nothing else", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const site = join(kit.sitesDir, "dr-a");
  mkdirSync(join(site, "content", "media"), { recursive: true });
  writeFileSync(join(site, "content", "media", "note.txt"), "line one\r\nline two\r\n");
  writeFileSync(join(site, "site.json.tmp-1-abcd"), "half-written");
  writeFileSync(join(site, "site.json.bak"), readFileSync(join(site, "site.json")));

  const result = await backupSite("dr-a", kit.deps);
  assert.equal(result.outcome, "pushed");
  assert.equal(result.repo, `${ORG}/dr-a`);
  assert.deepEqual(
    kit.api.map((call) => `${call.method} ${call.path}`),
    [
      "GET /user",
      `GET /repos/${ORG}/dr-a`,
      `POST /orgs/${ORG}/repos`,
      `PUT /repos/${ORG}/dr-a/vulnerability-alerts`,
    ],
  );
  assert.equal(kit.repos.get("dr-a")?.private, true, "created private");

  const remote = kit.remoteGitDir("dr-a");
  const tip = remoteTip(remote);
  assert.equal(tip, result.sha);
  assert.equal(gitSync(["--git-dir", remote, "for-each-ref", "--format=%(refname)"]), `refs/heads/${BACKUP_BRANCH}`, "main is never written");
  const files = gitSync(["--git-dir", remote, "ls-tree", "-r", "--name-only", tip]).split("\n");
  for (const expected of ["site.json", "content/content.json", "content/media/note.txt"]) assert.ok(files.includes(expected), expected);
  assert.ok(files.some((file) => file.startsWith(".history/")), "the history snapshots are backed up");
  assert.ok(!files.some((file) => file.includes(".tmp-")), "temp files are not");
  assert.ok(!files.includes("site.json.bak"), "the local recovery copy is not backed up");
  const note = execFileSync("git", ["--git-dir", remote, "cat-file", "blob", `${tip}:content/media/note.txt`], { encoding: "utf8" });
  assert.equal(note, "line one\r\nline two\r\n", "the bytes as they are (no line-ending conversion)");
  assert.equal(existsSync(join(site, ".git")), false, "the site folder never holds a .git");
  assert.ok(existsSync(backupGitDir("dr-a")));

  const deploy = readSiteDeploy("dr-a");
  assert.equal(deploy?.github?.repo, `${ORG}/dr-a`);
  assert.equal(deploy?.github?.repoId, 4000);
  assert.equal(deploy?.github?.backupBranch, BACKUP_BRANCH);
  assert.equal(deploy?.github?.lastBackupSha, tip);
  assert.ok(!Number.isNaN(Date.parse(deploy?.github?.lastBackupAt ?? "")));
  assert.equal(deploy?.cloudflare, null, "only the backup is set up");

  const pushes = kit.ran.filter((command) => command.args.includes("push"));
  assert.equal(pushes.length, 1);
  for (const push of pushes) {
    assert.ok(push.args.includes("credential.helper=!gh auth git-credential"), "the gh login, on the command line only");
    assert.equal(push.env?.GH_TOKEN, GH_TOKEN, "the push acts as the settings' account");
    assert.ok(!push.args.some((arg) => arg.includes(GH_TOKEN)), "no token in an argument");
    assert.equal(push.args.at(-1), `HEAD:refs/heads/${BACKUP_BRANCH}`);
    assert.ok(!push.args.some((arg) => arg === "--force" || arg === "-f" || arg.startsWith("+")), "never forced");
  }
  assert.ok(kit.ran.every((command) => !command.args.some((arg) => /(^|[:/])(main|master)$/.test(arg))), "no command names main");
  assert.ok(kit.ran.every((command) => !command.args.includes("--global")), "no global git setting");

  const audit = readFileSync(join(kit.auditDir, "dr-a.jsonl"), "utf8");
  assert.match(audit, /"operation":"backup"/);
  assert.match(audit, /POST \/orgs\//);
  assert.ok(!audit.includes(GH_TOKEN), "the token never reaches the log");
});

test("later backups: only the login check before a push, each a fast-forward on the last; an unchanged folder pushes nothing", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const first = await backupSite("dr-a", kit.deps);
  const apiCalls = kit.api.length;

  // Recording the backup in site.json alone is not a change worth a backup.
  const again = await backupSite("dr-a", kit.deps);
  assert.equal(again.outcome, "unchanged");
  assert.equal(again.sha, first.sha);

  renameSite("dr-a", "Νέο όνομα");
  const second = await backupSite("dr-a", kit.deps);
  assert.equal(second.outcome, "pushed");
  // The repository name comes from site.json; the one call is the login check every push needs (DESIGN §2).
  assert.deepEqual(kit.api.slice(apiCalls), [{ method: "GET", path: "/user" }]);
  const remote = kit.remoteGitDir("dr-a");
  assert.equal(remoteTip(remote), second.sha);
  assert.equal(gitSync(["--git-dir", remote, "rev-parse", `${second.sha}^`]), first.sha, "on top of the first backup");
  const backedUp = JSON.parse(gitSync(["--git-dir", remote, "cat-file", "blob", `${second.sha}:site.json`])) as Record<string, unknown>;
  assert.equal(backedUp.displayName, "Νέο όνομα");
  const github = (backedUp.deploy as { github: Record<string, unknown> }).github;
  assert.equal(github.repo, `${ORG}/dr-a`);
  assert.equal("lastBackupSha" in github, false, "the backup's own dates are left out of it");
  assert.equal(readSiteDeploy("dr-a")?.github?.lastBackupSha, second.sha);
});

test("a backup made on another computer stays in the history: the next one goes on top of it, never forced", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const first = await backupSite("dr-a", kit.deps);
  // This computer loses its backup history (a new PC with the site folder copied over).
  rmSync(backupGitDir("dr-a"), { recursive: true, force: true });
  renameSite("dr-a", "Άλλος υπολογιστής");
  const next = await backupSite("dr-a", kit.deps);
  assert.equal(next.outcome, "pushed");
  assert.equal(gitSync(["--git-dir", kit.remoteGitDir("dr-a"), "rev-parse", `${next.sha}^`]), first.sha);
  assert.ok(kit.ran.some((command) => command.args.includes("fetch")), "the branch on GitHub was fetched first");
});

test("a newer backup from another computer is never covered: nothing is pushed until this computer takes it", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const first = await backupSite("dr-a", kit.deps);
  // Another computer, holding the same backup, saves a change and backs it up.
  const other = join(kit.base, "other-pc");
  gitSync(["clone", "--quiet", "--branch", BACKUP_BRANCH, kit.remoteGitDir("dr-a"), other]);
  writeFileSync(join(other, "content", "note.txt"), "made on the other computer\n");
  gitSync(["-C", other, "add", "-A"]);
  gitSync(["-C", other, "-c", "user.name=x", "-c", "user.email=x@invalid", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "other pc"]);
  gitSync(["-C", other, "push", "--quiet", "origin", BACKUP_BRANCH]);
  const newer = remoteTip(kit.remoteGitDir("dr-a"));

  // This computer, without that change, saves something else.
  renameSite("dr-a", "Αλλαγή εδώ");
  const err = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(err.details.reason, "newer_backup");
  assert.equal(describeBackupFailure(err), BACKUP_SENTENCES.newerElsewhere);
  assert.equal(remoteTip(kit.remoteGitDir("dr-a")), newer, "the other computer's backup is still the newest");
  assert.equal(gitSync(["--git-dir", backupGitDir("dr-a"), "rev-parse", "HEAD"]), first.sha, "this computer's history is as it was");

  // The way out the sentence gives: to the trash, then «Επαναφορά από GitHub…»; backups go on from there.
  trashSite("dr-a");
  const plan = await restoreFromGithub({}, kit.deps);
  assert.equal(plan.kind, "plan");
  if (plan.kind !== "plan") return;
  await restoreFromGithub({ confirm: true, planHash: plan.plan.planHash }, kit.deps);
  assert.equal(readFileSync(join(kit.sitesDir, "dr-a", "content", "note.txt"), "utf8"), "made on the other computer\n");
  assert.equal((await backupSite("dr-a", kit.deps)).outcome, "unchanged");
});

test("a new site that reuses a deleted site's folder name never takes over its repository or its backup history", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const oldSiteId = readSiteId("dr-a");
  const first = await backupSite("dr-a", kit.deps);
  // The old site goes to the trash (it stays online), and a new site takes the free folder name.
  trashSite("dr-a");
  blankSite("dr-a");
  const err = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(err.code, "exists");
  assert.match(err.message, /ανήκει σε άλλον ιστότοπο/);
  assert.equal(remoteTip(kit.remoteGitDir("dr-a")), first.sha, "the old site's backup branch is untouched");
  assert.equal(readSiteDeploy("dr-a"), null, "the repository is not recorded for the new site");
  assert.equal(kit.ran.filter((command) => command.args.includes("push")).length, 1, "only the old site's own backup was pushed");

  // Once the old repository is gone (renamed by hand on GitHub), the new site gets its own, with a history of
  // its own: the old site's local history is moved aside, never continued and never deleted.
  kit.repos.delete("dr-a");
  rmSync(kit.remoteGitDir("dr-a"), { recursive: true, force: true });
  const fresh = await backupSite("dr-a", kit.deps);
  assert.equal(fresh.outcome, "pushed");
  assert.equal(gitSync(["--git-dir", kit.remoteGitDir("dr-a"), "rev-list", "--count", BACKUP_BRANCH]), "1");
  assert.ok(existsSync(join(kit.reposDir, `dr-a.backup-${oldSiteId}.git`)), "the old history is kept aside");
});

test("offline: the backup fails with the Greek «no connection» sentence and changes nothing; it works once back", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  kit.offline = true;
  const err = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(err.code, "provider_error");
  assert.equal(describeBackupFailure(err), BACKUP_SENTENCES.offline);
  assert.equal(readSiteDeploy("dr-a"), null, "nothing recorded");

  kit.offline = false;
  await backupSite("dr-a", kit.deps);
  const created = readSiteDeploy("dr-a");
  kit.offline = true;
  renameSite("dr-a", "Χωρίς σύνδεση");
  const gitErr = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(gitErr.message, BACKUP_SENTENCES.offline);
  assert.equal(readSiteDeploy("dr-a")?.github?.lastBackupSha, created?.github?.lastBackupSha);
  kit.offline = false;
  assert.equal((await backupSite("dr-a", kit.deps)).outcome, "pushed", "the pending change goes out once back online");
});

test("nothing to back up: a linked site, a deleted site; without settings the backup refuses in Greek and runs nothing", async (t) => {
  const kit = backupKit(t, { configured: false });
  blankSite("dr-a");
  const err = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(err.code, "not_configured");
  assert.equal(err.message, BACKUP_SENTENCES.notConfigured);
  assert.equal(kit.ran.length, 0, "nothing ran");

  const repo = join(kit.base, "linked-repo");
  mkdirSync(join(repo, "content"), { recursive: true });
  writeFileSync(join(repo, "content", "content.json"), readFileSync(join(kit.sitesDir, "dr-a", "content", "content.json")));
  createSite({ slug: "linked", displayName: "Linked", source: { kind: "link", path: repo } });
  assert.equal((await backupSite("linked", kit.deps)).outcome, "linked");
  assert.equal((await backupSite("dr-gone", kit.deps)).outcome, "missing");
  assert.equal(kit.ran.length, 0);
});

test("a prospect's throwaway sample is never backed up: no repository, no push, no GitHub call; an ordinary or a published site is (plan 40)", async (t) => {
  const kit = backupKit(t);
  createSite({ slug: "prospect-eleni", displayName: "Δείγμα — Ελένη", source: { kind: "blank", vertical: "doctor" } });
  const skipped = await backupSite("prospect-eleni", kit.deps);
  assert.deepEqual(skipped, { outcome: "sample", repo: null, sha: null });
  assert.deepEqual(kit.api, [], "GitHub is never asked");
  assert.deepEqual(kit.ran, [], "no git or gh command runs");
  assert.equal(readSiteDeploy("prospect-eleni"), null, "no repository is recorded for it");
  assert.equal(isUnbackedSampleSlug("prospect-eleni"), true);

  // The same folder name with a real name is a real site; and a sample renamed by hand is an ordinary site from then on.
  createSite({ slug: "prospect-real", displayName: "Ελένη Ιωαννίδου", source: { kind: "blank", vertical: "doctor" } });
  assert.equal((await backupSite("prospect-real", kit.deps)).outcome, "pushed");
  renameSite("prospect-eleni", "Ελένη Ιωαννίδου");
  assert.equal(isUnbackedSampleSlug("prospect-eleni"), false);
  assert.equal((await backupSite("prospect-eleni", kit.deps)).outcome, "pushed");

  // A sample that was published is the client's real site: it is backed up like any.
  createSite({ slug: "prospect-done", displayName: "Δείγμα — Νίκος", source: { kind: "blank", vertical: "doctor" } });
  assert.equal(isUnbackedSampleSlug("prospect-done"), true);
  updateSiteDeploy("prospect-done", {
    mode: "operator",
    github: { repo: `${ORG}/prospect-done`, lastPublishedSha: "1".repeat(40) },
    cloudflare: { accountId: "c37183c7ff194115979e93e5b6228d1b", workerName: "prospect-done", buildTriggerId: "trigger-1" },
    url: "https://prospect-done.example.workers.dev",
  });
  assert.equal(isUnbackedSampleSlug("prospect-done"), false);
  assert.equal(isUnbackedSampleSlug("dr-anything"), false, "an ordinary folder name needs no look-up");
});

test("the gh login must be the settings' account, and a public repository by the site's name is refused", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  kit.login = "someone-else";
  const wrong = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(wrong.code, "provider_auth");
  assert.equal(wrong.message, wrongLoginSentence("someone-else", "s070s"));

  kit.login = "S070S";
  kit.repos.set("dr-a", { id: 7, private: false });
  const exposed = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(exposed.message, PUBLIC_REPO_SENTENCE);
  assert.equal(readSiteDeploy("dr-a"), null);
  assert.ok(!kit.ran.some((command) => command.args.includes("push")), "nothing pushed");
});

test("every later backup checks the gh account again: switched to another one, nothing is pushed", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const first = await backupSite("dr-a", kit.deps);
  renameSite("dr-a", "Άλλο όνομα");
  kit.login = "personal-account";
  const err = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(err.code, "provider_auth");
  assert.equal(err.message, wrongLoginSentence("personal-account", "s070s"));
  assert.equal(remoteTip(kit.remoteGitDir("dr-a")), first.sha, "nothing reached GitHub");
});

test("a publish holding the site makes the backup wait (busy, its own Greek sentence)", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const release = acquireSiteLock("dr-a", "publish");
  t.after(release);
  const err = await rejection(() => backupSite("dr-a", kit.deps));
  assert.equal(err.code, "busy");
  assert.equal(describeBackupFailure(err), BACKUP_SENTENCES.busy);
});

test("gitFailure tells offline, a refused login and other failures apart", () => {
  const result = (stderr: string, timedOut = false) => ({ stdout: "", stderr, exitCode: 128, timedOut });
  assert.equal(gitFailure("push", result("fatal: unable to access 'x': Could not resolve host: github.com")).message, BACKUP_SENTENCES.offline);
  assert.equal(gitFailure("push", result("", true)).message, BACKUP_SENTENCES.offline);
  assert.equal(gitFailure("push", result("remote: Repository not found.\nfatal: Authentication failed")).message, BACKUP_SENTENCES.auth);
  // git prints «unable to access» for a refused push too: that is a login problem, not being offline.
  const refusedPush = "remote: Permission to org/dr-a.git denied to someone.\nfatal: unable to access 'https://github.com/org/dr-a.git/': The requested URL returned error: 403";
  assert.equal(gitFailure("push", result(refusedPush)).message, BACKUP_SENTENCES.auth);
  assert.equal(gitFailure("push", result("fatal: unable to access 'https://github.com/o/r.git/': The requested URL returned error: 403")).message, BACKUP_SENTENCES.auth);
  assert.equal(gitFailure("push", result("error: failed to push some refs (non-fast-forward)")).message, BACKUP_SENTENCES.failed);
  assert.equal(describeBackupFailure(new Error("boom")), BACKUP_SENTENCES.failed);
});

test("siteJsonForBackup drops only the backup's own dates, in the sites module's layout", () => {
  const record = { slug: "x", deploy: { mode: "operator", github: { repo: "o/x", backupBranch: "restoria-draft", lastBackupSha: "a".repeat(40), lastBackupAt: "2026-10-03T10:00:00.000Z" } } };
  const text = siteJsonForBackup(`${JSON.stringify(record, null, 2)}\n`);
  assert.equal(text, `${JSON.stringify({ slug: "x", deploy: { mode: "operator", github: { repo: "o/x", backupBranch: "restoria-draft" } } }, null, 2)}\n`);
  assert.equal(siteJsonForBackup("{ not json"), null);
  assert.equal(siteJsonForBackup(JSON.stringify({ slug: "x" })), null, "no deploy block: backed up as it is");
});

test("the operator's own global ignore rules never leave a site file out of the backup (M8)", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  // A global git setting that ignores every JSON file and the media folder.
  const ignore = join(kit.base, "global-ignore");
  writeFileSync(ignore, "*.json\ncontent/media/\n");
  const config = join(kit.base, "global-gitconfig");
  writeFileSync(config, `[core]\n\texcludesFile = ${ignore.replace(/\\/g, "/")}\n`);
  const previous = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = config;
  t.after(() => {
    if (previous === undefined) delete process.env.GIT_CONFIG_GLOBAL;
    else process.env.GIT_CONFIG_GLOBAL = previous;
  });
  mkdirSync(join(kit.sitesDir, "dr-a", "content", "media"), { recursive: true });
  writeFileSync(join(kit.sitesDir, "dr-a", "content", "media", "photo.png"), "png");

  const result = await backupSite("dr-a", kit.deps);
  const files = gitSync(["--git-dir", kit.remoteGitDir("dr-a"), "ls-tree", "-r", "--name-only", result.sha ?? ""]).split("\n");
  for (const expected of ["site.json", "content/content.json", "content/media/photo.png"]) assert.ok(files.includes(expected), expected);
});

/** The site's document saved again, as the editor does (a new revision). */
function saveAgain(slug: string): void {
  const { meta, content } = readSite(slug);
  saveSiteContent(slug, content, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

test("a save made while a backup is pushed still needs the next backup (M6)", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  const run = kit.deps.run!;
  const deps = {
    ...kit.deps,
    run: async (command: PublishCommand) => {
      // The owner saves while the push is on its way: after the folder was staged.
      if (command.args.includes("push")) saveAgain("dr-a");
      return run(command);
    },
  };
  assert.equal((await backupSite("dr-a", deps)).outcome, "pushed");
  assert.ok(readSiteDeploy("dr-a")?.github?.lastBackupAt, "the backup is recorded");
  const queue = createBackupQueue({ delayMs: 1, retryMs: 1, runBackup: async () => ({ outcome: "pushed" }) });
  assert.deepEqual(await resumeBackups(queue), ["dr-a"]);
  await queue.flush("dr-a");
});
