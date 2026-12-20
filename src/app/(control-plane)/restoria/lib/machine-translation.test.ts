import assert from "node:assert/strict";
import { test } from "node:test";
import { BATCH_SIZE, libreTranslateEndpoint, parseTranslateRequest, translateResponse } from "./machine-translation";
import { guard } from "./route-guards";

/**
 * «Αυτόματη μετάφραση» (todo p27-04): the route's body check, the LibreTranslate address and the answers, with a
 * stand-in `fetch`. No test opens the network.
 */

const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const ENV = { LIBRETRANSLATE_URL: "http://127.0.0.1:5000/" };

function request(body: unknown): Request {
  return new Request("http://127.0.0.1:3200/restoria/sites/dr-a/api/translate", { method: "POST", headers: LOCAL, body: JSON.stringify(body) });
}

/** A LibreTranslate that answers «EN:<text>» for each text, and records what it was asked. */
function fakeTranslator(calls: unknown[]): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { q: string[] };
    calls.push({ url: String(url), body });
    return Response.json({ translatedText: body.q.map((text) => `EN:${text}`) });
  }) as typeof fetch;
}

test("the endpoint comes from LIBRETRANSLATE_URL, only for an http(s) address", () => {
  assert.equal(libreTranslateEndpoint(ENV), "http://127.0.0.1:5000/translate");
  assert.equal(libreTranslateEndpoint({ LIBRETRANSLATE_URL: "https://mt.example/base" }), "https://mt.example/base/translate");
  assert.equal(libreTranslateEndpoint({}), null);
  assert.equal(libreTranslateEndpoint({ LIBRETRANSLATE_URL: "  " }), null);
  assert.equal(libreTranslateEndpoint({ LIBRETRANSLATE_URL: "file:///c:/x" }), null);
  assert.equal(libreTranslateEndpoint({ LIBRETRANSLATE_URL: "not a url" }), null);
});

test("the body is a non-empty list of non-empty texts", () => {
  assert.deepEqual(parseTranslateRequest({ texts: ["Γεια"] }), ["Γεια"]);
  assert.equal(parseTranslateRequest({ texts: [] }), null);
  assert.equal(parseTranslateRequest({ texts: ["", "x"] }), null);
  assert.equal(parseTranslateRequest({ texts: [1] }), null);
  assert.equal(parseTranslateRequest({}), null);
  assert.equal(parseTranslateRequest(null), null);
});

test("the answer is one English text per Greek text, in order, sent in batches", async () => {
  const calls: { url: string; body: { q: string[]; source: string; target: string } }[] = [];
  const texts = Array.from({ length: BATCH_SIZE + 3 }, (_, index) => `Κείμενο ${index}`);
  const response = await translateResponse(request({ texts }), { fetch: fakeTranslator(calls), env: ENV });
  assert.equal(response.status, 200);
  const body = (await response.json()) as { ok: boolean; translations: string[] };
  assert.equal(body.ok, true);
  assert.deepEqual(body.translations, texts.map((text) => `EN:${text}`));
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "http://127.0.0.1:5000/translate");
  assert.equal(calls[0].body.source, "el");
  assert.equal(calls[0].body.target, "en");
});

test("without LIBRETRANSLATE_URL the route says so (the editor then asks for the English by hand)", async () => {
  const calls: unknown[] = [];
  const response = await translateResponse(request({ texts: ["Γεια"] }), { fetch: fakeTranslator(calls), env: {} });
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "translation_not_configured" });
  assert.equal(calls.length, 0);
});

test("a translator that fails, refuses or answers the wrong number of texts is 502 translation_unreachable", async () => {
  const failing = [
    (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch,
    (async () => new Response("busy", { status: 500 })) as unknown as typeof fetch,
    (async () => Response.json({ translatedText: ["only one"] })) as unknown as typeof fetch,
    (async () => Response.json({ error: "x" })) as unknown as typeof fetch,
  ];
  for (const fetchImpl of failing) {
    const response = await translateResponse(request({ texts: ["Α", "Β"] }), { fetch: fetchImpl, env: ENV });
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: "translation_unreachable" });
  }
});

test("a bad body is 400, and the route's guard refuses a foreign page", async () => {
  const response = await translateResponse(request({ texts: "Γεια" }), { fetch: fakeTranslator([]), env: ENV });
  assert.equal(response.status, 400);
  const foreign = new Request("http://127.0.0.1:3200/restoria/sites/dr-a/api/translate", {
    method: "POST",
    headers: { ...LOCAL, Origin: "https://evil.example" },
    body: "{}",
  });
  assert.equal(guard(foreign, "write", {})?.status, 403);
});
