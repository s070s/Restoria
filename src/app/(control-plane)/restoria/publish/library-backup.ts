/**
 * The GitHub backup of the Owner's component library (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3, D10 a): the folder
 * `data/library/` is committed and pushed to the branch `restoria-draft` of the private repository
 * `<org>/restoria-library`, exactly the way a site folder is (`backup.ts`, whose git steps this reuses): a bare
 * history next to the sites' (`data/repos/_library.backup.git`), every git setting given per command, the `gh`
 * login checked before each push, a fast-forward only, and nothing pushed over a newer backup made on another
 * computer.
 *
 * The repository is found or created under the settings' organisation at each backup (GET only once it exists),
 * and refused when it holds a site's backup (a site folder named `restoria-library`). Every command and call is
 * written to the workspace log (`data/audit/_workspace.jsonl`). The backup runs a while after each library change
 * (`scheduleLibraryBackup`) or when asked («Αντίγραφο ασφαλείας τώρα», `POST /restoria/api/library-backup`).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { controlPlaneDataDir } from "../lib/db";
import { isRecord } from "../lib/is-record";
import { libraryRoot } from "../lib/component-library";
import { writeFileAtomic } from "../lib/sites";
import { SiteError } from "../lib/site-error";
import { ui } from "@/lib/ui-text";
import { auditedRunner, WORKSPACE_LOG } from "./audit";
import {
  checkedGithub,
  commitStaged,
  continueFromRemote,
  backupFailureOf,
  ensureBackupHistory,
  localTip,
  moveHistoryTo,
  pushBackup,
  remoteBackupTip,
  resolveBackupDeps,
  stageFolder,
  type BackupDeps,
  type ResolvedDeps,
} from "./backup";
import type { PublishCommandRunner } from "./run-command";
import { reposRoot } from "./lock";
import { publishError } from "./errors";
import { backedUpSiteJson, ensureSiteRepo } from "./site-repo";

/** The library's private repository, `<org>/restoria-library`. */
export const LIBRARY_REPO_NAME = "restoria-library";
/** The commit message's name: `backup(library): <time>`. */
const COMMIT_NAME = "library";
/** How long after a library change the backup starts (several changes in a row make one backup). */
const LIBRARY_BACKUP_DELAY_MS = 30 * 1000;

const SENTENCES = {
  siteRepo:
    "Το αποθετήριο GitHub restoria-library ανήκει σε έναν ιστότοπο με το ίδιο όνομα φακέλου, οπότε η βιβλιοθήκη δεν στάλθηκε εκεί. Μετονομάστε τον φάκελο εκείνου του ιστότοπου ή το αποθετήριο στο GitHub και δοκιμάστε ξανά.",
  newerElsewhere:
    "Ένας άλλος υπολογιστής έστειλε στο GitHub νεότερο αντίγραφο της βιβλιοθήκης, με στοιχεία που δεν υπάρχουν εδώ, οπότε το αντίγραφο από αυτόν τον υπολογιστή δεν στάλθηκε, για να μην το καλύψει.",
} as const;

/** `data/repos/_library.backup.git`: a site's folder name never starts with `_`, so it cannot clash. */
function libraryBackupGitDir(): string {
  return join(reposRoot(), "_library.backup.git");
}

/** Where the last backup's outcome is kept: `<data>/library-backup.json`, outside the backed-up folder. */
function statusFile(): string {
  return join(controlPlaneDataDir(), "library-backup.json");
}

export interface LibraryBackupStatus {
  repo: string | null;
  lastBackupSha: string | null;
  lastBackupAt: string | null;
  /** The Greek sentence of the last failed attempt, or null after a success. */
  lastError: string | null;
  /** The command a technician runs for `lastError` (UXF-18), else `null`; kept next to it. */
  technician: string | null;
}

const EMPTY_STATUS: LibraryBackupStatus = { repo: null, lastBackupSha: null, lastBackupAt: null, lastError: null, technician: null };

function storedStatus(): LibraryBackupStatus {
  try {
    const record: unknown = JSON.parse(readFileSync(statusFile(), "utf8"));
    if (!isRecord(record)) return EMPTY_STATUS;
    const text = (value: unknown) => (typeof value === "string" ? value : null);
    return { repo: text(record.repo), lastBackupSha: text(record.lastBackupSha), lastBackupAt: text(record.lastBackupAt), lastError: text(record.lastError), technician: text(record.technician) };
  } catch {
    return EMPTY_STATUS;
  }
}

