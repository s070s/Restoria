import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { recoverStashedControlPlane } from "../../scripts/control-plane-stash.mjs";

/** Plan 53 CODE-012: a client build killed while the control plane sat in its stash gets it back on the next build. */

let root = "";
let controlPlaneDir = "";
let stashDir = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "restoria-stash-"));
  controlPlaneDir = join(root, "src", "app", "(control-plane)");
  stashDir = join(root, ".control-plane-stash");
  mkdirSync(join(root, "src", "app"), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("a stash left by an interrupted build is moved back when the folder is missing", () => {
  mkdirSync(stashDir);
  writeFileSync(join(stashDir, "layout.tsx"), "control plane");
  assert.equal(recoverStashedControlPlane(controlPlaneDir, stashDir), true);
  assert.equal(readFileSync(join(controlPlaneDir, "layout.tsx"), "utf8"), "control plane");
  assert.equal(existsSync(stashDir), false);
});

test("nothing moves when the folder is there, or when there is no stash", () => {
  mkdirSync(controlPlaneDir);
  mkdirSync(stashDir);
  assert.equal(recoverStashedControlPlane(controlPlaneDir, stashDir), false);
  assert.equal(existsSync(stashDir), true);
  rmSync(stashDir, { recursive: true });
  assert.equal(recoverStashedControlPlane(controlPlaneDir, stashDir), false);
});

test("build-client recovers the stash before it stashes", () => {
  const script = readFileSync("scripts/build-client.mjs", "utf8");
  const recover = script.indexOf("recoverStashedControlPlane(controlPlaneDir, stashDir)");
  assert.ok(recover > 0 && recover < script.indexOf("const wasStashed = stash();"));
});
