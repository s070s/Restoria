/**
 * Where publishing reads the engine's git history (plan 53, OPS-001).
 *
 * - The Owner's checkout (a folder with `.git`): the checkout itself, as before.
 * - A colleague's zipped copy (`npm run package-editor`) has no `.git` and no access to the private engine
 *   repository. Its zip carries `restoria-engine.bundle` (a git bundle of `main`); the bundle is copied into a bare
 *   repository under the data folder (`<RESTORIA_DATA_DIR>/engine.git`), and every git command that needs the
 *   engine (the seed's fetch, the upgrade's fetch, «N αλλαγές πίσω») runs there. A newer zip brings a newer bundle,
 *   and the next action brings it into the bare repository: that is the colleague's engine upgrade.
 *
 * CI (plan 45 E1) of a packaged engine was checked when the zip was made (`scripts/package-editor.mjs`).
 */
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { controlPlaneDataDir } from "../lib/db";
import { gitFailure } from "./publish-checkout";
import type { PublishCommandRunner } from "./run-command";
import { ENGINE_BUNDLE_BRANCH, ENGINE_BUNDLE_NAME } from "../../../../../scripts/package-editor-files.mjs";

/** The bare repository a packaged copy keeps the bundle's history in, under the data folder (never in the zip). */
const ENGINE_MIRROR_FOLDER = "engine.git";
const MAIN_REF = `refs/heads/${ENGINE_BUNDLE_BRANCH}`;

/** The bundle of a packaged copy (no `.git` in `enginePath`, the bundle beside it), else `null`. */
export function packagedEngineBundle(enginePath: string): string | null {
  if (existsSync(join(enginePath, ".git"))) return null;
  const bundle = join(enginePath, ENGINE_BUNDLE_NAME);
  return existsSync(bundle) ? bundle : null;
}

/** The bare repository of a packaged copy's engine. */
export function engineMirrorPath(): string {
  return join(controlPlaneDataDir(), ENGINE_MIRROR_FOLDER);
}

async function runLocalGit(run: PublishCommandRunner, cwd: string, args: string[], purpose: string): Promise<void> {
  const result = await run({ command: "git", args, cwd, purpose });
  if (result.exitCode !== 0) throw gitFailure(purpose, result, false);
}

/** The bare repository, created when missing, with the bundle's `main` brought in. */
async function refreshMirror(run: PublishCommandRunner, bundle: string): Promise<string> {
  const dataFolder = controlPlaneDataDir();
  const mirror = engineMirrorPath();
  mkdirSync(dataFolder, { recursive: true });
  if (!existsSync(mirror)) await runLocalGit(run, dataFolder, ["init", "--bare", "-q", mirror], "start the engine's local history");
  // `+`: a newer zip may carry a `main` that is not a descendant (the bundle is the truth, as GitHub is for the Owner).
  await runLocalGit(run, mirror, ["fetch", "-q", bundle, `+${MAIN_REF}:${MAIN_REF}`], "bring the engine from the zip's bundle");
  return mirror;
}

/** One refresh at a time in this editor: «Αναβάθμιση όλων…» and a first publish may ask together. */
let refreshing: Promise<string> | null = null;

/**
 * The git folder that holds the engine's `main`: `enginePath` for a checkout, the refreshed bare repository for a
 * packaged copy. A failure is `gitFailure`'s local `io_error`.
 */
export async function engineGitPath(run: PublishCommandRunner, enginePath: string): Promise<string> {
  const bundle = packagedEngineBundle(enginePath);
  if (!bundle) return enginePath;
  if (!refreshing) refreshing = refreshMirror(run, bundle).finally(() => (refreshing = null));
  return refreshing;
}
