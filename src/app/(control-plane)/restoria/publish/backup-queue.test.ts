import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { createSite, renameSite, updateSiteDeploy } from "../lib/sites";
import { BACKUP_SENTENCES } from "./backup";
import { backupStatus, createBackupQueue, flushBackup, QUEUE_SENTENCES, resumeBackups, scheduleBackup, type BackupQueue } from "./backup-queue";
import { backupKit, blankSite, CF_TOKEN, LOGIN, ORG } from "./backup-test-kit";
import { registerSecret } from "./redact";
import { writeSecrets } from "./secrets";
import { publishError } from "./errors";

/**
 * When the GitHub backup runs (plan 35 WP9): the queue with a fake backup and short delays — no git, no network.
 */

const DELAY_MS = 30;
const RETRY_MS = 60;

function recordingQueue(outcomes: Array<"ok" | Error> = []): { queue: BackupQueue; runs: string[] } {
  const runs: string[] = [];
  const queue = createBackupQueue({
    delayMs: DELAY_MS,
    retryMs: RETRY_MS,
    runBackup: async (slug) => {
      runs.push(slug);
      const next = outcomes.shift() ?? "ok";
      if (next instanceof Error) throw next;
      return { outcome: "pushed" };
    },
  });
  return { queue, runs };
}

test("saves in a row become one backup after the delay, and the site is idle again", async () => {
  const { queue, runs } = recordingQueue();
  queue.schedule("dr-a");
  queue.schedule("dr-a");
  queue.schedule("dr-a");
  assert.equal(queue.entry("dr-a").state, "pending");
  assert.ok(queue.entry("dr-a").nextAttemptAt);
  assert.deepEqual(runs, [], "nothing runs at once");
  await sleep(DELAY_MS * 3);
  await queue.settled();
  assert.deepEqual(runs, ["dr-a"]);
  assert.deepEqual(queue.entry("dr-a"), { state: "idle", nextAttemptAt: null, failure: null, technician: null });
});

test("a save while a backup runs is backed up by the next one, never lost", async () => {
  const runs: string[] = [];
  let release: () => void = () => {};
  const queue = createBackupQueue({
    delayMs: DELAY_MS,
    retryMs: RETRY_MS,
    runBackup: async (slug) => {
      runs.push(slug);
      if (runs.length === 1) await new Promise<void>((resolve) => (release = resolve));
      return { outcome: "pushed" };
    },
  });
  queue.schedule("dr-a");
  const flushed = queue.flush("dr-a");
  await sleep(5);
  assert.equal(queue.entry("dr-a").state, "running");
  queue.schedule("dr-a");
  release();
  await flushed;
  assert.equal(queue.entry("dr-a").state, "pending");
  await sleep(DELAY_MS * 3);
  await queue.settled();
  assert.deepEqual(runs, ["dr-a", "dr-a"]);
});

test("a failed backup stays pending with its Greek reason and is tried again; success clears it", async () => {
  const offline = publishError("provider_error", { provider: "github", reason: "offline" }, BACKUP_SENTENCES.offline);
  const { queue, runs } = recordingQueue([offline, "ok"]);
  queue.schedule("dr-a");
  await queue.flush("dr-a");
  const failed = queue.entry("dr-a");
  assert.equal(failed.state, "retrying");
  assert.equal(failed.failure, BACKUP_SENTENCES.offline);
  assert.ok(failed.nextAttemptAt, "the next attempt is planned");
  await sleep(RETRY_MS * 3);
  await queue.settled();
  assert.deepEqual(runs, ["dr-a", "dr-a"]);
  assert.equal(queue.entry("dr-a").state, "idle");
});

test("flush backs up at once when pending, and does nothing when there is nothing new", async () => {
  const { queue, runs } = recordingQueue();
  await queue.flush("dr-a");
  assert.deepEqual(runs, []);
  queue.schedule("dr-a");
  await queue.flush("dr-a");
  assert.deepEqual(runs, ["dr-a"]);
  await sleep(DELAY_MS * 3);
  assert.deepEqual(runs, ["dr-a"], "the timer of the flushed save does not back up again");
});

