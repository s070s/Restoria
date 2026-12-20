import assert from "node:assert/strict";
import { test } from "node:test";
import { SiteError } from "../lib/site-error";
import { GH_LOGIN } from "../lib/technician-commands";
import {
  CLOUDFLARE_API_BASE,
  CLOUDFLARE_AUTH_SENTENCE,
  cloudflareClient,
  cloudflarePermissionSentence,
  GITHUB_API_BASE,
  GITHUB_AUTH_SENTENCE,
  githubClient,
  providerRefusedSentence,
  providerUnavailableSentence,
  type HttpFetch,
} from "./http";
import { redact } from "./redact";
import type { ExternalCallRecord } from "./types";

/**
 * The HTTP clients (plan 35 WP1) against a recorded-envelope fake `fetch` — no real network call is ever made:
 * the fake answers from a script and records every request.
 */

const TOKEN = "cf-test-token-0123456789abcdefABCDEF";

interface Recorded {
  url: string;
  init: RequestInit;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

function envelope(result: unknown, resultInfo?: Record<string, unknown>): Record<string, unknown> {
  return { success: true, errors: [], messages: [], result, ...(resultInfo ? { result_info: resultInfo } : {}) };
}

/** A fake `fetch` answering each call with the next scripted response. */
function scripted(answers: Array<Response | Error>): { fetch: HttpFetch; calls: Recorded[] } {
  const calls: Recorded[] = [];
  const fetch: HttpFetch = async (url, init) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (!next) throw new Error(`unexpected call ${url}`);
    if (next instanceof Error) throw next;
    return next;
  };
  return { fetch, calls };
}

function caught(err: unknown): SiteError {
  assert.ok(err instanceof SiteError, `expected a SiteError, got ${String(err)}`);
  return err;
}

async function rejection(run: () => Promise<unknown>): Promise<SiteError> {
  try {
    await run();
  } catch (err) {
    return caught(err);
  }
  assert.fail("expected a refusal");
}

test("cloudflare get: the token goes only in the Authorization header, the path under the v4 base, the result unwrapped", async () => {
  const { fetch, calls } = scripted([json(envelope({ id: "abc" }))]);
  const cf = cloudflareClient({ token: TOKEN, fetch });
  assert.deepEqual(await cf.get("/accounts/a1"), { id: "abc" });
  assert.equal(calls[0].url, `${CLOUDFLARE_API_BASE}/accounts/a1`);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[0].init.method, "GET");
  assert.equal(calls[0].init.redirect, "error", "a redirect never carries the token elsewhere");
});

test("cloudflare: a 401, a 403 or an authentication error code is provider_auth; any other failure provider_error", async () => {
  const auth401 = scripted([json({ success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null }, 401)]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: auth401.fetch }).get("/user/tokens/verify"))).code, "provider_auth");

  const code9109 = scripted([json({ success: false, errors: [{ code: 9109, message: "Invalid access token" }], messages: [], result: null }, 400)]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: code9109.fetch }).get("/x"))).code, "provider_auth");

  const server = scripted([json({ success: false, errors: [{ code: 7000, message: "No route" }], messages: [], result: null }, 500)]);
  const err = await rejection(() => cloudflareClient({ token: TOKEN, fetch: server.fetch }).get("/x"));
  assert.equal(err.code, "provider_error");
  assert.equal(err.status, 502);
  assert.deepEqual(err.details.messages, ["7000: No route"]);
  assert.match(err.message, /[α-ω]/, "the message is the Greek sentence");

  const network = scripted([new Error("getaddrinfo ENOTFOUND")]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: network.fetch }).get("/x"))).code, "provider_error");

  const notEnvelope = scripted([new Response("<html>bad gateway</html>", { status: 200 })]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: notEnvelope.fetch }).get("/x"))).code, "provider_error");
});

test("cloudflare getOrNull: a 404 is null, anything else still refuses", async () => {
  const missing = scripted([json({ success: false, errors: [{ code: 10007, message: "not found" }], messages: [], result: null }, 404)]);
  assert.equal(await cloudflareClient({ token: TOKEN, fetch: missing.fetch }).getOrNull("/accounts/a/workers/subdomain"), null);
  const auth = scripted([json({ success: false, errors: [], messages: [], result: null }, 403)]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: auth.fetch }).getOrNull("/x"))).code, "provider_auth");
  // A key refusal sent with 404 is not "nothing there": list-then-create would otherwise create a duplicate.
  const authAs404 = scripted([json({ success: false, errors: [{ code: 9109, message: "Invalid access token" }], messages: [], result: null }, 404)]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: authAs404.fetch }).getOrNull("/x"))).code, "provider_auth");
});

