/**
 * The site's working copy of its GitHub repository (plan 35, DESIGN §3 «Publish», WP4): `data/repos/<slug>/`
 * (`reposRoot()`), a clone of `<org>/<slug>`. It is the **one** module for that folder: publishing, the
 * first push of «Πρώτη δημοσίευση…» (P6) in `working-copy.ts`, and the engine upgrade
 * (`upgrade.ts`) all use its folder rule, its `origin` remote, its git failure sentences, its network timeout and
 * its commit identity. Publishing never edits the copy by hand: it is reset to `origin/main`, the site's own files
 * are copied in (`mirrorSiteFiles`), and the result is committed and pushed — Workers Builds then builds `main`
 * in the site's Cloudflare account (DESIGN §7).
 *
 * - `git` runs only through the injected runner (`shell: false`, no prompt); a network command signs in as the
 *   settings' GitHub account for that one command (`-c credential.helper=!gh auth git-credential`, answering with
 *   the command's `GH_TOKEN`: `github-account.ts`), never a token in a URL or an argument and never a change to
 *   the global git configuration (DESIGN §2 P6);
 * - every module that creates or reuses the folder leaves `origin` pointing at the site repository
 *   (`ensureOrigin`), so a copy another module created is always usable here;
 * - every commit names its author on the command line (`commitIdentityArgs`): a new PC without a global git
 *   identity commits like any other;
 * - copying only adds or updates files, never deletes one: an image the owner uploaded through the site's own
 *   `/admin` stays in the repository (DESIGN §3 «images: add/update, never delete»);
 * - a failed command is a `SiteError`: `provider_auth`/`provider_error` for GitHub, `io_error` for a local one,
 *   with git's last lines redacted in `details`.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { PAGE_DATES_PATH, updatePageDates } from "@/lib/page-dates";
import { readPageDatesFile, writePageDatesFile } from "@/lib/page-dates-file";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { parseContent } from "@/lib/schema";
import { STORED_FONTS_FOLDER } from "@/lib/stored-fonts";
import { chooseFormDestination, readFormDestination, withFormDestination, withInboxInStep, type FormAddresses } from "../provisioning/wrangler-config";
import { SiteError } from "../lib/site-error";
import { isAtomicWriteTemp, replacedMediaDir, validateSiteSlug, writeFileAtomic } from "../lib/sites";
import { GH_LOGIN } from "../lib/technician-commands";
import { publishError } from "./errors";
import { GITHUB_AUTH_SENTENCE, providerRefusedSentence, providerUnavailableSentence } from "./http";
import { reposRoot } from "./lock";
import { redact } from "./redact";
import { GH_CREDENTIAL_ARGS, type PublishCommandResult, type PublishCommandRunner } from "./run-command";
import { fillTestImages, TEST_IMAGE_REF, TEST_IMAGE_SOURCE } from "./test-images";

/** The branch Workers Builds builds and publishes; backups go elsewhere (DESIGN §7, WP9). */
export const PUBLISH_BRANCH = "main";
const REMOTE_BRANCH = `origin/${PUBLISH_BRANCH}`;
/** The site's document inside the repository, the file `remote_changed` compares. */
export const CONTENT_PATH = "content/content.json";
/** The site's folders copied into the repository, add or update only. */
const MIRRORED_FOLDERS: readonly string[] = ["content/media", "public/images"];
/** Every path of the repository a publish writes: a change there on GitHub is one the next publish would undo. */
const SITE_OWN_PATHS: readonly string[] = ["content", "public/images"];
/** The engine's sample sites under content/ (kept for its type-checked tests): engine files, never the site's own. */
export const ENGINE_EXAMPLES_PATH = "content/examples";
const ENGINE_EXAMPLES_PATHSPEC = `:(exclude)${ENGINE_EXAMPLES_PATH}`;
/** The site's stored Google fonts (`store-fonts.ts`): made from its document again at every publish, so a change
 *  there on GitHub (an upgrade from another PC) loses nothing. */
const STORED_FONTS_PATHSPEC = `:(exclude)${STORED_FONTS_FOLDER}`;
/** A clone, fetch or push of a site with many images may take minutes: the one limit for every such command. */
export const NETWORK_TIMEOUT_MS = 10 * 60 * 1000;
/** The last part of git's error output kept in a refusal's details. */
const ERROR_TAIL_CHARACTERS = 600;
/** What git prints when GitHub refused the login or the repository (a retry cannot help). Checked before
 *  GIT_OFFLINE_OUTPUT, because git prints «unable to access» for a refused 403 too. */
