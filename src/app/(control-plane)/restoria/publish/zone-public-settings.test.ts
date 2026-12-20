import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { cloudflareClient } from "./http";
import { envelope, fakeFetch } from "./operations-fixture";
import { applyPublicSettings, readPublicSettings, WANTED_PUBLIC_SETTINGS } from "./zone-public-settings";

const KEY = "cf-zone-settings-key-for-tests-0001";
const ZONE = "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz";
const HTTPS = /^\/zones\/z+\/settings\/always_use_https$/;
const BOTS = /^\/zones\/z+\/bot_management$/;

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  return { cf: cloudflareClient({ token: KEY, fetch: fake.fetch }), calls: fake.calls };
}

const failure = (status: number, code: number) => new Response(JSON.stringify({ success: false, errors: [{ code, message: "refused" }] }), { status });
const writes = <T extends { method: string }>(calls: T[]): T[] => calls.filter((call) => call.method !== "GET");

async function thrown(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof SiteError);
    return err;
  }
  throw new Error("expected a SiteError");
}

const WRONG_BOTS = { fight_mode: true, is_robots_txt_managed: true, ai_bots_protection: "block" };

test("readPublicSettings answers the five fields; Crawler Hints is always unknown, a missing answer is unknown", async () => {
  const full = client([["GET", HTTPS, () => ({ id: "always_use_https", value: "off" })], ["GET", BOTS, () => WRONG_BOTS]]);
  assert.deepEqual(await readPublicSettings(full.cf, ZONE), {
    alwaysUseHttps: false,
    botFightMode: true,
    aiBotsProtection: "block",
    managedRobotsTxt: true,
    crawlerHints: "unknown",
  });
  const sparse = client([["GET", HTTPS, () => ({ value: "on" })], ["GET", BOTS, () => ({})]]);
  assert.deepEqual(await readPublicSettings(sparse.cf, ZONE), {
    alwaysUseHttps: true,
    botFightMode: "unknown",
    aiBotsProtection: "unknown",
    managedRobotsTxt: "unknown",
    crawlerHints: "unknown",
  });
  assert.deepEqual(writes([...full.calls, ...sparse.calls]), []);
});

test("apply writes only what differs and never the AI-bots protection", async () => {
  const { cf, calls } = client([
    ["GET", HTTPS, () => ({ value: "off" })],
    ["GET", BOTS, () => WRONG_BOTS],
    ["PATCH", HTTPS, () => ({ value: "on" })],
    ["PUT", BOTS, () => ({})],
  ]);
  const changes = await applyPublicSettings(cf, ZONE);
  assert.deepEqual(changes, [
    { setting: "alwaysUseHttps", from: false, to: true, applied: true },
    { setting: "botFightMode", from: true, to: false, applied: true },
    { setting: "managedRobotsTxt", from: true, to: false, applied: true },
  ]);
  assert.deepEqual(writes(calls).map((call) => [call.method, call.body]), [
    ["PATCH", { value: "on" }],
    ["PUT", { fight_mode: false, is_robots_txt_managed: false }],
  ]);
});

test("a partial difference sends only that field", async () => {
  const { cf, calls } = client([
    ["GET", HTTPS, () => ({ value: "on" })],
    ["GET", BOTS, () => ({ fight_mode: false, is_robots_txt_managed: true, ai_bots_protection: "disabled" })],
    ["PUT", BOTS, () => ({})],
  ]);
  const changes = await applyPublicSettings(cf, ZONE);
  assert.deepEqual(changes.map((change) => change.setting), ["managedRobotsTxt"]);
  assert.deepEqual(writes(calls).map((call) => call.body), [{ is_robots_txt_managed: false }]);
});

test("everything already as wanted: no write and no changes", async () => {
  const { cf, calls } = client([
    ["GET", HTTPS, () => ({ value: "on" })],
    ["GET", BOTS, () => ({ fight_mode: false, is_robots_txt_managed: false, ai_bots_protection: "block" })],
  ]);
  assert.deepEqual(await applyPublicSettings(cf, ZONE, WANTED_PUBLIC_SETTINGS), []);
  assert.deepEqual(writes(calls), []);
});

test("a refused bot write is reported on the change with a reason; Always Use HTTPS was still applied", async () => {
  const { cf } = client([
    ["GET", HTTPS, () => ({ value: "off" })],
    ["GET", BOTS, () => WRONG_BOTS],
    ["PATCH", HTTPS, () => ({ value: "on" })],
    ["PUT", BOTS, () => failure(400, 1010)],
  ]);
  const changes = await applyPublicSettings(cf, ZONE);
  assert.equal(changes[0].applied, true);
  assert.deepEqual(changes.slice(1).map((change) => change.applied), [false, false]);
  assert.match(changes[1].reason ?? "", /Security/);
});

test("a key refused by Cloudflare is provider_auth and never shows the key", async () => {
  const { cf } = client([["GET", HTTPS, () => failure(403, 10000)]]);
  const error = await thrown(() => applyPublicSettings(cf, ZONE));
  assert.equal(error.code, "provider_auth");
  assert.equal(error.details.permission, "Zone Settings: Edit");
  assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(KEY));
});