test("cloudflare list: every page is read and concatenated (page and cursor pagination)", async () => {
  const paged = scripted([
    json(envelope([{ id: 1 }, { id: 2 }], { page: 1, per_page: 2, count: 2, total_count: 3, total_pages: 2 })),
    json(envelope([{ id: 3 }], { page: 2, per_page: 2, count: 1, total_count: 3, total_pages: 2 })),
  ]);
  const items = await cloudflareClient({ token: TOKEN, fetch: paged.fetch }).list<{ id: number }>("/accounts/a/storage/kv/namespaces");
  assert.deepEqual(items.map((item) => item.id), [1, 2, 3]);
  assert.match(paged.calls[0].url, /\?page=1&per_page=50$/);
  assert.match(paged.calls[1].url, /\?page=2&per_page=50$/);

  const cursor = scripted([
    json(envelope([{ id: "a" }], { cursor: "next-1" })),
    json(envelope([{ id: "b" }], { cursor: "" })),
  ]);
  const byCursor = await cloudflareClient({ token: TOKEN, fetch: cursor.fetch }).list<{ id: string }>("/x?direction=asc");
  assert.deepEqual(byCursor.map((item) => item.id), ["a", "b"]);
  assert.match(cursor.calls[1].url, /\/x\?direction=asc&cursor=next-1&per_page=50$/);
});

test("cloudflare list: a response that ends short of the reported total fails closed (assertListComplete)", async () => {
  const short = scripted([json(envelope([{ id: 1 }], { page: 1, total_count: 5, total_pages: 1 }))]);
  const err = await rejection(() => cloudflareClient({ token: TOKEN, fetch: short.fetch }).list("/accounts/a/tokens"));
  assert.equal(err.code, "provider_error");
  assert.match(String(err.details.reason), /reports 5 entries but this response carries only 1/);
});

test("readOnly: a dry-run client refuses every write before anything is sent", async () => {
  const { fetch, calls } = scripted([json(envelope({ ok: true }))]);
  const cf = cloudflareClient({ token: TOKEN, fetch, readOnly: true });
  await assert.rejects(() => cf.send("POST", "/accounts/a/storage/kv/namespaces", { title: "x" }), /read-only/);
  await cf.get("/accounts/a");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, "GET");

  const gh = githubClient({ token: TOKEN, fetch: scripted([]).fetch, readOnly: true });
  await assert.rejects(() => gh.send("PUT", "/repos/o/r/actions/variables/X", {}), /read-only/);
});

test("onCall: every call is reported with method, path and status — never the token or a body", async () => {
  const records: ExternalCallRecord[] = [];
  const { fetch } = scripted([json(envelope({ id: "n1" })), json({ success: false, errors: [], messages: [], result: null }, 500)]);
  const cf = cloudflareClient({ token: TOKEN, fetch, onCall: (record) => records.push(record) });
  await cf.send("POST", "/accounts/a/storage/kv/namespaces", { title: "secret-free" });
  await rejection(() => cf.get("/accounts/a/workers/subdomain"));
  assert.deepEqual(
    records.map(({ provider, method, path, status, ok }) => ({ provider, method, path, status, ok })),
    [
      { provider: "cloudflare", method: "POST", path: "/accounts/a/storage/kv/namespaces", status: 200, ok: true },
      { provider: "cloudflare", method: "GET", path: "/accounts/a/workers/subdomain", status: 500, ok: false },
    ],
  );
  assert.ok(!JSON.stringify(records).includes(TOKEN));
});

