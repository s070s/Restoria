import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { parseArguments, switchDirectDeploy } from "../../scripts/site-direct-deploy.mjs";

/**
 * The technician's switch to the direct road (`scripts/site-direct-deploy.mjs`, RS-SCALE-10), driven on a temp sites
 * folder: it changes only `deploy.directDeploy` and reads no key.
 */
const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
const NOW = new Date("2026-11-28T12:00:00.000Z");

function sitesFolder(deploy: Record<string, unknown> | undefined): { root: string; file: string } {
  const root = mkdtempSync(join(tmpdir(), "direct-deploy-"));
  mkdirSync(join(root, "demo"), { recursive: true });
  const file = join(root, "demo", "site.json");
  const record = { slug: "demo", siteId: "site-demo", displayName: "Demo", revision: 3, ...(deploy ? { deploy } : {}) };
  writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
  return { root, file };
}

const read = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;

test("site-direct-deploy: on sets only deploy.directDeploy (and the change's time); off removes the key again", () => {
  const { root, file } = sitesFolder({ mode: "operator", github: { repo: "o/demo" }, cloudflare: { accountId: ACCOUNT } });
  try {
    const before = read(file);
    switchDirectDeploy({ sitesDir: root, slug: "demo", on: true, now: NOW });
    const on = read(file) as { deploy: Record<string, unknown> } & Record<string, unknown>;
    assert.equal(on.deploy.directDeploy, true);
    assert.equal(on.deploy.changedAt, NOW.toISOString());
    assert.deepEqual({ ...on, deploy: undefined }, { ...before, deploy: undefined }, "nothing outside deploy changes");
    assert.deepEqual({ ...on.deploy, directDeploy: undefined, changedAt: undefined }, { ...(before.deploy as object), directDeploy: undefined, changedAt: undefined });

    switchDirectDeploy({ sitesDir: root, slug: "demo", on: false, now: NOW });
    assert.equal("directDeploy" in (read(file).deploy as object), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("site-direct-deploy: a site with a build trigger, an unknown slug and an invalid command line are refused", () => {
  const { root, file } = sitesFolder({ mode: "operator", cloudflare: { accountId: ACCOUNT, workerName: "demo", buildTriggerId: "t-1" } });
  try {
    const before = readFileSync(file, "utf8");
    assert.throws(() => switchDirectDeploy({ sitesDir: root, slug: "demo", on: true, now: NOW }), /build trigger/);
    assert.throws(() => switchDirectDeploy({ sitesDir: root, slug: "nope", on: true, now: NOW }), /No site "nope"/);
    assert.equal(readFileSync(file, "utf8"), before, "a refusal changes nothing");
    assert.throws(() => parseArguments(["demo"]), /Use:/);
    assert.throws(() => parseArguments(["demo", "maybe"]), /Use:/);
    assert.throws(() => parseArguments(["../x", "on"]), /Use:/);
    assert.throws(() => parseArguments(["demo", "on", "--bogus"]), /Unknown option/);
    assert.deepEqual(parseArguments(["demo", "on", "--sites", "folder"]), { slug: "demo", on: true, sites: "folder", data: null });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("site-direct-deploy: a site.json that is not this site's record is refused with one sentence and left unchanged (AUD-07-c-001, c-002)", () => {
  const cases: Array<[string, RegExp]> = [
    ["null", /is not a site record/],
    ["[]", /is not a site record/],
    ['""', /is not a site record/],
    ["{ not json", /cannot be read as JSON/],
    ['{"slug":"demo","siteId":"site-demo","deploy":"text"}', /deploy block of "demo" is not an object/],
    ['{"slug":"demo"}', /is not a site record/],
    ['{"slug":"demo","siteId":""}', /is not a site record/],
  ];
  for (const [text, sentence] of cases) {
    const { root, file } = sitesFolder(undefined);
    try {
      writeFileSync(file, text);
      assert.throws(
        () => switchDirectDeploy({ sitesDir: root, slug: "demo", on: true, now: NOW }),
        (error: Error) => sentence.test(error.message) && error.message.includes('"demo"') && error.message.includes(file),
        text,
      );
      assert.equal(readFileSync(file, "utf8"), text, `a refusal changes nothing: ${text}`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test("site-direct-deploy: the command exits 0 on success and 1 with one English sentence on a refusal", () => {
  const { root, file } = sitesFolder({ mode: "operator", cloudflare: { accountId: ACCOUNT } });
  try {
    const script = resolve(process.cwd(), "scripts", "site-direct-deploy.mjs");
    const run = (slug: string) => spawnSync(process.execPath, ["--import", "tsx", script, slug, "on", "--sites", root], { encoding: "utf8", cwd: process.cwd() });
    const ok = run("demo");
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal((read(file).deploy as { directDeploy?: boolean }).directDeploy, true);
    const refused = run("unknown-site");
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /No site "unknown-site"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
