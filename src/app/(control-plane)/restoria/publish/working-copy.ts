/**
 * Seeding the site repository's working copy `data/repos/<slug>/` (plan 35, DESIGN §2 step P6): seeding it from
 * the engine, copying the site's content into it, committing and pushing `main`. The folder itself, its `origin`, git's failure sentences, the network timeout and
 * the commit identity are `publish-checkout.ts`'s, the one working-copy module. Every command goes through the
 * injected `PublishCommandRunner` (`git` and `gh` only, `onlyGitAndGh`), so the tests run real `git` on temp
 * folders and fake only what would reach GitHub.
 *
 * - The seed reuses the planners of `provisioning/repo-seed.ts` (`planRepoSeedCommands`: init, fetch the engine's
 *   `main`, `read-tree`, strip the engine-only paths; `planCommitCommands`; `planPushCommands`) and
 *   `patchWranglerConfig` (`provisioning/wrangler-config.ts`).
 * - Pushing and cloning sign in as the settings' GitHub account through `gh auth git-credential`, given on the
 *   command line only (`-c credential.helper=…`; the token is the command's `GH_TOKEN`, `github-account.ts`): no
 *   global git setting is changed and no token is ever in an argument.
 * - The working copy is a cache: the GitHub repository is the truth. A half-seeded copy left by a run that
 *   stopped is removed and seeded again.
 */
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { LOCAL_SENTENCES } from "@/lib/publish-status";
import { withoutRestoriaOnlyScripts } from "@/lib/site-repo-paths";
import { planCommitCommands, planEngineTreeCommands, planPushCommands, planRepoSeedCommands, type RepoSeedParams } from "../provisioning/repo-seed";
import type { CommandInvocation } from "../provisioning/types";
import { patchWranglerConfig, withWorkersDevOff, type FormAddresses } from "../provisioning/wrangler-config";
import { SiteError } from "../lib/site-error";
import { isAtomicWriteTemp, writeFileAtomic } from "../lib/sites";
import {
  applyTestImages,
  commitAndPush as commitAndPushCopy,
  commitIdentityArgs,
  formAddressesOf,
  gitFailure,
  NETWORK_TIMEOUT_MS,
  openWorkingCopy,
  WORKING_COPY_SETTINGS,
  siteRepoDir,
  stageAll,
  chooseFormDestinationText,
  type CommitAuthor,
} from "./publish-checkout";
import { engineGitPath } from "./engine-source";
import { redact } from "./redact";
import { GH_CREDENTIAL_ARGS, type PublishCommand, type PublishCommandRunner } from "./run-command";
import type { SiteFileStripper } from "./site-files";
import type { FontStore } from "./store-fonts";

/** The programs the control plane may start (it never runs npm, npx or wrangler: DESIGN §1). */
const ALLOWED_PROGRAMS = new Set(["git", "gh"]);
/** The engine branch a new site is seeded from: the released engine, never a work-in-progress branch. */
export const ENGINE_BRANCH = "main";

const WRANGLER_UNREADABLE =
  "Το αρχείο ρυθμίσεων wrangler.jsonc της μηχανής δεν έχει τη μορφή που περιμένει ο επεξεργαστής, οπότε ο ιστότοπος δεν ετοιμάστηκε. Ελέγξτε ότι ο φάκελος Restoria είναι ενημερωμένος.";
/** The site's own file (its working copy), when «Σύνδεση τομέα…» cannot turn workers.dev off in it. */
const SITE_WRANGLER_UNREADABLE =
  "Το αρχείο ρυθμίσεων wrangler.jsonc του ιστότοπου δεν έχει τη μορφή που περιμένει ο επεξεργαστής, οπότε η διεύθυνση workers.dev δεν κλείστηκε μόνιμα. Κλείστε την στο Cloudflare (Workers & Pages → ο Worker → Domains → Worker URL: Production και Preview off) και ελέγξτε το αρχείο στο αποθετήριο του ιστότοπου.";
const NOT_ALLOWED =
  "Ο επεξεργαστής προσπάθησε να εκτελέσει πρόγραμμα που δεν επιτρέπεται στη δημοσίευση. Πρόκειται για σφάλμα του επεξεργαστή· τίποτα δεν εκτελέστηκε.";

