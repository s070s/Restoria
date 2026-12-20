/**
 * The upload of a site built on this PC (RS-SCALE-10, the direct road): the engine's own `wrangler deploy` runs in the
 * built site folder with the publishing settings' Cloudflare key in its environment, instead of Workers Builds.
 * `--message <sha>` names the commit in the version, so the status and the rollback find it (`versionSha`) as they do
 * for a Workers Builds deploy (`DEPLOY_COMMAND`). The key comes from the caller; it is never written to an argument, a
 * log, an error's details or its message.
 */
import { join } from "node:path";
import { readSiteDeploy, updateSiteDeploy } from "../lib/sites";
import { publishError } from "./errors";
import { providerUnavailableSentence } from "./http";
import { errorTail } from "./publish-checkout";
import { registerSecret } from "./redact";
import type { PublishCommandRunner } from "./run-command";
import { siteBuilder } from "./site-build";

/** An upload with its assets takes minutes at most; this is the most it may take. */
export const DIRECT_DEPLOY_TIMEOUT_MS = 10 * 60_000;
/** wrangler's entry script inside the built site folder (the engine's packages are linked in meanwhile). */
const WRANGLER_SCRIPT = ["node_modules", "wrangler", "bin", "wrangler.js"] as const;

export interface DirectTarget {
  readonly accountId: string;
  readonly workerName: string;
  /** The commit the built tree came from. */
  readonly commitSha: string;
  /** The site is hidden from the public: nothing is uploaded (as `RESTORIA_OFFLINE` skips `DEPLOY_COMMAND`). */
  readonly offline: boolean;
  /** The site's build variables (`localBuildVariables`): the build here gets what a Workers Builds trigger would give. */
  readonly buildVariables: Readonly<Record<string, string>>;
}

/** Builds the working copy in `dir` on this PC and uploads it (`directDeployer`); what publish, upgrade and first publish call. */
export type DirectDeployer = (dir: string, target: DirectTarget) => Promise<void>;

/** The upload of the built site in `dir`, through `run`; refuses with `provider_error` (`direct_deploy_failed`) when wrangler fails. */
export function wranglerUpload(run: PublishCommandRunner, token: string): (dir: string, target: DirectTarget) => Promise<void> {
  return async (dir, target) => {
    if (target.offline) return;
    registerSecret(token);
    const result = await run({
      command: process.execPath,
      args: [join(dir, ...WRANGLER_SCRIPT), "deploy", "--message", target.commitSha, "--name", target.workerName],
      cwd: dir,
      purpose: "upload the site built on this computer to Cloudflare (wrangler deploy)",
      timeoutMs: DIRECT_DEPLOY_TIMEOUT_MS,
      env: { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: target.accountId },
    });
    if (result.exitCode === 0 && !result.timedOut) return;
    throw publishError(
      "provider_error",
      { reason: "direct_deploy_failed", exitCode: result.exitCode, timedOut: result.timedOut, output: errorTail(result) },
      providerUnavailableSentence("cloudflare", false),
    );
  };
}

/**
 * The direct road's one entry: the working copy that holds the pushed commit is built the way the engine upgrade builds
 * it (`siteBuilder`), and uploaded before the build output is removed. `readToken` gives the publishing settings' key
 * when the upload starts, never earlier.
 */
export function directDeployer(run: PublishCommandRunner, enginePath: string, readToken: () => Promise<string>): DirectDeployer {
  return async (dir, target) => {
    const token = await readToken();
    await siteBuilder(run, enginePath, (built) => wranglerUpload(run, token)(built, target))(dir, { variables: target.buildVariables });
  };
}

/**
 * The upload as publish, upgrade and going back call it (AUD-07-a-002): a failed build or upload is recorded on the site
 * (`directUploadFailedSha`) so the status shows it at once, and the next upload that succeeds clears the record. A record
 * that cannot be written never hides the upload's own error.
 */
export async function uploadAndRecord(slug: string, deploy: DirectDeployer, dir: string, target: DirectTarget): Promise<void> {
  try {
    await deploy(dir, target);
  } catch (error) {
    recordUploadFailure(slug, target.commitSha);
    throw error;
  }
  clearUploadFailure(slug);
}

function clearUploadFailure(slug: string): void {
  try {
    if (readSiteDeploy(slug)?.github?.directUploadFailedSha) updateSiteDeploy(slug, { github: { directUploadFailedSha: null } });
  } catch {
    // The upload succeeded; a stale record is harmless, because `directProgress` checks the versions first.
  }
}

function recordUploadFailure(slug: string, commitSha: string): void {
  try {
    updateSiteDeploy(slug, { github: { directUploadFailedSha: commitSha } });
  } catch {
    // The status then falls back to its time window; the upload's error is the one that matters.
  }
}