test("onCall: a read that expects a 404 and gets one is recorded as absent, still not ok; a 404 that fails the call is not (UXF2-B5-E, B5-11)", async () => {
  const records: ExternalCallRecord[] = [];
  const { fetch } = scripted([
    json({ message: "Not Found" }, 404),
    json({ message: "Not Found" }, 404),
    json({ message: "Not Found" }, 404),
    json({ message: "Server error" }, 500),
    json({ id: 1 }),
  ]);
  const gh = githubClient({ token: TOKEN, fetch, onCall: (record) => records.push(record) });
  assert.equal(await gh.getOrNull("/repos/org/missing"), null);
  await rejection(() => gh.send("POST", "/repos/org/missing/x", {}));
  // `get` needs the thing: its 404 is a failure, so the log must not show it as «δεν υπάρχει ακόμη».
  await rejection(() => gh.get("/repos/org/gone"));
  await rejection(() => gh.get("/repos/org/broken"));
  await gh.get("/repos/org/fine");
  assert.deepEqual(
    records.map(({ method, status, ok, absent }) => ({ method, status, ok, absent })),
    [
      { method: "GET", status: 404, ok: false, absent: true },
      { method: "POST", status: 404, ok: false, absent: undefined },
      { method: "GET", status: 404, ok: false, absent: undefined },
      { method: "GET", status: 500, ok: false, absent: undefined },
      { method: "GET", status: 200, ok: true, absent: undefined },
    ],
  );
});

test("onCall: Cloudflare's getOrNull and getText 404 are absent; a key refusal sent with 404 is not (UXF2-B5-E, B5-11)", async () => {
  const records: ExternalCallRecord[] = [];
  const notFound = () => json({ success: false, errors: [{ code: 10007, message: "not found" }], messages: [], result: null }, 404);
  const refusedAs404 = json({ success: false, errors: [{ code: 9109, message: "Invalid access token" }], messages: [], result: null }, 404);
  const { fetch } = scripted([notFound(), notFound(), notFound(), refusedAs404]);
  const cf = cloudflareClient({ token: TOKEN, fetch, onCall: (record) => records.push(record) });
  assert.equal(await cf.getOrNull("/accounts/a/workers/subdomain"), null);
  assert.equal(await cf.getText("/accounts/a/storage/kv/namespaces/n/values/k"), null);
  await rejection(() => cf.get("/accounts/a/workers/scripts/s"));
  assert.equal((await rejection(() => cf.getOrNull("/x"))).code, "provider_auth");
  assert.deepEqual(
    records.map(({ status, absent }) => ({ status, absent })),
    [
      { status: 404, absent: true },
      { status: 404, absent: true },
      { status: 404, absent: undefined },
      { status: 404, absent: undefined },
    ],
  );
});

test("a GitHub 401 carries the technician's command, and its sentence asks the Owner to ask the technician (UXF2-B5-E, B5-10)", async () => {
  const { fetch } = scripted([json({ message: "Bad credentials" }, 401)]);
  const err = await rejection(() => githubClient({ token: TOKEN, fetch }).get("/user"));
  assert.equal(err.code, "provider_auth");
  assert.equal(err.details.technician, GH_LOGIN);
  assert.match(err.message, /Ζητήστε από τον τεχνικό σας/);
});

test("onCall: a record that cannot be written never replaces the provider's answer", async (t) => {
  const logged: string[] = [];
  t.mock.method(console, "error", (message: string) => logged.push(message));
  const { fetch } = scripted([json(envelope({ id: "kv1" })), json({ success: false, errors: [], messages: [], result: null }, 500)]);
  const failingRecord = () => {
    throw new Error("ENOSPC: no space left on device");
  };
  const cf = cloudflareClient({ token: TOKEN, fetch, onCall: failingRecord });
  assert.deepEqual(await cf.send("POST", "/accounts/a/storage/kv/namespaces", { title: "t" }), { id: "kv1" }, "the namespace exists now");
  assert.equal((await rejection(() => cf.get("/x"))).code, "provider_error", "a refusal stays the provider's refusal");
  assert.equal(logged.length, 2);
  assert.match(logged[0], /POST \/accounts\/a\/storage\/kv\/namespaces \(200\).*ENOSPC/);
});

test("a deploy token Cloudflare creates or rolls is registered as a secret the moment it arrives", async () => {
  const created = "cf-created-deploy-token-ZYXWVU987654";
  const rolled = "cf-rolled-deploy-token-QWERTY123456";
  const { fetch } = scripted([json(envelope({ id: "t1", name: "restoria-deploy-x", value: created })), json(envelope(rolled))]);
  const cf = cloudflareClient({ token: TOKEN, fetch });
  await cf.send("POST", "/accounts/a/tokens", { name: "restoria-deploy-x" });
  await cf.send("PUT", "/accounts/a/tokens/t1/value", {});
  assert.equal(redact(`made ${created} and ${rolled}`), "made *** and ***");
});

