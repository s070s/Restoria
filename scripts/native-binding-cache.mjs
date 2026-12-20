/**
 * Where SWC's native addon may unpack itself during a Cloudflare Workers Build.
 *
 * `@swc/core` 1.16 ships its Linux binary as a compressed "carrier" that unpacks into a cache folder on
 * first load (`next build` loads it through the next-intl plugin in `next.config.ts`). Before using a
 * folder it checks that no other user could replace the folder or any folder above it. On Cloudflare's
 * build machines both of its default folders (`/opt/buildhome/.cache` and `/tmp`) fail that check, so
 * every build stopped at "Failed to load native binding" (2026-11-13, from about 02:50 UTC+2, with an
 * unchanged lockfile). SWC's documented setting for build machines is a cache folder of our own
 * (`SWC_NATIVE_BINDING_CACHE`) with the ancestor check turned off
 * (`SWC_NATIVE_BINDING_CACHE_SKIP_SECURITY_CHECK=1`, Linux only): a Workers Build runs alone in a
 * fresh container, so no other user can swap the folder. Nothing changes anywhere else (Windows,
 * GitHub Actions, a developer's Linux), and a site's own build variables always win.
 */
import { join } from "node:path";

export const SWC_CACHE_VARIABLE = "SWC_NATIVE_BINDING_CACHE";
export const SWC_SKIP_CHECK_VARIABLE = "SWC_NATIVE_BINDING_CACHE_SKIP_SECURITY_CHECK";
/** Set by Cloudflare on every Workers Build (also read by scripts/emit-build-info). */
const WORKERS_BUILD_VARIABLE = "WORKERS_CI";

/** True on a Cloudflare Workers Build. */
export function isWorkersBuild(env) {
  const value = env[WORKERS_BUILD_VARIABLE];
  return Boolean(value) && value !== "0" && value !== "false";
}

/**
 * The variables to add to the `next build` environment: none outside a Linux Workers Build, else each
 * SWC variable the site does not set itself: a cache folder under `node_modules/.cache` (recreated by
 * every install, never committed) and the ancestor check off.
 */
export function nativeBindingCacheEnvironment(env, platform, root) {
  if (platform !== "linux" || !isWorkersBuild(env)) return {};
  const added = {};
  if (!env[SWC_CACHE_VARIABLE]) added[SWC_CACHE_VARIABLE] = join(root, "node_modules", ".cache", "swc-native-binding");
  if (!env[SWC_SKIP_CHECK_VARIABLE]) added[SWC_SKIP_CHECK_VARIABLE] = "1";
  return added;
}
