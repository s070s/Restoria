import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { enableRouting, ensureDestination, ensureRule, mailboxMx, routingState } from "./email-routing";
import { cloudflareClient } from "./http";
import { envelope, fakeFetch } from "./operations-fixture";

const KEY = "cf-email-routing-key-for-tests-0001";
const ZONE = "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz";
const ACCOUNT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const ZONE_ROUTE = ["GET", /^\/zones\/z+$/, () => ({ id: ZONE, name: "dr-example.gr" })] as const;

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  return { cf: cloudflareClient({ token: KEY, fetch: fake.fetch }), calls: fake.calls };
}

const page = (items: unknown[]) =>
  new Response(JSON.stringify(envelope(items, { page: 1, per_page: 50, total_pages: 1, count: items.length, total_count: items.length })), { status: 200 });
const failure = (status: number, code: number, message = "refused") => new Response(JSON.stringify({ success: false, errors: [{ code, message }] }), { status });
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

test("mailboxMx keeps only MX records that are not Cloudflare Email Routing's own", async () => {
  const { cf, calls } = client([
    [
      "GET",
      /^\/zones\/z+\/dns_records$/,
      () => [
        { id: "1", name: "dr-example.gr", content: "route1.mx.cloudflare.net", priority: 69 },
        { id: "2", name: "dr-example.gr", content: "mx.mailhost.gr", priority: 10 },
        { id: "3", name: "dr-example.gr", content: "ROUTE2.MX.CLOUDFLARE.NET." },
      ],
    ],
  ]);
  assert.deepEqual(await mailboxMx(cf, ZONE), [{ id: "2", name: "dr-example.gr", content: "mx.mailhost.gr", priority: 10 }]);
  assert.match(calls[0].url, /dns_records\?type=MX/);
  assert.deepEqual(writes(calls), []);
});

test("routingState reads enabled and status", async () => {
  const { cf } = client([["GET", /\/email\/routing$/, () => ({ enabled: true, status: "ready" })]]);
  assert.deepEqual(await routingState(cf, ZONE), { enabled: true, status: "ready" });
});

test("enableRouting posts the zone name once; already enabled is no write", async () => {
  const off = client([ZONE_ROUTE, ["GET", /\/email\/routing$/, () => ({ enabled: false })], ["POST", /\/email\/routing\/dns$/, () => ({ enabled: true })]]);
  assert.deepEqual(await enableRouting(off.cf, ZONE), { changed: true });
  assert.deepEqual(writes(off.calls).map((call) => [call.path, call.body]), [[`/zones/${ZONE}/email/routing/dns`, { name: "dr-example.gr" }]]);

  const on = client([["GET", /\/email\/routing$/, () => ({ enabled: true })]]);
  assert.deepEqual(await enableRouting(on.cf, ZONE), { changed: false });
  assert.deepEqual(writes(on.calls), []);
});

test("error 2008 becomes a sentence that a mailbox already exists; other failures pass through", async () => {
  const conflict = client([ZONE_ROUTE, ["GET", /\/email\/routing$/, () => ({ enabled: false })], ["POST", /\/dns$/, () => failure(400, 2008, "Non-Cloudflare MX records exist")]]);
  const error = await thrown(() => enableRouting(conflict.cf, ZONE));
  assert.equal(error.code, "invalid_request");
  assert.equal(error.details.reason, "mailbox_exists");
  assert.match(error.message, /γραμματοκιβώτιο/);
  assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(KEY));

  const other = client([ZONE_ROUTE, ["GET", /\/email\/routing$/, () => ({ enabled: false })], ["POST", /\/dns$/, () => failure(500, 1000)]]);
  assert.equal((await thrown(() => enableRouting(other.cf, ZONE))).code, "provider_error");
});

test("a key refused by Cloudflare is provider_auth and never shows the key", async () => {
  const { cf } = client([["GET", /\/email\/routing$/, () => failure(403, 10000)]]);
  const error = await thrown(() => routingState(cf, ZONE));
  assert.equal(error.code, "provider_auth");
  assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(KEY));
});

test("ensureDestination finds an address (verified or not) without a write, else creates it", async () => {
  const path = /\/accounts\/a+\/email\/routing\/addresses$/;
  const found = client([["GET", path, () => [{ id: "d1", email: "Doctor@Example.net", verified: "2026-12-01T10:00:00Z" }]]]);
  assert.deepEqual(await ensureDestination(found.cf, ACCOUNT, "doctor@example.net"), { id: "d1", verified: true, created: false });
  assert.deepEqual(writes(found.calls), []);

  // CF-E1c: null, absent and empty all mean not verified.
  for (const verified of [null, undefined, ""]) {
    const unverified = client([["GET", path, () => [{ id: "d2", email: "doctor@example.net", verified }]]]);
    assert.equal((await ensureDestination(unverified.cf, ACCOUNT, "doctor@example.net")).verified, false);
  }

  const missing = client([["GET", path, () => []], ["POST", path, () => ({ id: "d3", email: "doctor@example.net", verified: null })]]);
  assert.deepEqual(await ensureDestination(missing.cf, ACCOUNT, " Doctor@Example.net "), { id: "d3", verified: false, created: true });
  assert.deepEqual(writes(missing.calls).map((call) => call.body), [{ email: "doctor@example.net" }]);
});

test("ensureRule creates info@zone → destination; the same rule again is no write", async () => {
  const rules = /\/zones\/z+\/email\/routing\/rules$/;
  const none = client([ZONE_ROUTE, ["GET", rules, () => []], ["POST", rules, () => ({ id: "r1" })]]);
  assert.deepEqual(await ensureRule(none.cf, ZONE, "info", "Doctor@example.net"), { id: "r1", address: "info@dr-example.gr", created: true });
  assert.deepEqual(writes(none.calls).map((call) => call.body), [
    {
      name: "restoria info@dr-example.gr",
      enabled: true,
      priority: 0,
      matchers: [{ type: "literal", field: "to", value: "info@dr-example.gr" }],
      actions: [{ type: "forward", value: ["doctor@example.net"] }],
    },
  ]);

  const rule = { id: "r2", matchers: [{ type: "literal", field: "to", value: "INFO@dr-example.gr" }], actions: [{ type: "forward", value: ["doctor@example.net"] }] };
  const done = client([ZONE_ROUTE, ["GET", rules, () => [{ id: "other", matchers: [{ type: "all" }], actions: [] }, rule]]]);
  assert.deepEqual(await ensureRule(done.cf, ZONE, "info", "doctor@example.net"), { id: "r2", address: "info@dr-example.gr", created: false });
  assert.deepEqual(writes(done.calls), []);
});

test("a rule that forwards elsewhere is refused, never overwritten; a bad local part is refused before any call", async () => {
  const rules = /\/rules$/;
  const rule = { id: "r3", matchers: [{ type: "literal", field: "to", value: "info@dr-example.gr" }], actions: [{ type: "forward", value: ["someone@else.net"] }] };
  const taken = client([ZONE_ROUTE, ["GET", rules, () => [rule]]]);
  const error = await thrown(() => ensureRule(taken.cf, ZONE, "info", "doctor@example.net"));
  assert.equal(error.details.reason, "address_taken");
  assert.match(error.message, /info@dr-example\.gr/);
  assert.deepEqual(writes(taken.calls), []);

  const bad = client([]);
  assert.equal((await thrown(() => ensureRule(bad.cf, ZONE, "a@b", "doctor@example.net"))).details.reason, "bad_local_part");
  assert.equal(bad.calls.length, 0);
});
