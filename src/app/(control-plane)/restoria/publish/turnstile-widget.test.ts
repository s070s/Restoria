import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { cloudflareClient } from "./http";
import { envelope, fakeFetch } from "./operations-fixture";
import { redact } from "./redact";
import { ensureWidgetHostnames, TURNSTILE_SECRET_NAME, workerHasSecret } from "./turnstile-widget";

const KEY = "cf-turnstile-key-for-tests-0001";
const ACCOUNT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const SITEKEY = "0x4AAAAAAAtestsitekey";
const WIDGET_SECRET = "0x4AAAAAAA-widget-secret-for-tests-XyZ0123456789";
const WIDGET = /^\/accounts\/a+\/challenges\/widgets\/0x4AAAAAAAtestsitekey$/;

const WIDGET_BODY = {
  sitekey: SITEKEY,
  secret: WIDGET_SECRET,
  name: "dr-example.gr",
  domains: ["dr-example.gr", "dr-example.dr-example.workers.dev"],
  mode: "managed",
  bot_fight_mode: false,
  clearance_level: "no_clearance",
  offlabel: false,
  region: "world",
  created_on: "2026-12-01T10:00:00Z",
  modified_on: "2026-12-02T10:00:00Z",
};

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

test("a missing hostname is added with a PUT that keeps every other field and sends no secret", async () => {
  const { cf, calls } = client([["GET", WIDGET, () => WIDGET_BODY], ["PUT", WIDGET, () => WIDGET_BODY]]);
  const result = await ensureWidgetHostnames(cf, ACCOUNT, SITEKEY, ["DR-example.gr", "www.dr-example.gr", "www.dr-example.gr"]);
  assert.deepEqual(result, { changed: true, domains: ["dr-example.gr", "dr-example.dr-example.workers.dev", "www.dr-example.gr"] });
  assert.deepEqual(writes(calls).map((call) => call.body), [
    {
      name: "dr-example.gr",
      mode: "managed",
      bot_fight_mode: false,
      clearance_level: "no_clearance",
      offlabel: false,
      region: "world",
      domains: ["dr-example.gr", "dr-example.dr-example.workers.dev", "www.dr-example.gr"],
    },
  ]);
  assert.ok(!JSON.stringify(result).includes(WIDGET_SECRET));
  assert.ok(!JSON.stringify(writes(calls)).includes(WIDGET_SECRET));
  assert.equal(redact(`secret ${WIDGET_SECRET}`).includes(WIDGET_SECRET), false);
});

test("every hostname already listed (any case): no write", async () => {
  const { cf, calls } = client([["GET", WIDGET, () => WIDGET_BODY]]);
  assert.deepEqual(await ensureWidgetHostnames(cf, ACCOUNT, SITEKEY, ["DR-EXAMPLE.GR"]), { changed: false, domains: WIDGET_BODY.domains });
  assert.deepEqual(writes(calls), []);
});

test("an unknown widget and a widget answered without a name are refused, nothing is written", async () => {
  const gone = client([["GET", WIDGET, () => failure(404, 1003)]]);
  assert.equal((await thrown(() => ensureWidgetHostnames(gone.cf, ACCOUNT, SITEKEY, ["a.gr"]))).details.reason, "turnstile_widget_not_found");

  const nameless = client([["GET", WIDGET, () => ({ ...WIDGET_BODY, name: undefined })]]);
  assert.equal((await thrown(() => ensureWidgetHostnames(nameless.cf, ACCOUNT, SITEKEY, ["a.gr"]))).details.reason, "turnstile_widget_unreadable");
  assert.deepEqual(writes([...gone.calls, ...nameless.calls]), []);
});

test("a key refused by Cloudflare is provider_auth naming the permission, without the key or the secret in it", async () => {
  const { cf } = client([["GET", WIDGET, () => WIDGET_BODY], ["PUT", WIDGET, () => failure(403, 10000)]]);
  const error = await thrown(() => ensureWidgetHostnames(cf, ACCOUNT, SITEKEY, ["new.gr"]));
  assert.equal(error.code, "provider_auth");
  assert.equal(error.details.permission, "Turnstile: Edit");
  const shown = `${error.message}${JSON.stringify(error.details)}`;
  assert.ok(!shown.includes(KEY) && !shown.includes(WIDGET_SECRET));
});

test("workerHasSecret reads names only: true, false, and false for a Worker that does not exist", async () => {
  const secrets = client([["GET", /\/workers\/scripts\/site\/secrets$/, () => [{ name: TURNSTILE_SECRET_NAME, type: "secret_text" }, { name: "BREVO_API_KEY" }]]]);
  assert.equal(await workerHasSecret(secrets.cf, ACCOUNT, "site", TURNSTILE_SECRET_NAME), true);
  assert.equal(await workerHasSecret(secrets.cf, ACCOUNT, "site", "OTHER"), false);

  const none = client([["GET", /\/workers\/scripts\/nope\/secrets$/, () => failure(404, 10007)]]);
  assert.equal(await workerHasSecret(none.cf, ACCOUNT, "nope", TURNSTILE_SECRET_NAME), false);
  assert.deepEqual(writes([...secrets.calls, ...none.calls]), []);
});
