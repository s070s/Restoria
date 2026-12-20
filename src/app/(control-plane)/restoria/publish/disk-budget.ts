/**
 * The editor's disk budget for thousands of sites (RS-SCALE-06, docs/SCALE-EVALUATION.md L50, R13):
 *
 * - the free space of the drive the editor writes to, read for the dashboard (`readDiskStatus`), which warns under
 *   `MIN_FREE_DISK_GB` (`lib/publish-copy.ts` `diskLowSentence`);
 * - the cleanup of an idle site's working copy `data/repos/<slug>/` (`removeIdleWorkingCopy`, `sweepIdleWorkingCopies`):
 *   the copy is a cache of the site's GitHub repository (`publish-checkout.ts`), so what it holds is cloned again by the
 *   next publish or upgrade. It is removed only when nothing in it exists nowhere else:
 *   - never the site folder `data/sites/<slug>` (the editor's own copy of the site), never the backup history;
 *   - never a copy with a changed, new or stashed file, or a commit that GitHub's `origin/main` does not hold;
 *   - never a folder that is not a git repository (it is not ours to judge);
 *   - never while the site's lock is held (a publish, an upgrade, a backup, … is running): the cleanup takes that same
 *     lock for the removal, so none can start in the middle of it either.
 *   A copy that was removed only costs one clone (shallow, see `publish-checkout.ts` `ensureClone`) the next time.
 */
