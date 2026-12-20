import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { registerSecret } from "../publish/redact";
import { appendEngineHistory, BACKUP_RECORD_FIELDS, DEPLOY_MODES, ENGINE_HISTORY_LIMIT, GITHUB_NAME, isProvisioned, mergeDeploy, parseDeploy, stampDeployChange, type EngineHistoryEntry } from "./deploy-settings";
import { createSite, readSite, readSiteDeploy, restoreSite, saveSiteContent, SiteError, trashSite, updateSiteDeploy } from "./sites";

/**
 * The `site.json` `deploy` block (plan 35, DESIGN §2, WP1) in a temp sites root (`RESTORIA_SITES_DIR`); the
 * linked repository is a temp fixture, never a real repository.
 */

const ACCOUNT = "c37183c7ff194115979e93e5b6228d1b";
const SHA = "0123456789abcdef0123456789abcdef01234567";

function workspace(t: TestContext): { base: string; root: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-deploy-"));
  const root = join(base, "sites");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return { base, root };
}

function blank(slug: string): void {
  createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
}

function siteJson(root: string, slug: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(root, slug, "site.json"), "utf8")) as Record<string, unknown>;
}

function refusal(run: () => unknown): SiteError {
  try {
    run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

test("parseDeploy: a full block, a partial one (backup repository only) and the defaults", () => {
  const full = {
    mode: "operator",
    github: { repo: "RestoriaTest03Oct/dr-a", repoId: 42, engineSha: SHA, lastPublishedSha: SHA, lastPublishedContentBlob: SHA, publishedRevision: 3 },
    cloudflare: { accountId: ACCOUNT, workerName: "dr-a", subdomain: "dr-a", deployTokenId: "tok-1", buildTriggerId: "trig-1" },
    url: "https://dr-a.dr-a.workers.dev",
    domain: "dr-a.gr",
    offline: false,
    detachedDomains: [],
  };
  assert.deepEqual(parseDeploy(full), { ...full, test: false, changedAt: null });
  assert.deepEqual(parseDeploy({ mode: "operator", github: { repo: "RestoriaTest03Oct/dr-b", backupBranch: "restoria-draft" } }), {
    mode: "operator",
    github: { repo: "RestoriaTest03Oct/dr-b", backupBranch: "restoria-draft" },
    cloudflare: null,
    url: null,
    domain: null,
    offline: false,
    detachedDomains: [],
    test: false,
    changedAt: null,
  });
});

test("deploy.test (a test publish) round-trips: absent is false, true is kept, anything else is refused", () => {
  const block = { mode: "operator", cloudflare: { accountId: ACCOUNT } };
  assert.equal(parseDeploy(block)?.test, false);
  assert.equal(parseDeploy({ ...block, test: true })?.test, true);
  assert.equal(parseDeploy({ ...block, test: false })?.test, false);
  assert.equal(parseDeploy({ ...block, test: "yes" }), null);
  assert.equal(parseDeploy(mergeDeploy(block, { test: true }))?.test, true);
  assert.equal(parseDeploy(mergeDeploy({ ...block, test: true }, { test: false }))?.test, false);
  assert.equal(parseDeploy(mergeDeploy({ ...block, test: true }, {}))?.test, true, "a patch without it leaves it alone");
});

test("AUD-07-a-002: github.directUploadFailedSha takes a full sha or null; anything else makes the block invalid", () => {
  const block = { mode: "operator", cloudflare: { accountId: ACCOUNT } };
  const withSha = (value: unknown) => parseDeploy({ ...block, github: { repo: "o/r", directUploadFailedSha: value } });
  assert.equal(withSha(SHA)?.github?.directUploadFailedSha, SHA);
  assert.equal(withSha(null)?.github?.directUploadFailedSha, null);
  assert.equal(withSha("abc"), null);
});

test("deploy.directDeploy (RS-SCALE-10): absent stays absent, true is kept, any other value is dropped, false removes the key", () => {
  const block = { mode: "operator", cloudflare: { accountId: ACCOUNT } };
  assert.equal("directDeploy" in (parseDeploy(block) ?? {}), false);
  assert.equal(parseDeploy({ ...block, directDeploy: true })?.directDeploy, true);
  for (const other of [false, "yes", 1, null]) assert.equal("directDeploy" in (parseDeploy({ ...block, directDeploy: other }) ?? {}), false);
  assert.equal(parseDeploy(mergeDeploy(block, { directDeploy: true }))?.directDeploy, true);
  const switchedOff = mergeDeploy({ ...block, directDeploy: true }, { directDeploy: false });
  assert.equal("directDeploy" in switchedOff, false);
  assert.equal(mergeDeploy({ ...block, directDeploy: true }, {}).directDeploy, true, "a patch without it leaves it alone");
  const stored = { mode: "operator", cloudflare: { accountId: ACCOUNT }, url: "https://a.workers.dev", test: false };
  assert.equal(JSON.stringify(mergeDeploy(stored, {})), JSON.stringify(stored), "a stored record without the key is written back unchanged");
});

test("isProvisioned (RS-SCALE-10): a direct-deploy block needs no build trigger; every other block still does", () => {
  const github = { repo: "o/r", lastPublishedSha: SHA };
  const base = { mode: "operator", github, cloudflare: { accountId: ACCOUNT, workerName: "demo" }, url: "https://demo.workers.dev" };
  assert.equal(isProvisioned(parseDeploy(base)), false);
  assert.equal(isProvisioned(parseDeploy({ ...base, directDeploy: true })), true);
  assert.equal(isProvisioned(parseDeploy({ ...base, cloudflare: { accountId: ACCOUNT, workerName: "demo", buildTriggerId: "t-1" } })), true);
  assert.equal(isProvisioned(parseDeploy({ ...base, directDeploy: true, github: { repo: "o/r" } })), false, "no commit on main yet");
  assert.equal(isProvisioned(parseDeploy({ ...base, directDeploy: true, url: null })), false);
  assert.equal(isProvisioned(parseDeploy({ ...base, directDeploy: true, cloudflare: { accountId: ACCOUNT } })), false);
});

test("parseDeploy refuses malformed ids, a non-https address and anything holding a secret", () => {
  const ok = { mode: "operator", cloudflare: { accountId: ACCOUNT } };
  assert.ok(parseDeploy(ok));
  assert.equal(parseDeploy(null), null);
  assert.equal(parseDeploy({ mode: "public" }), null);
  assert.equal(parseDeploy({ ...ok, cloudflare: { accountId: "not-hex" } }), null);
  assert.equal(parseDeploy({ ...ok, github: { repo: "no-slash" } }), null);
  // The owner follows GitHub's name rule, the same one the publishing settings use (GITHUB_NAME).
  for (const owner of ["-org", "org-", "o--rg", "a".repeat(40)]) {
    assert.equal(parseDeploy({ ...ok, github: { repo: `${owner}/r` } }), null, owner);
    assert.equal(GITHUB_NAME.test(owner), false, owner);
  }
  assert.ok(parseDeploy({ ...ok, github: { repo: "RestoriaTest03Oct/dr-a" } }));
  for (const repo of ["o/.", "o/.."]) assert.equal(parseDeploy({ ...ok, github: { repo } }), null, repo);
  // An id is never "." or ".." (it goes into API paths), and a branch never starts with "-" (git reads an option).
  for (const workerName of ["..", ".", "-x"]) {
    assert.equal(parseDeploy({ ...ok, cloudflare: { accountId: ACCOUNT, workerName } }), null, workerName);
  }
  for (const backupBranch of ["-f", "--force", "a..b", "a//b", "a/.b", ".hidden", "a/", "a.", "a.lock"]) {
    assert.equal(parseDeploy({ ...ok, github: { repo: "o/r", backupBranch } }), null, backupBranch);
  }
  assert.equal(parseDeploy({ ...ok, github: { repo: "o/r", backupBranch: "restoria/draft-1.2" } })?.github?.backupBranch, "restoria/draft-1.2");
  assert.equal(parseDeploy({ ...ok, github: { repo: "o/r", lastPublishedSha: "abc" } }), null);
  assert.equal(parseDeploy({ ...ok, url: "http://dr-a.workers.dev" }), null);
  assert.equal(parseDeploy({ ...ok, detachedDomains: ["not a host"] }), null);
  for (const domain of ["dr-a.gr:8080", "dr-a.gr/path", "user@dr-a.gr", "dr-a", "dr-a.gr.", "dr a.gr"]) {
    assert.equal(parseDeploy({ ...ok, domain }), null, domain);
  }
  assert.equal(parseDeploy({ ...ok, cloudflare: { accountId: ACCOUNT, apiToken: "x" } }), null, "a key named like a secret");
  const registered = "cf-deploy-secret-value-abcdef123456";
  registerSecret(registered);
  assert.equal(parseDeploy({ ...ok, cloudflare: { accountId: ACCOUNT, workerName: registered } }), null, "a registered secret");
});

test("parseDeploy accepts a domain typed with capitals or in Greek (IDN) and gives its ASCII form", () => {
  const block = parseDeploy({ mode: "operator", domain: "Dr-A.GR", detachedDomains: ["γιατρός.ελ", "www.Dr-A.gr"] });
  assert.ok(block);
  assert.equal(block.domain, "dr-a.gr");
  assert.equal(block.detachedDomains[0], new URL("https://γιατρός.ελ").hostname);
  assert.match(block.detachedDomains[0], /^xn--[a-z0-9-]+\.xn--qxam$/);
  assert.equal(block.detachedDomains[1], "www.dr-a.gr");
});

test("mergeDeploy: top-level keys replace, github/cloudflare merge, null clears, undefined leaves alone, unknown keys stay", () => {
  const current = { mode: "operator", github: { repo: "o/r", futureField: 1 }, futureTop: { a: 1 }, url: "https://a.workers.dev" };
  const merged = mergeDeploy(current, { github: { lastPublishedSha: SHA, engineSha: undefined }, url: null, offline: true });
  assert.deepEqual(merged, { mode: "operator", github: { repo: "o/r", futureField: 1, lastPublishedSha: SHA }, futureTop: { a: 1 }, url: null, offline: true });
  assert.deepEqual(mergeDeploy(merged, { github: null }).github, null);
  assert.deepEqual(mergeDeploy(undefined, { cloudflare: { accountId: ACCOUNT } }), { mode: "operator", cloudflare: { accountId: ACCOUNT } });
});

test("updateSiteDeploy writes the block into site.json, keeps every other key, and leaves revision and updatedAt alone", (t) => {
  const { root } = workspace(t);
  blank("dr-a");
  const before = siteJson(root, "dr-a");
  writeFileSync(join(root, "dr-a", "site.json"), `${JSON.stringify({ ...before, futureKey: "kept" }, null, 2)}\n`);
  assert.equal(readSiteDeploy("dr-a"), null);

  updateSiteDeploy("dr-a", { github: { repo: "RestoriaTest03Oct/dr-a" } });
  const deploy = updateSiteDeploy("dr-a", { cloudflare: { accountId: ACCOUNT, workerName: "dr-a" }, github: { publishedRevision: 0 } });
  assert.deepEqual(deploy.github, { repo: "RestoriaTest03Oct/dr-a", publishedRevision: 0 });
  assert.deepEqual(readSiteDeploy("dr-a"), deploy);
  const after = siteJson(root, "dr-a");
  assert.equal(after.futureKey, "kept");
  assert.equal(after.revision, before.revision);
  assert.equal(after.updatedAt, before.updatedAt);
  assert.equal(after.siteId, before.siteId);

  // An editor save keeps the block (writeMeta keeps the keys SiteMeta does not know).
  const { meta, content } = readSite("dr-a");
  saveSiteContent("dr-a", content, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
  assert.deepEqual(readSiteDeploy("dr-a"), deploy);
});

test("stampDeployChange times a real change, never the backup's own record of itself", () => {
  const now = new Date("2026-10-03T12:00:00.000Z");
  const current = { mode: "operator", github: { repo: "RestoriaTest03Oct/dr-a", lastBackupSha: SHA }, changedAt: "2026-10-01T00:00:00.000Z" };
  const backupOnly = mergeDeploy(current, { github: { lastBackupSha: "1".repeat(40), lastBackupAt: now.toISOString() } });
  assert.equal(stampDeployChange(current, backupOnly, now).changedAt, "2026-10-01T00:00:00.000Z");
  const sameRepo = mergeDeploy(current, { github: { repo: "RestoriaTest03Oct/dr-a" } });
  assert.equal(stampDeployChange(current, sameRepo, now).changedAt, "2026-10-01T00:00:00.000Z", "writing a value it already has is no change");
  const offline = mergeDeploy(current, { offline: true, detachedDomains: ["dr-a.gr"] });
  assert.equal(stampDeployChange(current, offline, now).changedAt, now.toISOString());
  // `backupBranch` is backed up (`siteJsonForBackup` keeps it), so setting it is a change worth a backup.
  const branch = mergeDeploy(current, { github: { backupBranch: "restoria-draft" } });
  assert.equal(stampDeployChange(current, branch, now).changedAt, now.toISOString());
  assert.deepEqual(BACKUP_RECORD_FIELDS, ["lastBackupSha", "lastBackupAt"]);
});

test("updateSiteDeploy refuses an invalid result or a secret and writes nothing; a linked site is read_only", (t) => {
  const { base, root } = workspace(t);
  blank("dr-b");
  const before = readFileSync(join(root, "dr-b", "site.json"), "utf8");
  assert.equal(refusal(() => updateSiteDeploy("dr-b", { cloudflare: { accountId: "bad" } })).code, "invalid_request");
  const planted = "cf-planted-site-json-token-5566778899";
  registerSecret(planted);
  assert.equal(refusal(() => updateSiteDeploy("dr-b", { github: { repo: "o/r", backupBranch: planted } })).code, "invalid_request");
  assert.equal(readFileSync(join(root, "dr-b", "site.json"), "utf8"), before);

  const repo = join(base, "linked-repo");
  mkdirSync(join(repo, "content"), { recursive: true });
  writeFileSync(join(repo, "content", "content.json"), readFileSync(join(root, "dr-b", "content", "content.json")));
  createSite({ slug: "linked", displayName: "Linked", source: { kind: "link", path: repo } });
  const err = refusal(() => updateSiteDeploy("linked", { github: { repo: "o/linked" } }));
  assert.equal(err.code, "read_only");
});

test("a malformed stored block reads as invalid_content naming site.json", (t) => {
  const { root } = workspace(t);
  blank("dr-c");
  writeFileSync(join(root, "dr-c", "site.json"), `${JSON.stringify({ ...siteJson(root, "dr-c"), deploy: { mode: "operator", cloudflare: { accountId: "x" } } }, null, 2)}\n`);
  const err = refusal(() => readSiteDeploy("dr-c"));
  assert.equal(err.code, "invalid_content");
  assert.match(err.message, /^Τα στοιχεία δημοσίευσης στο αρχείο site\.json του ιστότοπου είναι κατεστραμμένα\./);
});

test("a site restored from the trash under another slug loses its deploy block; under its own slug it keeps it", (t) => {
  const { root } = workspace(t);
  blank("dr-d");
  updateSiteDeploy("dr-d", { github: { repo: "RestoriaTest03Oct/dr-d" }, cloudflare: { accountId: ACCOUNT } });
  restoreSite(trashSite("dr-d").entry);
  assert.equal(readSiteDeploy("dr-d")?.github?.repo, "RestoriaTest03Oct/dr-d", "same slug: still that repository's site");

  restoreSite(trashSite("dr-d").entry, { slug: "dr-e" });
  assert.equal(readSiteDeploy("dr-e"), null);
  assert.equal("deploy" in siteJson(root, "dr-e"), false);
});

// Plan 62: the owner-editing fields of a block written before /admin was removed.
test("an older block still loads: owner-editing reads as operator; access, kvNamespaceId and lastEditorPublishSha are ignored", () => {
  const older = {
    mode: "owner-editing",
    github: { repo: "RestoriaTest03Oct/dr-a", lastPublishedSha: SHA, lastEditorPublishSha: SHA },
    cloudflare: { accountId: ACCOUNT, workerName: "dr-a", kvNamespaceId: "0f2ac74b498b48028cb68387c421e279" },
    url: "https://dr-a.dr-a.workers.dev",
    access: { teamDomain: "dr-a.cloudflareaccess.com", aud: "a".repeat(64), appId: "app-1", brokerKeyId: "k1", staffHashes: ["h1"], staffKeyId: "s1", revokeSessions: false },
  };
  const block = parseDeploy(older);
  assert.ok(block, "the older block is read");
  assert.equal(block.mode, "operator");
  assert.equal("access" in block, false, "the retired Access block is not part of a read block");
  assert.deepEqual(block.github, { repo: "RestoriaTest03Oct/dr-a", lastPublishedSha: SHA });
  assert.deepEqual(block.cloudflare, { accountId: ACCOUNT, workerName: "dr-a" });
  // Even a malformed retired field never makes the block unreadable.
  assert.ok(parseDeploy({ ...older, access: "broken", cloudflare: { accountId: ACCOUNT, kvNamespaceId: 7 } }));
  assert.equal(parseDeploy({ mode: "attached", access: null })?.mode, "attached", "the other modes are unchanged");
  assert.deepEqual([...DEPLOY_MODES], ["operator", "attached"], "nothing writes the retired mode any more");
  for (const mode of ["nope", "toString", "constructor", 3, null]) assert.equal(parseDeploy({ mode }), null, String(mode));
});

test("UXF-34 re-review L-A: the stored form destination uses the one address rule of @/lib/form-recipient", () => {
  const source = readFileSync(join(process.cwd(), "src/app/(control-plane)/restoria/lib/deploy-settings.ts"), "utf8");
  assert.ok(source.includes('import { PLAIN_ADDRESS_PATTERN } from "@/lib/form-recipient";'), "imports the shared pattern");
  assert.ok(source.includes("const FORM_DESTINATION = PLAIN_ADDRESS_PATTERN;"), "no second copy of the rule");
  const github = (formDestination: string) => ({ mode: "operator", github: { repo: "RestoriaTest03Oct/dr-b", formDestination } });
  assert.notEqual(parseDeploy(github("forms@example.gr")), null);
  for (const bad of ["abc", "a b@example.gr", "a@b@example.gr"]) assert.equal(parseDeploy(github(bad)), null, bad);
});

test("RS-UPG-SAFE-k-a: the engine history and the live compare round-trip; a malformed one, an 11th entry or a short sha is refused", () => {
  const entry = { engineSha: SHA, siteCommit: SHA, at: "2026-11-28T10:00:00.000Z", verifiedLive: null };
  const liveCompare = { sha: SHA, at: "2026-11-28T10:05:00.000Z", identical: false, differing: 3 };
  const block = (github: Record<string, unknown>) => ({ mode: "operator", github: { repo: "RestoriaTest03Oct/dr-a", ...github } });
  const history = [entry, { ...entry, verifiedLive: true }, { ...entry, verifiedLive: false }, { ...entry, rolledBack: true }];
  const parsed = parseDeploy(block({ engineHistory: history, liveCompare }));
  assert.deepEqual([parsed?.github?.engineHistory, parsed?.github?.liveCompare], [history, liveCompare]);
  assert.ok(parseDeploy(block({ engineHistory: null, liveCompare: null })));
  assert.ok(parseDeploy(block({ engineHistory: Array(10).fill(entry) })));
  const bad: Record<string, unknown>[] = [
    { engineHistory: Array(11).fill(entry) },
    { engineHistory: entry },
    { engineHistory: [{ ...entry, engineSha: SHA.slice(0, 7) }] },
    { engineHistory: [{ ...entry, siteCommit: undefined }] },
    { engineHistory: [{ ...entry, at: "yesterday" }] },
    { engineHistory: [{ ...entry, at: null }] },
    { engineHistory: [{ ...entry, verifiedLive: "yes" }] },
    { engineHistory: [{ ...entry, rolledBack: "yes" }] },
    { liveCompare: { ...liveCompare, sha: "abc" } },
    { liveCompare: { ...liveCompare, identical: 1 } },
    { liveCompare: { ...liveCompare, differing: -1 } },
    { liveCompare: { ...liveCompare, differing: null } },
  ];
  for (const github of bad) assert.equal(parseDeploy(block(github)), null, JSON.stringify(github));
});

test("RS-UPG-SAFE-k-a: the history keeps its newest 10, newest last", () => {
  let history: EngineHistoryEntry[] = [];
  for (let index = 0; index < 12; index++) history = appendEngineHistory(history, { engineSha: String(index), siteCommit: SHA, at: "", verifiedLive: null });
  assert.equal(history.length, ENGINE_HISTORY_LIMIT);
  assert.deepEqual([history[0].engineSha, history.at(-1)?.engineSha], ["2", "11"]);
});