const GIT_AUTH_FAILURE = /authentication failed|could not read username|permission to .* denied|denied to|requested url returned error: 40[13]|repository not found/i;
/** What git prints when the network (or GitHub) could not be reached. */
const GIT_OFFLINE_OUTPUT =
  /could not resolve host|unable to access|failed to connect|connection (?:refused|reset|timed out)|timed out|network is unreachable|no route to host|ssl|schannel|early eof|remote end hung up|internal server error|service unavailable|bad gateway|\b50[0-4]\b/i;
/** git's push answer when GitHub itself declined it: a protected branch, a required check, a refusing hook. */
const PUSH_DECLINED = /\[remote rejected\]|protected branch|pre-receive hook declined/i;
/** git's push answer when `main` moved on GitHub since it was fetched (checked after `PUSH_DECLINED`). */
const PUSH_BEHIND = /\(fetch first\)|non-fast-forward|\[rejected\]/i;
/** A publish whose push found `main` moved on GitHub: nothing was sent. */
export const MAIN_MOVED_SENTENCE =
  "Ο ιστότοπος στο GitHub άλλαξε από τη στιγμή που ετοιμάστηκε η δημοσίευση (στάλθηκαν άλλες αλλαγές στο μεταξύ). Τίποτα δεν στάλθηκε. Επιλέξτε ξανά «Δημοσίευση» για να δείτε τα ενημερωμένα βήματα.";
/** What to change when GitHub declined the push to `main`. */
export const BRANCH_PROTECTED_HINT =
  "Αν το αποθετήριο έχει προστασία αποστολών (GitHub → Settings → Branches), επιτρέψτε τις αποστολές του λογαριασμού των «Ρυθμίσεων δημοσίευσης…» ή αφαιρέστε την προστασία, και δοκιμάστε ξανά.";
/** Every working-copy command: paths past Windows' 260 characters (deep media folders) still work. */
export const WORKING_COPY_SETTINGS: readonly string[] = ["-c", "core.longpaths=true"];
/**
 * Kept in a new clone's own config (`git clone --config`). `core.autocrlf` is left to the operator's git on purpose:
 * a site's files copied from a Windows checkout may hold CRLF line endings, which that setting turns back into
 * GitHub's on commit; turning it off would commit every such file again with other bytes.
 */
const CLONE_SETTINGS: readonly string[] = ["--config", "core.longpaths=true"];
/**
 * A working copy needs `main`'s newest commit only (RS-SCALE-06): its history stays on GitHub, and a commit the copy lacks
 * is fetched alone when a command needs it (`remoteChangedPaths`). A full clone of a site with many images is 0.1 GB
 * more.
 */
const CLONE_DEPTH_ARGS: readonly string[] = ["--depth", "1"];
/** `git remote get-url` answers 2 when the remote does not exist. */
const NO_SUCH_REMOTE_EXIT = 2;

const LOCAL_GIT_FAILURE =
  "Ο τοπικός φάκελος δημοσίευσης του ιστότοπου δεν ενημερώθηκε, επειδή μια εντολή git απέτυχε. Δοκιμάστε ξανά· αν επαναληφθεί, δείτε το «Αρχείο ενεργειών…».";
const NOT_A_REPOSITORY =
  "Ο φάκελος δημοσίευσης του ιστότοπου υπάρχει αλλά δεν είναι αποθετήριο git, οπότε η δημοσίευση σταμάτησε πριν αλλάξει οτιδήποτε. Μετακινήστε τον φάκελο του ιστότοπου από το data\\repos και δοκιμάστε ξανά.";
const OUTSIDE_ROOT = "Η διαδρομή βρίσκεται έξω από τον φάκελο των αποθετηρίων· η ενέργεια σταμάτησε.";

/** The working copy of one site and the runner its commands go through. */
export interface WorkingCopy {
  readonly slug: string;
  readonly dir: string;
  readonly run: PublishCommandRunner;
}

/** `https://github.com/<org>/<name>.git`: where a site repository is fetched from and pushed to. */
export function githubRepoUrl(repo: string): string {
  return `https://github.com/${repo}.git`;
}