test("one backup at a time: two sites run one after the other", async () => {
  let running = 0;
  let most = 0;
  const queue = createBackupQueue({
    delayMs: DELAY_MS,
    runBackup: async () => {
      running += 1;
      most = Math.max(most, running);
      await sleep(10);
      running -= 1;
      return { outcome: "pushed" };
    },
  });
  queue.schedule("dr-a");
  queue.schedule("dr-b");
  await Promise.all([queue.flush("dr-a"), queue.flush("dr-b")]);
  assert.equal(most, 1);
});

test("resumeBackups queues the sites changed since their last backup, only once the backup is set up", async (t) => {
  backupKit(t, { configured: false });
  blankSite("dr-new");
  blankSite("dr-done");
  blankSite("dr-known");
  updateSiteDeploy("dr-done", { github: { repo: `${ORG}/dr-done`, lastBackupAt: new Date(Date.now() + 60_000).toISOString() } });
  updateSiteDeploy("dr-known", { github: { repo: `${ORG}/dr-known`, lastBackupAt: "2020-01-01T00:00:00.000Z" } });
  const { queue } = recordingQueue();
  // No settings: nothing can back up, since every push first checks the gh account against them.
  assert.deepEqual(await resumeBackups(queue), []);
  await writeSecrets({ cloudflareApiToken: CF_TOKEN, githubOrg: ORG, expectedGithubLogin: LOGIN });
  assert.deepEqual((await resumeBackups(queue)).sort(), ["dr-known", "dr-new"]);
});

test("a prospect's throwaway sample is never queued, resumed or scheduled; renamed or published it is (plan 40)", async (t) => {
  backupKit(t);
  createSite({ slug: "prospect-a", displayName: "Δείγμα — Α", source: { kind: "blank", vertical: "doctor" } });
  createSite({ slug: "prospect-b", displayName: "Δείγμα — Β", source: { kind: "blank", vertical: "doctor" } });
  blankSite("dr-new");
  const { queue } = recordingQueue();
  assert.deepEqual(await resumeBackups(queue), ["dr-new"], "the samples are not caught up with at the editor's start");

  scheduleBackup("prospect-a", queue);
  assert.equal(queue.entry("prospect-a").state, "idle", "a save of a sample queues nothing");
  scheduleBackup("dr-new", queue);
  assert.equal(queue.entry("dr-new").state, "pending");

  renameSite("prospect-b", "Β. Παπαδόπουλος");
  assert.deepEqual((await resumeBackups(recordingQueue().queue)).sort(), ["dr-new", "prospect-b"], "renamed by hand: an ordinary site");
});

test("a change to the deploy block (a publish, going offline…) needs a backup; the backup's own record does not", async (t) => {
  backupKit(t);
  blankSite("dr-a");
  updateSiteDeploy("dr-a", { github: { repo: `${ORG}/dr-a` } });
  await sleep(5);
  // The backup records itself: that alone is no change to back up.
  updateSiteDeploy("dr-a", { github: { lastBackupAt: new Date().toISOString(), lastBackupSha: "b".repeat(40) } });
  assert.deepEqual(await resumeBackups(recordingQueue().queue), []);
  await sleep(5);
  // Going offline remembers a detached domain only in site.json: it must reach the backup too.
  updateSiteDeploy("dr-a", { offline: true, detachedDomains: ["dr-a.gr"] });
  assert.deepEqual(await resumeBackups(recordingQueue().queue), ["dr-a"]);
});