/** `run`, refusing every program but `git` and `gh` before it starts. */
export function onlyGitAndGh(run: PublishCommandRunner): PublishCommandRunner {
  return async (command: PublishCommand) => {
    if (!ALLOWED_PROGRAMS.has(command.command)) throw new SiteError("invalid_request", 400, NOT_ALLOWED, { command: command.command });
    return run(command);
  };
}

/** Fetching, cloning and pushing may take long (the site's media). */
function isLongCommand(command: CommandInvocation): boolean {
  return ["push", "clone", "fetch"].some((verb) => command.args.includes(verb));
}

/** A command that talks to GitHub (the engine fetch is a local folder). */
function talksToGithub(command: CommandInvocation): boolean {
  const args = command.args;
  return args.includes("push") || args.includes("clone") || (args.includes("fetch") && args.includes("origin"));
}

/** Run a planner's `command`; a non-zero exit is `publish-checkout.ts`'s `gitFailure` (GitHub or local). */
export async function runGit(run: PublishCommandRunner, command: CommandInvocation): Promise<string> {
  const settled = { ...command, args: [...WORKING_COPY_SETTINGS, ...command.args] };
  const timed: PublishCommand = isLongCommand(command) ? { ...settled, timeoutMs: NETWORK_TIMEOUT_MS } : settled;
  const result = await run(timed);
  if (result.exitCode === 0) return result.stdout.trim();
  throw gitFailure(command.purpose, result, talksToGithub(command));
}

function git(cwd: string, args: readonly string[], purpose: string): CommandInvocation {
  return { command: "git", args, cwd, purpose };
}

/**
 * Copy `from` into `to` (merging), files only: a link is never followed or copied. A save, upload or snapshot stopped
 * mid-write leaves `<name>.tmp-<pid>-<hex>`, which must never reach the site's repository (AUD-17-a-003; `backup.ts`
 * excludes the same names).
 */
function copyTree(from: string, to: string): void {
  if (!existsSync(from)) return;
  cpSync(from, to, {
    recursive: true,
    force: true,
    filter: (source) => !lstatSync(source).isSymbolicLink() && !isAtomicWriteTemp(basename(source)),
  });
}

/**
 * The engine's sample sites under `content/`: its own test files import them and `next build` type-checks those
 * files, so a site repository without them cannot build (found in the task-7 test handover). They are never shown.
 */
const ENGINE_EXAMPLES_FOLDER = "examples";

/** Empty the working copy's `content/` except the engine's sample sites (`ENGINE_EXAMPLES_FOLDER`). */
function clearContentKeepingExamples(repoDir: string): void {
  const content = join(repoDir, "content");
  mkdirSync(content, { recursive: true });
  for (const entry of readdirSync(content)) {
    if (entry === ENGINE_EXAMPLES_FOLDER) continue;
    rmSync(join(content, entry), { recursive: true, force: true });
  }
}

/**
 * The seed's copy of the site's own files over the engine's: `content/` replaced (the document and its media — the
 * engine's example content must not stay), except the engine's sample sites the build needs (`content/examples/`),
 * and `public/images/` added or updated (an engine image is never deleted: DESIGN §3 «Publish»). Publishing later
 * copies with `publish-checkout.ts`'s `mirrorSiteFiles`.
 */
export function seedSiteFiles(siteFolder: string, repoDir: string): void {
  clearContentKeepingExamples(repoDir);
  copyTree(join(siteFolder, "content"), join(repoDir, "content"));
  copyTree(join(siteFolder, "public", "images"), join(repoDir, "public", "images"));
}

interface WranglerValues {
  readonly slug: string;
  /** A site with its own domain: workers.dev and preview addresses off (plan 62); without it the file's own stay. */
  readonly workersDevOff?: boolean;
  /** What the site's document gives the contact form (RS-UX-FIX-06): the destination is chosen from it (`chooseFormDestination`). */
  readonly formAddresses?: FormAddresses;
}

/** Patch the working copy's `wrangler.jsonc` for this site (`patchWranglerConfig`); `io_error` when it cannot. */
export function patchWorkingCopyWrangler(repoDir: string, values: WranglerValues): string | null {
  const file = join(repoDir, "wrangler.jsonc");
  let patched: string;
  try {
    const source = readFileSync(file, "utf8");
    patched = patchWranglerConfig(source, { slug: values.slug, ...(values.workersDevOff ? { workersDevOff: true } : {}) });
  } catch (err) {
    throw new SiteError("io_error", 500, WRANGLER_UNREADABLE, { reason: redact(err instanceof Error ? err.message : String(err)) });
  }
  const chosen = chooseFormDestinationText(patched, values.formAddresses ?? {});
  try {
    writeFileAtomic(file, chosen.text);
  } catch (err) {
    throw new SiteError("io_error", 500, WRANGLER_UNREADABLE, { reason: redact(err instanceof Error ? err.message : String(err)) });
  }
  return chosen.written;
}

