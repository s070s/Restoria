/**
 * Engine upgrade ("re-seed") of published sites (plan 35, DESIGN §3 «Engine upgrade», WP6): «Αναβάθμιση μηχανής…»
 * for one site and «Αναβάθμιση όλων…» for many.
 *
 * One site, in its working copy `data/repos/<slug>/` (`reposRoot()`, a cache of the GitHub repository):
 * 1. the engine checkout must be clean, on `main` and equal to `origin/main` (else `engine_dirty`), so a site only
 *    ever receives engine code that is on GitHub, and its commit must have passed CI there (`engine-ci.ts`);
 * 2. the working copy is reset to the site repository's `main` (fetched with the operator's `gh` login), the
 *    engine's `main` is read over it (`git read-tree`, the Windows-safe seed of `repo-seed.ts`), the Restoria-only
 *    paths are stripped (`RESTORIA_ONLY_PATHS`), and the site's own `content/` and `public/images/` are put back
 *    exactly as they are on GitHub — so edits made in the site's own `/admin` are kept; only `content/examples/` is
 *    the engine's — and the Google fonts its
 *    document uses are stored in `content/fonts/` (`store-fonts.ts`, plan 39 A4: its build then never asks Google);
 * 3. `wrangler.jsonc` is generated again from the engine's reference copy with the site's own values (its name, the
 *    destination address and the workers.dev switch its current file holds), and the content must still parse; a
 *    setting of the site's current file that the new one lacks (a route, another var…) refuses the upgrade, every
 *    value that changes or is added (the weekly `triggers.crons` of the Brevo keep-alive) is listed in the plan, and so is every retired `/admin` setting it removes (the drafts
 *    namespace, the Access and GitHub App vars: `wrangler-compare.ts`, `retired-settings.ts`);
 * 4. a dry run answers the plan (how many engine commits behind, `git diff --stat`) and leaves the working copy as
 *    it was; a confirmed run first builds the upgraded tree on this computer (`site-build.ts`: a tree that does not
 *    build is never pushed; «Αναβάθμιση όλων…» builds only a sample of a large fleet here, `SiteUpgradeOptions`), then commits `chore(engine): upgrade to restoria <sha7>` and pushes it to `main`, which
 *    starts the site's Workers Builds build (DESIGN §7), then records the engine commit in `site.json` — and the new
 *    commit as the last publish only when `main` was still the last publish from here (L2, `publishRecord`).
 *    Before that push the present tree is built too (with the engine's packages as they are now, not those it was
 *    published with) and every page of both builds is compared (RS-UPG-SAFE; «Αναβάθμιση όλων…» only for its sample): any
 *    difference the operator has not accepted sends nothing and answers `differences`.
 *
 * Many sites («Αναβάθμιση όλων…», `upgrade-queue.ts`): a run kept in the control-plane database dry-runs each site
 * through this one, shows every plan, and only then confirms each with its own plan hash, one at a time, following
 * each pushed commit until it is online. Every `git` command of a site is written to its audit log; the only HTTP
 * calls are the font downloads from Google Fonts (`store-fonts.ts`, injected as `storeFonts`).
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { contentIssuePath, parseContent } from "@/lib/schema";
import { appendEngineHistory, attachedOperationProblem, engineHistoryBeforeUpgrade, isProvisioned, type DeployGithub, type SiteDeploy } from "../lib/deploy-settings";
import { isRecord } from "../lib/is-record";
import { SiteError } from "../lib/site-error";
import { assertWritableSite, engineRoot, readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { RESTORIA_ONLY_PATHS } from "../provisioning/repo-seed";
import { isPlaceholderDestination, patchWranglerConfig, readFormDestination } from "../provisioning/wrangler-config";
import { appendAudit, auditedRunner } from "./audit";
import { auditAction, type AuditAction } from "./audit-actions";
import { differencesHash, discardKeptBuild, saveCompare, startCompare, type CompareFolders, type SavedCompare } from "./compare-store";
import { localBuildVariables } from "./builds";
import { directDeployer, uploadAndRecord, type DirectDeployer } from "./direct-deploy";
import { engineCiReader, engineCiRefusal, type EngineCiState } from "./engine-ci";
import { engineGitPath, packagedEngineBundle } from "./engine-source";
import { stripNonSiteFiles, type SiteFileStripper } from "./site-files";
import { dropRestoriaOnlyScripts } from "./working-copy";
import { ENGINE_STATUS } from "../lib/technician-commands";
import { publishError } from "./errors";
import { placeOfDottedPath } from "./field-places";
import { githubAccountRunner } from "./github-account";
import { assertPushLogin } from "./github-login";
import { withSiteLock } from "./lock";
import { auditConfirmation, auditStepStarted, parseOperationRequest, requestRecord, requiredText } from "./operation-base";
import { isConfirmedExecution, makePlan } from "./plan";
import {
  classifyGitFailure,
  commitAndPush,
  commitAuthor,
  ENGINE_EXAMPLES_PATH,
  ensureOrigin,
  errorTail,
  formAddressesFromText,
  git,
  gitFailure,
  githubRepoUrl,
  NETWORK_TIMEOUT_MS,
  siteRepoDir,
  WORKING_COPY_SETTINGS,
  chooseFormDestinationText,
  type ChosenFormDestination,
  type CommitAuthor,
} from "./publish-checkout";
import { GH_CREDENTIAL_ARGS, runCommand, type PublishCommandRunner } from "./run-command";
import { requireSecrets } from "./secrets";
import { asPresentBuildFailure, siteBuilder, type SiteBuilder } from "./site-build";
import { fontStore, fontStoreSentences, type FontStore, type StoreFontsResult } from "./store-fonts";
import type { OperationResponse, StepReport, UpgradeDifferences, UpgradeRequest } from "./types";
import { compareWranglerConfigs } from "./wrangler-compare";
import { STORED_FONTS_FOLDER } from "@/lib/stored-fonts";
import { primaryAddress } from "./live-build-info";
import type { HeadlessBrowser } from "../lib/headless-browser";
import { compareBrowser, compareOrigins, type CompareView, type PageCompareResult } from "./page-compare";
import { sitemapPaths, upgradeDifferences } from "./page-signature";
import { serveStaticFolder, type ServedFolder } from "./static-site-server";
import { ui } from "@/lib/ui-text";

/** What the upgrade needs from outside; tests pass temp repositories and file URLs instead. */
export interface UpgradeDeps {
  readonly run: PublishCommandRunner;
  /** The engine checkout (Restoria). */
  readonly enginePath: string;
  /** The fetch and push address of a site repository `<org>/<name>` (the working copy's `origin`). */
  readonly repoUrl: (repo: string) => string;
  /** Who the upgrade commit names: the operator's GitHub login, as every publishing commit. */
  readonly author: CommitAuthor;
  /** Before the push: the account `gh` is signed in as is that login (`assertPushLogin`, DESIGN §2). */
  readonly checkLogin: (slug: string) => Promise<void>;
  /** Builds the upgraded tree in the working copy before its push (`site-build.ts`, E2); throws when it fails. */
  readonly buildSite: SiteBuilder;
  /** Builds the pushed working copy and uploads it, for a direct-deploy site (RS-SCALE-10); other sites build on Cloudflare. */
  readonly deployDirect?: DirectDeployer;
  /** What CI says about an engine commit (`engine-ci.ts`): only a green one reaches a site (E1). */
  readonly readEngineCi: (enginePath: string, sha: string) => Promise<EngineCiState>;
  /** Stores the site's Google fonts in the working copy (`store-fonts.ts`); left out, nothing is stored. */
  readonly storeFonts?: FontStore;
  /** Removes the files a site does not need from the working copy (`site-files.ts`); left out, none are removed. */
  readonly stripSiteFiles?: SiteFileStripper;
  /** Compares the present and the upgraded build page by page (RS-UPG-SAFE); left out (older tests), the upgrade pushes as before. */
  readonly comparePages?: PageComparer;
}

