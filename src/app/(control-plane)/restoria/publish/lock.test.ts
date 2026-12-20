import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { LOCAL_SENTENCES, STALE_PUBLISH_LOCK_MINUTES } from "@/lib/publish-status";
import { SiteError } from "../lib/site-error";
import { acquireSiteLock, heartbeatKeeps, LOCK_HEARTBEAT_MS, STALE_LOCK_MS, withSiteLock, withSiteLockAfterBackup } from "./lock";

/** The per-site lock (plan 35, DESIGN §2) in a temp folder (`RESTORIA_REPOS_DIR`). */

function tempReposDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-repos-"));
  const previous = process.env.RESTORIA_REPOS_DIR;
  process.env.RESTORIA_REPOS_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_REPOS_DIR;
    else process.env.RESTORIA_REPOS_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

const isBusy = (err: unknown) => err instanceof SiteError && err.code === "busy" && err.status === 409;

test("a second operation on the same site is busy until the first releases; other sites are free", (t) => {
  const dir = tempReposDir(t);
  const release = acquireSiteLock("dr-a", "publish");
  assert.ok(existsSync(join(dir, "dr-a.lock")));
  assert.throws(() => acquireSiteLock("dr-a", "status"), isBusy);
  const other = acquireSiteLock("dr-b", "publish");
  other();
  release();
  release();
  assert.equal(existsSync(join(dir, "dr-a.lock")), false);
  acquireSiteLock("dr-a", "rollback")();
});

test("another process's live lock file is busy; one older than 15 minutes is taken over", (t) => {
  const dir = tempReposDir(t);
  const file = join(dir, "dr-c.lock");
  writeFileSync(file, '{"operation":"publish","pid":1}\n');
  assert.throws(() => acquireSiteLock("dr-c", "publish"), isBusy);
  const old = new Date(Date.now() - STALE_LOCK_MS - 60_000);
  utimesSync(file, old, old);
  const release = acquireSiteLock("dr-c", "publish");
  release();
});

test("release never removes a lock file another run holds now", (t) => {
  const dir = tempReposDir(t);
  const file = join(dir, "dr-e.lock");
  const release = acquireSiteLock("dr-e", "publish");
  // Another process took the file over (as after a stale takeover).
  writeFileSync(file, '{"operation":"publish","pid":1,"owner":"someone-else"}\n');
  release();
  assert.ok(existsSync(file), "the other run's lock is still there");
});

test("a held lock is touched while the work runs, so a long run never looks dead to another process", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const dir = tempReposDir(t);
  const file = join(dir, "dr-f.lock");
  const release = acquireSiteLock("dr-f", "upgrade");
  const old = new Date(Date.now() - STALE_LOCK_MS + 60_000);
  utimesSync(file, old, old);
  t.mock.timers.tick(LOCK_HEARTBEAT_MS);
  assert.ok(Date.now() - statSync(file).mtimeMs < 60_000, "the heartbeat refreshed the file");
  release();
  assert.equal(existsSync(file), false);
});

test("a dead lock another process is taking over right now is busy, not an error", (t) => {
  const dir = tempReposDir(t);
  const file = join(dir, "dr-g.lock");
  writeFileSync(file, '{"operation":"publish","pid":1,"owner":"dead"}\n');
  const old = new Date(Date.now() - STALE_LOCK_MS - 60_000);
  utimesSync(file, old, old);
  writeFileSync(`${file}.takeover`, "1\n");
  assert.throws(() => acquireSiteLock("dr-g", "publish"), isBusy);
  rmSync(`${file}.takeover`);
  const release = acquireSiteLock("dr-g", "publish");
  assert.equal(existsSync(`${file}.takeover`), false);
  release();
});

test("a lock released by its owner a moment ago is taken at once; a missing takeover file is never cleaned up as stale", (t) => {
  const dir = tempReposDir(t);
  const file = join(dir, "dr-h.lock");
  // No lock and no takeover file: nothing is stale, the lock is simply created and no takeover file is left.
  const release = acquireSiteLock("dr-h", "publish");
  assert.equal(existsSync(`${file}.takeover`), false);
  release();
  assert.equal(existsSync(file), false);
  // A fresh takeover file (another process taking over right now) is left alone, even with no lock file.
  writeFileSync(`${file}.takeover`, "1\n");
  const again = acquireSiteLock("dr-h", "publish");
  assert.equal(existsSync(`${file}.takeover`), true, "another process's takeover file is not removed");
  again();
});

