/**
 * One publishing operation per site at a time (plan 35, DESIGN §2 «per-slug lock»): held in this process's memory
 * and as the file `data/repos/<slug>.lock` (`RESTORIA_REPOS_DIR` overrides the folder), so a second editor
 * process sees it too. A refused lock is `busy`.
 *
 * - The file names its owner (a random id). Release removes the file only while it still names that owner, so a
 *   run never removes a lock another run holds.
 * - While the work runs the file is touched every `LOCK_HEARTBEAT_MS`; one untouched for `STALE_LOCK_MS` belongs
 *   to a run that died (the editor closed mid-way) and is taken over.
 * - Only one process at a time may take over a dead lock (the `<slug>.lock.takeover` file), so two can never
 *   both think they hold it.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { STALE_PUBLISH_LOCK_MINUTES } from "@/lib/publish-status";
import { isRecord } from "../lib/is-record";
import { validateSiteSlug } from "../lib/sites";
import { publishError } from "./errors";
import type { AuditOperation } from "./audit";

/** How long an untouched lock file lives; its minutes are also what the «busy» sentence tells the operator. */
export const STALE_LOCK_MS = STALE_PUBLISH_LOCK_MINUTES * 60 * 1000;
/** How often a held lock file is touched, well inside `STALE_LOCK_MS`. */
export const LOCK_HEARTBEAT_MS = 60 * 1000;

/**
 * How long an operator's operation (publish, upgrade, trash, rename, …) waits for the site's backup to finish before
 * saying `busy`. A backup starts by itself a few minutes after a save and takes seconds; a publishing operation is
 * never waited for.
 */
export const BACKUP_WAIT_MS = 60 * 1000;
/** How often the waiting operation looks again. */
const BACKUP_POLL_MS = 250;

const heldInProcess = new Set<string>();

/** `RESTORIA_REPOS_DIR`, else `<cwd>/data/repos`: the site repositories' working copies and their locks. */
export function reposRoot(): string {
  return resolve(process.env.RESTORIA_REPOS_DIR || join(process.cwd(), "data", "repos"));
}

function lockFile(slug: string): string {
  validateSiteSlug(slug);
  return join(reposRoot(), `${slug}.lock`);
}

/**
 * The file exists and has not been touched for `STALE_LOCK_MS`. A missing file is never stale: another process may
 * create it the next moment, and removing "a stale file" would then remove that process's fresh one.
 */
function isStale(file: string, now: number): boolean {
  try {
    return now - statSync(file).mtimeMs > STALE_LOCK_MS;
  } catch (err) {
    if (isMissingFile(err)) return false;
    throw err;
  }
}

function isMissingFile(err: unknown): boolean {
  return (err as NodeJS.ErrnoException).code === "ENOENT";
}

function removeIfPresent(file: string): void {
  try {
    unlinkSync(file);
  } catch (err) {
    if (!isMissingFile(err)) throw err;
  }
}

/** Create `file` only if it does not exist yet; `false` when it does. */
function createExclusive(file: string, body: string): boolean {
  try {
    writeFileSync(file, body, { flag: "wx" });
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw err;
  }
}

/** The owner id written in a lock file, or `null` when it is gone or unreadable. */
function lockOwner(file: string): string | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return isRecord(parsed) && typeof parsed.owner === "string" ? parsed.owner : null;
  } catch {
    return null;
  }
}

/** The operation written in a lock file (`publish`, `backup`, …), or `null` when it is gone or unreadable. */
function lockOperation(file: string): string | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    return isRecord(parsed) && typeof parsed.operation === "string" ? parsed.operation : null;
  } catch {
    return null;
  }
}

/** Remove a dead run's lock file, unless another process is taking it over right now. */
function removeStaleLock(file: string): void {
  const takeover = `${file}.takeover`;
  // A takeover file this old was left by a process killed in the middle of a takeover.
  if (isStale(takeover, Date.now())) removeIfPresent(takeover);
  if (!createExclusive(takeover, `${process.pid}\n`)) return;
  try {
    // Checked again: another process may have taken the lock over since this one looked.
    if (isStale(file, Date.now())) removeIfPresent(file);
  } finally {
    removeIfPresent(takeover);
  }
}

/** Create the lock file, or `false` when a live one exists (one released meanwhile is simply created). */
function createLockFile(file: string, body: string): boolean {
  if (createExclusive(file, body)) return true;
  if (isStale(file, Date.now())) removeStaleLock(file);
  return createExclusive(file, body);
}