/** `data/repos/<slug>` (validated slug), always directly inside the repositories folder. */
export function siteRepoDir(slug: string): string {
  validateSiteSlug(slug);
  const root = resolve(reposRoot());
  const dir = resolve(root, slug);
  if (dirname(dir) !== root) throw new SiteError("outside_root", 403, OUTSIDE_ROOT);
  return dir;
}

export function openWorkingCopy(slug: string, run: PublishCommandRunner): WorkingCopy {
  return { slug, dir: siteRepoDir(slug), run };
}

/** The author of a commit made here: the operator's GitHub login (a no-reply address, never a real one). */
export interface CommitAuthor {
  readonly name: string;
  readonly email: string;
}

export function commitAuthor(githubLogin: string): CommitAuthor {
  return { name: githubLogin, email: `${githubLogin}@users.noreply.github.com` };
}

/** `-c user.name=… -c user.email=…`: put before `commit`, so a PC without a global git identity commits too. */
export function commitIdentityArgs(author: CommitAuthor): string[] {
  return ["-c", `user.name=${author.name}`, "-c", `user.email=${author.email}`];
}

interface GitOptions {
  /** A command that talks to GitHub: signs in with `gh`, gets the long timeout, and fails as a provider error. */
  readonly network?: boolean;
  /** Exit codes that are answers, not failures (e.g. `rev-parse --verify --quiet` exits 1 for "absent"). */
  readonly allowExit?: readonly number[];
  /** Run here instead of the working copy (the clone runs in `reposRoot()`). */
  readonly cwd?: string;
}

/** git's last error lines, redacted: what a refusal's details keep. */
export function errorTail(result: PublishCommandResult): string {
  const text = `${result.stderr}\n${result.stdout}`.trim();
  return redact(text.slice(-ERROR_TAIL_CHARACTERS));
}

/** Why a git command that talks to GitHub failed: the one reading of git's output, for publishing and backups. */
type GitFailureKind = "auth" | "offline" | "other";

export function classifyGitFailure(result: PublishCommandResult): GitFailureKind {
  const output = `${result.stderr}\n${result.stdout}`;
  if (GIT_AUTH_FAILURE.test(output)) return "auth";
  if (result.timedOut || GIT_OFFLINE_OUTPUT.test(output)) return "offline";
  return "other";
}

/** A failed git command: `io_error` for a local one; for one that talks to GitHub, `provider_auth` or `provider_error`. */
export function gitFailure(purpose: string, result: PublishCommandResult, network: boolean): SiteError {
  const details = { provider: "github", command: purpose, exitCode: result.exitCode, timedOut: result.timedOut, output: errorTail(result) };
  if (!network) return new SiteError("io_error", 500, LOCAL_GIT_FAILURE, redact(details));
  // The sentence asks the technician; the fold holds the sign-in command (UXF2-B5-E).
  if (classifyGitFailure(result) === "auth") return publishError("provider_auth", { ...details, technician: GH_LOGIN }, GITHUB_AUTH_SENTENCE);
  return publishError("provider_error", details, providerUnavailableSentence("github", false));
}

/** Run git in the working copy (`core.longpaths` on); a failure is `gitFailure`. Shared with the engine upgrade. */
export async function git(repo: WorkingCopy, args: readonly string[], purpose: string, options: GitOptions = {}): Promise<PublishCommandResult> {
  const network = options.network === true;
  const result = await repo.run({
    command: "git",
    args: network ? [...GH_CREDENTIAL_ARGS, ...WORKING_COPY_SETTINGS, ...args] : [...WORKING_COPY_SETTINGS, ...args],
    cwd: options.cwd ?? repo.dir,
    purpose,
    ...(network ? { timeoutMs: NETWORK_TIMEOUT_MS } : {}),
  });
  const allowed = options.allowExit ?? [];
  if (result.exitCode !== 0 && !allowed.includes(result.exitCode)) throw gitFailure(purpose, result, network);
  return result;
}

/**
 * `origin` names `url`: added when missing, corrected when it names another address. A copy started by
 * `git init` (an upgrade on a new PC, before this rule) is thus repaired instead of failing every later fetch.
 */
export async function ensureOrigin(repo: WorkingCopy, url: string): Promise<void> {
  const current = await git(repo, ["remote", "get-url", "origin"], "read the working copy's remote", { allowExit: [NO_SUCH_REMOTE_EXIT] });
  if (current.exitCode === NO_SUCH_REMOTE_EXIT) {
    await git(repo, ["remote", "add", "origin", url], "point the working copy at the site repository");
    return;
  }
  if (current.stdout.trim() !== url) await git(repo, ["remote", "set-url", "origin", url], "point the working copy at the site repository");
}