import { existsSync, lstatSync, readdirSync, renameSync, rmSync, statfsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { MIN_FREE_DISK_GB, type DiskStatus } from "../lib/publish-copy";
import { isRecord } from "../lib/is-record";
import { sitesRoot, validateSiteSlug } from "../lib/sites";
import { acquireSiteLock, reposRoot } from "./lock";
import { siteRepoDir, WORKING_COPY_SETTINGS } from "./publish-checkout";
import { runCommand, type PublishCommandRunner } from "./run-command";

const BYTES_PER_GB = 1024 ** 3;
/** The dashboard warns under this many free bytes (reason: `lib/publish-copy.ts` `MIN_FREE_DISK_GB`). */
export const MIN_FREE_DISK_BYTES = MIN_FREE_DISK_GB * BYTES_PER_GB;
/** Reading git's status of a big working copy is local and quick. */
const LOCAL_GIT_TIMEOUT_MS = 2 * 60 * 1000;
/** A removal that failed halfway leaves its folder under this suffix, so the copy's own name is free to be cloned again. */
const REMOVING_SUFFIX = ".removing";

// ---------------------------------------------------------------------------------------------------------
// Free space

/** What `fs.statfsSync` answers that matters here; tests pass their own. */
type FreeSpaceReader = (folder: string) => { readonly bavail: number; readonly bsize: number };

/** The nearest folder at or above `folder` that exists (a fresh editor has no `data/repos` yet). */
function existingFolder(folder: string): string {
  let current = folder;
  while (!existsSync(current)) {
    const parent = join(current, "..");
    if (parent === current) break;
    current = parent;
  }
  return current;
}

function statFree(folder: string): { bavail: number; bsize: number } {
  return statfsSync(existingFolder(folder));
}

/**
 * The free space of the emptiest drive the editor writes its sites and working copies to (they may be on two drives:
 * `RESTORIA_SITES_DIR`, `RESTORIA_REPOS_DIR`), or `null` when none can be read: then the dashboard warns of nothing.
 */
export function readDiskStatus(read: FreeSpaceReader = statFree): DiskStatus | null {
  const free: number[] = [];
  for (const folder of [sitesRoot(), reposRoot()]) {
    try {
      const space = read(folder);
      free.push(space.bavail * space.bsize);
    } catch {
      // A drive that cannot be read is no reason to warn.
    }
  }
  if (free.length === 0) return null;
  return { freeBytes: Math.min(...free), limitBytes: MIN_FREE_DISK_BYTES };
}

// ---------------------------------------------------------------------------------------------------------
// Removing an idle working copy

/** Why a working copy was left: what it holds exists nowhere else, or it is in use, or git could not say. */
type KeptReason = "no_copy" | "not_a_repository" | "busy" | "local_changes" | "unpushed" | "git_failed" | "remove_failed";

export interface CleanupResult {
  readonly removed: boolean;
  readonly kept?: KeptReason;
}

/** One local git command in the working copy; its trimmed output, or `null` when it failed. */
async function gitOutput(run: PublishCommandRunner, dir: string, args: readonly string[], purpose: string): Promise<string | null> {
  const result = await run({ command: "git", args: [...WORKING_COPY_SETTINGS, ...args], cwd: dir, purpose, timeoutMs: LOCAL_GIT_TIMEOUT_MS });
  return result.exitCode === 0 ? result.stdout.trim() : null;
}

/** The reflog subjects of a HEAD move that put a commit GitHub gave there: the clone, and a reset to `origin/main`. */
const GITHUB_HEAD_MOVE = /^(clone:|reset: moving to origin\/main)/;

/** Reflog entries read per ref: the newest ones hold the shallow boundary, and every tip goes on one git command line (Windows caps it near 32 000 characters). */
const REFLOG_ENTRIES_READ = 100;

/**
 * The commits GitHub held that a shallow fetch (`--depth 1`) cut off from `origin/main`: its earlier tips from the reflog, and
 * the commits the clone or a reset to `origin/main` put at HEAD. A fetch that moved `origin/main` on without a reset leaves the copy's own
 * commit behind it, and it is still on GitHub. A missing or empty reflog gives none (git fails then).
 */
async function earlierGithubTips(run: PublishCommandRunner, dir: string): Promise<string[]> {
  const newest = ["-n", String(REFLOG_ENTRIES_READ)];
  const remoteLog = await gitOutput(run, dir, ["reflog", "show", ...newest, "--format=%H", "refs/remotes/origin/main"], "read the earlier commits of GitHub's main");
  const headLog = await gitOutput(run, dir, ["reflog", "show", ...newest, "--format=%H%x09%gs", "HEAD"], "read where the clone and the resets put HEAD");
  const tips = new Set<string>();
  for (const line of (remoteLog ?? "").split(/\r?\n/)) {
    if (/^[0-9a-f]{40,64}$/.test(line.trim())) tips.add(line.trim());
  }
  for (const line of (headLog ?? "").split(/\r?\n/)) {
    const [sha, subject] = line.split("\t");
    if (sha && subject && GITHUB_HEAD_MOVE.test(subject) && /^[0-9a-f]{40,64}$/.test(sha)) tips.add(sha);
  }
  return [...tips];
}

/** Why the copy in `dir` must stay, or `null` when everything in it is on GitHub (or regenerated by a build). */
async function whyKept(run: PublishCommandRunner, dir: string): Promise<KeptReason | null> {
  // Ignored files (the build's `.next`, `out`, the linked `node_modules`) are not listed: a build makes them again.
  const changes = await gitOutput(run, dir, ["status", "--porcelain"], "look for local changes before removing the working copy");
  if (changes === null) return "git_failed";
  if (changes !== "") return "local_changes";
  const stashed = await gitOutput(run, dir, ["stash", "list"], "look for stashed changes before removing the working copy");
  if (stashed === null) return "git_failed";
  if (stashed !== "") return "local_changes";
  // Every commit of HEAD or of a local branch that no remote-tracking branch (`origin/main`, as the last push or fetch left it) or earlier GitHub tip holds.
  const earlierTips = await earlierGithubTips(run, dir);
  const unpushed = await gitOutput(run, dir, ["rev-list", "--count", "HEAD", "--branches", "--not", "--remotes", ...earlierTips], "look for commits GitHub does not have");
  if (unpushed === null) return "git_failed";
  return unpushed === "0" ? null : "unpushed";
}

/** Only the link goes, never the engine's packages behind it (`site-build.ts` links them in for a build). */
function unlinkEnginePackages(dir: string): void {
  const link = join(dir, "node_modules");
  try {
    if (lstatSync(link).isSymbolicLink()) unlinkSync(link);
  } catch {
    // No link: nothing to do.
  }
}

/** The folder renamed away first, so a removal that fails halfway never leaves a broken copy under the site's own name. */
function removeFolder(dir: string): boolean {
  const leaving = `${dir}${REMOVING_SUFFIX}`;
  try {
    rmSync(leaving, { recursive: true, force: true, maxRetries: 3 });
    renameSync(dir, leaving);
  } catch {
    return false;
  }
  try {
    unlinkEnginePackages(leaving);
    rmSync(leaving, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // The folder keeps its other name; the next cleanup removes it.
  }
  return true;
}

function isBusy(err: unknown): boolean {
  return isRecord(err) && err.code === "busy";
}

/**
 * Remove the site's working copy when it is idle and everything in it is on GitHub (see the module comment). Takes the
 * site's lock itself: `busy` while a publishing operation holds it. Never throws for a copy it keeps.
 */
export async function removeIdleWorkingCopy(run: PublishCommandRunner, slug: string): Promise<CleanupResult> {
  const dir = siteRepoDir(slug);
  if (!existsSync(dir)) return { removed: false, kept: "no_copy" };
  if (!existsSync(join(dir, ".git"))) return { removed: false, kept: "not_a_repository" };
  let release: () => void;
  try {
    release = acquireSiteLock(slug, "cleanup");
  } catch (err) {
    if (isBusy(err)) return { removed: false, kept: "busy" };
    throw err;
  }
  try {
    // Looked at under the lock: nothing can change the copy between the look and the removal.
    const kept = await whyKept(run, dir);
    if (kept) return { removed: false, kept };
    return removeFolder(dir) ? { removed: true } : { removed: false, kept: "remove_failed" };
  } finally {
    release();
  }
}

/**
 * After a publishing operation that finished: the site is idle, so its working copy goes when `removeIdleWorkingCopy`
 * allows it. The operation already succeeded, so nothing here may fail it: a copy that is kept or cannot be removed
 * stays for the next time.
 */
export async function releaseIdleWorkingCopy(slug: string, run: PublishCommandRunner = runCommand): Promise<void> {
  try {
    await removeIdleWorkingCopy(run, slug);
  } catch {
    // Only the disk space is lost.
  }
}

interface SweepResult {
  readonly removed: string[];
  readonly kept: Record<string, KeptReason>;
}

/** The names of the folders of `reposRoot()` that are a site's working copy (`<slug>`: no lock, backup history or leftover). */
function workingCopyNames(): string[] {
  const root = reposRoot();
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => {
      try {
        validateSiteSlug(name);
        return true;
      } catch {
        return false;
      }
    });
}

/** A sweep is running in this process: a dashboard that refreshes meanwhile starts no second one. */
let sweeping = false;

/**
 * The dashboard's free-space warning is on (`disk` under its limit): sweep the idle working copies now. `null` when the disk
 * has room, the space is unknown, or a sweep is running already. Never rejects: it runs beside a dashboard read.
 */
export async function sweepWhenDiskLow(disk: DiskStatus | null, run: PublishCommandRunner = runCommand): Promise<SweepResult | null> {
  if (!disk || disk.freeBytes >= disk.limitBytes || sweeping) return null;
  sweeping = true;
  try {
    return await sweepIdleWorkingCopies(run);
  } catch {
    return null;
  } finally {
    sweeping = false;
  }
}

/** `removeIdleWorkingCopy` for every working copy: the copies of the sites that are idle and fully on GitHub go. */
export async function sweepIdleWorkingCopies(run: PublishCommandRunner): Promise<SweepResult> {
  const removed: string[] = [];
  const kept: Record<string, KeptReason> = {};
  for (const slug of workingCopyNames()) {
    const result = await removeIdleWorkingCopy(run, slug);
    if (result.removed) removed.push(slug);
    else if (result.kept) kept[slug] = result.kept;
  }
  return { removed, kept };
}