test("AUD-07-a-004: the heartbeat survives a touch that throws; it stops for another owner's or a removed lock file", (t) => {
  const dir = tempReposDir(t);
  const file = join(dir, "dr-x.lock");
  writeFileSync(file, '{"operation":"publish","pid":1,"owner":"mine"}\n');
  const failingTouch = () => {
    throw new Error("EPERM: antivirus hiccup");
  };
  assert.equal(heartbeatKeeps(file, "mine", failingTouch), true, "(a) a failed touch keeps the heartbeat");
  writeFileSync(file, '{"operation":"publish","pid":1,"owner":"someone-else"}\n');
  assert.equal(heartbeatKeeps(file, "mine"), false, "(b) another owner stops it");
  rmSync(file);
  assert.equal(heartbeatKeeps(file, "mine"), false, "(c) a removed lock file stops it");
});

test("AUD-07-b-007: a directory at the lock file's path makes acquireSiteLock throw and leaves no in-process hold", (t) => {
  const dir = tempReposDir(t);
  const lockPath = join(dir, "dr-y.lock");
  mkdirSync(lockPath);
  // handlePublishing answers an error that is not a SiteError with PUBLISHING_STOPPED_SENTENCE, and a «busy» one with the busy sentence.
  assert.throws(() => acquireSiteLock("dr-y", "publish"));
  rmSync(lockPath, { recursive: true });
  acquireSiteLock("dr-y", "publish")();
});

test("the «busy» sentence names the minutes after which a dead lock is taken over", () => {
  assert.equal(STALE_LOCK_MS, STALE_PUBLISH_LOCK_MINUTES * 60 * 1000);
  assert.ok(LOCAL_SENTENCES.busy.includes(`σε ${STALE_PUBLISH_LOCK_MINUTES} λεπτά`), LOCAL_SENTENCES.busy);
});

test("RS-SCALE-06: a folder change waits for a backup's or a cleanup's lock, but is busy at once for a publish", async (t) => {
  tempReposDir(t);
  for (const holder of ["backup", "cleanup"] as const) {
    const release = acquireSiteLock("dr-w", holder);
    setTimeout(release, 60);
    assert.equal(await withSiteLockAfterBackup("dr-w", "trash", () => "done", 2000), "done", `waits for ${holder}`);
  }
  const publishing = acquireSiteLock("dr-w", "publish");
  await assert.rejects(() => withSiteLockAfterBackup("dr-w", "trash", () => "done", 2000), isBusy);
  publishing();
});

test("a folder change retries when the holder released between the busy answer and the second read of its file", async (t) => {
  const dir = tempReposDir(t);
  const file = join(dir, "dr-v.lock");
  // A fresh lock file whose operation cannot be read (as when the holder is gone a moment later): never an immediate «busy».
  writeFileSync(file, "{");
  setTimeout(() => rmSync(file, { force: true }), 60);
  assert.equal(await withSiteLockAfterBackup("dr-v", "trash", () => "done", 2000), "done");
});

test("withSiteLock releases the lock however the work ends", async (t) => {
  tempReposDir(t);
  await assert.rejects(() => withSiteLock("dr-d", "upgrade", async () => {
    throw new Error("boom");
  }), /boom/);
  assert.equal(await withSiteLock("dr-d", "upgrade", async () => 42), 42);
});

test("a publish pressed while the backup after a save runs waits for it instead of failing «busy»; a publish holder is busy at once", async (t) => {
  tempReposDir(t);
  const backup = acquireSiteLock("dr-p", "backup");
  setTimeout(backup, 60);
  assert.equal(await withSiteLock("dr-p", "publish", async () => "published", 2000), "published");
  const publishing = acquireSiteLock("dr-p", "publish");
  await assert.rejects(() => withSiteLock("dr-p", "upgrade", async () => "x", 2000), isBusy);
  publishing();
  const other = acquireSiteLock("dr-p", "cleanup");
  await assert.rejects(() => withSiteLock("dr-p", "backup", async () => "x", 2000), isBusy, "a backup never waits");
  other();
});
