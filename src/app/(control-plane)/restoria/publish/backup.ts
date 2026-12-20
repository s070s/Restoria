/**
 * The GitHub backup of a local site (plan 35, DESIGN §7 «GitHub backup», WP9). The whole site folder —
 * `site.json`, `content/` with its media, `public/images/` and `.history/` — is committed and pushed to the branch
 * `restoria-draft` of the site's private repository `<org>/<slug>`, as the settings' GitHub account. Workers
 * Builds builds only `main`, so a backup never builds or publishes anything.
 *
 * How, without touching the site folder or any global git setting:
 * - the history lives in `data/repos/<slug>.backup.git` (a bare repository next to the publishing working copies),
 *   and every git command names it with `--git-dir` and the site folder with `--work-tree`, so the site folder never
 *   holds a `.git` (a duplicate or a trash copy stays clean);
 * - settings are given per command (`-c`): bytes kept as they are (`core.autocrlf=false`), no signing, no hooks,
 *   and the `gh auth git-credential` helper for the network commands, which answers with the settings' account (its
 *   token is the command's `GH_TOKEN`, `github-account.ts`); the token never appears in an argument;
 * - before committing, the branch on GitHub is fetched and the new commit goes on top of it, so a push is always a
 *   fast-forward: nothing is ever force-pushed, and a backup made on another computer stays in the history. When
 *   that other computer backed up after this one did and this folder differs from it, nothing is pushed
 *   (`newerElsewhere`): the older folder would otherwise become what «Επαναφορά από GitHub…» brings back;
 * - the push names `refs/heads/restoria-draft` only, never `main`;
 * - `site.json` is backed up without `deploy.github.lastBackupSha`/`lastBackupAt` (`siteJsonForBackup`): they
 *   change after every push, and would otherwise make every next backup differ;
 * - the repository is created on the first backup (`ensureSiteRepo`, shared with provisioning) and its name is
 *   kept in the `deploy` block of `site.json`; from then on the only GitHub API call is the login check before each
 *   push (`GET /user`: the token must belong to the settings' account) — plus, for an attached site, whose repository
 *   was not made here, `GET /repos/{repo}`: a repository that is not private is refused (`PUBLIC_REPO_SENTENCE`),
 *   and so is one whose own Cloudflare build triggers would build `restoria-draft` (`branchBuilds`).
 *   A deleted site never deletes its repository.
 *
 * A linked site (its own repository, read-only here) is never backed up, nor is a prospect's sample site
 * (`isUnbackedSample`: throwaway and made again from the prospect's details) until it is published. The queue in
 * `backup-queue.ts` decides when this runs; `backup-restore.ts` brings every site back from GitHub.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BACKUP_RECORD_FIELDS, FULL_SHA, type SiteDeploy } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { BACKUP_NOT_CONFIGURED_SENTENCE } from "../lib/publish-copy";
import { isSampleSite, isThrowawaySample, PROSPECT_SLUG_PREFIX, type SiteNames } from "../lib/sample-site";
import { SiteError } from "../lib/site-error";
import { assertWritableSite, listSites, readSiteDeploy, readSiteId, siteDir, updateSiteDeploy, validateSiteSlug } from "../lib/sites";
import { appendAudit, auditCalls, auditedRunner } from "./audit";
import { auditAction } from "./audit-actions";
import { assertPrivateRepo, assertRepoOfSite, ensureSiteRepo } from "./site-repo";
import { publishError } from "./errors";
import { triggersBuildingBranch } from "./builds";
import { cloudflareClient, githubClient, type GithubClient, type HttpFetch } from "./http";
import { listWorkerTriggers } from "./provision-builds";
import { reposRoot, withSiteLock } from "./lock";
import { assertGithubLogin } from "./github-login";
import { readGithubToken, readSecrets, type PublishSecrets } from "./secrets";
import { GH_LOGIN, technicianCommandOf } from "../lib/technician-commands";
import { classifyGitFailure, errorTail, githubRepoUrl, NETWORK_TIMEOUT_MS } from "./publish-checkout";
import { GH_CREDENTIAL_ARGS, runCommand, type PublishCommandResult, type PublishCommandRunner } from "./run-command";

/** The branch every backup goes to (DESIGN §7). */
export const BACKUP_BRANCH = "restoria-draft";
export const BACKUP_REF = `refs/heads/${BACKUP_BRANCH}`;
/** Where a fetched backup branch is kept inside the backup history. */
const FETCHED_BACKUP_REF = `refs/remotes/backup/${BACKUP_BRANCH}`;