/**
 * The working copy exists, with `origin` at `url` (cloned from it when the folder does not exist yet, e.g. on a new
 * PC; `url` is `githubRepoUrl(<org>/<slug>)` in production).
 */
export async function ensureClone(repo: WorkingCopy, url: string): Promise<void> {
  if (existsSync(join(repo.dir, ".git"))) {
    await ensureOrigin(repo, url);
    return;
  }
  if (existsSync(repo.dir) && readdirSync(repo.dir).length > 0) throw new SiteError("io_error", 500, NOT_A_REPOSITORY);
  const root = reposRoot();
  mkdirSync(root, { recursive: true });
  await git(repo, ["clone", "--quiet", "--no-tags", ...CLONE_DEPTH_ARGS, ...CLONE_SETTINGS, "--branch", PUBLISH_BRANCH, url, repo.slug], "clone the site repository", {
    network: true,
    cwd: root,
  });
}

/**
 * `git fetch origin main`: what GitHub holds now (also what the site's own `/admin` published). `--depth 1` keeps the copy at
 * one commit of history after every fetch (a copy cloned in full before RS-SCALE-06 becomes shallow here), so it does not grow with each publish.
 */
export async function fetchRemote(repo: WorkingCopy): Promise<void> {
  await git(repo, ["fetch", "--quiet", "--no-tags", ...CLONE_DEPTH_ARGS, "origin", PUBLISH_BRANCH], "fetch the published branch", { network: true });
}

/** The commit `ref` names, or `null` when it does not exist. */
export async function commitOf(repo: WorkingCopy, ref: string): Promise<string | null> {
  const result = await git(repo, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], `read the commit of ${ref}`, { allowExit: [1] });
  const sha = result.stdout.trim();
  return result.exitCode === 0 && sha ? sha : null;
}

/**
 * `sha` is in the working copy, fetched alone (`--depth 1`: its files, none of its history) when a shallow copy lacks it.
 * `false` when GitHub does not give it (a rewritten `main`) or cannot be reached.
 */
async function haveCommit(repo: WorkingCopy, sha: string): Promise<boolean> {
  if ((await commitOf(repo, sha)) !== null) return true;
  try {
    await git(repo, ["fetch", "--quiet", "--no-tags", "--depth", "1", "origin", sha], "fetch the commit of the last publish", { network: true, allowExit: [128] });
  } catch {
    return false;
  }
  return (await commitOf(repo, sha)) !== null;
}

/** The git blob id of `content/content.json` at `ref`, or `null` when the file is not there. */
export async function contentBlobAt(repo: WorkingCopy, ref: string): Promise<string | null> {
  return blobAt(repo, ref, CONTENT_PATH);
}

/** The git blob id of the repository file `path` at `ref`, or `null` when it is not there. */
async function blobAt(repo: WorkingCopy, ref: string, path: string): Promise<string | null> {
  const result = await git(repo, ["rev-parse", "--verify", "--quiet", `${ref}:${path}`], `read the blob of ${path} at ${ref}`, {
    allowExit: [1, 128],
  });
  const blob = result.stdout.trim();
  return result.exitCode === 0 && blob ? blob : null;
}

/** The blob id the site's own copy of `path` would get in a commit here (git's own filters), or `null` when it has none. */
async function localBlobOf(repo: WorkingCopy, siteFolder: string, path: string): Promise<string | null> {
  const file = join(siteFolder, path);
  if (!existsSync(file)) return null;
  const result = await git(repo, ["hash-object", `--path=${path}`, file], `hash the site's ${path}`);
  return result.stdout.trim() || null;
}

/** `origin/main` holds exactly the site's own copy of `path`: nothing of it would be lost by a publish. */
export async function sameAsLocal(repo: WorkingCopy, siteFolder: string, path: string): Promise<boolean> {
  const [online, local] = await Promise.all([blobAt(repo, REMOTE_BRANCH, path), localBlobOf(repo, siteFolder, path)]);
  return online !== null && online === local;
}

