/**
 * The site build, run on this computer before an engine upgrade is pushed (plan 45, E2): the same `npm run build`
 * Workers Builds runs (`builds.ts` `BUILD_COMMAND`), in the site's working copy holding the upgraded tree. A tree
 * that does not build is never pushed, so a site's `main` never holds a commit its own `/admin` publishes would then
 * fail on.
 *
 * - The working copy has no `node_modules` of its own: the engine's is linked in for the build (a Windows junction,
 *   no administrator rights needed) and the link is removed again afterwards. An upgrade brings the engine's
 *   `package.json` and lock file, so the engine's packages are exactly the site's. Turbopack reads files only below
 *   its root, so the build names a folder holding both (`SITE_BUILD_ROOT_VARIABLE`, read by `next.config.ts`).
 * - npm runs through this same Node (`npm-cli.js`), never a `.cmd` or a shell (`run-command.ts`); first its
 *   `postinstall` (the generated files `npm ci` makes on Cloudflare), then `build`.
 * - The build gets the variables the site's Workers Builds trigger would give it (`localBuildVariables`, `builds.ts`):
 *   without them a site without a domain does not build, and one whose domain is only planned would name it.
 * - The build's output (`out/`, `.next/` except its image cache) is removed afterwards, so hundreds of working
 *   copies do not each keep a whole site build. An upgrade's page compare asks to keep `out/` elsewhere.
 */
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { EDITOR_BUILD_FLAG, EDITOR_FLAG, SITE_BUILD_ROOT_VARIABLE } from "@/lib/editor-mode";
import { EDITOR_START, ENGINE_PACKAGES } from "../lib/technician-commands";
import { BUILD_COMMAND } from "./builds";
import { publishError } from "./errors";
import { ui } from "@/lib/ui-text";
import { errorTail } from "./publish-checkout";
import type { PublishCommandRunner } from "./run-command";

/** A whole site build with its images takes minutes; this is the most one may take. */
export const SITE_BUILD_TIMEOUT_MS = 20 * 60_000;
/** The npm scripts run, in order: the generated files, then the build Workers Builds runs. */
const NPM_SCRIPTS: readonly string[] = ["postinstall", BUILD_COMMAND.replace(/^npm run /, "")];
/** npm's own entry script, run with this Node. */
const NPM_SCRIPT_NAME = "npm-cli.js";
/** Kept between builds: Next's image variants cache, which makes the next build of the same site faster. */
const KEPT_NEXT_FOLDER = "cache";

// UXF-18: the Owner is told what happened and who fixes it, never a command (the reasons `no_packages` and `no_npm` stay in the details, with the technician's command).
export const NO_PACKAGES_SENTENCE =
  "Η νέα έκδοση δεν μπορεί να κατασκευαστεί σε αυτόν τον υπολογιστή, γιατί λείπουν αρχεία της μηχανής. Τίποτα δεν στάλθηκε. Ζητήστε από τον τεχνικό σας να επαναφέρει την εγκατάσταση της Restoria και δοκιμάστε ξανά.";
export const NO_NPM_SENTENCE =
  "Η νέα έκδοση δεν μπορεί να κατασκευαστεί σε αυτόν τον υπολογιστή, γιατί λείπει ένα πρόγραμμα που χρειάζεται η κατασκευή. Τίποτα δεν στάλθηκε. Κλείστε τον επεξεργαστή, ανοίξτε τον ξανά από το εικονίδιο «Restoria» και δοκιμάστε ξανά· αν επαναληφθεί, ζητήστε από τον τεχνικό σας να το φτιάξει.";
const BUILD_FAILED_SENTENCE =
  "Η νέα έκδοση του ιστότοπου δεν κατασκευάστηκε σε αυτόν τον υπολογιστή, οπότε δεν στάλθηκε τίποτα και ο δημοσιευμένος ιστότοπος δεν άλλαξε. Διορθώστε τη μηχανή ή το περιεχόμενο και δοκιμάστε ξανά. Οι τελευταίες γραμμές της κατασκευής:";
