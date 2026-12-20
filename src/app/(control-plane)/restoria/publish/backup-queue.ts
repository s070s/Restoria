/**
 * When the GitHub backup runs (plan 35, DESIGN §7 «GitHub backup», WP9): after saves, at most once every few
 * minutes per site, and at once when the editor closes. One backup runs at a time in this process.
 *
 * - `scheduleBackup(slug)` (after a save, a media upload, a rename, a new site) marks the site pending and starts its
 *   timer of `BACKUP_DELAY_MS` unless one is already running: saves in between join that one backup, so a site that
 *   is edited all day backs up every few minutes, never on every keystroke. `scheduleBackupIfChanged(slug)` does the
 *   same after a publishing operation, when the site's `deploy` block changed since its last backup.
 * - `flushBackup(slug)` (the editor's tab closing, `backup-on-leave.ts`) starts the backup now and answers at once:
 *   a reload sends it while the new page is still loading, and a held request (a backup takes minutes when GitHub is
 *   slow) used up the browser's few connections to the editor (RS-FIX-DRAFT-LOAD-HANG).
 * - A failed backup (no network, GitHub signed out, settings missing, a publish holding the site) keeps the site
 *   pending and tries again after `BACKUP_RETRY_MS`; `backupStatus` says why in Greek. Nothing is lost: the site
 *   folder on this computer is the source, and the next backup carries every change since the last one.
 * - When the editor starts again, `resumeBackups` queues every site changed since its last backup (a backup that
 *   was pending when the editor closed). It starts after the request that first used the queue has been handled
 *   (`setImmediate`), never inline in it, and reads everything without blocking the server.
 * - A prospect's throwaway sample site is never queued (`isUnbackedSample`), and `backupSite` skips it too.
 *
 * The queue lives on `globalThis`: Next.js may load this module once per route, and every route must see the same
 * queue.
 */
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { currentRoute, timed } from "@/lib/slow-log";
import { assertWritableSite, listSites, readSiteDeploy, siteDir, validateSiteSlug, type SiteSummary } from "../lib/sites";
import { SiteError } from "../lib/site-error";
import { BACKUP_SENTENCES, backupSite, backupFailureOf, isUnbackedSample, isUnbackedSampleSlug } from "./backup";
import { publishError } from "./errors";
import { redactedMessage } from "./redact";
import { readSecrets } from "./secrets";

/** How long after the first save a backup runs (later saves join it). */
export const BACKUP_DELAY_MS = 3 * 60 * 1000;
/** How long after a failed backup the next attempt runs. */
export const BACKUP_RETRY_MS = 5 * 60 * 1000;
/** How long after a failure that waits for the operator (a login, a setting): trying every 5 minutes cannot help. */
const BACKUP_LASTING_RETRY_MS = 60 * 60 * 1000;
/** The refusals that only the operator can end (sign in again, fix a setting, take another computer's backup). */
const LASTING_FAILURE_CODES: ReadonlySet<string> = new Set(["provider_auth", "not_configured", "remote_changed", "invalid_request", "exists"]);
/** `provider_error` reasons that wait for the operator too (a refused login, a public or missing repository). */
const LASTING_FAILURE_REASONS: ReadonlySet<string> = new Set(["auth", "public", "not_found"]);

/** Whether `err` waits for the operator (`BACKUP_LASTING_RETRY_MS`) rather than for the network. */
function isLastingBackupFailure(err: unknown): boolean {
  if (!(err instanceof SiteError)) return false;
  if (LASTING_FAILURE_CODES.has(err.code)) return true;
  return err.code === "provider_error" && LASTING_FAILURE_REASONS.has(String(err.details.reason ?? ""));
}

type BackupQueueState = "idle" | "pending" | "running" | "retrying";