test("backupStatus: the stored backup, the queue's state and its Greek sentence", (t) => {
  backupKit(t);
  blankSite("dr-a");
  const { queue } = recordingQueue();
  assert.deepEqual(backupStatus("dr-a", queue), {
    slug: "dr-a",
    state: "idle",
    repo: null,
    lastBackupAt: null,
    lastBackupSha: null,
    nextAttemptAt: null,
    message: null,
  });
  updateSiteDeploy("dr-a", { github: { repo: `${ORG}/dr-a`, lastBackupAt: "2026-10-03T10:00:00.000Z", lastBackupSha: "b".repeat(40) } });
  queue.schedule("dr-a");
  const pending = backupStatus("dr-a", queue);
  assert.equal(pending.state, "pending");
  assert.equal(pending.message, QUEUE_SENTENCES.pending);
  assert.equal(pending.repo, `${ORG}/dr-a`);
  assert.equal(pending.lastBackupAt, "2026-10-03T10:00:00.000Z");
  assert.throws(() => backupStatus("../x", queue));
});

test("an image uploaded since the last backup needs a backup, though it saves nothing (M6)", async (t) => {
  const kit = backupKit(t);
  blankSite("dr-a");
  updateSiteDeploy("dr-a", { github: { repo: `${ORG}/dr-a` } });
  await sleep(5);
  updateSiteDeploy("dr-a", { github: { lastBackupAt: new Date().toISOString() } });
  assert.deepEqual(await resumeBackups(recordingQueue().queue), []);
  await sleep(20);
  mkdirSync(join(kit.sitesDir, "dr-a", "content", "media"), { recursive: true });
  writeFileSync(join(kit.sitesDir, "dr-a", "content", "media", "photo.png"), "png");
  assert.deepEqual(await resumeBackups(recordingQueue().queue), ["dr-a"]);
});

test("a failure only the operator can end is tried again hourly, and soon after the next save (L11)", async () => {
  const runs: string[] = [];
  const outcomes: Array<"ok" | Error> = [publishError("provider_auth", {}, "signed out"), "ok"];
  const queue = createBackupQueue({
    delayMs: DELAY_MS,
    retryMs: RETRY_MS,
    lastingRetryMs: 60_000,
    runBackup: async (slug) => {
      runs.push(slug);
      const next = outcomes.shift() ?? "ok";
      if (next instanceof Error) throw next;
      return { outcome: "pushed" };
    },
  });
  queue.schedule("dr-a");
  await queue.flush("dr-a");
  const waiting = queue.entry("dr-a");
  assert.equal(waiting.state, "retrying");
  assert.ok(Date.parse(waiting.nextAttemptAt ?? "") - Date.now() > 30_000, "an hour's wait, not five minutes");
  // The operator signs in and saves: the next attempt comes after the usual short delay.
  queue.schedule("dr-a");
  await sleep(DELAY_MS * 3);
  await queue.settled();
  assert.deepEqual(runs, ["dr-a", "dr-a"]);
  assert.equal(queue.entry("dr-a").state, "idle");
});

test("CP-PUBLISH-14: a backup that could not be queued is logged through redact()", (t) => {
  registerSecret("queue-secret-abcdef123456");
  const logged: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => void logged.push(args.join(" ")));
  const failing = {
    schedule: () => {
      throw new Error("the queue said queue-secret-abcdef123456");
    },
  } as unknown as BackupQueue;
  scheduleBackup("dr-a", failing);
  assert.equal(logged.length, 1);
  assert.ok(!logged[0].includes("queue-secret-abcdef123456"));
});

test("flushBackup refuses with not_configured while no backup settings exist, and queues nothing", async (t) => {
  backupKit(t, { configured: false });
  const key = Symbol.for("restoria.backupQueue");
  const holder = globalThis as unknown as Record<symbol, BackupQueue | undefined>;
  const { queue, runs } = recordingQueue();
  holder[key] = queue;
  t.after(() => {
    delete holder[key];
  });
  queue.schedule("dr-a");
  await assert.rejects(flushBackup("dr-a"), (err: unknown) => err instanceof Error && (err as { code?: string }).code === "not_configured" && err.message === BACKUP_SENTENCES.notConfigured);
  await sleep(5);
  assert.deepEqual(runs, [], "no backup was started");
  assert.equal(queue.entry("dr-a").state, "pending", "the site stays as it was");
});