/**
 * «Σύνδεση τομέα…» (plan 62, item 17): the working copy's `wrangler.jsonc` keeps workers.dev and the preview
 * addresses off (`withWorkersDevOff`), so no deploy switches them back on. True when the file changed.
 */
export function turnOffWorkersDevInWorkingCopy(repoDir: string): boolean {
  const file = join(repoDir, "wrangler.jsonc");
  try {
    const source = readFileSync(file, "utf8");
    const patched = withWorkersDevOff(source);
    if (patched === source) return false;
    writeFileAtomic(file, patched);
    return true;
  } catch (err) {
    throw new SiteError("io_error", 500, SITE_WRANGLER_UNREADABLE, { reason: redact(err instanceof Error ? err.message : String(err)) });
  }
}

/** What a commit left: its id and the blob of `content/content.json` in it (`remote_changed` compares it). */
interface CommitIds {
  readonly headSha: string;
  readonly contentBlob: string;
}

async function commitIds(run: PublishCommandRunner, dir: string): Promise<CommitIds> {
  const headSha = await runGit(run, git(dir, ["rev-parse", "HEAD"], "read the new commit"));
  const contentBlob = await runGit(run, git(dir, ["rev-parse", "HEAD:content/content.json"], "read the content blob id"));
  return { headSha, contentBlob };
}

export interface SeedInput extends WranglerValues {
  /** The GitHub organisation of the site repository `<org>/<slug>`. */
  readonly org: string;
  readonly siteFolder: string;
  readonly enginePath: string;
  /** Who the seed commit names (the operator's GitHub login, `commitAuthor`). */
  readonly author: CommitAuthor;
  /** «Δοκιμαστική δημοσίευση»: the pushed copy gets test images where a service has no photo. */
  readonly test?: boolean;
}

export interface SeedResult extends CommitIds {
  readonly engineSha: string;
  /** The form destination the seed wrote into `wrangler.jsonc` (RS-UX-FIX-06), `null` when the placeholder stays. */
  readonly formDestination: string | null;
}

/** A working copy made from the engine's tree: its engine commit and the form destination written into it. */
interface SeededCopy {
  readonly engineSha: string;
  readonly formDestination: string | null;
}

/** The seed planner's commands, the commit naming `author` on its command line. */
function seedCommitCommands(dir: string, message: string, author: CommitAuthor): CommandInvocation[] {
  return planCommitCommands({ targetPath: dir, message }).map((command) =>
    command.args[0] === "commit" ? { ...command, args: [...commitIdentityArgs(author), ...command.args] } : command,
  );
}

/**
 * What the seed planners need to build the working copy `dir` for `input`; the engine is fetched from
 * `engineGitPath` (the checkout, or a colleague's copy's bundle: OPS-001).
 */
async function seedParams(run: PublishCommandRunner, input: SeedInput, dir: string): Promise<RepoSeedParams> {
  const engineRepoPath = await engineGitPath(run, input.enginePath);
  return { slug: input.slug, githubOrg: input.org, engineRepoPath, engineBranch: ENGINE_BRANCH, targetPath: dir };
}

/**
 * Once the engine's tree is in `dir`: the site's own files copied in, `wrangler.jsonc` patched and the site's Google
 * fonts stored (`storeFonts`, as «Δημοσίευση» stores them; left out, none); the engine commit.
 */
async function addSiteFilesToSeed(run: PublishCommandRunner, dir: string, input: SeedInput, storeFonts?: FontStore): Promise<SeededCopy> {
  const engineSha = await runGit(run, git(dir, ["rev-parse", "FETCH_HEAD"], "read the engine commit"));
  dropRestoriaOnlyScripts(dir);
  seedSiteFiles(input.siteFolder, dir);
  if (input.test) applyTestImages(dir, input.enginePath);
  const formDestination = patchWorkingCopyWrangler(dir, { ...input, formAddresses: formAddressesOf(dir) });
  // The first build then loads them from the repository too, never from Google (plan 39 A4).
  if (storeFonts) await storeFonts(dir);
  return { engineSha, formDestination };
}

