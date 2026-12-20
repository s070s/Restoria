#!/usr/bin/env node
/**
 * Wraps `next build` for the ordinary client-site build (`npm run build`) so
 * the control-plane route group (`src/app/(control-plane)/`, plan 06, see
 * that route's own `layout.tsx` for the full reasoning) can never be
 * prerendered into a client site's static export.
 *
 * Mechanism: physically move `src/app/(control-plane)` out of `src/app`
 * before `next build` runs, and back again immediately after — always, on
 * success, on a build failure, or on Ctrl+C — the same "swap something
 * around a build, then restore" shape `scripts/use-example.mjs` already
 * uses for `content/` (that script swaps content documents in and out;
 * this one swaps a route directory in and out). The client build's `next
 * build` invocation therefore never has the directory on disk to scan, let
 * alone prerender, regardless of routing edge cases.
 *
 * `next build` itself is invoked by spawning its own CLI entry
 * (`node_modules/next/dist/bin/next`) with this same Node binary, rather
 * than shelling out to `next`/`npx next` — avoids depending on `.cmd`/shell
 * resolution on Windows vs. POSIX, matching this repo's Windows-primary,
 * cross-platform-CI environment.
 *
 * This script *is* `npm run build` now (see `package.json`) — every caller
 * (a developer, CI's job, a future client repo's own provisioned
 * build) gets the exclusion automatically, with nothing to remember or opt
 * into. `prebuild`/`postbuild` (materialize-icons, generate-fonts,
 * optimize-media, prune-pages, emit-redirects, emit-build-info) are
 * npm-lifecycle hooks on the *script name* `build`, so they still run
 * exactly as before, wrapped around this script same as they wrapped
 * around the bare `next build` previously.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITOR_BUILD_FLAG } from "../src/lib/editor-mode.ts";
import { recoverStashedControlPlane } from "./control-plane-stash.mjs";
import { clearNextFolder } from "./media-cache.mjs";
import { SWC_CACHE_VARIABLE, nativeBindingCacheEnvironment } from "./native-binding-cache.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const controlPlaneDir = join(root, "src", "app", "(control-plane)");
// Outside src/app entirely (not just renamed in place) so Next's route
// scanner has zero chance of seeing it under any naming convention.
const stashDir = join(root, ".control-plane-stash");
// A prior `next dev` run (control-plane present) leaves route-typegen state
// under `.next/dev/types/` that a later `next build` (control-plane
// stashed) reads without regenerating, so it fails type-checking against
// routes that no longer exist on disk. Clearing `.next` before every
// stashed build guarantees no dev-vs-build cross-contamination — except for
// the image variants cache (`.next/cache/restoria-media`, scripts/media-cache.mjs):
// `prebuild` has already used it by now, the next build needs it, and CI and
// Cloudflare restore that very folder between builds. Next's own build cache
// is cleared, as it always was.
const nextCacheDir = join(root, ".next");

/** Moves `(control-plane)` out of the way. Returns whether it existed (and so needs restoring). */
function stash() {
  if (!existsSync(controlPlaneDir)) return false;
  rmSync(stashDir, { recursive: true, force: true });
  renameSync(controlPlaneDir, stashDir);
  return true;
}

/** Restores `(control-plane)` from the stash. Safe to call even if nothing was stashed. */
function restore(wasStashed) {
  if (!wasStashed || !existsSync(stashDir)) return;
  rmSync(controlPlaneDir, { recursive: true, force: true });
  renameSync(stashDir, controlPlaneDir);
}

function main() {
  // A build killed while the control plane sat in the stash left it there; take it back before anything else.
  if (recoverStashedControlPlane(controlPlaneDir, stashDir)) {
    console.log("build-client: src/app/(control-plane) moved back from .control-plane-stash (an earlier build was interrupted).");
  }
  const wasStashed = stash();
  console.log(
    wasStashed
      ? "build-client: src/app/(control-plane) stashed for this build (excluded from the client export)."
      : "build-client: src/app/(control-plane) not present — nothing to exclude.",
  );
  if (wasStashed && existsSync(nextCacheDir)) {
    clearNextFolder(root);
    console.log("build-client: cleared .next, except the image variants cache (avoids stale dev-mode route typegen).");
  }

  let result;
  try {
    const nextBin = join(root, "node_modules", "next", "dist", "bin", "next");
    // A flag left set from `npm run editor` would turn this into the editor's server build (next.config.ts).
    const buildEnvironment = { ...process.env };
    delete buildEnvironment[EDITOR_BUILD_FLAG];
    // A Cloudflare Workers Build: SWC's native addon unpacks into a folder of ours (scripts/native-binding-cache.mjs).
    const cacheEnvironment = nativeBindingCacheEnvironment(process.env, process.platform, root);
    if (cacheEnvironment[SWC_CACHE_VARIABLE]) {
      mkdirSync(cacheEnvironment[SWC_CACHE_VARIABLE], { recursive: true, mode: 0o700 });
      console.log(`build-client: Workers Build — SWC's native addon unpacks into ${cacheEnvironment[SWC_CACHE_VARIABLE]}.`);
    }
    Object.assign(buildEnvironment, cacheEnvironment);
    result = spawnSync(process.execPath, [nextBin, "build"], { cwd: root, stdio: "inherit", env: buildEnvironment });
  } finally {
    restore(wasStashed);
    // A site repository has no control plane (plan 45, E7): nothing was moved, so nothing is said.
    if (wasStashed) console.log("build-client: src/app/(control-plane) restored.");
  }

  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

process.on("SIGINT", () => {
  restore(existsSync(stashDir));
  process.exit(130);
});

main();
