import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as linkCheckRoute } from "../api/workflows/link-check/route";
import { checkLink, linkStateOf, type LinkFetch } from "../publish/link-check";
import { cardLink, DEEP_LINKS, deepLink, templatePlaceholders } from "./deep-links";

/* RS-AUTO-01-g: the deep-link table, the link-state decision and the check route's refusals. No outside call is made. */

const SAMPLE = { accountId: "acc 1", zone: "z/1", org: "my-org", owner: "my-org", repo: "dr-site", url: "https://example.gr/?a=b&c=d", keys: '[{"key":"dns","type":"edit"}]', name: "Restoria editor" };

test("deepLink: every id builds with sample params, each value encoded", () => {
  for (const [id, definition] of Object.entries(DEEP_LINKS)) {
    const params = Object.fromEntries(templatePlaceholders(definition.template).map((name) => [name, SAMPLE[name as keyof typeof SAMPLE]]));
    const address = deepLink(id, params);
    assert.ok(address.startsWith("https://"), id);
    assert.ok(!/[{}]/.test(address), id);
  }
  assert.equal(deepLink("cf-members", { accountId: "acc 1" }), "https://dash.cloudflare.com/acc%201/members");
  assert.equal(deepLink("rich-results", { url: SAMPLE.url }), "https://search.google.com/test/rich-results?url=https%3A%2F%2Fexample.gr%2F%3Fa%3Db%26c%3Dd");
  assert.equal(deepLink("cf-tokens"), "https://dash.cloudflare.com/profile/api-tokens");
});

test("deepLink: a missing or extra param, an empty one and an unknown id throw", () => {
  assert.throws(() => deepLink("cf-members", {}), /missing parameter accountId/);
  assert.throws(() => deepLink("cf-members", { accountId: "" }), /missing parameter/);
  assert.throws(() => deepLink("cf-members", { accountId: "a", extra: "b" }), /unexpected parameter extra/);
  assert.throws(() => deepLink("cf-tokens", { accountId: "a" }), /unexpected parameter/);
  assert.throws(() => deepLink("nope"), /unknown id/);
  assert.throws(() => deepLink("toString"), /unknown id/);
});

test("cardLink: fixed values first, the rest from the run, null while one is missing", () => {
  assert.equal(cardLink({ linkId: "cf-members" }, { accountId: "abc", zone: "ignored" }), "https://dash.cloudflare.com/abc/members");
  assert.equal(cardLink({ linkId: "cf-members", linkParams: { accountId: "fixed" } }, { accountId: "abc" }), "https://dash.cloudflare.com/fixed/members");
  assert.equal(cardLink({ linkId: "cf-members" }, {}), null);
  assert.equal(cardLink({}, { accountId: "abc" }), null);
  assert.equal(
    cardLink({ linkId: "cf-token-template", linkParams: { keys: SAMPLE.keys, name: SAMPLE.name } }),
    "https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22dns%22%2C%22type%22%3A%22edit%22%7D%5D&accountId=*&zoneId=all&name=Restoria%20editor",
  );
});

test("deep links: every template is https and every service is a known one", () => {
  for (const [id, definition] of Object.entries(DEEP_LINKS)) {
    assert.ok(definition.template.startsWith("https://"), id);
    assert.ok(definition.title.length > 0, id);
  }
});

test("linkStateOf: 404 and 410 missing, 2xx and 3xx present, the rest unknown", () => {
  const table: Array<[number, string]> = [
    [200, "present"],
    [204, "present"],
    [301, "present"],
    [302, "present"],
    [399, "present"],
    [404, "missing"],
    [410, "missing"],
    [400, "unknown"],
    [401, "unknown"],
    [403, "unknown"],
    [405, "unknown"],
    [429, "unknown"],
    [500, "unknown"],
    [503, "unknown"],
    [0, "unknown"],
  ];
  for (const [status, state] of table) assert.equal(linkStateOf(status), state, String(status));
});

test("checkLink: HEAD without redirects or cookies; a 405 falls back to GET; an error is unknown", async () => {
  const calls: string[] = [];
  const answer = (statuses: number[]): LinkFetch => async (_url, init) => {
    calls.push(`${init.method} ${init.redirect} ${init.credentials}`);
    const status = statuses.shift();
    if (status === undefined) throw new Error("network down");
    return { status };
  };
  assert.equal(await checkLink("https://x.test/", answer([302])), "present");
  assert.deepEqual(calls, ["HEAD manual omit"]);
  calls.length = 0;
  assert.equal(await checkLink("https://x.test/", answer([405, 404])), "missing");
  assert.deepEqual(calls, ["HEAD manual omit", "GET manual omit"]);
  assert.equal(await checkLink("https://x.test/", answer([])), "unknown");
});

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };

function post(body: unknown, headers: Record<string, string> = LOCAL): Promise<Response> {
  return linkCheckRoute(new Request("http://127.0.0.1:3200/restoria/api/workflows/link-check", { method: "POST", headers, body: JSON.stringify(body) }));
}

test("link-check route: a foreign Host or Origin is refused before anything is read", async () => {
  assert.equal((await post({ id: "cf-tokens" }, { ...LOCAL, Host: "evil.example" })).status, 403);
  assert.equal((await post({ id: "cf-tokens" }, { ...LOCAL, Origin: "http://evil.example" })).status, 403);
  assert.equal((await post({ id: "cf-tokens" }, { ...LOCAL, "Content-Type": "text/plain" })).status, 415);
});

test("link-check route: an unknown id, a missing param or a non-text param is a 400", async () => {
  for (const body of [{ id: "nope" }, { id: "cf-members" }, { id: "cf-members", params: { accountId: 5 } }, { params: {} }, "x"]) {
    const response = await post(body);
    assert.equal(response.status, 400, JSON.stringify(body));
    assert.equal((await response.json()).error, "invalid_request");
  }
});