/** The last backup's outcome (an empty one before the first, or when the file cannot be read). */
export function libraryBackupStatus(): LibraryBackupStatus {
  return storedStatus();
}

function writeStatus(patch: Partial<LibraryBackupStatus>): void {
  writeFileAtomic(statusFile(), `${JSON.stringify({ ...storedStatus(), ...patch }, null, 2)}\n`);
}

/** `pushed`: a new backup is on GitHub; `unchanged`: GitHub already has this library; `empty`: no library yet. */
interface LibraryBackupResult {
  readonly outcome: "pushed" | "unchanged" | "empty";
  readonly repo: string | null;
  readonly sha: string | null;
}

/** One backup at a time in this process: a second call waits for the first. */
let running: Promise<unknown> = Promise.resolve();

/**
 * Back the library up now (see the module comment). Throws a `SiteError` whose Greek sentence says what to do; the
 * outcome, success or failure, is kept for `libraryBackupStatus`.
 */
export function backupLibrary(deps: BackupDeps = {}): Promise<LibraryBackupResult> {
  const next = running.then(() => backupLibraryNow(deps));
  running = next.catch(() => undefined);
  return next;
}

async function backupLibraryNow(deps: BackupDeps): Promise<LibraryBackupResult> {
  const workTree = libraryRoot();
  if (!existsSync(workTree)) return { outcome: "empty", repo: null, sha: null };
  try {
    const result = await backupLibraryFolder(workTree, deps);
    writeStatus({ repo: result.repo, lastBackupSha: result.sha, lastBackupAt: new Date().toISOString(), lastError: null, technician: null });
    return result;
  } catch (err) {
    const failure = backupFailureOf(err);
    writeStatus({ lastError: failure.sentence, technician: failure.technician });
    throw err;
  }
}

/** The library's repository, after the login check; one that holds a site's backup is refused. */
async function libraryRepo(deps: ResolvedDeps, network: PublishCommandRunner): Promise<string> {
  const { gh, secrets } = await checkedGithub(WORKSPACE_LOG, deps, network);
  const { repo, created } = await ensureSiteRepo(gh, secrets.githubOrg, LIBRARY_REPO_NAME);
  if (!created && (await backedUpSiteJson(gh, repo.fullName)) !== undefined) {
    throw new SiteError("exists", 409, ui(SENTENCES.siteRepo), { repo: repo.fullName });
  }
  return repo.fullName;
}

async function backupLibraryFolder(workTree: string, backupDeps: BackupDeps): Promise<LibraryBackupResult> {
  const deps = resolveBackupDeps(backupDeps);
  const network = auditedRunner(WORKSPACE_LOG, "backup", deps.run);
  const repo = await libraryRepo(deps, network);
  const url = deps.remoteUrl(repo);
  const gitDir = libraryBackupGitDir();
  await ensureBackupHistory(deps.run, gitDir);

  const remote = await remoteBackupTip(network, gitDir, url);
  const leftBehind = remote ? await continueFromRemote(deps.run, network, gitDir, url, remote) : null;
  const target = { gitDir, workTree };
  const changed = await stageFolder(deps.run, target);
  if (changed && leftBehind) {
    // Another computer backed up something this library does not hold: covering it would hide it.
    await moveHistoryTo(deps.run, gitDir, leftBehind);
    throw publishError("remote_changed", { reason: "newer_backup" }, ui(SENTENCES.newerElsewhere));
  }
  if (changed) await commitStaged(deps.run, target, COMMIT_NAME, deps.now());
  const head = await localTip(deps.run, gitDir);
  if (head === remote) return { outcome: "unchanged", repo, sha: head };
  await pushBackup(network, gitDir, url);
  return { outcome: "pushed", repo, sha: head };
}

let pending: ReturnType<typeof setTimeout> | null = null;

/**
 * Back the library up `LIBRARY_BACKUP_DELAY_MS` after its last change. A failure is kept for
 * `libraryBackupStatus` (offline, not configured…) and tried again at the next change or «Αντίγραφο ασφαλείας τώρα».
 */
export function scheduleLibraryBackup(deps: BackupDeps = {}): void {
  if (pending) clearTimeout(pending);
  pending = setTimeout(() => {
    pending = null;
    backupLibrary(deps).catch(() => undefined);
  }, LIBRARY_BACKUP_DELAY_MS);
  // The timer alone must not keep the editor process (or a test) running.
  pending.unref();
}