const LOCAL_TIMEOUT_MS = 5 * 60 * 1000;
/** `git ls-remote --exit-code` answers 2 when the branch does not exist. */
const NO_SUCH_REF_EXIT = 2;
/** `git diff --quiet` and `git merge-base --is-ancestor` answer 1 for "differs" / "not an ancestor". */
const ANSWER_NO_EXIT = 1;

/**
 * Every git command's own settings: the bytes as they are, no signing or hooks, long Windows paths, and none of the
 * operator's own ignore rules (a global `core.excludesFile` ignoring `*.json` would leave the document out).
 */
const GIT_SETTINGS: readonly string[] = [
  "-c", "core.autocrlf=false",
  "-c", "core.excludesFile=",
  "-c", "core.safecrlf=false",
  "-c", "core.longpaths=true",
  "-c", "core.symlinks=false",
  "-c", "commit.gpgsign=false",
  "-c", "user.name=Restoria",
  "-c", "user.email=restoria-backup@users.noreply.github.com",
];
const SITE_JSON = "site.json";
const GIT_SUFFIX = ".git";
/**
 * Files never backed up: the temp files of `writeFileAtomic` (`<name>.tmp-<pid>-<hex>`), and the local recovery copy
 * `site.json.bak` (it holds the previous backup's own dates, so it would make every backup differ).
 */
const EXCLUDED_PATTERNS = ["*.tmp-*", "/site.json.bak"];

// ---------------------------------------------------------------------------------------------------------
// Greek sentences

export const BACKUP_SENTENCES = {
  offline:
    "Δεν υπάρχει πρόσβαση στο GitHub αυτή τη στιγμή. Οι αλλαγές είναι ασφαλείς σε αυτόν τον υπολογιστή και το αντίγραφο ασφαλείας θα σταλεί αυτόματα μόλις επανέλθει η πρόσβαση στο GitHub.",
  auth: "Το GitHub δεν δέχτηκε το αντίγραφο ασφαλείας. Ζητήστε από τον τεχνικό σας να συνδέσει ξανά τον λογαριασμό της επιχείρησης και το αντίγραφο θα σταλεί ξανά αυτόματα.",
  notConfigured: BACKUP_NOT_CONFIGURED_SENTENCE,
  busy: "Ο ιστότοπος δημοσιεύεται ή αναβαθμίζεται αυτή τη στιγμή. Το αντίγραφο ασφαλείας θα σταλεί αυτόματα μόλις τελειώσει.",
  failed:
    "Το αντίγραφο ασφαλείας στο GitHub δεν στάλθηκε. Θα ξαναδοκιμάσει αυτόματα σε λίγα λεπτά· οι λεπτομέρειες είναι στο «Αρχείο ενεργειών…».",
  linked: "Αυτός ο ιστότοπος είναι συνδεδεμένος με δικό του αποθετήριο, οπότε δεν χρειάζεται αντίγραφο ασφαλείας από εδώ.",
  branchBuilds:
    "Η κατασκευή του ιστότοπου στο Cloudflare ξεκινά και για κάθε αντίγραφο ασφαλείας, οπότε κάθε αντίγραφο θα άφηνε εκεί μια αποτυχημένη κατασκευή. Το αντίγραφο δεν στάλθηκε. Στον πίνακα του Cloudflare (Workers → ο Worker του ιστότοπου → Settings → Build → Branch control) απενεργοποιήστε την επιλογή «non-production branch builds»· το αντίγραφο θα σταλεί ξανά αυτόματα.",
  newerElsewhere:
    "Ένας άλλος υπολογιστής έστειλε στο GitHub νεότερο αντίγραφο ασφαλείας αυτού του ιστότοπου, με αλλαγές που δεν υπάρχουν εδώ, οπότε το αντίγραφο από αυτόν τον υπολογιστή δεν στάλθηκε, για να μην το καλύψει. Για να συνεχίσετε με τις αλλαγές του άλλου υπολογιστή, μετακινήστε τον ιστότοπο στον «Κάδο» (οι αλλαγές αυτού του υπολογιστή μένουν εκεί) και επιλέξτε «Επαναφορά από GitHub…».",
} as const;