/** What the editor and the dashboard may show about one site's backup. No secret. */
interface BackupStatus {
  readonly slug: string;
  readonly state: BackupQueueState;
  /** `<org>/<slug>`, once the repository exists. */
  readonly repo: string | null;
  /** When the last backup reached GitHub («Αντίγραφο ασφαλείας: πριν από N λεπτά»), else `null`. */
  readonly lastBackupAt: string | null;
  readonly lastBackupSha: string | null;
  /** When the next attempt runs, while one is waiting. */
  readonly nextAttemptAt: string | null;
  /** A Greek sentence about the queue (waiting, sending, why it failed), else `null`. */
  readonly message: string | null;
}

export const QUEUE_SENTENCES = {
  pending: "Οι αλλαγές θα σταλούν στο αντίγραφο ασφαλείας στο GitHub σε λίγα λεπτά.",
  running: "Το αντίγραφο ασφαλείας στέλνεται τώρα στο GitHub.",
} as const;

interface QueueEntry {
  pending: boolean;
  running: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  nextAttemptAt: number | null;
  /** The last failure's Greek sentence, until a backup succeeds. */
  failure: string | null;
  /** The command a technician runs for `failure` (UXF-18), else `null`; set and cleared with it. */
  technician: string | null;
  /** The last failure waits for the operator: retried hourly, and at once after the next save. */
  lasting: boolean;
}

interface BackupQueueOptions {
  /** Backs one site up; throws when it failed. */
  readonly runBackup: (slug: string) => Promise<unknown>;
  readonly delayMs?: number;
  readonly retryMs?: number;
  readonly lastingRetryMs?: number;
}

export interface BackupQueue {
  schedule(slug: string): void;
  /** Back up now if the site is pending; resolves when done (never rejects). */
  flush(slug: string): Promise<void>;
  /** The queue's part of the status. */
  entry(slug: string): { state: BackupQueueState; nextAttemptAt: string | null; failure: string | null; technician: string | null };
  /** Resolves once every backup queued so far has run (tests). */
  settled(): Promise<void>;
}

/** What `runQueuedBackup` needs from its queue. */
interface QueuedBackupContext {
  readonly entries: Map<string, QueueEntry>;
  readonly runBackup: (slug: string) => Promise<unknown>;
  readonly delayMs: number;
  readonly retryMs: number;
  readonly lastingRetryMs: number;
  readonly arm: (slug: string, entry: QueueEntry, ms: number) => void;
}

/** Stop the entry's timer and forget when the next attempt runs. */
function clearTimer(entry: QueueEntry): void {
  if (entry.timer) clearTimeout(entry.timer);
  entry.timer = null;
  entry.nextAttemptAt = null;
}

/** Run one pending backup, record its failure or success, then re-arm the retry or drop the idle entry. */
async function runQueuedBackup(slug: string, entry: QueueEntry, context: QueuedBackupContext): Promise<void> {
  clearTimer(entry);
  entry.pending = false;
  entry.running = true;
  let delay = context.delayMs;
  try {
    await context.runBackup(slug);
    entry.failure = null;
    entry.technician = null;
    entry.lasting = false;
  } catch (err) {
    const failure = backupFailureOf(err);
    entry.failure = failure.sentence;
    entry.technician = failure.technician;
    entry.lasting = isLastingBackupFailure(err);
    entry.pending = true;
    delay = entry.lasting ? context.lastingRetryMs : context.retryMs;
    // The dashboard shows the sentence (`backupProblem`); the server log keeps it too.
    console.error(`[restoria/backup] ${slug}: ${entry.failure}`);
  } finally {
    entry.running = false;
  }
  // Saved again while it ran, or failed: the next attempt waits its turn.
  if (entry.pending) context.arm(slug, entry, delay);
  else if (entry.failure === null && !entry.timer) context.entries.delete(slug);
}

