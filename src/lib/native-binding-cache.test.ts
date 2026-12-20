import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
  SWC_CACHE_VARIABLE,
  SWC_SKIP_CHECK_VARIABLE,
  isWorkersBuild,
  nativeBindingCacheEnvironment,
} from "../../scripts/native-binding-cache.mjs";

/** A Cloudflare Workers Build could not load SWC's native addon (2026-11-13): scripts/native-binding-cache.mjs. */

const root = join("opt", "buildhome", "repo");

test("a Linux Workers Build gets a cache folder under node_modules/.cache and the ancestor check off", () => {
  assert.deepEqual(nativeBindingCacheEnvironment({ WORKERS_CI: "1" }, "linux", root), {
    [SWC_CACHE_VARIABLE]: join(root, "node_modules", ".cache", "swc-native-binding"),
    [SWC_SKIP_CHECK_VARIABLE]: "1",
  });
});

test("nothing changes outside a Workers Build or off Linux", () => {
  assert.deepEqual(nativeBindingCacheEnvironment({}, "linux", root), {});
  assert.deepEqual(nativeBindingCacheEnvironment({ GITHUB_ACTIONS: "true", CI: "true" }, "linux", root), {});
  assert.deepEqual(nativeBindingCacheEnvironment({ WORKERS_CI: "1" }, "win32", root), {});
  assert.deepEqual(nativeBindingCacheEnvironment({ WORKERS_CI: "1" }, "darwin", root), {});
});

test("a site's own SWC build variables win, and only the missing one is added", () => {
  assert.deepEqual(nativeBindingCacheEnvironment({ WORKERS_CI: "1", [SWC_CACHE_VARIABLE]: "/srv/cache" }, "linux", root), {
    [SWC_SKIP_CHECK_VARIABLE]: "1",
  });
  assert.deepEqual(nativeBindingCacheEnvironment({ WORKERS_CI: "1", [SWC_SKIP_CHECK_VARIABLE]: "1" }, "linux", root), {
    [SWC_CACHE_VARIABLE]: join(root, "node_modules", ".cache", "swc-native-binding"),
  });
  assert.deepEqual(
    nativeBindingCacheEnvironment({ WORKERS_CI: "1", [SWC_CACHE_VARIABLE]: "/srv/cache", [SWC_SKIP_CHECK_VARIABLE]: "1" }, "linux", root),
    {},
  );
});

test("WORKERS_CI counts only when set to something other than 0 or false", () => {
  assert.equal(isWorkersBuild({ WORKERS_CI: "1" }), true);
  assert.equal(isWorkersBuild({ WORKERS_CI: "true" }), true);
  assert.equal(isWorkersBuild({ WORKERS_CI: "" }), false);
  assert.equal(isWorkersBuild({ WORKERS_CI: "0" }), false);
  assert.equal(isWorkersBuild({ WORKERS_CI: "false" }), false);
  assert.equal(isWorkersBuild({}), false);
});