type PageComparer = (input: BuiltTrees) => Promise<PageCompareResult>;

/** The two builds of a page compare, and where its pictures go. */
interface BuiltTrees {
  readonly beforeOut: string;
  readonly afterOut: string;
  readonly pictureDir: string;
}

/** The addresses both builds' sitemaps name, the present site's first. */
function builtPaths(trees: BuiltTrees): string[] {
  const paths = [trees.beforeOut, trees.afterOut].flatMap((out) => sitemapPaths(readFileSync(join(out, "sitemap.xml"), "utf8")));
  return [...new Set(paths)];
}

/** Both builds served on this computer and compared page by page (`page-compare.ts`); refused without Chrome or Edge. */
export async function compareBuiltTrees(trees: BuiltTrees, browser: HeadlessBrowser | null = compareBrowser(), pause?: (ms: number) => Promise<unknown>): Promise<PageCompareResult> {
  if (!browser) throw publishError("checks_failed", { reason: "no_browser" }, ui("Η σύγκριση σελίδων χρειάζεται Chrome ή Edge σε αυτόν τον υπολογιστή. Δεν στάλθηκε τίποτα."));
  const served: ServedFolder[] = [];
  try {
    for (const folder of [trees.beforeOut, trees.afterOut]) served.push(await serveStaticFolder(folder));
    const [before, after] = served;
    return await compareOrigins({ before: before.origin, after: after.origin, paths: builtPaths(trees), pictureDir: trees.pictureDir }, browser, pause);
  } finally {
    await Promise.all(served.map((folder) => folder.close()));
  }
}

/** The engine commit an upgrade brings, after the engine checkout passed its checks. */
export interface EngineState {
  readonly path: string;
  readonly sha: string;
}

export const UPGRADE_COMMIT_PREFIX = "chore(engine): upgrade to restoria ";
/** DESIGN §3's build warning, with Workers Builds (§7) in place of GitHub Actions, and the local build first (E2). */
export const UPGRADE_BUILD_WARNING =
  "Κάθε αναβάθμιση κατασκευάζεται πρώτα σε αυτόν τον υπολογιστή (λίγα λεπτά· αν αποτύχει, δεν στέλνεται τίποτα) και μετά ξεκινά νέα κατασκευή του ιστότοπου στο Cloudflare: συνήθως 2–3 λεπτά κατασκευής ανά ιστότοπο.";
const ENGINE_BRANCH = "main";
/** Where the engine's `main` is fetched into a site working copy, and the site repository's own `main`. */
const ENGINE_REF = "refs/restoria/engine";
const SITE_REF = "refs/remotes/origin/main";
/** The site's own files: kept exactly as they are on GitHub. */
const SITE_OWN_PATHS = ["content", "public/images"];
const WRANGLER_FILE = "wrangler.jsonc";
export const CONTENT_FILE = "content/content.json";
const SHA7 = 7;
/** Changed files the plan lists by name; the rest are counted in git's «… and N more» line. */
const STAT_FILES = 20;

const SENTENCES = {
  gitFailed:
    "Η αναβάθμιση σταμάτησε επειδή μια εντολή git απέτυχε σε αυτόν τον υπολογιστή. Ο δημοσιευμένος ιστότοπος δεν άλλαξε. Δείτε το «Αρχείο ενεργειών…» και δοκιμάστε ξανά.",
  fetchFailed:
    "Το GitHub δεν έδωσε το αποθετήριο του ιστότοπου. Ο δημοσιευμένος ιστότοπος δεν άλλαξε. Ελέγξτε την πρόσβαση στο internet και δοκιμάστε ξανά.",
  noEarlierEngine:
    "Η προηγούμενη έκδοση της μηχανής δεν υπάρχει σε αυτόν τον υπολογιστή, οπότε δεν γίνεται επαναφορά. Τίποτα δεν άλλαξε. Ζητήστε από τον τεχνικό σας να ενημερώσει τον φάκελο της Restoria.",
  engineFetchFailed:
    "Δεν ήταν δυνατό να ελεγχθεί η μηχανή με το GitHub. Τίποτα δεν άλλαξε. Ελέγξτε την πρόσβαση στο internet και δοκιμάστε ξανά.",
  emptyRepo: "Το αποθετήριο του ιστότοπου στο GitHub είναι ακόμη άδειο. Ολοκληρώστε πρώτα την «Πρώτη δημοσίευση…».",
  wrangler:
    "Οι ρυθμίσεις Cloudflare του ιστότοπου (wrangler.jsonc) δεν μπόρεσαν να δημιουργηθούν από τη νέα μηχανή. Η αναβάθμιση σταμάτησε πριν αλλάξει οτιδήποτε στον δημοσιευμένο ιστότοπο.",
  wranglerUnreadable:
    "Οι ρυθμίσεις Cloudflare του ιστότοπου (wrangler.jsonc) δεν διαβάζονται, οπότε δεν είναι γνωστό τι θα άλλαζε η αναβάθμιση. Σταμάτησε πριν αλλάξει οτιδήποτε στον δημοσιευμένο ιστότοπο.",
};
/** Changed `wrangler.jsonc` values the plan lists one by one; the rest are counted. */
const WRANGLER_CHANGE_LINES = 20;