/**
 * The working copy's `package.json` without the npm scripts whose files the seed stripped (plan 53, OPS-011:
 * `RESTORIA_ONLY_NPM_SCRIPTS`). True when it changed. Shared with the engine upgrade.
 */
export function dropRestoriaOnlyScripts(dir: string): boolean {
  const file = join(dir, "package.json");
  if (!existsSync(file)) return false;
  const text = readFileSync(file, "utf8");
  const stripped = withoutRestoriaOnlyScripts(text);
  if (stripped === text) return false;
  writeFileAtomic(file, stripped);
  return true;
}

/**
 * P6: a new working copy seeded from the engine's `main`, the site's files copied in, `wrangler.jsonc` patched, the
 * site's Google fonts stored (`storeFonts`), the files the site does not need removed (`stripSiteFiles`), one commit, pushed to the empty `main` of the site repository. Any copy
 * left by an earlier run is replaced.
 */
export async function seedAndPush(run: PublishCommandRunner, input: SeedInput, storeFonts?: FontStore, stripSiteFiles?: SiteFileStripper): Promise<SeedResult> {
  const dir = siteRepoDir(input.slug);
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  mkdirSync(dir, { recursive: true });
  for (const command of planRepoSeedCommands(await seedParams(run, input, dir))) await runGit(run, command);
  const { engineSha, formDestination } = await addSiteFilesToSeed(run, dir, input, storeFonts);
  // Only the keep set is committed (`site-files.ts`); left out, every engine file is.
  if (stripSiteFiles) await stripSiteFiles(run, dir);
  const message = `chore(site): seed ${input.slug} from restoria ${engineSha.slice(0, 7)}`;
  for (const command of seedCommitCommands(dir, message, input.author)) await runGit(run, command);
  const ids = await commitIds(run, dir);
  const [addRemote, push] = planPushCommands({ slug: input.slug, githubOrg: input.org, targetPath: dir });
  await runGit(run, addRemote);
  await runGit(run, { ...push, args: [...GH_CREDENTIAL_ARGS, ...push.args] });
  return { engineSha, formDestination, ...ids };
}

/**
 * A first publish resumed on top of its own earlier push (`provision-resend.ts`): the working copy, reset to the site
 * repository's `main`, becomes what the seed would make now — the engine's newer `main` with the site's own files,
 * `wrangler.jsonc` and stored fonts — left unstaged for the caller to commit on top. The engine commit.
 */
export async function reseedWorkingCopy(run: PublishCommandRunner, input: SeedInput, storeFonts?: FontStore, stripSiteFiles?: SiteFileStripper): Promise<SeededCopy> {
  const dir = siteRepoDir(input.slug);
  for (const command of planEngineTreeCommands(await seedParams(run, input, dir))) await runGit(run, command);
  const seeded = await addSiteFilesToSeed(run, dir, input, storeFonts);
  // The engine's newer files come back whole: only the keep set stays (`site-files.ts`).
  if (stripSiteFiles) await stripSiteFiles(run, dir);
  return seeded;
}

/** The engine checkout's `main` commit (what the seed brings), or `null` when it cannot be read. */
export async function engineMainSha(run: PublishCommandRunner, enginePath: string): Promise<string | null> {
  const args = ["rev-parse", "--verify", "--quiet", `refs/heads/${ENGINE_BRANCH}^{commit}`];
  try {
    const cwd = await engineGitPath(run, enginePath);
    const result = await run({ command: "git", args, cwd, purpose: "read the engine's main commit" });
    const sha = result.stdout.trim();
    return result.exitCode === 0 && sha !== "" ? sha : null;
  } catch {
    // Unknown only means the engine is not brought again; a resend still sends the site's files.
    return null;
  }
}

/** Commit what changed in the working copy and push `main`, naming `author`; `null` when nothing changed. */
export async function commitAndPush(run: PublishCommandRunner, slug: string, message: string, author: CommitAuthor): Promise<CommitIds | null> {
  const copy = openWorkingCopy(slug, run);
  if (!(await stageAll(copy))) return null;
  const pushed = await commitAndPushCopy(copy, message, author);
  if (!pushed.contentBlob) throw new SiteError("io_error", 500, LOCAL_SENTENCES.io_error);
  return { headSha: pushed.sha, contentBlob: pushed.contentBlob };
}
