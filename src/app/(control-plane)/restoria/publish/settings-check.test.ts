import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { SiteError } from "../lib/site-error";
import type { HttpFetch } from "./http";
import { readSecrets, secretsStatus, writeSecrets } from "./secrets";
import { listCloudflareAccounts, parseSettingsInput, saveAndCheckSettings, SETTINGS_KEY_SENTENCES, settingsPermissionSentence } from "./settings-check";

/**
 * «Ρυθμίσεις δημοσίευσης…» → «Αποθήκευση» (plan 35 WP7) against a fake `fetch` — no real network call
 * — and a temp secrets file (`RESTORIA_SECRETS_FILE`). The key is checked with GET calls only, stored only when
 * Cloudflare accepted it, and never appears in an answer.
 */

const TOKEN = "cf-settings-token-0123456789abcdefXYZ";
const OTHER_TOKEN = "cf-settings-other-9876543210fedcbaQRS";
const NOW = new Date("2026-10-03T12:00:00.000Z");

function secretsFile(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-settings-"));
  const file = join(dir, "secrets.json");
  const previous = process.env.RESTORIA_SECRETS_FILE;
  process.env.RESTORIA_SECRETS_FILE = file;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return file;
}

function envelope(result: unknown, status = 200, extra: Record<string, unknown> = {}): Response {
  const body = { success: status < 400, errors: status < 400 ? [] : [{ code: 1000, message: "Invalid API Token" }], messages: [], result, ...extra };
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

interface Call {
  url: string;
  method: string;
  authorization: string | null;
}

/** A fake Cloudflare: `/user/tokens/verify` accepts `accepted`, `/accounts` lists `accounts`. */
function fakeCloudflare(accepted: string, accounts: { id: string; name: string }[]): { fetch: HttpFetch; calls: Call[] } {
  const calls: Call[] = [];
  const fetch: HttpFetch = async (url, init) => {
    const authorization = new Headers(init.headers).get("authorization");
    calls.push({ url, method: init.method ?? "GET", authorization });
    if (authorization !== `Bearer ${accepted}`) return envelope(null, 401);
    if (url.includes("/user/tokens/verify")) return envelope({ id: "tok-1", status: "active" });
    if (url.includes("/accounts")) return envelope(accounts, 200, { result_info: { page: 1, per_page: 50, count: accounts.length, total_count: accounts.length, total_pages: 1 } });
    return envelope(null, 404);
  };
  return { fetch, calls };
}

const INPUT = { cloudflareApiToken: ` ${TOKEN}\n`, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" };
const ACCOUNTS = [
  { id: "c37183c7ff194115979e93e5b6228d1b", name: "Δοκιμαστικός" },
  { id: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", name: "Ανδρέου" },
];

test("saving checks the key with GET calls only, stores it with the time and the account count, and answers no key", async (t) => {
  const file = secretsFile(t);
  const cloudflare = fakeCloudflare(TOKEN, ACCOUNTS);
  const status = await saveAndCheckSettings(parseSettingsInput(INPUT), { fetch: cloudflare.fetch, now: () => NOW });

  assert.deepEqual(status, { configured: true, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s", checkedAt: NOW.toISOString(), accountCount: 2 });
  assert.ok(cloudflare.calls.length >= 2 && cloudflare.calls.every((call) => call.method === "GET"), "read-only");
  assert.ok(cloudflare.calls[0].url.endsWith("/user/tokens/verify"));
  assert.equal((await readSecrets())?.cloudflareApiToken, TOKEN, "the pasted whitespace is dropped");
  assert.ok(!JSON.stringify(status).includes(TOKEN), "the answer never carries the key");
  assert.ok(readFileSync(file, "utf8").includes(TOKEN));
});

test("an empty key keeps the stored one while the GitHub names change; a typed one replaces it", async (t) => {
  secretsFile(t);
  await writeSecrets({ cloudflareApiToken: TOKEN, githubOrg: "OldOrg", expectedGithubLogin: "s070s" });

  await saveAndCheckSettings(parseSettingsInput({ cloudflareApiToken: "", githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" }), {
    fetch: fakeCloudflare(TOKEN, ACCOUNTS).fetch,
    now: () => NOW,
  });
  assert.equal((await readSecrets())?.cloudflareApiToken, TOKEN);
  assert.equal((await readSecrets())?.githubOrg, "RestoriaTest03Oct");

  await saveAndCheckSettings(parseSettingsInput({ ...INPUT, cloudflareApiToken: OTHER_TOKEN }), {
    fetch: fakeCloudflare(OTHER_TOKEN, ACCOUNTS.slice(0, 1)).fetch,
    now: () => NOW,
  });
  assert.equal((await readSecrets())?.cloudflareApiToken, OTHER_TOKEN);
  assert.equal((await secretsStatus()).accountCount, 1);
});

test("an older form's App and broker fields (retired by plan 62) are ignored and never stored", async (t) => {
  secretsFile(t);
  const deps = { fetch: fakeCloudflare(TOKEN, ACCOUNTS).fetch, now: () => NOW };
  const retired = { githubAppKeyFile: "C:\\keys\\app.pem", githubAppSlug: "Bad Slug", githubAppId: 7, brokerUrl: "http://x", brokerMaster: "short" };
  const saved = await saveAndCheckSettings(parseSettingsInput({ ...INPUT, ...retired }), deps);
  assert.equal(saved.configured, true);
  const stored = await readSecrets() ?? {};
  for (const field of Object.keys(retired)) assert.equal(field in stored, false, `${field} is not stored`);
});

test("a refused key stores nothing, and its error never quotes it; no key at all is refused before any call", async (t) => {
  const file = secretsFile(t);
  const cloudflare = fakeCloudflare(OTHER_TOKEN, ACCOUNTS);
  const err = await saveAndCheckSettings(parseSettingsInput(INPUT), { fetch: cloudflare.fetch }).then(
    () => assert.fail("a refused key must not be saved"),
    (error: unknown) => error,
  );
  assert.ok(err instanceof SiteError);
  assert.equal(err.code, "provider_auth");
  // Said for the dialog it is shown in: the new key was dropped, and no «open the settings».
  assert.equal(err.message, SETTINGS_KEY_SENTENCES.newKeyRefused);
  assert.ok(!err.message.includes("«Ρυθμίσεις δημοσίευσης…»"));
  assert.ok(!JSON.stringify({ message: err.message, details: err.details }).includes(TOKEN));
  assert.equal(existsSync(file), false, "nothing written");

  const calls: string[] = [];
  const missing = await saveAndCheckSettings(parseSettingsInput({ githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" }), {
    fetch: async (url) => {
      calls.push(url);
      return envelope(null);
    },
  }).catch((error: unknown) => error);
  assert.ok(missing instanceof SiteError && missing.code === "invalid_request" && missing.details.field === "cloudflareApiToken");
  assert.deepEqual(calls, []);
});

test("a malformed body is refused naming the field; a wrong GitHub name is refused by the store after the check", async (t) => {
  secretsFile(t);
  assert.throws(() => parseSettingsInput("text"), (err: unknown) => err instanceof SiteError && err.code === "invalid_request");
  assert.throws(
    () => parseSettingsInput({ ...INPUT, githubOrg: 42 }),
    (err: unknown) => err instanceof SiteError && err.details.field === "githubOrg",
  );
  const err = await saveAndCheckSettings(parseSettingsInput({ ...INPUT, githubOrg: "bad org!" }), { fetch: fakeCloudflare(TOKEN, ACCOUNTS).fetch }).catch(
    (error: unknown) => error,
  );
  assert.ok(err instanceof SiteError && err.code === "invalid_request" && err.details.field === "githubOrg");
  assert.equal(await readSecrets(), null);
});

test("«Λογαριασμός Cloudflare» lists the accounts the stored key reaches, by name; without settings it is not_configured", async (t) => {
  secretsFile(t);
  await assert.rejects(listCloudflareAccounts({ fetch: fakeCloudflare(TOKEN, ACCOUNTS).fetch }), (err: unknown) => err instanceof SiteError && err.code === "not_configured");
  await writeSecrets({ cloudflareApiToken: TOKEN, githubOrg: "RestoriaTest03Oct", expectedGithubLogin: "s070s" });
  const cloudflare = fakeCloudflare(TOKEN, [...ACCOUNTS, { id: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", name: "" }]);
  const accounts = await listCloudflareAccounts({ fetch: cloudflare.fetch });
  assert.deepEqual(
    accounts.map((account) => account.name),
    ["Ανδρέου", "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb", "Δοκιμαστικός"].sort((left, right) => left.localeCompare(right, "el")),
  );
  assert.ok(cloudflare.calls.every((call) => call.method === "GET"));
});

test("saving also learns whether the key covers «All accounts» and its user's e-mail, both GET; unreadable = left out", async (t) => {
  secretsFile(t);
  const policies = (resource: string) => [{ effect: "allow", resources: { [resource]: "*" }, permission_groups: [] }];
  const answers = (resource: string) => {
    const base = fakeCloudflare(TOKEN, ACCOUNTS);
    const fetch: HttpFetch = async (url, init) => {
      if (url.endsWith("/user/tokens/tok-1")) return envelope({ id: "tok-1", policies: policies(resource) });
      if (url.endsWith("/user")) return envelope({ id: "user-1", email: "owner@example.com" });
      return base.fetch(url, init);
    };
    return { fetch, calls: base.calls };
  };

  const limited = answers("com.cloudflare.api.account.c37183c7ff194115979e93e5b6228d1b");
  const status = await saveAndCheckSettings(parseSettingsInput(INPUT), { fetch: limited.fetch, now: () => NOW });
  assert.equal(status.allAccounts, false);
  assert.equal(status.cloudflareEmail, "owner@example.com");

  const all = await saveAndCheckSettings(parseSettingsInput(INPUT), { fetch: answers("com.cloudflare.api.account.*").fetch, now: () => NOW });
  assert.equal(all.allAccounts, true);

  // A key that may not read itself or its user: saved as before, without the two facts.
  const plain = await saveAndCheckSettings(parseSettingsInput(INPUT), { fetch: fakeCloudflare(TOKEN, ACCOUNTS).fetch, now: () => NOW });
  assert.equal("allAccounts" in plain, false);
  assert.equal("cloudflareEmail" in plain, false);
});

test("plan 62 (item 12): saving reads the key's permission groups (by name, or by id from the group list) for the tick-list", async (t) => {
  secretsFile(t);
  const policies = [
    { effect: "allow", resources: { "com.cloudflare.api.account.*": "*" }, permission_groups: [{ id: "g1", name: "Workers Scripts Write" }, { id: "g2" }] },
    { effect: "allow", resources: { "com.cloudflare.api.user.u1": "*" }, permission_groups: [{ id: "g3", name: "API Tokens Write" }] },
    { effect: "deny", resources: { "com.cloudflare.api.account.*": "*" }, permission_groups: [{ id: "g4", name: "DNS Write" }] },
  ];
  const base = fakeCloudflare(TOKEN, ACCOUNTS);
  const fetch: HttpFetch = async (url, init) => {
    if (url.endsWith("/user/tokens/tok-1")) return envelope({ id: "tok-1", policies });
    if (url.includes("/user/tokens/permission_groups")) {
      const groups = [{ id: "g2", name: "Zone Settings Write" }, { id: "g9", name: "Other Write" }];
      return envelope(groups, 200, { result_info: { page: 1, per_page: 50, count: 2, total_count: 2, total_pages: 1 } });
    }
    return base.fetch(url, init);
  };
  const status = await saveAndCheckSettings(parseSettingsInput(INPUT), { fetch, now: () => NOW });
  assert.deepEqual(status.keyPermissionGroups, ["API Tokens Write", "Workers Scripts Write", "Zone Settings Write"], "allowing policies only, ids named");
  assert.deepEqual((await readSecrets())?.keyPermissionGroups, status.keyPermissionGroups);
  assert.ok(base.calls.every((call) => call.method === "GET"));
});

test("plan 62 (item 12): a verified key that may not list its accounts is told the permission, not «δεν δέχτηκε»", async (t) => {
  secretsFile(t);
  const fetch: HttpFetch = async (url) => {
    if (url.includes("/user/tokens/verify")) return envelope({ id: "tok-1", status: "active" });
    return new Response(JSON.stringify({ success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null }), { status: 403 });
  };
  await assert.rejects(saveAndCheckSettings(parseSettingsInput(INPUT), { fetch, now: () => NOW }), (err: unknown) => {
    assert.ok(err instanceof SiteError);
    assert.equal(err.code, "provider_auth");
    assert.equal(err.message, settingsPermissionSentence("Account Settings: Read", true));
    assert.ok(!err.message.includes("δεν δέχτηκε"));
    return true;
  });
  assert.equal(await readSecrets(), null, "nothing stored");
});