/**
 * The files under `content/` and `public/images/` that differ between `since` (the commit this editor published or
 * imported last) and `origin/main`: changed on GitHub since then — e.g. an image replaced by hand without touching
 * the document. `null` when git does not know `since` (a rewritten `main`); the document's blob still guards then.
 */
export async function remoteChangedPaths(repo: WorkingCopy, since: string): Promise<string[] | null> {
  if (!(await haveCommit(repo, since))) return null;
  const args = ["-c", "core.quotepath=false", "diff", "--name-only", since, REMOTE_BRANCH, "--", ...SITE_OWN_PATHS, ENGINE_EXAMPLES_PATHSPEC, STORED_FONTS_PATHSPEC, `:(exclude)${PAGE_DATES_PATH}`];
  const result = await git(repo, args, "list the site's files changed on GitHub since the last publish", { allowExit: [128] });
  if (result.exitCode !== 0) return null;
  return result.stdout.split("\n").map((line) => line.trim()).filter((line) => line !== "");
}

/** The published `content/content.json` as text (what the site's own `/admin` may have changed). */
export async function readRemoteContent(repo: WorkingCopy): Promise<string> {
  const result = await git(repo, ["show", `${REMOTE_BRANCH}:${CONTENT_PATH}`], "read the published content");
  return result.stdout;
}

/** The content of the blob `blob` as this working copy holds it (`git cat-file blob`), `null` when it does not hold it. */
export async function readBlobText(repo: WorkingCopy, blob: string): Promise<string | null> {
  const result = await git(repo, ["cat-file", "blob", blob], `read the blob ${blob}`, { allowExit: [1, 128] });
  return result.exitCode === 0 ? result.stdout : null;
}

/** The working copy equals `origin/main` again: tracked files reset, untracked leftovers under the copied paths gone. */
export async function resetToRemote(repo: WorkingCopy): Promise<void> {
  await git(repo, ["reset", "--quiet", "--hard", REMOTE_BRANCH], "reset the working copy to the published branch");
  await git(repo, ["clean", "-f", "-d", "-q", "--", "content", "public/images"], "remove files left over by an earlier run");
}

/**
 * `origin/main` as GitHub holds it now: the copy is cloned when missing (a fresh clone needs no fetch), else
 * fetched. `true` when it was cloned.
 */
export async function cloneOrFetch(repo: WorkingCopy, url: string): Promise<boolean> {
  const cloned = !existsSync(join(repo.dir, ".git"));
  await ensureClone(repo, url);
  if (!cloned) await fetchRemote(repo);
  return cloned;
}

/** The copy at the site repository's `main`: cloned when missing, else fetched and reset («Σύνδεση τομέα…»'s finish). */
export async function syncToRemote(repo: WorkingCopy, url: string): Promise<void> {
  const cloned = await cloneOrFetch(repo, url);
  if (cloned) return;
  await git(repo, ["checkout", "--quiet", "-B", PUBLISH_BRANCH, REMOTE_BRANCH], "switch to the published main");
  await resetToRemote(repo);
}

function sameFile(from: string, to: string): boolean {
  if (!existsSync(to)) return false;
  if (statSync(from).size !== statSync(to).size) return false;
  return readFileSync(from).equals(readFileSync(to));
}

/** Copy `from` over `to` unless they already hold the same bytes; `true` when it copied. */
function copyIfChanged(from: string, to: string): boolean {
  if (sameFile(from, to)) return false;
  copyFileSync(from, to);
  return true;
}

/** `from`'s bytes written to `to` through a temp file and a rename: a stop in the middle never leaves half a file. */
function copyFileAtomic(from: string, to: string): void {
  writeFileAtomic(to, readFileSync(from));
}

/** Copy `from` to `to` (atomically) only when `to` does not exist yet; `true` when it copied. */
function copyIfMissing(from: string, to: string): boolean {
  if (existsSync(to)) return false;
  copyFileAtomic(from, to);
  return true;
}

/** The site's own file `target` copied to its place (its path in the site) in `keepFolder`, before it is replaced. */
function keepReplacedFile(target: string, siteFolder: string, keepFolder: string): void {
  const kept = join(keepFolder, relative(siteFolder, target));
  mkdirSync(dirname(kept), { recursive: true });
  copyFileAtomic(target, kept);
}

/**
 * `from` becomes the site's `to`: the one it replaces is kept first (`keepReplacedFile`; when that fails nothing is
 * replaced), then the new bytes are written atomically. Nothing happens when both hold the same bytes; `true` when
 * `to` changed.
 */