/**
 * Touch `file` for one heartbeat; `false` (the heartbeat stops) only when the lock file is gone, or was read and
 * names another owner. A read error or a `touch` error keeps the heartbeat, so the next beat tries again: a lock
 * dropped by one antivirus hiccup would let another process take it over after `STALE_LOCK_MS` while this run
 * still works.
 */
export function heartbeatKeeps(file: string, owner: string, touch: typeof utimesSync = utimesSync): boolean {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (isRecord(parsed) && typeof parsed.owner === "string" && parsed.owner !== owner) return false;
  } catch (err) {
    if (isMissingFile(err)) return false;
    return true;
  }
  try {
    const now = new Date();
    touch(file, now, now);
  } catch {
    // Tried again at the next beat.
  }
  return true;
}

/**
 * The changes to a site's folder that must not run during a publishing operation (audit 37 D-1): a publish still
 * running would otherwise write its GitHub and Cloudflare details into whatever site holds that folder name next.
 */
type SiteFolderOperation = "trash" | "restore" | "rename" | "delete" | "cleanup";

/** Take the site's lock for `operation`, or throw `busy`; returns the release function (safe to call twice). */
export function acquireSiteLock(slug: string, operation: AuditOperation | SiteFolderOperation): () => void {
  const file = lockFile(slug);
  if (heldInProcess.has(slug)) throw publishError("busy", { slug });
  mkdirSync(reposRoot(), { recursive: true });
  const owner = randomBytes(16).toString("hex");
  const body = `${JSON.stringify({ operation, pid: process.pid, owner, at: new Date().toISOString() })}\n`;
  if (!createLockFile(file, body)) throw publishError("busy", { slug });
  heldInProcess.add(slug);

  const heartbeat = setInterval(() => {
    if (!heartbeatKeeps(file, owner)) clearInterval(heartbeat);
  }, LOCK_HEARTBEAT_MS);
  // The heartbeat alone must not keep the editor process running.
  heartbeat.unref();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    clearInterval(heartbeat);
    heldInProcess.delete(slug);
    if (lockOwner(file) !== owner) return;
    try {
      removeIfPresent(file);
    } catch {
      // Left behind, it goes stale and is taken over.
    }
  };
}

/**
 * Run `work` holding the site's lock; the lock is released however `work` ends. While a backup or a cleanup holds
 * it (they start by themselves), wait for it up to `waitMs` instead of refusing: a publish pressed while the
 * backup after a save runs must not fail with «busy» (live test 2026-12-01). The backup itself never waits.
 */
export async function withSiteLock<T>(
  slug: string,
  operation: AuditOperation,
  work: () => Promise<T>,
  waitMs: number = BACKUP_WAIT_MS,
): Promise<T> {
  const release = operation === "backup"
    ? acquireSiteLock(slug, operation)
    : await acquireAfterBackup(slug, operation, waitMs);
  try {
    return await work();
  } finally {
    release();
  }
}

function isBusyError(err: unknown): boolean {
  return isRecord(err) && err.code === "busy";
}

/** The operations that start by themselves and end within seconds: a backup after a save, a working copy's cleanup. */
const WAITED_FOR_OPERATIONS: readonly string[] = ["backup", "cleanup"];

/** `acquireSiteLock`, waiting up to `waitMs` while a backup or a cleanup holds the lock; a publishing holder is `busy` at once. */
async function acquireAfterBackup(
  slug: string,
  operation: AuditOperation | SiteFolderOperation,
  waitMs: number,
): Promise<() => void> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      return acquireSiteLock(slug, operation);
    } catch (err) {
      // No readable operation: the holder released between the two reads (or is writing its file), so try again.
      const holder = isBusyError(err) ? lockOperation(lockFile(slug)) : "";
      const waitable = holder === null || WAITED_FOR_OPERATIONS.includes(holder ?? "");
      if (!waitable || Date.now() >= deadline) throw err;
      await new Promise((done) => setTimeout(done, BACKUP_POLL_MS));
    }
  }
}

/**
 * Run the quick folder change `work` (made by the operator: trash, rename, restore) holding the site's lock: while it is held
 * by a backup or by the cleanup of an idle working copy (`WAITED_FOR_OPERATIONS`), wait for it (up to `waitMs`)
 * instead of refusing, since both start by themselves. A publishing operation still makes it `busy` at once (audit 37 D-1).
 */
export async function withSiteLockAfterBackup<T>(
  slug: string,
  operation: SiteFolderOperation,
  work: () => T,
  waitMs: number = BACKUP_WAIT_MS,
): Promise<T> {
  const release = await acquireAfterBackup(slug, operation, waitMs);
  try {
    return work();
  } finally {
    release();
  }
}
