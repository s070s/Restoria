/**
 * The control plane's stash (`scripts/build-client.mjs`): a client build moves `src/app/(control-plane)` to
 * `.control-plane-stash/` and back. A module of its own, so `src/lib/control-plane-stash.test.ts` can run it on a temp
 * folder.
 */
import { existsSync, renameSync } from "node:fs";

/**
 * Moves a control plane left in the stash by an interrupted build (the window closed, the power cut) back to its
 * folder (plan 53 CODE-012). Only when the folder itself is missing: a stash next to a present folder is left alone.
 * Returns whether it moved it.
 */
export function recoverStashedControlPlane(controlPlaneDir, stashDir) {
  if (existsSync(controlPlaneDir) || !existsSync(stashDir)) return false;
  renameSync(stashDir, controlPlaneDir);
  return true;
}