function replaceKeepingOld(from: string, to: string, siteFolder: string, keepFolder: string): boolean {
  if (sameFile(from, to)) return false;
  if (existsSync(to)) keepReplacedFile(to, siteFolder, keepFolder);
  copyFileAtomic(from, to);
  return true;
}

/**
 * Every file below `from` copied to the same place below `to` by `copy` (links skipped: a site never needs one, and
 * one could point outside it; a temp file of a stopped write, `<name>.tmp-<pid>-<hex>`, is skipped too: it must never
 * reach the site's repository, AUD-17-a-003); the number copied. Nothing is ever deleted.
 */
function copyFolder(from: string, to: string, copy: (source: string, target: string) => boolean): number {
  if (!existsSync(from)) return 0;
  mkdirSync(to, { recursive: true });
  let copied = 0;
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (entry.isSymbolicLink() || isAtomicWriteTemp(entry.name)) continue;
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) copied += copyFolder(source, target, copy);
    else if (entry.isFile() && copy(source, target)) copied++;
  }
  return copied;
}

/**
 * «Λήψη αλλαγών»: the media and public images the working copy (reset to `origin/main`) holds and
 * the site folder lacks — what the owner uploaded through the site's own `/admin` — copied into the site folder, so
 * the imported document's photos are there for the editor and the pre-publish checks. A local file is replaced only
 * when it is one of `changedOnline` (repository paths changed on GitHub since the last publish), never deleted, and
 * the one replaced is kept first in `<site>/.history/media/<stamp>/` (`replacedMediaDir`, `now` names the stamp).
 * Every file is written through a temp file and a rename, so a stop in the middle leaves no half file (L8). The
 * number of files copied.
 */
export function importRepoMedia(repoDir: string, siteFolder: string, changedOnline: readonly string[] = [], now: Date = new Date()): number {
  const replaced = new Set(changedOnline.map((path) => resolve(repoDir, path)));
  const keepFolder = replacedMediaDir(siteFolder, now);
  const copy = (source: string, target: string) =>
    replaced.has(resolve(source)) ? replaceKeepingOld(source, target, siteFolder, keepFolder) : copyIfMissing(source, target);
  let copied = 0;
  for (const folder of MIRRORED_FOLDERS) copied += copyFolder(join(repoDir, folder), join(siteFolder, folder), copy);
  return copied;
}

/**
 * Copy the site's document, media and public images into the working copy (add or update, never delete); the
 * number of files copied. `siteFolder` is `assertWritableSite(slug)`: a local site, never a linked one.
 */
export function mirrorSiteFiles(siteFolder: string, repoDir: string): number {
  const document = join(siteFolder, CONTENT_PATH);
  if (!existsSync(document)) throw new SiteError("io_error", 500, LOCAL_SENTENCES.io_error);
  mkdirSync(join(repoDir, "content"), { recursive: true });
  let copied = copyIfChanged(document, join(repoDir, CONTENT_PATH)) ? 1 : 0;
  for (const folder of MIRRORED_FOLDERS) copied += copyFolder(join(siteFolder, folder), join(repoDir, folder), copyIfChanged);
  return copied;
}

/** The working copy's `wrangler.jsonc`, the one file outside `SITE_OWN_PATHS` a publish may change (the form's recipient). */
export const WRANGLER_PATH = "wrangler.jsonc";
const FORM_BINDING_MISSING =
  "Το wrangler.jsonc του ιστότοπου δεν έχει τη σύνδεση αποστολής φόρμας (FORM_EMAIL), οπότε ο παραλήπτης της φόρμας δεν μπορεί να γραφτεί και η δημοσίευση δεν έγινε. Αφαιρέστε το «Παραλήπτης φόρμας» ή προσθέστε τη σύνδεση send_email στο αρχείο.";
const FORM_DESTINATION_REFUSED =
  "Ο παραλήπτης της φόρμας δεν μπόρεσε να γραφτεί στις ρυθμίσεις του ιστότοπου (δεν είναι έγκυρη διεύθυνση email), οπότε η δημοσίευση δεν έγινε. Διορθώστε το «Παραλήπτης φόρμας» στις «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Φόρμα επικοινωνίας».";

