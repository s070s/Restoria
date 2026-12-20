/**
 * Whether `node_modules` still matches `package-lock.json` (plan 41, scripts/installed-packages.mjs): the launcher
 * offers «npm ci» after an update brought new packages, and only then.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { findChangedPackages } from "../../scripts/installed-packages.mjs";

const LOCK = {
  packages: {
    "": { name: "restoria", version: "0.1.0" },
    "node_modules/next": { version: "16.4.0" },
    "node_modules/zod": { version: "4.4.3" },
    "node_modules/@next/swc-darwin-arm64": { version: "16.4.0", optional: true },
  },
};
const INSTALLED = {
  packages: {
    "node_modules/next": { version: "16.4.0" },
    "node_modules/zod": { version: "4.4.3" },
  },
};

test("an install that matches the lock file has nothing to change, even without another system's optional package", () => {
  assert.deepEqual(findChangedPackages(LOCK, INSTALLED), []);
});

test("a new version, a new package and a removed one all count as changed", () => {
  const newer = { packages: { ...LOCK.packages, "node_modules/next": { version: "16.5.0" } } };
  assert.deepEqual(findChangedPackages(newer, INSTALLED), ["node_modules/next"]);

  const added = { packages: { ...LOCK.packages, "node_modules/jose": { version: "6.1.0" } } };
  assert.deepEqual(findChangedPackages(added, INSTALLED), ["node_modules/jose"]);

  const leftOver = { packages: { ...INSTALLED.packages, "node_modules/old-thing": { version: "1.0.0" } } };
  assert.deepEqual(findChangedPackages(LOCK, leftOver), ["node_modules/old-thing"]);
});

test("files without a packages list are read as empty", () => {
  assert.deepEqual(findChangedPackages({}, {}), []);
  assert.deepEqual(findChangedPackages(LOCK, {}), ["node_modules/next", "node_modules/zod"]);
});