const SENTENCE_BY_FAILURE = { auth: BACKUP_SENTENCES.auth, offline: BACKUP_SENTENCES.offline, other: BACKUP_SENTENCES.failed } as const;

// ---------------------------------------------------------------------------------------------------------
// Dependencies

export interface BackupDeps {
  /** Runs `git` and `gh`; tests pass a fake for `gh` and real git on temp folders. */
  readonly run?: PublishCommandRunner;
  /** GitHub API calls; tests pass a recorded-envelope fake. */
  readonly fetch?: HttpFetch;
  /** The address `<org>/<slug>` is pushed to; tests point it at a temp bare repository. */
  readonly remoteUrl?: (repo: string) => string;
  readonly now?: () => Date;
}

export interface ResolvedDeps {
  readonly run: PublishCommandRunner;
  readonly fetch: HttpFetch;
  readonly remoteUrl: (repo: string) => string;
  readonly now: () => Date;
}

export function resolveBackupDeps(deps: BackupDeps = {}): ResolvedDeps {
  return {
    run: deps.run ?? runCommand,
    fetch: deps.fetch ?? ((url, init) => fetch(url, init)),
    // `https://github.com/<org>/<name>.git`, the working copy module's own rule.
    remoteUrl: deps.remoteUrl ?? githubRepoUrl,
    now: deps.now ?? (() => new Date()),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Git, through the backup history

/** `data/repos/<slug>.backup.git`: the site's backup history (`RESTORIA_REPOS_DIR` moves it with the rest). */
export function backupGitDir(slug: string): string {
  validateSiteSlug(slug);
  return join(reposRoot(), `${slug}.backup${GIT_SUFFIX}`);
}

interface GitTarget {
  readonly gitDir: string;
  /** The folder the files come from or go to; absent for commands that only read the history. */
  readonly workTree?: string;
}

function gitArgs(target: GitTarget, args: readonly string[], network: boolean): string[] {
  const workTree = target.workTree ? ["--work-tree", target.workTree] : [];
  const credentials = network ? GH_CREDENTIAL_ARGS : [];
  return [...GIT_SETTINGS, ...credentials, "--git-dir", target.gitDir, ...workTree, ...args];
}

/** One local git command (no network). */
function localGit(run: PublishCommandRunner, target: GitTarget, args: readonly string[], purpose: string): Promise<PublishCommandResult> {
  return run({ command: "git", args: gitArgs(target, args, false), purpose, timeoutMs: LOCAL_TIMEOUT_MS });
}

/** One git command that talks to GitHub, with the `gh` credential helper (a first backup carries every photo, so
 *  it gets the long network timeout of every push). */
function networkGit(run: PublishCommandRunner, target: GitTarget, args: readonly string[], purpose: string): Promise<PublishCommandResult> {
  return run({ command: "git", args: gitArgs(target, args, true), purpose, timeoutMs: NETWORK_TIMEOUT_MS });
}

/** A failed git command as a `provider_error` whose Greek sentence says what happened (offline, login, other),
 *  read by `publish-checkout.ts`'s one classifier, so a refused 403 is never taken for being offline. */
export function gitFailure(purpose: string, result: PublishCommandResult): SiteError {
  const failure = classifyGitFailure(result);
  const reason = failure === "other" ? "git" : failure;
  const sentence = SENTENCE_BY_FAILURE[failure];
  const details = { provider: "github", reason, command: purpose, exitCode: result.exitCode, output: errorTail(result), ...(failure === "auth" ? { technician: GH_LOGIN } : {}) };
  return publishError("provider_error", details, sentence);
}

function mustSucceed(purpose: string, result: PublishCommandResult): PublishCommandResult {
  if (result.exitCode !== 0) throw gitFailure(purpose, result);
  return result;
}

/**
 * Create the bare backup history (its branch `restoria-draft`) when it does not exist yet. The list of files never
 * backed up is written every time, so a history an older engine made leaves out the files added to it since.
 */
export async function ensureBackupHistory(run: PublishCommandRunner, gitDir: string): Promise<void> {
  if (!existsSync(join(gitDir, "HEAD"))) {
    mkdirSync(reposRoot(), { recursive: true });
    const purpose = "create the site's backup history";
    const args = [...GIT_SETTINGS, "init", "--quiet", "--bare", `--initial-branch=${BACKUP_BRANCH}`, gitDir];
    mustSucceed(purpose, await run({ command: "git", args, purpose, timeoutMs: LOCAL_TIMEOUT_MS }));
  }
  mkdirSync(join(gitDir, "info"), { recursive: true });
  writeFileSync(join(gitDir, "info", "exclude"), `${EXCLUDED_PATTERNS.join("\n")}\n`, "utf8");
}

/**
 * Pack the backup history (RS-SCALE-06): every save of a site adds loose objects, and thousands of sites would keep
 * thousands of small files each. `git repack -d` packs only the loose objects into one new pack (cheap, under the site
 * lock), and `git gc --auto` does the full repack only when git itself finds too many packs or loose objects, not after
 * every backup. Nothing a branch, tag or the reflog reaches is removed (only objects nothing reaches for two weeks,
 * git's own default), so a backup commit GitHub does not have yet stays. It is no part of the backup itself: a history
 * that does not exist, or a pack that fails, is left as it is.
 */
export async function trimBackupHistory(run: PublishCommandRunner, gitDir: string): Promise<void> {
  if (!existsSync(join(gitDir, "HEAD"))) return;
  try {
    await localGit(run, { gitDir }, ["repack", "-d", "-q"], "pack the site's backup history");
    await localGit(run, { gitDir }, ["gc", "--auto", "--quiet"], "tidy the site's backup history");
  } catch {
    // Only the disk space is lost.
  }
}

/** The commit `restoria-draft` points to on GitHub, or `null` when the branch does not exist yet. */
export async function remoteBackupTip(run: PublishCommandRunner, gitDir: string, url: string): Promise<string | null> {
  const purpose = "read the backup branch on GitHub";
  const result = await networkGit(run, { gitDir }, ["ls-remote", "--exit-code", url, BACKUP_REF], purpose);
  if (result.exitCode === NO_SUCH_REF_EXIT) return null;
  mustSucceed(purpose, result);
  const sha = result.stdout.trim().split(/\s+/)[0] ?? "";
  if (!FULL_SHA.test(sha)) throw gitFailure(purpose, { ...result, exitCode: 1 });
  return sha;
}

const FETCH_PURPOSE = "fetch the backup branch from GitHub";

function fetchBranch(run: PublishCommandRunner, gitDir: string, url: string): Promise<PublishCommandResult> {
  return networkGit(run, { gitDir }, ["fetch", "--quiet", "--no-tags", url, `+${BACKUP_REF}:${FETCHED_BACKUP_REF}`], FETCH_PURPOSE);
}

/** Fetch `restoria-draft` from GitHub into `FETCHED_BACKUP_REF`. */
async function fetchBackupBranch(run: PublishCommandRunner, gitDir: string, url: string): Promise<void> {
  mustSucceed(FETCH_PURPOSE, await fetchBranch(run, gitDir, url));
}

/**
 * Fetch `restoria-draft` when GitHub has it: `false` when it does not. One network call when it is there; only a
 * failed fetch asks `ls-remote` why (by its exit code, never by git's wording, which may be translated).
 */
export async function fetchBackupBranchIfAny(run: PublishCommandRunner, gitDir: string, url: string): Promise<boolean> {
  const fetched = await fetchBranch(run, gitDir, url);
  if (fetched.exitCode === 0) return true;
  if ((await remoteBackupTip(run, gitDir, url)) === null) return false;
  throw gitFailure(FETCH_PURPOSE, fetched);
}

/** Write the fetched backup's files into `folder` and continue the backup history from it (local git only). */
export async function checkOutFetchedBackup(run: PublishCommandRunner, gitDir: string, folder: string): Promise<void> {
  const write = "write the backed-up files";
  mustSucceed(write, await localGit(run, { gitDir, workTree: folder }, ["read-tree", "--reset", "-u", FETCHED_BACKUP_REF], write));
  const advance = "continue the backup history from GitHub";
  mustSucceed(advance, await localGit(run, { gitDir }, ["update-ref", "HEAD", FETCHED_BACKUP_REF], advance));
}

/** The fetched backup's commit and the time it was made. */
export async function fetchedBackupTip(run: PublishCommandRunner, gitDir: string): Promise<{ sha: string; at: string }> {
  const purpose = "read the restored backup's commit";
  const result = mustSucceed(purpose, await localGit(run, { gitDir }, ["log", "-1", "--format=%H%n%cI", FETCHED_BACKUP_REF], purpose));
  const [sha = "", at = ""] = result.stdout.trim().split(/\r?\n/);
  return { sha, at: new Date(at).toISOString() };
}

/** The `siteId` the backup history's newest commit names, or `null` (no commit yet, or no readable `site.json`). */
async function historySiteId(run: PublishCommandRunner, gitDir: string): Promise<string | null> {
  const result = await localGit(run, { gitDir }, ["show", `HEAD:${SITE_JSON}`], "read which site the backup history belongs to");
  if (result.exitCode !== 0) return null;
  try {
    const siteId: unknown = (JSON.parse(result.stdout) as { siteId?: unknown } | null)?.siteId;
    return typeof siteId === "string" && siteId !== "" ? siteId : null;
  } catch {
    return null;
  }
}

/**
 * The backup history belongs to this site. One left by another site of the same folder name (deleted here, then
 * the name used again) is moved aside as `<slug>.backup-<its siteId>.git` — never continued, never deleted — and a
 * new history is started.
 */
async function ownBackupHistory(run: PublishCommandRunner, gitDir: string, siteId: string): Promise<void> {
  const owner = await historySiteId(run, gitDir);
  if (owner === null || owner === siteId) return;
  const base = gitDir.slice(0, -GIT_SUFFIX.length);
  const aside = existsSync(`${base}-${owner}${GIT_SUFFIX}`) ? `${base}-${owner}-${Date.now()}${GIT_SUFFIX}` : `${base}-${owner}${GIT_SUFFIX}`;
  renameSync(gitDir, aside);
  await ensureBackupHistory(run, gitDir);
}

/** The backup history's newest commit, or `null` before the first one. */
export async function localTip(run: PublishCommandRunner, gitDir: string): Promise<string | null> {
  const result = await localGit(run, { gitDir }, ["rev-parse", "--verify", "--quiet", "HEAD"], "read the newest backup commit");
  return result.exitCode === 0 ? result.stdout.trim() : null;
}

/**
 * Put the next commit on top of GitHub's branch: keep the local history when it already contains `remote` (the last
 * push failed, or nothing changed), else move it to `remote` without touching any file (the index is rebuilt by
 * `git add -A`). A backup made on another computer thus stays in the history and the push stays a fast-forward.
 * The local tip left behind is answered when there was one (another computer backed up since this one did), so the
 * caller can refuse to cover that newer backup; `null` otherwise.
 */
export async function continueFromRemote(run: PublishCommandRunner, network: PublishCommandRunner, gitDir: string, url: string, remote: string): Promise<string | null> {
  const local = await localTip(run, gitDir);
  if (local === remote) return null;
  await fetchBackupBranch(network, gitDir, url);
  if (local) {
    const contains = await localGit(run, { gitDir }, ["merge-base", "--is-ancestor", remote, local], "check the backup history");
    if (contains.exitCode === 0) return null;
    if (contains.exitCode !== ANSWER_NO_EXIT) throw gitFailure("check the backup history", contains);
  }
  await moveHistoryTo(run, gitDir, FETCHED_BACKUP_REF);
  return local;
}

/** Point the backup history at `ref` (no file is touched). */
export async function moveHistoryTo(run: PublishCommandRunner, gitDir: string, ref: string): Promise<void> {
  const purpose = "continue the backup history from GitHub";
  mustSucceed(purpose, await localGit(run, { gitDir }, ["update-ref", "HEAD", ref], purpose));
}

/**
 * `site.json` as it is backed up: without `deploy.github.lastBackupSha`/`lastBackupAt`, which change after every
 * push — kept, the next backup would always differ and push again for nothing. `null` when the file is not JSON
 * (it is then backed up as it is). Same layout as the sites module writes (`writeMeta`).
 */
export function siteJsonForBackup(text: string): string | null {
  let record: unknown;
  try {
    record = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(record) || !isRecord(record.deploy) || !isRecord(record.deploy.github)) return null;
  const github: Record<string, unknown> = { ...record.deploy.github };
  for (const field of BACKUP_RECORD_FIELDS) delete github[field];
  return `${JSON.stringify({ ...record, deploy: { ...record.deploy, github } }, null, 2)}\n`;
}

/** Stage `site.json` as `siteJsonForBackup` makes it (the file itself is not changed). */
async function stageSiteJson(run: PublishCommandRunner, target: GitTarget & { workTree: string }): Promise<void> {
  const backedUp = siteJsonForBackup(readFileSync(join(target.workTree, SITE_JSON), "utf8"));
  if (backedUp === null) return;
  const copy = join(target.gitDir, `${SITE_JSON}.backup`);
  writeFileSync(copy, backedUp, "utf8");
  const purpose = "stage site.json without the backup's own dates";
  const blob = mustSucceed(purpose, await localGit(run, { gitDir: target.gitDir }, ["hash-object", "-w", copy], purpose)).stdout.trim();
  mustSucceed(purpose, await localGit(run, target, ["update-index", "--cacheinfo", `100644,${blob},${SITE_JSON}`], purpose));
}

/** Stage the whole site folder; whether it differs from the backup history's newest commit. */
function stageSiteFolder(run: PublishCommandRunner, target: GitTarget & { workTree: string }): Promise<boolean> {
  return stageFolder(run, target, () => stageSiteJson(run, target));
}

/**
 * Stage the whole folder `target.workTree` (the site's, or the component library's); whether it differs from the
 * backup history's newest commit. `restage` then stages a file differently from the folder (the site's `site.json`).
 */
export async function stageFolder(run: PublishCommandRunner, target: GitTarget & { workTree: string }, restage?: () => Promise<void>): Promise<boolean> {
  mustSucceed("stage the site folder", await localGit(run, target, ["add", "--all"], "stage the site folder"));
  if (restage) await restage();
  const changed = await localGit(run, target, ["diff", "--cached", "--quiet"], "compare with the newest backup");
  if (changed.exitCode === 0) return false;
  if (changed.exitCode !== ANSWER_NO_EXIT) throw gitFailure("compare with the newest backup", changed);
  return true;
}

/** Commit what `stageFolder` staged, as `backup(<name>): <time>`. */
export async function commitStaged(run: PublishCommandRunner, target: GitTarget & { workTree: string }, name: string, at: Date): Promise<void> {
  const message = `backup(${name}): ${at.toISOString()}`;
  mustSucceed("commit the backup", await localGit(run, target, ["commit", "--quiet", "--no-verify", "-m", message], "commit the backup"));
}

/** Push the backup history to `restoria-draft`, never anywhere else and never forced. */
export async function pushBackup(network: PublishCommandRunner, gitDir: string, url: string): Promise<void> {
  const purpose = "push the backup to GitHub";
  mustSucceed(purpose, await networkGit(network, { gitDir }, ["push", "--quiet", url, `HEAD:${BACKUP_REF}`], purpose));
}

// ---------------------------------------------------------------------------------------------------------
// GitHub

/**
 * A GitHub client signed in as the settings' account (`assertGithubLogin`, DESIGN §2): every backup push goes out
 * with that account's token and no other. `not_configured` when there are no settings yet. `slug` names the audit log
 * (`WORKSPACE_LOG` for the component library's backup).
 */
export async function checkedGithub(slug: string, deps: ResolvedDeps, network: PublishCommandRunner): Promise<{ gh: GithubClient; secrets: PublishSecrets }> {
  const secrets = await readSecrets();
  if (!secrets) throw publishError("not_configured", { slug }, BACKUP_SENTENCES.notConfigured);
  const token = await readGithubToken(network, secrets.expectedGithubLogin);
  const gh = githubClient({ token, fetch: deps.fetch, onCall: auditCalls(slug, "backup") });
  await assertGithubLogin(gh, secrets.expectedGithubLogin);
  return { gh, secrets };
}

/**
 * The site's repository, found or created now under the settings' organisation (and kept in `site.json`, so later
 * backups need no repository call), after the login check.
 */
async function createBackupRepo(slug: string, deps: ResolvedDeps, network: PublishCommandRunner): Promise<string> {
  const { gh, secrets } = await checkedGithub(slug, deps, network);
  const { repo, created, securityWarning } = await ensureSiteRepo(gh, secrets.githubOrg, slug);
  // The backup runs in the background with no dialog: a repository left without security alerts is told in the log.
  if (securityWarning) appendAudit(slug, { operation: "backup", action: auditAction.securityAlertsOff(), ok: false, detail: securityWarning });
  // A repository by this name that this call did not create may belong to another site (a reused folder name).
  if (!created) await assertRepoOfSite(gh, repo, readSiteId(slug));
  updateSiteDeploy(slug, { github: { repo: repo.fullName, repoId: repo.id, backupBranch: BACKUP_BRANCH } });
  return repo.fullName;
}

/**
 * Before each push to a repository `site.json` already names: the login check, and — for an attached site, whose
 * repository was not created here — that GitHub still says it is private (`assertPrivateRepo`).
 */
async function checkKnownRepo(slug: string, deps: ResolvedDeps, network: PublishCommandRunner): Promise<void> {
  const { gh, secrets } = await checkedGithub(slug, deps, network);
  const deploy = readSiteDeploy(slug);
  if (deploy?.mode !== "attached" || !deploy.github) return;
  await assertPrivateRepo(gh, deploy.github.repo);
  await refuseBackupBranchBuilds(slug, deploy, secrets, deps.fetch);
}

/**
 * An attached site keeps its own build triggers: when one would build `restoria-draft` (non-production branch
 * builds on), each backup push would start a failed build there, so nothing is pushed. Read-only and best effort:
 * without access to the site's Cloudflare account, or without an answer, the backup goes ahead.
 */
async function refuseBackupBranchBuilds(slug: string, deploy: SiteDeploy, secrets: PublishSecrets, fetch: HttpFetch): Promise<void> {
  const accountId = deploy.cloudflare?.accountId;
  const workerName = deploy.cloudflare?.workerName;
  if (!accountId || !workerName) return;
  const cf = cloudflareClient({ token: secrets.cloudflareApiToken, fetch, readOnly: true, onCall: auditCalls(slug, "backup") });
  let building: readonly unknown[];
  try {
    building = triggersBuildingBranch(await listWorkerTriggers(cf, accountId, workerName), BACKUP_BRANCH);
  } catch {
    return;
  }
  if (building.length > 0) throw new SiteError("invalid_request", 409, BACKUP_SENTENCES.branchBuilds, { reason: "backup_branch_builds" });
}

// ---------------------------------------------------------------------------------------------------------
// One backup

/** `pushed`: a new backup is on GitHub; `unchanged`: GitHub already has this folder; `linked`, `missing` and
 *  `sample`: nothing to back up (a linked site, a site deleted meanwhile, a prospect's throwaway sample). */
type BackupOutcome = "pushed" | "unchanged" | "linked" | "missing" | "sample";

interface BackupResult {
  readonly outcome: BackupOutcome;
  readonly repo: string | null;
  /** The newest backup commit, when there is one. */
  readonly sha: string | null;
}

/**
 * Whether `site` is a prospect's sample that was never published (`lib/sample-site.ts`): throwaway, made again from the
 * prospect's details, so it is never backed up — no repository is made for it and nothing is pushed. Its `deploy`
 * block is read only for a sample; one that cannot be read makes it count as an ordinary site, which is backed up.
 */
export function isUnbackedSample(site: SiteNames): boolean {
  if (!isSampleSite(site)) return false;
  try {
    return isThrowawaySample(site, readSiteDeploy(site.slug));
  } catch {
    return false;
  }
}

/** `isUnbackedSample` for a folder name: the site's name is looked up only for a `prospect-` folder (every save asks). */
export function isUnbackedSampleSlug(slug: string): boolean {
  if (!slug.startsWith(PROSPECT_SLUG_PREFIX)) return false;
  const site = listSites().find((entry) => entry.slug === slug);
  return site !== undefined && isUnbackedSample(site);
}

/** The writable site folder, or why there is nothing to back up. */
function backupSource(slug: string): { workTree: string } | { outcome: "linked" | "missing" | "sample" } {
  if (!existsSync(siteDir(slug))) return { outcome: "missing" };
  try {
    const workTree = assertWritableSite(slug);
    return isUnbackedSampleSlug(slug) ? { outcome: "sample" } : { workTree };
  } catch (err) {
    if (err instanceof SiteError && err.code === "read_only") return { outcome: "linked" };
    if (err instanceof SiteError && err.code === "not_found") return { outcome: "missing" };
    throw err;
  }
}

/**
 * Back the site up now (see the module comment), holding its lock (`busy` while a publish runs). Throws a `SiteError`
 * whose Greek sentence says what to do; the queue keeps the site pending and tries again.
 */
export async function backupSite(slug: string, deps: BackupDeps = {}): Promise<BackupResult> {
  const source = backupSource(slug);
  if ("outcome" in source) return { outcome: source.outcome, repo: null, sha: null };
  const resolved = resolveBackupDeps(deps);
  return withSiteLock(slug, "backup", () => backupLocked(slug, source.workTree, resolved));
}

async function backupLocked(slug: string, workTree: string, deps: ResolvedDeps): Promise<BackupResult> {
  const network = auditedRunner(slug, "backup", deps.run);
  const known = readSiteDeploy(slug)?.github?.repo ?? null;
  const repo = known ?? (await createBackupRepo(slug, deps, network));
  const url = deps.remoteUrl(repo);
  const gitDir = backupGitDir(slug);
  await ensureBackupHistory(deps.run, gitDir);
  await ownBackupHistory(deps.run, gitDir, readSiteId(slug));

  const remote = await remoteBackupTip(network, gitDir, url);
  const leftBehind = remote ? await continueFromRemote(deps.run, network, gitDir, url, remote) : null;
  const target = { gitDir, workTree };
  // The backup holds the folder as it was when staged: a save after this moment needs the next backup.
  const stagedAt = deps.now();
  const changed = await stageSiteFolder(deps.run, target);
  if (changed && leftBehind) {
    // Another computer backed up something this folder does not hold: covering it would hide it from every restore.
    await moveHistoryTo(deps.run, gitDir, leftBehind);
    throw publishError("remote_changed", { slug, reason: "newer_backup" }, BACKUP_SENTENCES.newerElsewhere);
  }
  if (changed) await commitStaged(deps.run, target, slug, deps.now());
  const head = await localTip(deps.run, gitDir);
  if (head === remote) {
    // GitHub holds this folder as staged: recorded, so a media file older than that asks for no backup again.
    if (head) recordBackup(slug, head, stagedAt);
    return { outcome: "unchanged", repo, sha: head };
  }

  // A repository found in site.json had no login check yet in this run: the push needs one (DESIGN §2).
  if (known) await checkKnownRepo(slug, deps, network);
  await pushBackup(network, gitDir, url);
  recordBackup(slug, head, stagedAt);
  await trimBackupHistory(deps.run, gitDir);
  return { outcome: "pushed", repo, sha: head };
}

/** The backup's own record in `site.json` (not a change worth a backup: `BACKUP_RECORD_FIELDS`). */
function recordBackup(slug: string, sha: string | null, stagedAt: Date): void {
  updateSiteDeploy(slug, { github: { backupBranch: BACKUP_BRANCH, lastBackupSha: sha, lastBackupAt: stagedAt.toISOString() } });
}

/** The Greek sentence the queue shows for a failed backup. */
export function describeBackupFailure(err: unknown): string {
  if (!(err instanceof SiteError)) return BACKUP_SENTENCES.failed;
  if (err.code === "busy") return BACKUP_SENTENCES.busy;
  // A GitHub API call (it has a `method`) that got no answer, or a 5xx, is the same as being offline.
  const status = err.details.status;
  const apiCall = err.code === "provider_error" && err.details.method !== undefined;
  if (apiCall && (status === undefined || (typeof status === "number" && status >= 500))) return BACKUP_SENTENCES.offline;
  return err.message;
}

/** A failed backup as shown (UXF-18): its sentence, and the command a technician runs for it (kept with the failure), else `null`. */
export function backupFailureOf(err: unknown): { sentence: string; technician: string | null } {
  return { sentence: describeBackupFailure(err), technician: err instanceof SiteError ? technicianCommandOf(err.details) : null };
}