function textOf(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * The two addresses the working copy's document gives the contact form (`FormAddresses`); none when the document is
 * missing or does not parse as JSON (the checks block that earlier). Read from the copied file, never from `readers`:
 * the recipient is for `wrangler.jsonc` only and no page ever receives it.
 */
export function formAddressesOf(repoDir: string): FormAddresses {
  try {
    return formAddressesFromText(readFileSync(join(repoDir, CONTENT_PATH), "utf8"));
  } catch {
    return {};
  }
}

/** `formAddressesOf` for a document's text (the upgrade reads it from git); none when it is not JSON. */
export function formAddressesFromText(documentText: string | null): FormAddresses {
  if (documentText === null) return {};
  try {
    const document = JSON.parse(documentText) as {
      contact?: { email?: unknown };
      integrations?: { formDelivery?: { recipient?: unknown } };
    } | null;
    return { recipient: textOf(document?.integrations?.formDelivery?.recipient), contactEmail: textOf(document?.contact?.email) };
  } catch {
    return {};
  }
}

/** `wrangler` text with the contact form's destination chosen, and the address written when the text changed (else `null`). */
export interface ChosenFormDestination {
  readonly text: string;
  readonly written: string | null;
}

/**
 * `wrangler` text with the contact form's destination chosen by `chooseFormDestination` (`writtenBefore`: the address this
 * editor wrote last); the same text when nothing is to be written. A recipient that cannot be written is `io_error` with its
 * own sentence (an invalid address, or a file without the `FORM_EMAIL` binding), never a silent skip.
 */
export function chooseFormDestinationText(wrangler: string, addresses: FormAddresses, writtenBefore?: string | null): ChosenFormDestination {
  const current = readFormDestination(wrangler);
  const address = chooseFormDestination(current, addresses, writtenBefore);
  // A destination edited by hand stays, and is copied into `vars.FORM_EMAIL_TO`; nothing is recorded as written by the editor.
  if (address === null) return { text: withInboxInStep(wrangler), written: null };
  if (current === null) throw new SiteError("io_error", 500, FORM_BINDING_MISSING);
  try {
    const text = withFormDestination(wrangler, address);
    return { text, written: text === wrangler ? null : address };
  } catch (err) {
    throw new SiteError("io_error", 500, FORM_DESTINATION_REFUSED, { reason: redact(err instanceof Error ? err.message : String(err)) });
  }
}

/**
 * A publish after the first: the working copy's `wrangler.jsonc` gets the form's destination the document names
 * (`chooseFormDestinationText`, RS-UX-FIX-06), so a «Παραλήπτης φόρμας» typed later reaches the Worker. The address written, or
 * `null` when the file did not change.
 */
export function applyFormDestination(repoDir: string, writtenBefore?: string | null): string | null {
  const file = join(repoDir, WRANGLER_PATH);
  if (!existsSync(file)) return null;
  const original = readFileSync(file, "utf8");
  const chosen = chooseFormDestinationText(original, formAddressesOf(repoDir), writtenBefore);
  if (chosen.text === original) return null;
  writeFileAtomic(file, chosen.text);
  return chosen.written;
}

/**
 * Keeps the sitemap's date ledger (`content/page-dates.json`, page-dates.ts, SEO-15) in step with the document the
 * working copy now holds: a page whose content changed gets today's date, the rest keep theirs. Written only when it
 * differs, so a publish with nothing new still has nothing to send. Called after the site's document is copied in and
 * before a test publish's test images are, so a test image never counts as a change. `true` when the file changed.
 * A document that does not parse (the checks block those earlier) leaves the ledger as it was.
 */
export function recordPageDates(repoDir: string, now: Date): boolean {
  let document;
  try {
    document = parseContent(JSON.parse(readFileSync(join(repoDir, CONTENT_PATH), "utf8")));
  } catch {
    return false;
  }
  const today = now.toISOString().slice(0, 10);
  return writePageDatesFile(repoDir, updatePageDates(readPageDatesFile(repoDir), document, today));
}

/**
 * A test publish only (`test-images.ts`): the working copy's document gets a test image wherever a service has no
 * photo, and the engine's placeholder (from `enginePath`) is copied next to its media. The site's own document is
 * never touched; nothing is written when no photo is missing. The filled places.
 */
export function applyTestImages(repoDir: string, enginePath: string): readonly string[] {
  const contentFile = join(repoDir, CONTENT_PATH);
  const result = fillTestImages(JSON.parse(readFileSync(contentFile, "utf8")) as unknown);
  if (result.filled.length === 0) return result.filled;
  const target = join(repoDir, TEST_IMAGE_REF);
  mkdirSync(dirname(target), { recursive: true });
  copyIfChanged(join(enginePath, ...TEST_IMAGE_SOURCE), target);
  // The same form as every saved document (`serializeSeededContent`).
  writeFileAtomic(contentFile, `${JSON.stringify(result.document, null, 2)}\n`);
  return result.filled;
}

/**
 * Stage every path a publish writes — the copied document, media and images, and the stored fonts
 * (`store-fonts.ts`, which may also remove them) — and list the files that differ from `origin/main` (none ⇒
 * nothing to publish).
 */
export async function stageMirror(repo: WorkingCopy): Promise<string[]> {
  // A path that does not exist would make `git add` fail, so only the ones present are named.
  const paths = [...SITE_OWN_PATHS, WRANGLER_PATH].filter((path) => existsSync(join(repo.dir, path)));
  await git(repo, ["add", "-A", "--", ...paths], "stage the site's content, images and form recipient");
  const result = await git(repo, ["-c", "core.quotepath=false", "diff", "--cached", "--name-only"], "list the changed files");
  return result.stdout.split("\n").map((line) => line.trim()).filter((line) => line !== "");
}

/** Stage every change of the working copy; whether anything differs from the last commit. */
export async function stageAll(repo: WorkingCopy): Promise<boolean> {
  await git(repo, ["add", "-A"], "stage the change");
  const status = await git(repo, ["status", "--porcelain"], "check for a change");
  return status.stdout.trim() !== "";
}

/**
 * A push GitHub declined although it could be sent: the branch is protected, needs a review or a status check, or a
 * hook refused it — every retry gets the same answer, so the sentence says what to change.
 */
function pushRefusal(purpose: string, result: PublishCommandResult): SiteError | null {
  if (classifyGitFailure(result) === "auth") return null;
  const output = `${result.stderr}\n${result.stdout}`;
  const details = { provider: "github", command: purpose, exitCode: result.exitCode, output: errorTail(result) };
  if (PUSH_DECLINED.test(output)) {
    return publishError("provider_error", { ...details, reason: "push_declined" }, `${providerRefusedSentence("github")} ${BRANCH_PROTECTED_HINT}`);
  }
  // Nothing was sent: what is on GitHub now must be looked at first, with a new plan.
  if (PUSH_BEHIND.test(output)) return publishError("plan_changed", { ...details, reason: "main_moved" }, MAIN_MOVED_SENTENCE);
  return null;
}

/** Whether `sha` is `main` on GitHub after all: a push that landed although its answer was lost (a timeout). */
async function landedOnGithub(repo: WorkingCopy, sha: string): Promise<boolean> {
  try {
    await fetchRemote(repo);
  } catch {
    return false;
  }
  return (await commitOf(repo, REMOTE_BRANCH)) === sha;
}

/**
 * Commit what is staged and push it to `main`; the new commit and its content blob. A failed push that reached
 * GitHub anyway counts as pushed (its answer was lost); a declined one or one behind `main` says so (`pushRefusal`).
 * `subject` names what is committed in the audit log (the engine upgrade passes its own).
 */
export async function commitAndPush(
  repo: WorkingCopy,
  message: string,
  author: CommitAuthor,
  subject = "the published content",
): Promise<{ sha: string; contentBlob: string | null }> {
  await git(repo, [...commitIdentityArgs(author), "commit", "--quiet", "--no-verify", "-m", message], `commit ${subject}`);
  const sha = await commitOf(repo, "HEAD");
  if (!sha) throw new SiteError("io_error", 500, LOCAL_GIT_FAILURE);
  const purpose = `push ${subject}`;
  const pushed = await repo.run({
    command: "git",
    args: [...GH_CREDENTIAL_ARGS, ...WORKING_COPY_SETTINGS, "push", "--quiet", "origin", `HEAD:${PUBLISH_BRANCH}`],
    cwd: repo.dir,
    purpose,
    timeoutMs: NETWORK_TIMEOUT_MS,
  });
  if (pushed.exitCode !== 0 && !(await landedOnGithub(repo, sha))) throw pushRefusal(purpose, pushed) ?? gitFailure(purpose, pushed, true);
  return { sha, contentBlob: await contentBlobAt(repo, "HEAD") };
}
