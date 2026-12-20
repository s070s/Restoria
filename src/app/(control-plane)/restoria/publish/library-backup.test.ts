import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { libraryRoot } from "../lib/component-library";
import { SiteError } from "../lib/site-error";
import { backupSite } from "./backup";
import { backupKit, blankSite, gitSync, ORG, type BackupKit } from "./backup-test-kit";
import { backupLibrary, LIBRARY_REPO_NAME, libraryBackupStatus } from "./library-backup";

/*
 * The GitHub backup of the component library (plan 42 phase 4, D10 a), with the site backup's own test kit: temp
 * folders, a fake GitHub API and temp bare repositories; the command runner refuses any http(s) address, so no
 * test reaches GitHub, and `RESTORIA_SECRETS_FILE` is a temp file.
 */

/** The kit plus a temp `RESTORIA_DATA_DIR`, so the library lives in the test's own folder. */
function libraryKit(t: TestContext, options: { configured?: boolean } = {}): BackupKit {
  const kit = backupKit(t, options);
  const previous = process.env.RESTORIA_DATA_DIR;
  process.env.RESTORIA_DATA_DIR = join(kit.base, "data");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_DATA_DIR;
    else process.env.RESTORIA_DATA_DIR = previous;
  });
  return kit;
}

function writeLibraryFile(relative: string, body: string): void {
  const file = join(libraryRoot(), ...relative.split("/"));
  mkdirSync(join(file, ".."), { recursive: true });
  writeFileSync(file, body);
}

const remoteFile = (kit: BackupKit, path: string) => gitSync(["--git-dir", kit.remoteGitDir(LIBRARY_REPO_NAME), "show", `restoria-draft:${path}`]);

test("library backup: nothing to do before the library exists", async (t) => {
  const kit = libraryKit(t);
  assert.deepEqual(await backupLibrary(kit.deps), { outcome: "empty", repo: null, sha: null });
  assert.equal(kit.ran.length, 0);
  assert.equal(kit.api.length, 0);
});

test("library backup: the library folder goes to restoria-draft of a private restoria-library repository", async (t) => {
  const kit = libraryKit(t);
  writeLibraryFile("components/karta/v1.json", '{"version":1}\n');

  const first = await backupLibrary(kit.deps);
  assert.equal(first.outcome, "pushed");
  assert.equal(first.repo, `${ORG}/${LIBRARY_REPO_NAME}`);
  assert.deepEqual(kit.repos.get(LIBRARY_REPO_NAME)?.private, true);
  assert.equal(remoteFile(kit, "components/karta/v1.json"), '{"version":1}');
  assert.ok(kit.api.some((call) => call.method === "GET" && call.path === "/user"), "the gh login is checked before the push");
  const status = libraryBackupStatus();
  assert.equal(status.lastBackupSha, first.sha);
  assert.equal(status.lastError, null);
  assert.equal(status.technician, null, "no failure, no command");
  // The push names the backup branch only, never main.
  const pushes = kit.ran.filter((command) => command.args.includes("push"));
  assert.ok(pushes.every((command) => command.args.some((arg) => arg.endsWith(":refs/heads/restoria-draft"))));

  assert.equal((await backupLibrary(kit.deps)).outcome, "unchanged");
  writeLibraryFile("components/karta/v2.json", '{"version":2}\n');
  const third = await backupLibrary(kit.deps);
  assert.equal(third.outcome, "pushed");
  assert.equal(remoteFile(kit, "components/karta/v2.json"), '{"version":2}');
});

test("library backup: without settings it fails with the site backup's sentence, kept for the status", async (t) => {
  const unconfigured = libraryKit(t, { configured: false });
  writeLibraryFile("components/a/v1.json", "{}\n");
  await assert.rejects(backupLibrary(unconfigured.deps), (err) => err instanceof SiteError && err.code === "not_configured");
  assert.match(libraryBackupStatus().lastError ?? "", /GitHub/);
});

test("library backup: a repository that holds a site's backup is never used", async (t) => {
  const kit = libraryKit(t);
  // A site whose folder name is the library's repository name backed up first.
  blankSite(LIBRARY_REPO_NAME);
  assert.equal((await backupSite(LIBRARY_REPO_NAME, kit.deps)).outcome, "pushed");
  writeLibraryFile("components/a/v1.json", "{}\n");
  await assert.rejects(backupLibrary(kit.deps), (err) => err instanceof SiteError && err.code === "exists");
  assert.throws(() => remoteFile(kit, "components/a/v1.json"));
});