/** A queue around `runBackup`; `backupQueue()` is the editor's one instance. */
export function createBackupQueue(options: BackupQueueOptions): BackupQueue {
  const delayMs = options.delayMs ?? BACKUP_DELAY_MS;
  const retryMs = options.retryMs ?? BACKUP_RETRY_MS;
  const lastingRetryMs = options.lastingRetryMs ?? BACKUP_LASTING_RETRY_MS;
  const entries = new Map<string, QueueEntry>();
  // One backup at a time: each run waits for the one before it.
  let chain: Promise<void> = Promise.resolve();

  const entryOf = (slug: string): QueueEntry => {
    let entry = entries.get(slug);
    if (!entry) {
      entry = { pending: false, running: false, timer: null, nextAttemptAt: null, failure: null, technician: null, lasting: false };
      entries.set(slug, entry);
    }
    return entry;
  };

  /** Start the site's timer unless it has one (saves in between join it). */
  const arm = (slug: string, entry: QueueEntry, ms: number) => {
    if (entry.timer) return;
    entry.nextAttemptAt = Date.now() + ms;
    entry.timer = setTimeout(() => {
      entry.timer = null;
      void enqueue(slug);
    }, ms);
    // A waiting backup alone must not keep the editor process running.
    entry.timer.unref?.();
  };

  const execute = async (slug: string) => {
    const entry = entries.get(slug);
    // Already backed up by an earlier run (a flush and a timer for the same changes).
    if (!entry || !entry.pending) return;
    await runQueuedBackup(slug, entry, { entries, runBackup: options.runBackup, delayMs, retryMs, lastingRetryMs, arm });
  };

  const enqueue = (slug: string): Promise<void> => {
    const run = chain.then(() => execute(slug));
    chain = run.catch(() => {});
    return chain;
  };

  return {
    schedule(slug) {
      const entry = entryOf(slug);
      entry.pending = true;
      if (entry.running) return;
      // After a save the operator may have fixed the cause meanwhile: the hourly wait is not kept.
      if (entry.lasting) clearTimer(entry);
      arm(slug, entry, delayMs);
    },
    flush(slug) {
      const entry = entries.get(slug);
      if (!entry || !entry.pending) return chain;
      return enqueue(slug);
    },
    entry(slug) {
      const entry = entries.get(slug);
      if (!entry) return { state: "idle", nextAttemptAt: null, failure: null, technician: null };
      const state: BackupQueueState = entry.running ? "running" : entry.failure ? "retrying" : entry.pending ? "pending" : "idle";
      const nextAttemptAt = entry.nextAttemptAt === null ? null : new Date(entry.nextAttemptAt).toISOString();
      return { state, nextAttemptAt, failure: entry.failure, technician: entry.technician };
    },
    settled() {
      return chain;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------
// The editor's queue

const GLOBAL_KEY = Symbol.for("restoria.backupQueue");
const RESUME_KEY = Symbol.for("restoria.backupQueue.resume");

type GlobalWithQueue = typeof globalThis & { [GLOBAL_KEY]?: BackupQueue; [RESUME_KEY]?: Promise<string[]> };

/** The publishing settings are saved (an unreadable file counts as not saved). */
async function settingsSaved(): Promise<boolean> {
  try {
    return (await readSecrets()) !== null;
  } catch {
    return false;
  }
}

/** The site's repository and last backup from `site.json`; nothing when it cannot be read. */
function storedBackup(slug: string): { repo: string | null; lastBackupAt: string | null; lastBackupSha: string | null } {
  try {
    const github = readSiteDeploy(slug)?.github ?? null;
    return { repo: github?.repo ?? null, lastBackupAt: github?.lastBackupAt ?? null, lastBackupSha: github?.lastBackupSha ?? null };
  } catch {
    return { repo: null, lastBackupAt: null, lastBackupSha: null };
  }
}

/** When the site's `deploy` block last changed (`changedAt`), else `null`. */
function deployChangedAt(slug: string): string | null {
  try {
    return readSiteDeploy(slug)?.changedAt ?? null;
  } catch {
    return null;
  }
}

/** The site's folders whose files change without a save (an uploaded image changes no `updatedAt`). */
const MEDIA_FOLDERS: readonly string[] = [join("content", "media"), join("public", "images")];

/** When a file in the site's media folders last changed (milliseconds since 1970), `0` when there is none. */
async function mediaChangedAt(slug: string): Promise<number> {
  let newest = 0;
  for (const folder of MEDIA_FOLDERS) {
    const root = join(siteDir(slug), folder);
    let names: string[];
    try {
      names = await readdir(root, { recursive: true, encoding: "utf8" });
    } catch {
      continue; // no such folder
    }
    for (const name of names) {
      // Async, so a site with many media files never holds the server still while it is looked through.
      const stats = await stat(join(root, name)).catch(() => null);
      if (stats?.isFile()) newest = Math.max(newest, stats.mtimeMs);
    }
  }
  return newest;
}

/**
 * Whether the site changed since its last backup (or was never backed up), and the backup can run at all. A change
 * is a save (`updatedAt`), a change to its `deploy` block (`changedAt`: a publish, an import, going offline…) or a
 * media file written since (an upload, which saves nothing).
 */
async function needsBackup(site: SiteSummary, settingsAreSaved: boolean): Promise<boolean> {
  if (site.readOnly || site.broken) return false;
  // A prospect's throwaway sample is never backed up (`isUnbackedSample`), so it is never «changed since the backup».
  if (isUnbackedSample(site)) return false;
  // Without settings no backup can run: every push first checks the gh account against them.
  if (!settingsAreSaved) return false;
  const { lastBackupAt } = storedBackup(site.slug);
  if (lastBackupAt === null) return true;
  const backedUp = Date.parse(lastBackupAt);
  const deployChanged = Date.parse(deployChangedAt(site.slug) ?? "");
  return Date.parse(site.updatedAt) > backedUp || deployChanged > backedUp || (await mediaChangedAt(site.slug)) > backedUp;
}

/** `needsBackup` for one site by its folder name (`false` when there is no such site). */
async function siteNeedsBackup(slug: string): Promise<boolean> {
  const site = listSites().find((entry) => entry.slug === slug);
  return site !== undefined && (await needsBackup(site, await settingsSaved()));
}

/**
 * Queue every local site changed since its last backup (or never backed up) — when the backup is set up. Run once
 * when the editor's queue is first used; never throws.
 */
export async function resumeBackups(queue: BackupQueue): Promise<string[]> {
  const queued: string[] = [];
  try {
    const saved = await settingsSaved();
    for (const site of listSites()) {
      if (!(await needsBackup(site, saved))) continue;
      queue.schedule(site.slug);
      queued.push(site.slug);
    }
  } catch (err) {
    console.error("[restoria/backup] the sites to back up could not be listed:", redactedMessage(err));
  }
  return queued;
}

/**
 * The editor's one queue, created on first use; `resumeBackups` catches it up right after the current request, not
 * inside it (the first request to need the queue must not wait for every site to be looked through).
 */
export function backupQueue(): BackupQueue {
  const holder = globalThis as GlobalWithQueue;
  let queue = holder[GLOBAL_KEY];
  if (!queue) {
    const created = createBackupQueue({ runBackup: (slug) => backupSite(slug) });
    queue = created;
    holder[GLOBAL_KEY] = created;
    const route = currentRoute();
    holder[RESUME_KEY] = new Promise<string[]>((resolve) => {
      setImmediate(() => resolve(timed(route, "resumeBackups", () => resumeBackups(created))));
    });
  }
  return queue;
}

/**
 * Resolves when the editor's first catch-up (`resumeBackups`) has finished, or at once when it has not started.
 * Test seam: `secrets-async.test.ts` waits for the catch-up before it checks what the catch-up read.
 */
export function resumeFinished(): Promise<unknown> {
  return (globalThis as GlobalWithQueue)[RESUME_KEY] ?? Promise.resolve();
}

/**
 * After a change to the site: back it up within `BACKUP_DELAY_MS` — unless it is a prospect's throwaway sample.
 * Never throws (a save must not fail for it). `queue` is the editor's own, but a test gives its own.
 */
export function scheduleBackup(slug: string, queue?: BackupQueue): void {
  try {
    validateSiteSlug(slug);
    if (isUnbackedSampleSlug(slug)) return;
    (queue ?? backupQueue()).schedule(slug);
  } catch (err) {
    console.error("[restoria/backup] not queued:", redactedMessage(err));
  }
}

/**
 * The editor is closing: back the site up now — when something is waiting for it, or the site changed since its
 * last backup. Leaving an editor without changes makes no network call. The backup is only started: this resolves
 * at once, not when the backup (which may take minutes) is done (see the module comment).
 */
export async function flushBackup(slug: string): Promise<void> {
  validateSiteSlug(slug);
  // Without settings no backup can run: say so, not «sent». An unreadable or busy store keeps going as before.
  const secrets = await readSecrets().catch(() => undefined);
  if (secrets === null) throw publishError("not_configured", { slug }, BACKUP_SENTENCES.notConfigured);
  const queue = backupQueue();
  const route = currentRoute();
  void timed(route, "backup-flush", () => startFlush(queue, slug)).catch((err: unknown) => {
    console.error("[restoria/backup] the backup did not start:", redactedMessage(err));
  });
}

/** The work of `flushBackup`, after its answer: queue the site when it changed, then back it up now. */
async function startFlush(queue: BackupQueue, slug: string): Promise<void> {
  if (queue.entry(slug).state === "idle") {
    if (!(await siteNeedsBackup(slug))) return;
    queue.schedule(slug);
  }
  await queue.flush(slug);
}

/**
 * After a publishing operation (publish, import, set-up, upgrade, offline/online): back the site up within
 * `BACKUP_DELAY_MS` when its `deploy` block changed since the last backup, so «Επαναφορά από GitHub…» on another PC
 * brings back the publishing state too. A dry run that changed nothing queues nothing. Never throws.
 */
export function scheduleBackupIfChanged(slug: string): void {
  try {
    validateSiteSlug(slug);
  } catch (err) {
    console.error("[restoria/backup] not queued:", redactedMessage(err));
    return;
  }
  // The check reads the settings and the media folders without blocking; the operation that called this does not wait for it.
  void siteNeedsBackup(slug)
    .then((needed) => {
      if (needed) backupQueue().schedule(slug);
    })
    .catch((err: unknown) => {
      console.error("[restoria/backup] not queued:", redactedMessage(err));
    });
}

/**
 * Why the site's last backup attempt failed (a Greek sentence: offline, signed out, not configured…), while it
 * waits to try again; else `null`. Reads the queue only if the editor already made it (never starts backups).
 */
export function backupProblem(slug: string): string | null {
  const queue = (globalThis as GlobalWithQueue)[GLOBAL_KEY];
  return queue ? queue.entry(slug).failure : null;
}

/** The command a technician runs for `backupProblem(slug)` (UXF-18), else `null`. */
export function backupTechnician(slug: string): string | null {
  const queue = (globalThis as GlobalWithQueue)[GLOBAL_KEY];
  return queue ? queue.entry(slug).technician : null;
}

/** The site's backup as the editor and the dashboard show it. */
export function backupStatus(slug: string, queue: BackupQueue = backupQueue()): BackupStatus {
  validateSiteSlug(slug);
  const stored = storedBackup(slug);
  const { state, nextAttemptAt, failure } = queue.entry(slug);
  const message = failure ?? (state === "running" ? QUEUE_SENTENCES.running : state === "pending" ? QUEUE_SENTENCES.pending : null);
  return { slug, state, ...stored, nextAttemptAt, message: message ?? linkedSentence(slug) };
}

/** The «not backed up from here» sentence of a linked site, else `null`. */
function linkedSentence(slug: string): string | null {
  try {
    assertWritableSite(slug);
    return null;
  } catch (err) {
    return err instanceof SiteError && err.code === "read_only" ? BACKUP_SENTENCES.linked : null;
  }
}
