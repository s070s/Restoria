import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { BUILD_ALERT_DEEP_LINK_ID, buildFailureAlertOffered, ensureBuildFailureAlert, findBuildFailureAlert } from "./build-alerts";
import { cloudflareClient } from "./http";
import { envelope, fakeFetch } from "./operations-fixture";

const KEY = "cf-build-alerts-key-for-tests-0001";
const ACCOUNT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const AVAILABLE = /\/alerting\/v3\/available_alerts$/;
const POLICIES = /\/alerting\/v3\/policies$/;

const OFFERED = { Workers: [{ type: "workers_observability_alert", display_name: "Workers Observability" }, { type: "workers_builds_failed", display_name: "Build failed" }] };
const NOT_OFFERED = { Workers: [{ type: "workers_observability_alert", display_name: "Workers Observability" }], Billing: [{ type: "billing_usage_alert", display_name: "Usage" }] };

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

test("find: the policy for the offered build-failure type, else null (also when no such type is offered)", async () => {
  const found = client([["GET", AVAILABLE, () => OFFERED], ["GET", POLICIES, () => page([{ id: "p0", alert_type: "other" }, { id: "p1", name: "Builds", enabled: true, alert_type: "workers_builds_failed" }])]]);
  assert.deepEqual(await findBuildFailureAlert(found.cf, ACCOUNT), { id: "p1", name: "Builds", enabled: true });

  const none = client([["GET", AVAILABLE, () => OFFERED], ["GET", POLICIES, () => page([])]]);
  assert.equal(await findBuildFailureAlert(none.cf, ACCOUNT), null);

  const notOffered = client([["GET", AVAILABLE, () => NOT_OFFERED]]);
  assert.equal(await findBuildFailureAlert(notOffered.cf, ACCOUNT), null);
  assert.deepEqual(writes([...found.calls, ...none.calls, ...notOffered.calls]), []);
});

test("ensure creates one policy with the documented body when the type is offered and none exists", async () => {
  const { cf, calls } = client([["GET", AVAILABLE, () => OFFERED], ["GET", POLICIES, () => page([])], ["POST", POLICIES, () => ({ id: "p2" })]]);
  assert.deepEqual(await ensureBuildFailureAlert(cf, ACCOUNT, " doctor@example.net "), {
    needsYou: false,
    changed: true,
    alert: { id: "p2", name: "Restoria: build failed", enabled: true },
  });
  assert.deepEqual(writes(calls).map((call) => call.body), [
    { alert_type: "workers_builds_failed", name: "Restoria: build failed", enabled: true, mechanisms: { email: [{ id: "doctor@example.net" }] } },
  ]);
});

test("ensure with a policy already there writes nothing", async () => {
  const { cf, calls } = client([["GET", AVAILABLE, () => OFFERED], ["GET", POLICIES, () => page([{ id: "p1", name: "Builds", enabled: false, alert_type: "workers_builds_failed" }])]]);
  assert.deepEqual(await ensureBuildFailureAlert(cf, ACCOUNT, "doctor@example.net"), { needsYou: false, changed: false, alert: { id: "p1", name: "Builds", enabled: false } });
  assert.deepEqual(writes(calls), []);
});

test("no build-failure type on offer: notOffered, nothing written", async () => {
  const { cf, calls } = client([["GET", AVAILABLE, () => NOT_OFFERED]]);
  assert.deepEqual(await ensureBuildFailureAlert(cf, ACCOUNT, "doctor@example.net"), { needsYou: false, notOffered: true });
  assert.equal(await buildFailureAlertOffered(cf, ACCOUNT), false);
  assert.deepEqual(writes(calls), []);
});

test("a body Cloudflare rejects is needsYou; a refused key and a bad address are errors without the key in them", async () => {
  const rejected = client([["GET", AVAILABLE, () => OFFERED], ["GET", POLICIES, () => page([])], ["POST", POLICIES, () => failure(400, 17000)]]);
  assert.equal((await ensureBuildFailureAlert(rejected.cf, ACCOUNT, "doctor@example.net")).needsYou, true);

  const refused = client([["GET", AVAILABLE, () => failure(403, 10000)]]);
  const error = await thrown(() => ensureBuildFailureAlert(refused.cf, ACCOUNT, "doctor@example.net"));
  assert.equal(error.code, "provider_auth");
  assert.ok(!`${error.message}${JSON.stringify(error.details)}`.includes(KEY));

  const bad = client([]);
  assert.equal((await thrown(() => ensureBuildFailureAlert(bad.cf, ACCOUNT, "not-an-address"))).details.reason, "bad_email");
  assert.equal(bad.calls.length, 0);
});