const PRESENT_BUILD_FAILED_SENTENCE =
  "Ο σημερινός ιστότοπος δεν μπόρεσε να κατασκευαστεί εδώ, οπότε δεν έγινε σύγκριση και δεν στάλθηκε τίποτα. Ο δημοσιευμένος ιστότοπος δεν άλλαξε. Δώστε στον τεχνικό σας τις τελευταίες γραμμές της κατασκευής:";
/** How many of the build's last output lines the refusal shows, each cut at `TAIL_LINE_CHARACTERS`. */
const TAIL_LINES = 5;
const TAIL_LINE_CHARACTERS = 200;

interface SiteBuildOptions {
  /** Where the built `out/` is moved to, in place of what that folder held; left out, it is removed. */
  readonly keepOutputIn?: string;
  /** The site's own build variables (`localBuildVariables`), as its Workers Builds trigger would set them. */
  readonly variables?: Readonly<Record<string, string>>;
}

/** The upgraded tree in `dir` built; throws `checks_failed` (`details.reason: "build_failed"`) when it did not build. */
export type SiteBuilder = (dir: string, options?: SiteBuildOptions) => Promise<void>;

/** npm's own script (`npm-cli.js`): the one npm started this editor, else the one installed next to Node. */
export function npmCliPath(): string | null {
  const started = process.env.npm_execpath;
  // Only npm itself: another tool (yarn, pnpm) may name its own script here.
  if (started && basename(started) === NPM_SCRIPT_NAME && existsSync(started)) return started;
  const besideNode = join(dirname(process.execPath), "node_modules", "npm", "bin", NPM_SCRIPT_NAME);
  return existsSync(besideNode) ? besideNode : null;
}

/** `node_modules` in `dir` is a link this module made (never a real folder, which is left alone). */
function isLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

/** The engine's packages linked into the working copy; `true` when this call made the link. */
function linkEnginePackages(dir: string, enginePath: string): boolean {
  const enginePackages = join(enginePath, "node_modules");
  if (!existsSync(enginePackages)) throw publishError("checks_failed", { reason: "no_packages", technician: ENGINE_PACKAGES }, NO_PACKAGES_SENTENCE);
  const link = join(dir, "node_modules");
  if (existsSync(link) || isLink(link)) return false;
  symlinkSync(enginePackages, link, "junction");
  return true;
}

/** Only the link goes, never the engine's packages behind it. */
function unlinkEnginePackages(dir: string): void {
  const link = join(dir, "node_modules");
  if (isLink(link)) unlinkSync(link);
}

/** The build's output removed; Next's cache stays for the next build of this site. */
function removeBuildOutput(dir: string): void {
  rmSync(join(dir, "out"), { recursive: true, force: true });
  const nextFolder = join(dir, ".next");
  if (!existsSync(nextFolder)) return;
  for (const entry of readdirSync(nextFolder)) {
    if (entry !== KEPT_NEXT_FOLDER) rmSync(join(nextFolder, entry), { recursive: true, force: true });
  }
}

function moveOutput(dir: string, target: string): void {
  const output = join(dir, "out");
  rmSync(target, { recursive: true, force: true });
  mkdirSync(dirname(target), { recursive: true });
  try {
    renameSync(output, target);
  } catch {
    // A rename cannot cross drives.
    cpSync(output, target, { recursive: true });
    rmSync(output, { recursive: true, force: true });
  }
}

/**
 * The deepest folder holding both paths (on one drive at least its root): Turbopack reads files only below its root,
 * and the build reads the site's files and, through the link, the engine's packages.
 */
