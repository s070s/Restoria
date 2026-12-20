import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { enableSending, sendingState } from "./email-sending";
import { cloudflareClient } from "./http";
import { envelope, fakeFetch } from "./operations-fixture";

const KEY = "cf-email-sending-key-for-tests-0001";
const ZONE = "zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz";
const ZONE_ROUTE = ["GET", /^\/zones\/z+$/, () => ({ id: ZONE, name: "dr-example.gr" })] as const;
const SUBDOMAINS = /^\/zones\/z+\/email\/sending\/subdomains$/;
const DNS = /^\/zones\/z+\/dns_records$/;

const MAIL = { name: "mail.dr-example.gr", tag: "t1", enabled: true, dkim_selector: "cf-bounce", return_path_domain: "cf-bounce.mail.dr-example.gr" };

function client(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch(routes);
  return { cf: cloudflareClient({ token: KEY, fetch: fake.fetch }), calls: fake.calls };
}

const page = (items: unknown[]) =>
  new Response(JSON.stringify(envelope(items, { page: 1, per_page: 50, total_pages: 1, count: items.length, total_count: items.length })), { status: 200 });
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

test("sendingState lists the onboarded subdomains, names lower-cased", async () => {
  const { cf, calls } = client([["GET", SUBDOMAINS, () => page([{ ...MAIL, name: "Mail.dr-example.gr" }])]]);
  assert.deepEqual(await sendingState(cf, ZONE), {
    subdomains: [{ name: "mail.dr-example.gr", tag: "t1", enabled: true, dkimSelector: "cf-bounce", returnPathDomain: "cf-bounce.mail.dr-example.gr" }],
  });
  assert.deepEqual(writes(calls), []);
});

test("enableSending onboards <sub>.<zone> once; DNS records not seen means needsYou with a reason", async () => {
  const { cf, calls } = client([ZONE_ROUTE, ["GET", SUBDOMAINS, () => page([])], ["POST", SUBDOMAINS, () => MAIL], ["GET", DNS, () => page([])]]);
  const setup = await enableSending(cf, ZONE, "Mail");
  assert.equal(setup.changed, true);
  assert.equal(setup.needsYou, true);
  assert.match(setup.reason ?? "", /Email Sending/);
  assert.equal(setup.subdomain.name, "mail.dr-example.gr");
  assert.deepEqual(writes(calls).map((call) => [call.path, call.body]), [[`/zones/${ZONE}/email/sending/subdomains`, { name: "mail.dr-example.gr" }]]);
});

test("no subdomain given means the zone's own name; the wanted name stands in when the answer omits it", async () => {
  const { cf, calls } = client([ZONE_ROUTE, ["GET", SUBDOMAINS, () => page([])], ["POST", SUBDOMAINS, () => ({ tag: "t2", enabled: true })], ["GET", DNS, () => page([])]]);
  const setup = await enableSending(cf, ZONE);
  assert.equal(setup.subdomain.name, "dr-example.gr");
  assert.deepEqual(writes(calls).map((call) => call.body), [{ name: "dr-example.gr" }]);
});

test("already onboarded with its DNS records present: no write and nothing for the Owner", async () => {
  const { cf, calls } = client([
    ZONE_ROUTE,
    ["GET", SUBDOMAINS, () => page([MAIL])],
    ["GET", DNS, () => page([{ name: "cf-bounce.mail.dr-example.gr", type: "MX" }])],
  ]);
  assert.deepEqual(await enableSending(cf, ZONE, "mail"), { subdomain: { name: "mail.dr-example.gr", tag: "t1", enabled: true, dkimSelector: "cf-bounce", returnPathDomain: "cf-bounce.mail.dr-example.gr" }, changed: false, needsYou: false });
  assert.deepEqual(writes(calls), []);
});

test("a bad subdomain is refused before any call; a refused key is provider_auth without the key in it", async () => {
  const bad = client([]);
  assert.equal((await thrown(() => enableSending(bad.cf, ZONE, "a.b"))).details.reason, "bad_subdomain");
  assert.equal(bad.calls.length, 0);

  const refused = client([ZONE_ROUTE, ["GET", SUBDOMAINS, () => failure(403, 10000)]]);
  const error = await thrown(() => enableSending(refused.cf, ZONE, "mail"));
  assert.equal(error.code, "provider_auth");
  assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(KEY));
});