test("a Turnstile widget's secret is registered the moment it arrives, from a create or a read of one widget", async () => {
  const created = "0x4AAAAAAATestOnlyCreatedSecret111";
  const read = "0x4AAAAAAATestOnlyReadSecret222";
  const { fetch } = scripted([json(envelope({ sitekey: "0x4AAAAAAATestSiteKey", secret: created })), json(envelope({ sitekey: "0x4AAAAAAATestSiteKey", secret: read }))]);
  const cf = cloudflareClient({ token: TOKEN, fetch });
  await cf.send("POST", "/accounts/a/challenges/widgets", { name: "x forms", domains: ["x.gr"], mode: "managed" });
  await cf.get("/accounts/a/challenges/widgets/0x4AAAAAAATestSiteKey");
  assert.equal(redact(`got ${created} and ${read}`), "got *** and ***");
});

test("github: headers, getOrNull 404, provider_auth on 401/403 but not on a rate-limit 403", async () => {
  const { fetch, calls } = scripted([
    json({ login: "s070s" }),
    json({ message: "Not Found" }, 404),
    json({ message: "Bad credentials" }, 401),
    json({ message: "Resource not accessible" }, 403),
    json({ message: "API rate limit exceeded" }, 403, { "x-ratelimit-remaining": "0" }),
  ]);
  const gh = githubClient({ token: TOKEN, fetch });
  assert.deepEqual(await gh.get("/user"), { login: "s070s" });
  const headers = calls[0].init.headers as Record<string, string>;
  assert.equal(calls[0].url, `${GITHUB_API_BASE}/user`);
  assert.equal(headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(headers.Accept, "application/vnd.github+json");
  assert.equal(await gh.getOrNull("/repos/org/missing"), null);
  assert.equal((await rejection(() => gh.get("/user"))).code, "provider_auth");
  assert.equal((await rejection(() => gh.get("/orgs/x"))).code, "provider_auth");
  const limited = await rejection(() => gh.get("/orgs/x"));
  assert.equal(limited.code, "provider_error");
  assert.deepEqual(limited.details.messages, ["API rate limit exceeded"]);
});

test("github list: follows Link rel=next on the API host, unwraps itemsKey, checks total_count", async () => {
  const { fetch, calls } = scripted([
    json({ total_count: 3, repositories: [{ id: 1 }, { id: 2 }] }, 200, { link: `<${GITHUB_API_BASE}/installation/repositories?per_page=100&page=2>; rel="next"` }),
    json({ total_count: 3, repositories: [{ id: 3 }] }),
  ]);
  const repos = await githubClient({ token: TOKEN, fetch }).list<{ id: number }>("/installation/repositories", "repositories");
  assert.deepEqual(repos.map((repo) => repo.id), [1, 2, 3]);
  assert.equal(calls[1].url, `${GITHUB_API_BASE}/installation/repositories?per_page=100&page=2`);

  const elsewhere = scripted([json([{ id: 1 }], 200, { link: '<https://evil.example/steal?page=2>; rel="next"' })]);
  const err = await rejection(() => githubClient({ token: TOKEN, fetch: elsewhere.fetch }).list("/orgs/o/repos"));
  assert.equal(err.code, "provider_error");
  assert.equal(elsewhere.calls.length, 1, "the token never went to another host");

  const short = scripted([json({ total_count: 9, repositories: [{ id: 1 }] })]);
  assert.equal((await rejection(() => githubClient({ token: TOKEN, fetch: short.fetch }).list("/installation/repositories", "repositories"))).code, "provider_error");
});

test("a path must be an API path: a full URL or a protocol-relative one is refused before any call", async () => {
  const { fetch, calls } = scripted([]);
  const cf = cloudflareClient({ token: TOKEN, fetch });
  await assert.rejects(() => cf.get("https://evil.example/x"), /not an API path/);
  await assert.rejects(() => cf.get("//evil.example/x"), /not an API path/);
  assert.equal(calls.length, 0);
});

test("an answer whose body fails to arrive is provider_error with its status, and still one reported call", async () => {
  const broken = new ReadableStream({
    start(controller) {
      controller.error(new TypeError("terminated"));
    },
  });
  const { fetch } = scripted([new Response(broken, { status: 200 })]);
  const records: ExternalCallRecord[] = [];
  const err = await rejection(() => cloudflareClient({ token: TOKEN, fetch, onCall: (record) => records.push(record) }).get("/x"));
  assert.equal(err.code, "provider_error");
  assert.equal(err.details.status, 200);
  assert.equal(records.length, 1);
  assert.equal(records[0].ok, false);
});

test("cloudflare list: an answer whose result is not a list is provider_error, never an empty list", async () => {
  const { fetch } = scripted([json(envelope({ id: "not-a-list" }))]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch }).list("/accounts/a1/workers/scripts"))).code, "provider_error");
});

