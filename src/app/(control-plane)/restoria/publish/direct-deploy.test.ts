import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { readSiteDeploy, siteDir } from "../lib/sites";
import { DIRECT_DEPLOY_TIMEOUT_MS, directDeployer, uploadAndRecord, wranglerUpload, type DirectTarget } from "./direct-deploy";
import { operationsWorkspace, provisionedSite, SHA_NEW, SLUG } from "./operations-fixture";
import type { PublishCommand, PublishCommandResult, PublishCommandRunner } from "./run-command";

/** RS-SCALE-10 row d: the upload runs through a fake runner; no wrangler starts and the key is a fake. */

const FAKE_TOKEN = "fake-cloudflare-token-1234567890abcdef";
const SHA = "0123456789abcdef0123456789abcdef01234567";
const DIR = join("work", "site");
const TARGET: DirectTarget = { accountId: "c37183c7ff194115979e93e5b6228d1b", workerName: "demo-site", commitSha: SHA, offline: false, buildVariables: {} };

function recorder(result: Partial<PublishCommandResult> = {}): { calls: PublishCommand[]; run: PublishCommandRunner } {
  const calls: PublishCommand[] = [];
  const run: PublishCommandRunner = async (command) => {
    calls.push(command);
    return { stdout: "", stderr: "", exitCode: 0, timedOut: false, ...result };
  };
  return { calls, run };
}

test("wranglerUpload runs the site's wrangler with this Node, the commit as message, the key only in the environment", async () => {
  const { calls, run } = recorder();
  await wranglerUpload(run, FAKE_TOKEN)(DIR, TARGET);
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call.command, process.execPath);
  assert.deepEqual(call.args, [join(DIR, "node_modules", "wrangler", "bin", "wrangler.js"), "deploy", "--message", SHA, "--name", "demo-site"]);
  assert.equal(call.cwd, DIR);
  assert.equal(call.env?.CLOUDFLARE_API_TOKEN, FAKE_TOKEN);
  assert.equal(call.env?.CLOUDFLARE_ACCOUNT_ID, TARGET.accountId);
  assert.equal(call.timeoutMs, DIRECT_DEPLOY_TIMEOUT_MS);
  assert.ok(!JSON.stringify([call.args, call.purpose, call.cwd]).includes(FAKE_TOKEN), "the key is in no argument");
});

test("an offline site uploads nothing", async () => {
  const { calls, run } = recorder();
  await wranglerUpload(run, FAKE_TOKEN)(DIR, { ...TARGET, offline: true });
  assert.equal(calls.length, 0);
});

test("a failed upload is provider_error (direct_deploy_failed) with the redacted output tail and no key text", async () => {
  const { run } = recorder({ exitCode: 1, stderr: `Authentication error with ${FAKE_TOKEN}\nupload failed`, stdout: "step 1" });
  const err = await wranglerUpload(run, FAKE_TOKEN)(DIR, TARGET).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.code, "provider_error");
  const details = err.details as Record<string, unknown>;
  assert.equal(details.reason, "direct_deploy_failed");
  assert.match(String(details.output), /upload failed/);
  assert.ok(!JSON.stringify({ message: err.message, details }).includes(FAKE_TOKEN));
});

test("a timed-out upload is refused the same way", async () => {
  const { run } = recorder({ exitCode: 124, timedOut: true });
  const err = await wranglerUpload(run, FAKE_TOKEN)(DIR, TARGET).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal((err.details as Record<string, unknown>).reason, "direct_deploy_failed");
});

test("directDeployer: the build gets the site's build variables, then the upload runs", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-direct-env-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  mkdirSync(join(base, "engine", "node_modules"), { recursive: true });
  mkdirSync(join(base, "site"));
  writeFileSync(join(base, "npm-cli.js"), "");
  const previous = process.env.npm_execpath;
  process.env.npm_execpath = join(base, "npm-cli.js");
  t.after(() => {
    if (previous === undefined) delete process.env.npm_execpath;
    else process.env.npm_execpath = previous;
  });
  const { calls, run } = recorder();
  const buildVariables = { RESTORIA_PUBLIC_ORIGIN: "https://dr-a.gr", RESTORIA_FALLBACK_SERVER_URL: "https://dr-a.x.workers.dev" };
  await directDeployer(run, join(base, "engine"), async () => FAKE_TOKEN)(join(base, "site"), { ...TARGET, buildVariables });
  assert.equal(calls.length, 3, "postinstall, build, upload");
  for (const call of calls.slice(0, 2)) {
    assert.equal(call.env?.RESTORIA_PUBLIC_ORIGIN, "https://dr-a.gr");
    assert.equal(call.env?.RESTORIA_FALLBACK_SERVER_URL, "https://dr-a.x.workers.dev");
  }
});

test("directDeployer: an engine without its packages fails the build and uploads nothing", async (t) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-direct-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const { calls, run } = recorder();
  let keyReads = 0;
  const readToken = async () => {
    keyReads += 1;
    return FAKE_TOKEN;
  };
  const err = await directDeployer(run, join(base, "engine"), readToken)(join(base, "site"), TARGET).catch((caught: unknown) => caught);
  assert.ok(err instanceof SiteError, String(err));
  assert.equal(err.code, "checks_failed");
  assert.equal(calls.length, 0);
  assert.equal(keyReads, 1, "the key is read once, from the settings, when the upload starts");
});

test("AUD-07-a-002: uploadAndRecord records the failed commit and rethrows the same error; a later success clears it", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { directDeploy: true, cloudflare: { buildTriggerId: null } });
  const target = { ...TARGET, commitSha: SHA_NEW };
  const failure = new SiteError("provider_error", 502, "upload failed", { reason: "direct_deploy_failed" });
  const err = await uploadAndRecord(SLUG, async () => { throw failure; }, DIR, target).catch((caught: unknown) => caught);
  assert.equal(err, failure, "the same error, unchanged");
  assert.equal(readSiteDeploy(SLUG)?.github?.directUploadFailedSha, SHA_NEW);

  await uploadAndRecord(SLUG, async () => {}, DIR, target);
  assert.equal(readSiteDeploy(SLUG)?.github?.directUploadFailedSha ?? null, null);
});

test("AUD-07-z1-001: a succeeding upload resolves even when the record cannot be cleared", async (t) => {
  const workspace = operationsWorkspace(t);
  provisionedSite(workspace, { directDeploy: true, cloudflare: { buildTriggerId: null } });
  const target = { ...TARGET, commitSha: SHA_NEW };
  await uploadAndRecord(SLUG, async () => { throw new SiteError("provider_error", 502, "upload failed"); }, DIR, target).catch(() => undefined);
  const siteJson = join(siteDir(SLUG), "site.json");
  const saved = readFileSync(siteJson);
  rmSync(siteJson);
  mkdirSync(siteJson);
  await uploadAndRecord(SLUG, async () => {}, DIR, target);
  rmSync(siteJson, { recursive: true });
  writeFileSync(siteJson, saved);
  assert.equal(readSiteDeploy(SLUG)?.github?.directUploadFailedSha, SHA_NEW, "the stale record stays; the upload still counts as done");
});