export function sharedFolder(first: string, second: string): string {
  const firstParts = resolve(first).split(sep);
  const secondParts = resolve(second).split(sep);
  const shared: string[] = [];
  for (let index = 0; index < Math.min(firstParts.length, secondParts.length); index++) {
    // Windows paths ignore case.
    if (firstParts[index].toLowerCase() !== secondParts[index].toLowerCase()) break;
    shared.push(firstParts[index]);
  }
  // A drive alone ("C:") needs its separator to name the drive's root.
  return shared.length === 1 ? `${shared[0]}${sep}` : shared.join(sep);
}

/** What one npm script of the build needs. */
interface BuildRun {
  readonly run: PublishCommandRunner;
  readonly dir: string;
  readonly npmCli: string;
  /** Turbopack's root for this build (`sharedFolder`). */
  readonly root: string;
  readonly variables: Readonly<Record<string, string>>;
}

/** Run one npm script in the working copy; throws the build refusal when it fails. */
async function runNpmScript(build: BuildRun, script: string): Promise<void> {
  const result = await build.run({
    command: process.execPath,
    args: [build.npmCli, "run", script],
    cwd: build.dir,
    purpose: `build the upgraded site on this computer before it is pushed (npm run ${script})`,
    timeoutMs: SITE_BUILD_TIMEOUT_MS,
    // The editor's own modes must not reach the site build: it stays the static export Cloudflare builds.
    env: { ...build.variables, [EDITOR_FLAG]: "", [EDITOR_BUILD_FLAG]: "", [SITE_BUILD_ROOT_VARIABLE]: build.root },
  });
  if (result.exitCode === 0) return;
  // The error is on stderr; the progress lines on stdout count only when stderr says nothing.
  const output = errorTail(result.stderr.trim() === "" ? result : { ...result, stdout: "" });
  const details = { reason: "build_failed", script, exitCode: result.exitCode, timedOut: result.timedOut, output };
  throw publishError("checks_failed", details, `${BUILD_FAILED_SENTENCE}\n${lastLines(output)}`);
}

/** The last lines of the build's (already redacted) output, so the refusal itself says what failed. */
function lastLines(output: string): string {
  const lines = output.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  return lines.slice(-TAIL_LINES).map((line) => line.slice(0, TAIL_LINE_CHARACTERS)).join("\n");
}

/**
 * The production builder: npm through this Node, with the engine checkout's packages. `afterBuild` (the direct road's
 * upload, RS-SCALE-10) runs once the scripts passed, while the packages are still linked and the output still there.
 */
export function siteBuilder(run: PublishCommandRunner, enginePath: string, afterBuild?: (dir: string) => Promise<void>): SiteBuilder {
  return async (dir, options) => {
    const npmCli = npmCliPath();
    if (!npmCli) throw publishError("checks_failed", { reason: "no_npm", technician: EDITOR_START }, NO_NPM_SENTENCE);
    const linked = linkEnginePackages(dir, enginePath);
    const build: BuildRun = { run, dir, npmCli, root: sharedFolder(dir, enginePath), variables: options?.variables ?? {} };
    try {
      for (const script of NPM_SCRIPTS) await runNpmScript(build, script);
      if (afterBuild) await afterBuild(dir);
      if (options?.keepOutputIn) moveOutput(dir, options.keepOutputIn);
    } finally {
      if (linked) unlinkEnginePackages(dir);
      removeBuildOutput(dir);
    }
  };
}

/**
 * A page compare's build of the site as it is now that failed, said as that (`present_build_failed`): the upgraded
 * version was not built at all. Any other error is answered as it came.
 */
export function asPresentBuildFailure(err: unknown): unknown {
  if (!isBuildFailure(err)) return err;
  const { details } = err as { details: Record<string, unknown> };
  return publishError("checks_failed", { ...details, reason: "present_build_failed" }, `${ui(PRESENT_BUILD_FAILED_SENTENCE)}\n${lastLines(String(details.output))}`);
}

/** Whether a refusal is a site build that failed on this computer. */
export function isBuildFailure(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const details = (err as { details?: { reason?: unknown } }).details;
  return details?.reason === "build_failed";
}