test("provider_auth names the provider that refused; a GitHub secondary rate limit is provider_error", async () => {
  const cf = scripted([json({ success: false, errors: [{ code: 9109, message: "Invalid access token" }], messages: [], result: null }, 401)]);
  assert.equal((await rejection(() => cloudflareClient({ token: TOKEN, fetch: cf.fetch }).get("/user/tokens/verify"))).message, CLOUDFLARE_AUTH_SENTENCE);

  const { fetch } = scripted([
    json({ message: "Bad credentials" }, 401),
    json({ message: "You have exceeded a secondary rate limit." }, 403, { "retry-after": "60" }),
    json({ message: "You have exceeded a secondary rate limit." }, 403),
  ]);
  const gh = githubClient({ token: TOKEN, fetch });
  assert.equal((await rejection(() => gh.get("/user"))).message, GITHUB_AUTH_SENTENCE);
  assert.equal((await rejection(() => gh.get("/orgs/x"))).code, "provider_error");
  assert.equal((await rejection(() => gh.get("/orgs/x"))).code, "provider_error");
});

test("provider_error: a 4xx that will repeat says a retry will not help; no answer, 5xx, 429 or a rate limit says try again", async () => {
  const refused = (status: number) => json({ success: false, errors: [{ code: 1000, message: "already taken" }], messages: [], result: null }, status);
  const failed = (status: number) => json({ success: false, errors: [], messages: [], result: null }, status);
  const cf = cloudflareClient({ token: TOKEN, fetch: scripted([refused(409), refused(400), failed(503), failed(429)]).fetch });
  assert.equal((await rejection(() => cf.send("PUT", "/accounts/a/workers/subdomain", {}))).message, providerRefusedSentence("cloudflare"));
  assert.equal((await rejection(() => cf.send("POST", "/accounts/a/workers/scripts", {}))).message, providerRefusedSentence("cloudflare"));
  assert.equal((await rejection(() => cf.send("POST", "/x", {}))).message, providerUnavailableSentence("cloudflare", false));
  assert.equal((await rejection(() => cf.send("POST", "/x", {}))).message, providerUnavailableSentence("cloudflare", false));

  // A dry run or a status check (readOnly) changed nothing, so it never speaks of kept steps or resuming.
  const dryRun = cloudflareClient({ token: TOKEN, fetch: scripted([new Error("ECONNRESET")]).fetch, readOnly: true });
  const quiet = await rejection(() => dryRun.get("/x"));
  assert.equal(quiet.message, providerUnavailableSentence("cloudflare", true));
  assert.ok(!quiet.message.includes("κρατιούνται"));

  const gh = githubClient({
    token: TOKEN,
    fetch: scripted([json({ message: "Repository creation failed: name already exists" }, 422), json({ message: "API rate limit exceeded" }, 403, { "x-ratelimit-remaining": "0" })]).fetch,
  });
  const taken = await rejection(() => gh.send("POST", "/orgs/o/repos", { name: "dr-a" }));
  assert.equal(taken.code, "provider_error");
  assert.equal(taken.message, providerRefusedSentence("github"));
  assert.deepEqual(taken.details.messages, ["Repository creation failed: name already exists"]);
  assert.equal((await rejection(() => gh.get("/orgs/o"))).message, providerUnavailableSentence("github", false));
  assert.notEqual(providerRefusedSentence("github"), providerRefusedSentence("cloudflare"));
});

