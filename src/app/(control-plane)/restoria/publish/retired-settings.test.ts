import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isInsideSetting, RETIRED_KV_BINDINGS, RETIRED_VARS, retiredSettings } from "./retired-settings";
import { compareWranglerConfigs, parseJsonc } from "./wrangler-compare";

/** A site's file as the engine's template writes it, with a second KV namespace before the drafts' one. */
const SITE = `{
  // a comment, as the real file has
  "name": "dr-a",
  "kv_namespaces": [
    { "binding": "CACHE_KV", "id": "cache-id" },
    { "binding": "DRAFT_KV", "id": "draft-id" },
  ],
  "vars": {
    "CF_ACCESS_TEAM_DOMAIN": "dr-a.cloudflareaccess.com",
    "CF_ACCESS_AUD": "aud",
    "GITHUB_APP_ID": "4898962",
    "GITHUB_REPO": "owner/dr-a",
    "GITHUB_REPO_MIRROR": "kept",
  },
}`;

/** The same file with every retired setting left out (what the engine writes once `/admin` is gone). */
const WITHOUT_RETIRED = `{
  "name": "dr-a",
  "kv_namespaces": [{ "binding": "CACHE_KV", "id": "cache-id" }],
  "vars": { "GITHUB_REPO_MIRROR": "kept" },
}`;

test("the retired settings are the four /admin variables and the drafts' KV binding", () => {
  assert.deepEqual([...RETIRED_VARS], ["CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD", "GITHUB_APP_ID", "GITHUB_REPO"]);
  assert.deepEqual([...RETIRED_KV_BINDINGS], ["DRAFT_KV"]);
});

test("retiredSettings names each retired variable and finds the KV namespace by its binding, not its place", () => {
  assert.deepEqual(retiredSettings(parseJsonc(SITE)), [
    "vars.CF_ACCESS_TEAM_DOMAIN",
    "vars.CF_ACCESS_AUD",
    "vars.GITHUB_APP_ID",
    "vars.GITHUB_REPO",
    "kv_namespaces[1]",
  ]);
  assert.deepEqual(retiredSettings(parseJsonc(WITHOUT_RETIRED)), []);
});

test("retiredSettings reads anything without failing: no vars, no list, a stray entry", () => {
  for (const config of [null, "text", [], {}, { vars: "x", kv_namespaces: {} }, { kv_namespaces: [null, 3, { id: "x" }] }]) {
    assert.deepEqual(retiredSettings(config), [], JSON.stringify(config));
  }
});

test("isInsideSetting matches the setting and its values only, never a longer name", () => {
  assert.ok(isInsideSetting("kv_namespaces[1]", "kv_namespaces[1]"));
  assert.ok(isInsideSetting("kv_namespaces[1].id", "kv_namespaces[1]"));
  assert.ok(isInsideSetting("vars.GITHUB_REPO[0]", "vars.GITHUB_REPO"));
  assert.ok(!isInsideSetting("vars.GITHUB_REPO_MIRROR", "vars.GITHUB_REPO"));
  assert.ok(!isInsideSetting("kv_namespaces[10].id", "kv_namespaces[1]"));
});

test("compareWranglerConfigs lists the retired settings the new file leaves out apart from the dropped ones", () => {
  const comparison = compareWranglerConfigs(SITE, WITHOUT_RETIRED);
  assert.deepEqual(comparison?.dropped, []);
  assert.deepEqual(comparison?.retired, [
    "kv_namespaces[1].binding",
    "kv_namespaces[1].id",
    "vars.CF_ACCESS_TEAM_DOMAIN",
    "vars.CF_ACCESS_AUD",
    "vars.GITHUB_APP_ID",
    "vars.GITHUB_REPO",
  ]);
  assert.deepEqual(comparison?.changed, []);
});

test("compareWranglerConfigs: a retired setting the new file keeps is neither retired nor dropped; any other loss is dropped", () => {
  const same = compareWranglerConfigs(SITE, SITE);
  assert.deepEqual(same, { dropped: [], changed: [], added: [], retired: [] });
  const lostMirror = compareWranglerConfigs(SITE, SITE.replace(`"GITHUB_REPO_MIRROR": "kept",`, ""));
  assert.deepEqual(lostMirror?.dropped, ["vars.GITHUB_REPO_MIRROR"]);
  assert.deepEqual(lostMirror?.retired, []);
});

test("the engine's own wrangler.jsonc against itself: nothing dropped, changed or retired, and no retired setting left", () => {
  const template = readFileSync("wrangler.jsonc", "utf8");
  assert.deepEqual(compareWranglerConfigs(template, template), { dropped: [], changed: [], added: [], retired: [] });
  assert.deepEqual(retiredSettings(parseJsonc(template)), [], "plan 62 took the retired settings out of the template");
});