/** The production dependencies: the real command runner, this engine checkout, GitHub over https. */
export async function defaultUpgradeDeps(): Promise<UpgradeDeps> {
  return {
    run: runCommand,
    enginePath: engineRoot(),
    repoUrl: githubRepoUrl,
    author: commitAuthor((await requireSecrets()).expectedGithubLogin),
    readEngineCi: engineCiReader(runCommand),
    buildSite: siteBuilder(runCommand, engineRoot()),
    deployDirect: directDeployer(runCommand, engineRoot(), async () => (await requireSecrets()).cloudflareApiToken),
    checkLogin: (slug) => assertPushLogin(slug, "upgrade", auditedRunner(slug, "upgrade", runCommand), (url, init) => fetch(url, init)),
    storeFonts: fontStore((url, init) => fetch(url, init)),
    stripSiteFiles: stripNonSiteFiles,
    comparePages: (trees) => compareBuiltTrees(trees),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Requests

/** A differences hash as `compare-store.ts` writes it (sha256, hex). */
const DIFFERENCES_HASH = /^[0-9a-f]{64}$/;

/** The body of an upgrade request, checked as every operation's (`parseOperationRequest`). Throws `invalid_request`. */
export function parseUpgradeRequest(body: unknown): UpgradeRequest {
  const record = requestRecord(body);
  const request = parseOperationRequest(record);
  if (record.acceptDifferences === undefined) return request;
  return { ...request, acceptDifferences: requiredText(record, "acceptDifferences", DIFFERENCES_HASH) };
}

// ---------------------------------------------------------------------------------------------------------
// git helpers

function short(sha: string): string {
  return sha.slice(0, SHA7);
}

/** Run git in the engine checkout; its trimmed output. A failure is `io_error` naming the subcommand. */
async function engineGitText(run: PublishCommandRunner, cwd: string, args: string[], purpose: string): Promise<string> {
  const result = await run({ command: "git", args, cwd, purpose });
  if (result.exitCode === 0) return result.stdout.trim();
  throw new SiteError("io_error", 500, SENTENCES.gitFailed, { command: `git ${args[0]}`, exitCode: result.exitCode, stderr: errorTail(result) });
}

/** Run git in the site's working copy through publishing's one helper (`core.longpaths` on); its trimmed output. */
async function gitText(ctx: SiteContext, args: string[], purpose: string): Promise<string> {
  return (await git(ctx, args, purpose)).stdout.trim();
}

// ---------------------------------------------------------------------------------------------------------
// The engine checkout

/** The engine folder differs from GitHub: the Owner's sentence asks the technician, whose fold holds `git status` (UXF2-B5-E). */
function engineDirty(details: Record<string, unknown>): SiteError {
  return publishError("engine_dirty", { ...details, technician: ENGINE_STATUS });
}

/**
 * The engine checkout's commit, after checking it is on `main`, has no uncommitted or untracked change, and equals
 * `origin/main` once fetched, and that CI passed on it (`engine-ci.ts`, E1); else `engine_dirty` (`details.reason`:
 * `branch`, `dirty`, `not_synced`, `ci_pending`, `ci_failed`, `ci_missing` or `ci_unknown`). A colleague's
 * zipped copy brings the `main` of its zip's bundle instead (`packagedEngineState`, OPS-001).
 */
export async function readEngineState(deps: UpgradeDeps): Promise<EngineState> {
  if (packagedEngineBundle(deps.enginePath)) return packagedEngineState(deps);
  const path = deps.enginePath;
  const branch = await engineGitText(deps.run, path, ["rev-parse", "--abbrev-ref", "HEAD"], "which branch the engine checkout is on");
  if (branch !== ENGINE_BRANCH) throw engineDirty({ reason: "branch", branch });
  const status = await engineGitText(deps.run, path, ["status", "--porcelain"], "the engine checkout has no uncommitted change");
  if (status !== "") throw engineDirty({ reason: "dirty" });
  // As the settings' GitHub account, like every other network git command (`github-account.ts`).
  const fetched = await githubAccountRunner(deps.run)({
    command: "git",
    args: [...GH_CREDENTIAL_ARGS, "fetch", "-q", "origin", ENGINE_BRANCH],
    cwd: path,
    purpose: "compare the engine checkout with GitHub",
    timeoutMs: NETWORK_TIMEOUT_MS,
  });
  if (fetched.exitCode !== 0) throw publishError("provider_error", { provider: "github", stderr: errorTail(fetched) }, SENTENCES.engineFetchFailed);
  const sha = await engineGitText(deps.run, path, ["rev-parse", "HEAD"], "the engine commit");
  const remote = await engineGitText(deps.run, path, ["rev-parse", `refs/remotes/origin/${ENGINE_BRANCH}`], "the engine commit on GitHub");
  if (sha !== remote) throw engineDirty({ reason: "not_synced" });
  const ci = await deps.readEngineCi(path, sha);
  if (ci !== "green") throw engineCiRefusal(ci, sha);
  return { path, sha };
}

/**
 * A packaged copy's engine: the `main` of the bundle its zip carries (`engine-source.ts`). Its files are what the
 * zip unpacked, its CI was checked when the zip was made (`scripts/package-editor.mjs`), and a colleague cannot
 * reach the private engine repository: so no branch, sync or CI question is asked here.
 */
async function packagedEngineState(deps: UpgradeDeps): Promise<EngineState> {
  const path = await engineGitPath(deps.run, deps.enginePath);
  const sha = await engineGitText(deps.run, path, ["rev-parse", `refs/heads/${ENGINE_BRANCH}`], "the engine commit of the zip");
  return { path, sha };
}

/**
 * The engine a way back reads the earlier commit from. It asks nothing about the checkout's branch, changes, GitHub or
 * CI: a broken newest engine is exactly when the way back is needed. The earlier engine ran live and passed the page
 * check, and its build on this computer is the safety check. Only the commit must be there.
 */
export async function readEngineForRollback(deps: UpgradeDeps, targetSha: string): Promise<EngineState> {
  const path = packagedEngineBundle(deps.enginePath) ? await engineGitPath(deps.run, deps.enginePath) : deps.enginePath;
  const held = await deps.run({ command: "git", args: ["cat-file", "-e", `${targetSha}^{commit}`], cwd: path, purpose: "the earlier engine commit is in the engine checkout" });
  if (held.exitCode !== 0) throw publishError("checks_failed", { reason: "no_engine_commit", engineSha: targetSha }, ui(SENTENCES.noEarlierEngine));
  const sha = await engineGitText(deps.run, path, ["rev-parse", `refs/heads/${ENGINE_BRANCH}`], "the engine's main");
  return { path, sha };
}

/** How many engine commits the site is behind, or `null` when its engine commit is unknown here. */
export async function commitsBehind(run: PublishCommandRunner, engine: EngineState, siteEngineSha: string | null | undefined): Promise<number | null> {
  if (!siteEngineSha) return null;
  const result = await run({
    command: "git",
    args: ["rev-list", "--count", `${siteEngineSha}..${engine.sha}`],
    cwd: engine.path,
    purpose: "how many engine commits the site is behind",
  });
  const count = Number.parseInt(result.stdout.trim(), 10);
  return result.exitCode === 0 && Number.isInteger(count) ? count : null;
}

// ---------------------------------------------------------------------------------------------------------
// One site's working copy

export interface SiteContext {
  readonly slug: string;
  readonly deploy: SiteDeploy;
  readonly repo: string;
  readonly engine: EngineState;
  /** The audited runner of this site. */
  readonly run: PublishCommandRunner;
  /** The working copy, `data/repos/<slug>` (`siteRepoDir`, shared with publishing). */
  readonly dir: string;
  /** The site repository: the working copy's `origin`. */
  readonly url: string;
  readonly author: CommitAuthor;
  readonly storeFonts?: FontStore;
  readonly stripSiteFiles?: SiteFileStripper;
}

/** One site's context: its audited runner and its working copy, for the engine `engine`. */
export function makeSiteContext(slug: string, deploy: SiteDeploy & { github: { repo: string } }, engine: EngineState, deps: UpgradeDeps): SiteContext {
  const repo = deploy.github.repo;
  return {
    slug,
    deploy,
    repo,
    engine,
    run: auditedRunner(slug, "upgrade", deps.run),
    dir: siteRepoDir(slug),
    url: deps.repoUrl(repo),
    author: deps.author,
    storeFonts: deps.storeFonts,
    stripSiteFiles: deps.stripSiteFiles,
  };
}

/** Fetch the site repository's `main` into `SITE_REF`; an empty repository is `not_provisioned`. */
async function fetchSite(ctx: SiteContext): Promise<void> {
  const result = await ctx.run({
    command: "git",
    args: [...GH_CREDENTIAL_ARGS, ...WORKING_COPY_SETTINGS, "fetch", "-q", "--depth", "1", "origin", `+refs/heads/main:${SITE_REF}`],
    cwd: ctx.dir,
    purpose: "fetch the site repository's main from GitHub",
    timeoutMs: NETWORK_TIMEOUT_MS,
  });
  if (result.exitCode === 0) return;
  if (/couldn't find remote ref/i.test(result.stderr)) throw publishError("not_provisioned", { repo: ctx.repo }, SENTENCES.emptyRepo);
  // A refused login is the technician's (`GH_LOGIN` in the fold); anything else is the connection or GitHub itself.
  if (classifyGitFailure(result) === "auth") throw gitFailure("fetch the site repository's main from GitHub", result, true);
  throw publishError("provider_error", { provider: "github", repo: ctx.repo, stderr: errorTail(result) }, SENTENCES.fetchFailed);
}

/**
 * The working copy, created when missing, equal to the site repository's `main` with nothing else in it. Its
 * `origin` is the site repository, so publishing and the engine upgrade can use the same folder afterwards.
 */
async function syncWorkingCopy(ctx: SiteContext): Promise<void> {
  mkdirSync(ctx.dir, { recursive: true });
  if (!existsSync(join(ctx.dir, ".git"))) await git(ctx, ["init", "-q", "-b", "main"], "start the site's working copy");
  // Without its own .git, a git command here would act on whatever repository holds the folder (the engine).
  if (!existsSync(join(ctx.dir, ".git"))) throw new SiteError("io_error", 500, SENTENCES.gitFailed, { command: "git init" });
  await ensureOrigin({ slug: ctx.slug, dir: ctx.dir, run: ctx.run }, ctx.url);
  await fetchSite(ctx);
  await resetWorkingCopy(ctx);
}

/** Back to the site repository's `main`: drops every local change of an earlier run or a dry run. */
async function resetWorkingCopy(ctx: SiteContext): Promise<void> {
  await git(ctx, ["reset", "--hard", "-q", SITE_REF], "the working copy equals the site repository");
  await git(ctx, ["clean", "-fdq"], "remove files an earlier run left");
}

/** The engine's commit `engineCommit` read over the working copy (index and files), the Restoria-only paths stripped. */
async function readEngineTree(ctx: SiteContext, engineCommit: string): Promise<void> {
  await git(ctx, ["fetch", "-q", "--depth", "1", ctx.engine.path, `+refs/heads/${ENGINE_BRANCH}:${ENGINE_REF}`], "fetch the engine's main");
  const fetched = await gitText(ctx, ["rev-parse", ENGINE_REF], "the fetched engine commit");
  if (engineCommit !== ctx.engine.sha) await fetchEngineCommit(ctx, engineCommit);
  // The engine moved since it was checked: the plan would not show what gets pushed.
  else if (fetched !== ctx.engine.sha) throw engineDirty({ reason: "not_synced" });
  await git(ctx, ["read-tree", "-u", "--reset", engineCommit], "materialize the engine's files (repo-seed.ts)");
  await git(ctx, ["rm", "-r", "-q", "-f", "--ignore-unmatch", "--", ...RESTORIA_ONLY_PATHS], "strip Restoria-only paths");
  if (dropRestoriaOnlyScripts(ctx.dir)) await git(ctx, ["add", "--", "package.json"], "drop the npm scripts of stripped files");
}

/** An earlier engine commit, which the fetch of `main`'s newest commit alone does not bring. */
async function fetchEngineCommit(ctx: SiteContext, engineCommit: string): Promise<void> {
  // `cat-file -e` answers 128 (or 1) when the working copy does not hold the commit.
  const held = await git(ctx, ["cat-file", "-e", `${engineCommit}^{commit}`], "whether the engine commit is here", { allowExit: [1, 128] });
  if (held.exitCode === 0) return;
  await git(ctx, ["fetch", "-q", "--depth", "1", ctx.engine.path, engineCommit], "fetch the earlier engine commit");
}

/**
 * `content/` and `public/images/` exactly as on GitHub: the engine's are removed, the site's put back — except the
 * engine's sample sites (`content/examples/`), which are engine files: the engine's own copy comes along, so the
 * engine's tests in the site repository read the examples they were written for, not the site's older copy.
 */
async function restoreSiteOwnPaths(ctx: SiteContext, engineCommit: string): Promise<void> {
  const listed = await gitText(ctx, ["ls-tree", "--name-only", SITE_REF, "--", ...SITE_OWN_PATHS], "the site's own folders");
  const present = listed.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  await git(ctx, ["rm", "-r", "-q", "-f", "--ignore-unmatch", "--", ...SITE_OWN_PATHS], "remove the engine's own content");
  if (present.length > 0) {
    const siteFiles = [...present, `:(exclude)${ENGINE_EXAMPLES_PATH}`];
    await git(ctx, ["checkout", SITE_REF, "--", ...siteFiles], "keep the site's content and images (incl. /admin edits)");
  }
  await restoreEngineExamples(ctx, engineCommit);
}

/** The engine's `content/examples/`, when the engine has one. */
async function restoreEngineExamples(ctx: SiteContext, engineCommit: string): Promise<void> {
  const listed = await gitText(ctx, ["ls-tree", "--name-only", engineCommit, "--", ENGINE_EXAMPLES_PATH], "the engine's examples");
  if (listed === "") return;
  await git(ctx, ["checkout", engineCommit, "--", ENGINE_EXAMPLES_PATH], "bring the engine's examples (its tests read them)");
}

/** A file of a commit, or `null` when it has none. */
async function showFile(ctx: SiteContext, ref: string, file: string): Promise<string | null> {
  // git answers 128 when the commit has no such file.
  const result = await git(ctx, ["show", `${ref}:${file}`], `read ${file}`, { allowExit: [128] });
  return result.exitCode === 0 ? result.stdout : null;
}

/** «Σύνδεση τομέα…» turned the site's workers.dev address off for good (plan 62). */
const WORKERS_DEV_OFF = /"workers_dev"\s*:\s*false/;

/**
 * The engine's reference `wrangler.jsonc` with the site's own values, read from the site's current file: its name,
 * the destination address and the workers.dev switch. The retired `/admin` settings are not carried over (plan 62):
 * the plan names each one (`retiredLines`). The destination follows the publish's order (`chooseFormDestination`): the
 * document's «Παραλήπτης φόρμας» wins over a kept address; without one the current behaviour stays (a kept address is
 * kept, the placeholder stays).
 */
function siteWranglerConfig(ctx: SiteContext, reference: string, current: string | null, document: string | null): ChosenFormDestination {
  const currentDestination = readFormDestination(current);
  const repoName = ctx.repo.split("/")[1];
  const patched = patchWranglerConfig(reference, {
    // The Worker's name: the folder name, except on an attached site, whose Worker and repository are named as they
    // were before Restoria (`attachedOperationProblem` holds them equal).
    slug: ctx.deploy.mode === "attached" ? repoName : ctx.slug,
    // Only an address the site set itself (at «Σύνδεση τομέα…»); the reference placeholder stays as it is.
    ...(!isPlaceholderDestination(currentDestination) && currentDestination ? { sendEmailDestinationAddress: currentDestination } : {}),
    // A site with its own domain keeps workers.dev and previews off (plan 62, «Σύνδεση τομέα…»).
    ...(current !== null && WORKERS_DEV_OFF.test(current) ? { workersDevOff: true } : {}),
  });
  // An upgrade never fills the placeholder from the contact e-mail: that is the publish's (`applyFormDestination`).
  return chooseFormDestinationText(patched, { recipient: formAddressesFromText(document).recipient });
}

/**
 * `wrangler.jsonc` generated again and staged; the values it changes, one plan line each. A site setting the new
 * file would drop (one the engine's template lacks) refuses the upgrade before anything is written.
 */
async function writeWranglerConfig(ctx: SiteContext, engineCommit: string): Promise<{ changes: string[]; formDestination: string | null }> {
  const reference = await showFile(ctx, engineCommit, WRANGLER_FILE);
  const current = await showFile(ctx, SITE_REF, WRANGLER_FILE);
  const document = await showFile(ctx, SITE_REF, CONTENT_FILE);
  let chosen: ChosenFormDestination;
  try {
    if (reference === null) throw new Error("the engine has no wrangler.jsonc");
    chosen = siteWranglerConfig(ctx, reference, current, document);
  } catch (err) {
    throw publishError("checks_failed", { file: WRANGLER_FILE, problem: err instanceof Error ? err.message : String(err) }, SENTENCES.wrangler);
  }
  const changes = current === null ? [] : wranglerChangeLines(current, chosen.text);
  writeFileSync(join(ctx.dir, WRANGLER_FILE), chosen.text, "utf8");
  await git(ctx, ["add", "--", WRANGLER_FILE], "stage the site's wrangler.jsonc");
  // Only an address the recipient replaced is «written by this editor»; a kept one stays whatever it was.
  return { changes, formDestination: chosen.written };
}

/**
 * The plan lines of what `patched` does to `current`: each value that changes, each value it adds (the weekly
 * `triggers.crons` entry of the Brevo keep-alive, for a site made before it), then each retired `/admin` setting it
 * leaves out (`retired-settings.ts`); a setting it would drop is a refusal.
 */
function wranglerChangeLines(current: string, patched: string): string[] {
  const comparison = compareWranglerConfigs(current, patched);
  if (comparison === null) throw publishError("checks_failed", { file: WRANGLER_FILE, problem: "unreadable" }, SENTENCES.wranglerUnreadable);
  if (comparison.dropped.length > 0) {
    throw publishError("checks_failed", { file: WRANGLER_FILE, dropped: comparison.dropped }, wranglerDroppedSentence(comparison.dropped));
  }
  const changedLines = comparison.changed.map((change) => `wrangler.jsonc ${change.path}: ${change.from} → ${change.to}`);
  const addedLines = comparison.added.map((addition) => ui("wrangler.jsonc {path}: προστίθεται — {value}", { path: addition.path, value: addition.to }));
  const allLines = [...changedLines, ...addedLines, ...comparison.retired.map(retiredLine)];
  const lines = allLines.slice(0, WRANGLER_CHANGE_LINES);
  const more = allLines.length - lines.length;
  return more > 0 ? [...lines, ui("… και {more} ακόμη αλλαγές στο wrangler.jsonc.", { more })] : lines;
}

/** The plan line of one retired setting the upgrade removes (plan 62: `/admin` went, and with it what it read). */
function retiredLine(path: string): string {
  return ui("wrangler.jsonc {path}: αφαιρείται — ο επεξεργαστής /admin καταργήθηκε", { path });
}

function wranglerDroppedSentence(dropped: readonly string[]): string {
  const named = dropped.slice(0, WRANGLER_CHANGE_LINES).join(", ");
  return (
    ui("Το wrangler.jsonc του ιστότοπου έχει ρυθμίσεις που δεν έχει η νέα μηχανή ({named}). Η αναβάθμιση θα τις έσβηνε από τον δημοσιευμένο ιστότοπο, οπότε σταμάτησε πριν αλλάξει οτιδήποτε. Η αναβάθμιση αυτού του ιστότοπου γίνεται με το χέρι από τον προγραμματιστή, ώστε να κρατηθούν.", { named })
  );
}

/** The site's content must parse with the new engine's schema; else `checks_failed` naming the field. */
function assertContentParses(ctx: SiteContext): void {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(join(ctx.dir, CONTENT_FILE), "utf8"));
  } catch {
    throw contentRefusal(CONTENT_FILE, CONTENT_FILE);
  }
  try {
    parseContent(raw);
  } catch (err) {
    const field = contentIssuePath(err) ?? CONTENT_FILE;
    throw contentRefusal(field, placeOfDottedPath(raw, field));
  }
}

/** `field` is the schema path (kept in the error's details); `place` is how the sentence names it to the Owner (R-099). */
function contentRefusal(field: string, place: string): SiteError {
  const sentence = ui("Το περιεχόμενο του ιστότοπου δεν ταιριάζει με τη νέα έκδοση της μηχανής (πεδίο: {field}). Η αναβάθμιση σταμάτησε πριν αλλάξει οτιδήποτε στον δημοσιευμένο ιστότοπο. Διορθώστε το περιεχόμενο και δοκιμάστε ξανά.", { field: place });
  return publishError("checks_failed", { field }, sentence);
}

export interface PreparedUpgrade {
  /** The site repository's `main` the upgrade builds on. */
  readonly mainSha: string;
  /** Something differs from the site repository's `main`. */
  readonly changed: boolean;
  /** `git diff --stat` against the site repository's `main`. */
  readonly stat: string;
  readonly behind: number | null;
  /** The `wrangler.jsonc` values that change, one plan line each. */
  readonly wranglerChanges: readonly string[];
  /** The form destination the upgrade replaced with the site's «Παραλήπτης φόρμας» (RS-UX-FIX-06), else `null`. */
  readonly formDestination: string | null;
  /** The plan's lines about the stored fonts (`fontStoreSentences`). */
  readonly fontLines: readonly string[];
}

/** The site's Google fonts stored in the working copy and staged (`store-fonts.ts`); `null` without a store. */
async function storeSiteFontsIn(ctx: SiteContext): Promise<StoreFontsResult | null> {
  if (!ctx.storeFonts) return null;
  const result = await ctx.storeFonts(ctx.dir);
  // `changed`: the folder is there now, or it was removed while GitHub holds it, so the path always matches.
  if (result.changed) await git(ctx, ["add", "-A", "--", STORED_FONTS_FOLDER], "stage the site's stored fonts");
  return result;
}

interface SiteTreeOptions {
  /** The engine commit the tree is made with: the checked engine's, or an earlier one (going back). */
  readonly engineCommit: string;
  /** Whether the site's content must parse with this editor's schema; an earlier engine is checked by its own build. */
  readonly checkContent: boolean;
}

/** Build the site's tree with an engine commit in the index and the working copy, and describe it. */
export async function prepareSiteTree(ctx: SiteContext, { engineCommit, checkContent }: SiteTreeOptions): Promise<PreparedUpgrade> {
  await syncWorkingCopy(ctx);
  const mainSha = await gitText(ctx, ["rev-parse", SITE_REF], "the site repository's main");
  await readEngineTree(ctx, engineCommit);
  await restoreSiteOwnPaths(ctx, engineCommit);
  // After the engine tree and the site's own paths, before the stored fonts and wrangler.jsonc, which stay.
  if (ctx.stripSiteFiles) await ctx.stripSiteFiles(ctx.run, ctx.dir);
  const fonts = await storeSiteFontsIn(ctx);
  const { changes: wranglerChanges, formDestination } = await writeWranglerConfig(ctx, engineCommit);
  if (checkContent) assertContentParses(ctx);
  // At most STAT_FILES lines and the summary line: the plan shows them one per line (`white-space: pre-line`).
  const stat = await gitText(ctx, ["diff", "--cached", `--stat-count=${STAT_FILES}`, SITE_REF], "what the upgrade changes");
  const behind = await commitsBehind(ctx.run, ctx.engine, ctx.deploy.github?.engineSha);
  return { mainSha, changed: stat !== "", stat, behind, wranglerChanges, formDestination, fontLines: fontStoreSentences(fonts) };
}

/** The upgraded tree: the checked engine's, with the content checked against it. */
function prepareUpgrade(ctx: SiteContext): Promise<PreparedUpgrade> {
  return prepareSiteTree(ctx, { engineCommit: ctx.engine.sha, checkContent: true });
}

/**
 * Commit and push to `main` (which starts the build) through publishing's helper, so a push whose answer was lost
 * (a timeout) but that reached GitHub counts as pushed; the pushed commit. Never forced: a moved `main` refuses.
 */
export async function pushEngineCommit(ctx: SiteContext, message: string, subject: string): Promise<string> {
  let sha: string;
  try {
    sha = (await commitAndPush(ctx, message, ctx.author, subject)).sha;
  } catch (err) {
    // main moved since it was fetched (e.g. a publish from the site's /admin): show the new upgrade plan instead.
    if (err instanceof SiteError && err.code === "plan_changed") throw publishError("plan_changed", { repo: ctx.repo });
    throw err;
  }
  await git(ctx, ["update-ref", SITE_REF, sha], "the working copy knows the pushed main");
  return sha;
}

// ---------------------------------------------------------------------------------------------------------
// Plans

function behindSentence(behind: number | null): string {
  if (behind === null) return ui("Δεν είναι γνωστό πόσες αλλαγές πίσω είναι η μηχανή του ιστότοπου.");
  if (behind === 1) return ui("Η μηχανή του ιστότοπου είναι 1 αλλαγή πίσω.");
  return ui("Η μηχανή του ιστότοπου είναι {behind} αλλαγές πίσω.", { behind });
}

/**
 * The steps of a confirmed upgrade, in the order the run takes them (E13: the progress names each as it starts, with
 * the plan's own count). The ids are stable: U1–U3 as before, U4–U6 the build and compare before the push (only with a
 * compare), U7 the site's build after it (`BUILD_STEP_OF`), which the activity tray follows until the site is online.
 */
const UPGRADE_STEP = {
  engine: "U1",
  files: "U2",
  send: "U3",
  presentBuild: "U4",
  upgradedBuild: "U5",
  compare: "U6",
  siteBuild: "U7",
} as const;

/** The site's own build after the push: on Cloudflare, or (a direct-deploy site) here, uploaded after the push. */
function siteBuildStep(deploy: SiteDeploy): StepReport {
  if (deploy.directDeploy) return { id: UPGRADE_STEP.siteBuild, title: ui("Κατασκευή και έλεγχος δημοσίευσης"), state: "will_create" };
  return {
    id: UPGRADE_STEP.siteBuild,
    title: ui("Κατασκευή Cloudflare"),
    state: "will_create",
    detail: ui("Ξεκινά μόνη της μετά την αποστολή. Όταν ο ιστότοπος δημοσιευτεί, οι σελίδες του συγκρίνονται ξανά με τη δοκιμασμένη κατασκευή."),
  };
}

/** The build and compare before the push (RS-UPG-SAFE); without a compare, only the upgraded build. */
function checkSteps(compares: boolean): StepReport[] {
  const upgradedBuild: StepReport = {
    id: UPGRADE_STEP.upgradedBuild,
    title: ui("Κατασκευή της νέας έκδοσης"),
    state: "will_create",
    detail: ui("Σε αυτόν τον υπολογιστή· αν αποτύχει, δεν στέλνεται τίποτα."),
  };
  if (!compares) return [upgradedBuild];
  return [
    { id: UPGRADE_STEP.presentBuild, title: ui("Κατασκευή του ιστότοπου όπως είναι τώρα"), state: "will_create", detail: ui("Σε αυτόν τον υπολογιστή, για τη σύγκριση.") },
    upgradedBuild,
    {
      id: UPGRADE_STEP.compare,
      title: ui("Σύγκριση των σελίδων"),
      state: "will_create",
      detail: ui("Κάθε σελίδα σε 390 και 1280 px, φωτεινή και σκοτεινή· αν κάτι διαφέρει, δεν στέλνεται τίποτα και βλέπετε τις διαφορές."),
    },
  ];
}

function upgradeSteps(ctx: SiteContext, prepared: PreparedUpgrade, compares: boolean): StepReport[] {
  const sha7 = short(ctx.engine.sha);
  const engineDetail = ui("Η μηχανή Restoria {sha7} είναι ίδια με αυτή στο GitHub.", { sha7 });
  if (!prepared.changed) {
    const upToDate = ui("Ο ιστότοπος έχει ήδη την έκδοση {sha7} της μηχανής. Δεν χρειάζεται αναβάθμιση.", { sha7 });
    return [
      { id: UPGRADE_STEP.engine, title: ui("Έλεγχος μηχανής"), state: "exists", detail: engineDetail },
      { id: UPGRADE_STEP.files, title: ui("Αρχεία μηχανής"), state: "exists", detail: upToDate },
    ];
  }
  // The confirmed run checks the engine again (clean, on GitHub, CI passed): a step of the run, counted in the plan.
  return [
    { id: UPGRADE_STEP.engine, title: ui("Έλεγχος μηχανής"), state: "will_create", detail: engineDetail },
    {
      id: UPGRADE_STEP.files,
      title: ui("Αρχεία μηχανής"),
      state: "will_create",
      detail: [behindSentence(prepared.behind), prepared.stat, ...prepared.wranglerChanges].join("\n"),
    },
    ...checkSteps(compares),
    {
      id: UPGRADE_STEP.send,
      title: ui("Αποστολή των αλλαγών στο GitHub"),
      state: "will_create",
      detail: ui("Καταχώριση «{upgradeCommitPrefix}{sha7}» στο {repo}.", { upgradeCommitPrefix: UPGRADE_COMMIT_PREFIX, sha7, repo: ctx.repo }),
    },
    siteBuildStep(ctx.deploy),
  ];
}

/** What a confirmed run did before its push: the compare (U4–U6) and the upgraded build (U5) are skipped without them. */
interface RunChecks {
  readonly compared: boolean;
  readonly built: boolean;
}

/** The steps of a sent upgrade: the site's build runs on Cloudflare (a direct-deploy site's was uploaded already). */
function doneSteps(steps: readonly StepReport[], pushedSha: string, deploy: SiteDeploy, checks: RunChecks): StepReport[] {
  const skipped = new Set<string>([
    ...(checks.compared ? [] : [UPGRADE_STEP.presentBuild, UPGRADE_STEP.compare]),
    ...(checks.compared || checks.built ? [] : [UPGRADE_STEP.upgradedBuild]),
  ]);
  return steps.map((step): StepReport => {
    if (step.id === UPGRADE_STEP.send) return { ...step, state: "done", detail: ui("Στάλθηκε η καταχώριση {short}· η κατασκευή ξεκίνησε.", { short: short(pushedSha) }) };
    if (step.id === UPGRADE_STEP.siteBuild) return { ...step, state: deploy.directDeploy ? "done" : "running" };
    if (skipped.has(step.id)) return { ...step, state: "skipped" };
    if (step.state === "will_create") return { ...step, state: "done" };
    return step;
  });
}

// ---------------------------------------------------------------------------------------------------------
// Operations

/** The site's deploy block, refusing a linked site, one whose first publish has not finished, or an offline one. */
export function upgradableDeploy(slug: string): SiteDeploy & { github: { repo: string } } {
  assertWritableSite(slug);
  const deploy = readSiteDeploy(slug);
  if (!deploy?.github?.repo || !isProvisioned(deploy)) throw publishError("not_provisioned", { slug });
  const attachedProblem = attachedOperationProblem(deploy, "upgrade");
  if (attachedProblem) throw publishError("not_provisioned", { slug, reason: "attached" }, attachedProblem);
  if (deploy.offline) throw publishError("offline", { slug });
  return deploy as SiteDeploy & { github: { repo: string } };
}

/**
 * L2: the upgrade's commit becomes the last publish only when `main` was still the last publish from here. Otherwise
 * someone published since (the owner's `/admin`, a colleague), and moving the record would hide that change from the
 * next «Δημοσίευση», which must offer «Λήψη αλλαγών» first.
 */
export function publishRecord(deploy: SiteDeploy | null, mainBefore: string, pushedSha: string): Partial<DeployGithub> {
  if (deploy?.github?.lastPublishedSha !== mainBefore) return {};
  return { lastPublishedSha: pushedSha, lastPublishedAt: new Date().toISOString() };
}

/**
 * Builds the site as it is now (a worktree of its `main`) and as upgraded, and compares every page of the two. Both are
 * built with this engine's packages as they are now (`site-build.ts` links them), the present tree too.
 */
async function compareBuilds(ctx: SiteContext, deps: UpgradeDeps, comparePages: PageComparer, store: CompareFolders): Promise<PageCompareResult> {
  // A run the editor did not survive may have left the worktree registered although its folder is gone.
  await git(ctx, ["worktree", "prune"], "forget a compare's folder that is gone");
  await git(ctx, ["worktree", "add", "-q", "--detach", store.beforeTree, SITE_REF], "the site as it is now, in a folder of its own");
  try {
    const variables = localBuildVariables(ctx.deploy);
    // Only a confirmed run compares: each phase is a step the progress names (E13).
    auditStepStarted(ctx.slug, "upgrade", UPGRADE_STEP.presentBuild);
    try {
      await deps.buildSite(store.beforeTree, { keepOutputIn: store.beforeOut, variables });
    } catch (err) {
      throw asPresentBuildFailure(err);
    }
    auditStepStarted(ctx.slug, "upgrade", UPGRADE_STEP.upgradedBuild);
    await deps.buildSite(ctx.dir, { keepOutputIn: store.afterOut, variables });
    auditStepStarted(ctx.slug, "upgrade", UPGRADE_STEP.compare);
    return await comparePages({ beforeOut: store.beforeOut, afterOut: store.afterOut, pictureDir: store.pictureDir });
  } finally {
    await git(ctx, ["worktree", "remove", "--force", store.beforeTree], "remove the folder of the site as it is now");
    rmSync(store.beforeOut, { recursive: true, force: true });
  }
}

/** The views that differ or did not load, each once. */
export function differingViews(result: PageCompareResult): CompareView[] {
  const views = new Map([...result.differences, ...result.unloaded].map((view) => [viewName(view), view]));
  return [...views.values()];
}

/** A view as the activity log names it: «/el 390 dark». */
function viewName(view: CompareView): string {
  return `${view.path} ${view.width} ${view.scheme}`;
}

function auditLine(slug: string, action: AuditAction): void {
  appendAudit(slug, { operation: "upgrade", action, ok: true });
}

/**
 * The page compare before the push (RS-UPG-SAFE): `null` when the upgrade may go on (every view the same, or the
 * operator accepted exactly these differences), else what differs. The upgraded build is kept for the live compare.
 */
async function compareBeforePush(
  ctx: SiteContext,
  deps: UpgradeDeps,
  comparePages: PageComparer,
  accepted: string | undefined,
  planHash: string,
): Promise<UpgradeDifferences | null> {
  const store = startCompare(ctx.slug);
  const result = await compareBuilds(ctx, deps, comparePages, store);
  const differing = differingViews(result);
  const hash = differencesHash(ctx.engine.sha, differing);
  const saved: SavedCompare = { kind: "before_push", engineSha: ctx.engine.sha, at: new Date().toISOString(), result, differencesHash: hash };
  saveCompare(ctx.slug, saved);
  if (differing.length === 0) {
    auditLine(ctx.slug, auditAction.pagesCompared(result.identical, result.views));
    return null;
  }
  if (accepted === hash) {
    auditLine(ctx.slug, auditAction.differencesAccepted(differing.map(viewName)));
    return null;
  }
  auditLine(ctx.slug, auditAction.differencesFound(differing.length));
  discardKeptBuild(ctx.slug);
  return upgradeDifferences(ctx.slug, planHash, saved);
}

/** One site's upgrade answer, and the commit it pushed (`null`: a plan, or nothing to push). */
export interface SiteUpgradeOutcome {
  readonly answer: OperationResponse;
  readonly pushedSha: string | null;
  /** The commit the site repository's `main` held when the plan was read (none for a push: `pushedSha` is it). */
  readonly mainSha?: string;
}

/** What «Αναβάθμιση όλων…» may change about one site's confirmed upgrade (RS-SCALE-03). */
export interface SiteUpgradeOptions {
  /**
   * Check the upgrade on this computer before the push (`true`, the default, and what «Αναβάθμιση μηχανής…» always does):
   * build it and compare every page with the site as it is now (RS-UPG-SAFE). The bulk upgrade does so only for a sample;
   * every other site is sent without a build or a compare here, is checked by its own Cloudflare build (a failed one
   * stops the run), and its engine is never marked verified live.
   */
  readonly localBuild: boolean;
}

const DEFAULT_UPGRADE_OPTIONS: SiteUpgradeOptions = { localBuild: true };

/**
 * One site's upgrade with an engine already checked: the plan, or (confirmed) the executed upgrade with the commit it
 * pushed, which «Αναβάθμιση όλων…» follows until it is online (`upgrade-queue.ts`).
 */
export async function upgradeSiteWithEngine(
  slug: string,
  request: UpgradeRequest,
  engine: EngineState,
  deps: UpgradeDeps,
  options: SiteUpgradeOptions = DEFAULT_UPGRADE_OPTIONS,
): Promise<SiteUpgradeOutcome> {
  const deploy = upgradableDeploy(slug);
  return withSiteLock(slug, "upgrade", async () => {
    const ctx = makeSiteContext(slug, deploy, engine, deps);
    try {
      const prepared = await prepareUpgrade(ctx);
      if (!prepared.changed) recordEngineWhenCurrent(slug, engine.sha, prepared.mainSha);
      const steps = upgradeSteps(ctx, prepared, deps.comparePages !== undefined);
      const plan = makePlan("upgrade", slug, steps, [...(prepared.changed ? [UPGRADE_BUILD_WARNING] : []), ...prepared.fontLines]);
      if (!isConfirmedExecution(request, plan)) return { answer: { kind: "plan", plan }, pushedSha: null, mainSha: prepared.mainSha };
      auditConfirmation(slug, "upgrade", plan.planHash);
      if (!prepared.changed) return { answer: { kind: "done", operation: "upgrade", slug, steps: plan.steps, warnings: [], url: primaryAddress(deploy) }, pushedSha: null };
      // Only a confirmed run names its steps in the log (the progress reads them); a plan answer names none.
      auditStepStarted(slug, "upgrade", UPGRADE_STEP.files);
      await deps.checkLogin(slug);
      if (deploy.directDeploy && !deps.deployDirect) throw publishError("not_provisioned", { slug, reason: "no_direct_deploy" });
      // A site outside «Αναβάθμιση όλων…»'s sample gets no build here: its main may then hold a commit that does not build
      // until the engine is fixed. A direct-deploy one is built anyway: its first build would otherwise come after the push.
      const comparePages = options.localBuild ? deps.comparePages : undefined;
      const built = comparePages !== undefined || options.localBuild || deploy.directDeploy === true;
      if (comparePages) {
        let differences: UpgradeDifferences | null;
        try {
          differences = await compareBeforePush(ctx, deps, comparePages, request.acceptDifferences, plan.planHash);
        } catch (err) {
          // A compare that threw leaves the whole built site it kept: no live compare follows.
          discardKeptBuild(slug);
          throw err;
        }
        if (differences) return { answer: { kind: "differences", differences }, pushedSha: null };
      } else if (built) {
        auditStepStarted(slug, "upgrade", UPGRADE_STEP.upgradedBuild);
        await deps.buildSite(ctx.dir, { variables: localBuildVariables(deploy) });
      }
      let pushedSha: string;
      try {
        auditStepStarted(slug, "upgrade", UPGRADE_STEP.send);
        pushedSha = await sendUpgrade(ctx, deps, deploy, prepared);
      } catch (err) {
        // No live compare follows a run that failed, so the build the compare kept for it goes now.
        if (comparePages) discardKeptBuild(slug);
        throw err;
      }
      const answer: OperationResponse = { kind: "done", operation: "upgrade", slug, steps: doneSteps(plan.steps, pushedSha, deploy, { compared: comparePages !== undefined, built }), warnings: plan.warnings, url: primaryAddress(deploy) };
      return { answer, pushedSha };
    } finally {
      await resetAfterRun(ctx);
    }
  });
}

/** The confirmed upgrade sent: pushed, recorded, and for a direct-deploy site uploaded; the pushed commit. */
async function sendUpgrade(ctx: SiteContext, deps: UpgradeDeps, deploy: SiteDeploy, prepared: PreparedUpgrade): Promise<string> {
  const { slug, engine } = ctx;
  const pushedSha = await pushEngineCommit(ctx, `${UPGRADE_COMMIT_PREFIX}${short(engine.sha)}`, "the engine upgrade");
  // Read again: a publish that ended just before this run took the lock recorded its own commit.
  const recorded = readSiteDeploy(slug);
  const at = new Date().toISOString();
  updateSiteDeploy(slug, {
    github: {
      engineSha: engine.sha,
      engineHistory: appendEngineHistory(engineHistoryBeforeUpgrade(recorded?.github, prepared.mainSha, at), { engineSha: engine.sha, siteCommit: pushedSha, at, verifiedLive: null }),
      ...publishRecord(recorded, prepared.mainSha, pushedSha),
      ...(prepared.formDestination ? { formDestination: prepared.formDestination } : {}),
    },
  });
  // A direct-deploy site has no Workers Builds trigger: the pushed tree is built and uploaded here, after the push is recorded.
  if (deploy.directDeploy && deps.deployDirect && deploy.cloudflare?.workerName) {
    // The minutes-long build and upload here is the site's own build step, not the sending.
    auditStepStarted(slug, "upgrade", UPGRADE_STEP.siteBuild);
    await uploadAndRecord(slug, deps.deployDirect, ctx.dir, { accountId: deploy.cloudflare.accountId, workerName: deploy.cloudflare.workerName, commitSha: pushedSha, offline: deploy.offline, buildVariables: localBuildVariables(deploy) });
  }
  return pushedSha;
}

/**
 * A site whose `main` already holds this engine (an upgrade by hand, or one whose record was lost) gets the engine
 * commit recorded, so its «commits πίσω» and the dashboard stay right. The history gets it unchecked: the editor may
 * have stopped between a push and its record, and an empty history would later take that engine as verified live.
 * Only `site.json` here; nothing online.
 */
function recordEngineWhenCurrent(slug: string, engineSha: string, mainSha: string): void {
  const github = readSiteDeploy(slug)?.github;
  if (github?.engineSha === engineSha) return;
  const entry = { engineSha, siteCommit: mainSha, at: new Date().toISOString(), verifiedLive: null };
  updateSiteDeploy(slug, { github: { engineSha, engineHistory: appendEngineHistory(github?.engineHistory, entry) } });
}

/** Leave the working copy equal to the site repository's `main`; a failure here never hides the run's own answer. */
export async function resetAfterRun(ctx: SiteContext): Promise<void> {
  if (!existsSync(join(ctx.dir, ".git"))) return;
  try {
    await resetWorkingCopy(ctx);
  } catch {
    // The next run resets it first anyway (syncWorkingCopy).
  }
  try {
    // The engine fetch is only for this run; its commit and files are not kept in the working copy.
    await git(ctx, ["update-ref", "-d", ENGINE_REF], "forget the fetched engine commit");
  } catch {
    // Already gone, or git could not: the next run fetches it again.
  }
}

/** «Αναβάθμιση μηχανής…» for one site, with the commit it pushed (the live compare follows it). */
export async function upgradeSiteOutcome(slug: string, request: UpgradeRequest, given?: UpgradeDeps): Promise<SiteUpgradeOutcome> {
  upgradableDeploy(slug);
  const deps = given ?? (await defaultUpgradeDeps());
  const engine = await readEngineState(deps);
  return upgradeSiteWithEngine(slug, request, engine, deps);
}

