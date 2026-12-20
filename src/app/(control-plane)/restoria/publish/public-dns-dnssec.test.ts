import assert from "node:assert/strict";
import { test } from "node:test";
import type { HttpFetch } from "./http";
import { hasPublicDnssec } from "./public-dns";

function resolver(answer: unknown, status = 200): { fetch: HttpFetch; urls: string[] } {
  const urls: string[] = [];
  const fetch: HttpFetch = async (url) => {
    urls.push(url);
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer), { status });
  };
  return { fetch, urls };
}

test("DS records published: DNSSEC is on", async () => {
  const { fetch, urls } = resolver({ Status: 0, Answer: [{ name: "example.gr.", type: 43, data: "2371 13 2 ABCDEF" }] });
  assert.equal(await hasPublicDnssec(fetch, "example.gr"), true);
  assert.deepEqual(urls, ["https://cloudflare-dns.com/dns-query?name=example.gr&type=DS"]);
});

test("no DS answer, or an unregistered name: DNSSEC is off", async () => {
  assert.equal(await hasPublicDnssec(resolver({ Status: 0 }).fetch, "example.gr"), false);
  assert.equal(await hasPublicDnssec(resolver({ Status: 0, Answer: [{ type: 46, data: "RRSIG" }] }).fetch, "example.gr"), false);
  assert.equal(await hasPublicDnssec(resolver({ Status: 3 }).fetch, "not-bought.gr"), false);
});

test("a resolver failure is unknown, never a guess", async () => {
  assert.equal(await hasPublicDnssec(resolver({ Status: 2 }).fetch, "example.gr"), null);
  assert.equal(await hasPublicDnssec(resolver({}, 503).fetch, "example.gr"), null);
  assert.equal(await hasPublicDnssec(resolver(new Error("offline")).fetch, "example.gr"), null);
});
