/**
 * Emit `out/build-info.json` (plan 15 task 17 / p15-17) — `{commitSha,
 * builtAt}` for the commit this build was produced from. This is how the
 * control plane knows a just-published commit has actually gone live
 * (`src/app/(control-plane)/restoria/publish/live-build-info.ts`): it reads
 * this file on the deployed site until its `commitSha` matches.
 *
 * `WORKERS_CI_COMMIT_SHA` is Cloudflare Workers Builds' own env var for the
 * commit currently being built (re-verified 2026-09-10 against
 * developers.cloudflare.com/workers/ci-cd/builds/configuration/ — injected
 * automatically, alongside `CI`/`WORKERS_CI`/`WORKERS_CI_BUILD_UUID`/
 * `WORKERS_CI_BRANCH`). It's only set when the build actually runs under
 * Workers Builds — but `README.md`'s "Deployment" section documents a real
 * **production** fallback path (`npm run build && npx wrangler deploy`,
 * also `docs/developer/RUNBOOK/`'s rollback procedure), run from an authenticated
 * machine with a real git checkout, not under Workers Builds CI. Silently
 * writing `"local"` there would make that wait spin its full timeout
 * on every publish after such a deploy, since the live `/build-info.json`
 * would never match a real commit SHA. So the fallback order is: the CI
 * var, then `git rev-parse HEAD` (correct for that manual-deploy case —
 * it's run from the same checkout that gets pushed/deployed), and only
 * `"local"` as a last resort when neither is available (no CI, no `.git` —
 * e.g. a throwaway sandbox build never meant to be served for real).
 *
 * Plan 35 (DESIGN §7): every site builds on Workers Builds, so
 * `WORKERS_CI_COMMIT_SHA` is read first; `GITHUB_SHA` (GitHub Actions' commit
 * variable) next, for a site built there (DESIGN §1). A CI value that is not
 * a commit id (an unexpanded `$WORKERS_CI_COMMIT_SHA`, say) is skipped, so
 * the live file never names something the control plane cannot match.
 *
 * Runs as `postbuild`, alongside `prune-disabled-pages.mjs`/
 * `emit-redirects.mjs` — after `next build` has written `out/`, same
 * precedent as `emit-redirects.mjs`. `new Date()` here is real build-time
 * code (not a Workflow script), so it's fine.
 *
 *   npm run emit-build-info
 */
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "out");

/** The CI variables that name the commit being built; the first one holding a commit id wins. */
export const CI_COMMIT_VARIABLES = ["WORKERS_CI_COMMIT_SHA", "GITHUB_SHA"];
const COMMIT_SHA = /^[0-9a-f]{7,40}$/i;

/**
 * The commit this build is from: the first CI variable holding a commit id, else `readGitSha()`, else `"local"`.
 * @param {Record<string, string | undefined>} env
 * @param {() => string | null} readGitSha
 * @returns {string}
 */
export function resolveCommitSha(env, readGitSha) {
  for (const name of CI_COMMIT_VARIABLES) {
    const value = (env[name] ?? "").trim();
    if (COMMIT_SHA.test(value)) return value;
  }
  return readGitSha() || "local";
}

function gitHeadSha() {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return null;
  }
}

function main() {
  if (!existsSync(outDir)) {
    console.error("No out/ directory — run `next build` first.");
    process.exit(1);
  }
  const commitSha = resolveCommitSha(process.env, gitHeadSha);
  const builtAt = new Date().toISOString();
  writeFileSync(join(outDir, "build-info.json"), `${JSON.stringify({ commitSha, builtAt }, null, 2)}\n`);
  console.log(`emit-build-info: wrote out/build-info.json (commitSha=${commitSha})`);
}

// Only when run as a script: a test imports `resolveCommitSha` without writing anything.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