test("a Cloudflare key that verifies but lacks a permission or the account is told which permission, not to save it again", async () => {
  const notAllowed = () => json({ success: false, errors: [{ code: 10000, message: "Authentication error" }], messages: [], result: null }, 403);
  const { fetch } = scripted([notAllowed(), notAllowed(), notAllowed(), notAllowed(), notAllowed(), notAllowed()]);
  const cf = cloudflareClient({ token: TOKEN, fetch });

  const builds = await rejection(() => cf.send("POST", "/accounts/a1/builds/triggers", {}));
  assert.equal(builds.code, "provider_auth");
  assert.equal(builds.details.permission, "Workers Builds Configuration: Edit");
  assert.equal(builds.message, cloudflarePermissionSentence("Workers Builds Configuration: Edit"));
  assert.ok(builds.message.includes("«Workers Builds Configuration: Edit»"));
  assert.ok(!builds.message.includes("αποθηκεύστε το ξανά"), "saving the same key again cannot add a permission");

  // «Σύνδεση τομέα…» (OPS-012): listing or adding the zone, and its DNS records, name their permission too.
  assert.equal((await rejection(() => cf.get("/zones?account.id=a1"))).details.permission, "Zone: Edit");
  assert.equal((await rejection(() => cf.send("POST", "/zones", {}))).details.permission, "Zone: Edit");
  assert.equal((await rejection(() => cf.get("/zones/z1/dns_records"))).details.permission, "DNS: Edit");

  const unknownPath = await rejection(() => cf.get("/accounts/a1/r2/buckets"));
  assert.equal(unknownPath.details.permission, null);
  assert.equal(unknownPath.message, cloudflarePermissionSentence(null));

  // The verify call checks the key itself: its refusal always means the key is wrong.
  assert.equal((await rejection(() => cf.get("/user/tokens/verify"))).message, CLOUDFLARE_AUTH_SENTENCE);
});

test("plan 62 (item 12): after verify, a 401 or an invalid-key code names the missing permission, never «δεν δέχτηκε το κλειδί»", async () => {
  const refusal = (status: number, code: number) => json({ success: false, errors: [{ code, message: "Authentication error" }], messages: [], result: null }, status);
  // The practice: a verified key without one permission stopped a step with the «wrong key» sentence.
  const cf = cloudflareClient({ token: TOKEN, fetch: scripted([refusal(401, 10000), refusal(400, 9109), refusal(401, 10001), refusal(403, 10000), refusal(400, 9106)]).fetch });
  const builds = await rejection(() => cf.send("POST", "/accounts/a1/builds/triggers", { name: "x" }));
  assert.equal(builds.code, "provider_auth");
  assert.equal(builds.details.permission, "Workers Builds Configuration: Edit");
  assert.equal(builds.message, cloudflarePermissionSentence("Workers Builds Configuration: Edit"));
  assert.ok(!builds.message.includes("δεν δέχτηκε το κλειδί"));
  assert.equal((await rejection(() => cf.get("/zones/z1/settings/always_use_https"))).details.permission, "Zone Settings: Edit");
  assert.equal((await rejection(() => cf.get("/accounts/a1/workers/scripts/w/subdomain"))).details.permission, "Workers Scripts: Edit");
  assert.equal((await rejection(() => cf.get("/zones/z1/workers/routes"))).details.permission, "Workers Routes: Edit");
  // A request that carried no usable key at all is still the wrong-key sentence.
  assert.equal((await rejection(() => cf.get("/accounts/a1"))).message, CLOUDFLARE_AUTH_SENTENCE);
});

test("a 429 with a retry-after in seconds carries it in the error details; no or unreadable header carries none", async () => {
  const slow = (headers: Record<string, string>) => json({ success: false, errors: [], messages: [], result: null }, 429, headers);
  const cf = cloudflareClient({ token: TOKEN, fetch: scripted([slow({ "retry-after": "3" }), slow({}), slow({ "retry-after": "Wed, 21 Oct 2026 07:28:00 GMT" })]).fetch });
  assert.equal((await rejection(() => cf.get("/x"))).details.retryAfterSeconds, 3);
  assert.equal("retryAfterSeconds" in (await rejection(() => cf.get("/x"))).details, false);
  assert.equal("retryAfterSeconds" in (await rejection(() => cf.get("/x"))).details, false);
  const gh = githubClient({ token: TOKEN, fetch: scripted([json({ message: "secondary rate limit" }, 429, { "retry-after": "60" })]).fetch });
  const limited = await rejection(() => gh.get("/orgs/o"));
  assert.equal(limited.details.status, 429);
  assert.equal(limited.details.retryAfterSeconds, 60);
});
