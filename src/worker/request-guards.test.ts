import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isJsonRequest,
  isSameOriginRequest,
  MAX_DRAFT_BYTES,
  MAX_NEWSLETTER_BYTES,
  MAX_PUBLISH_BYTES,
  readBytesCapped,
  readJsonBodyCapped,
} from "./request-guards";

function req(headers: Record<string, string> = {}, url = "https://example.test/api/draft"): Request {
  return new Request(url, { method: "PUT", headers });
}

test("isSameOriginRequest: an Origin that differs from the request's own origin is refused", () => {
  assert.equal(isSameOriginRequest(req({ Origin: "https://evil.example" })), false);
  // Same host, different scheme or port, is a different origin.
  assert.equal(isSameOriginRequest(req({ Origin: "http://example.test" })), false);
  assert.equal(isSameOriginRequest(req({ Origin: "https://example.test:8443" })), false);
  // A sandboxed / opaque origin serialises as the literal string "null".
  assert.equal(isSameOriginRequest(req({ Origin: "null" })), false);
});

test("isSameOriginRequest: Sec-Fetch-Site cross-site or same-site is refused", () => {
  assert.equal(isSameOriginRequest(req({ "Sec-Fetch-Site": "cross-site" })), false);
  assert.equal(isSameOriginRequest(req({ "Sec-Fetch-Site": "same-site" })), false);
});

test("isSameOriginRequest: a cross-site Sec-Fetch-Site is refused even when Origin matches", () => {
  assert.equal(isSameOriginRequest(req({ "Sec-Fetch-Site": "cross-site", Origin: "https://example.test" })), false);
});

test("isSameOriginRequest: with neither header present the request passes (each is enforced only when sent)", () => {
  assert.equal(isSameOriginRequest(req()), true);
});

test("isSameOriginRequest: a matching Origin with Sec-Fetch-Site same-origin passes", () => {
  assert.equal(isSameOriginRequest(req({ Origin: "https://example.test", "Sec-Fetch-Site": "same-origin" })), true);
  assert.equal(isSameOriginRequest(req({ Origin: "https://example.test" })), true);
  assert.equal(isSameOriginRequest(req({ "Sec-Fetch-Site": "same-origin" })), true);
});

test("isSameOriginRequest: Sec-Fetch-Site none (a user-initiated request) passes", () => {
  assert.equal(isSameOriginRequest(req({ "Sec-Fetch-Site": "none" })), true);
});

test("isSameOriginRequest: the comparison uses the request's own origin, not a fixed host", () => {
  const local = "http://localhost:8787/api/publish";
  assert.equal(isSameOriginRequest(req({ Origin: "http://localhost:8787" }, local)), true);
  assert.equal(isSameOriginRequest(req({ Origin: "https://example.test" }, local)), false);
});

test("isJsonRequest: application/json, with or without parameters or odd casing, passes", () => {
  assert.equal(isJsonRequest(req({ "Content-Type": "application/json" })), true);
  assert.equal(isJsonRequest(req({ "Content-Type": "application/json; charset=utf-8" })), true);
  assert.equal(isJsonRequest(req({ "Content-Type": "application/json;charset=UTF-8" })), true);
  assert.equal(isJsonRequest(req({ "Content-Type": "application/json ; charset=utf-8" })), true);
  assert.equal(isJsonRequest(req({ "Content-Type": "  Application/JSON  " })), true);
});

test("isJsonRequest: text/plain, form types, look-alikes and a missing header are refused", () => {
  assert.equal(isJsonRequest(req({ "Content-Type": "text/plain" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "text/plain;charset=UTF-8" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "application/x-www-form-urlencoded" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "multipart/form-data; boundary=application/json" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "text/plain; application/json" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "application/json-patch+json" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "application/jsonp" })), false);
  assert.equal(isJsonRequest(req({ "Content-Type": "" })), false);
  assert.equal(isJsonRequest(req()), false);
});

const MIB = 1024 * 1024;

function withBody(body: BodyInit | null, headers: Record<string, string> = {}): Request {
  return new Request("https://example.test/api/draft", { method: "PUT", headers, body });
}

/** A chunked upload: a stream, so no Content-Length, that counts how many chunks were pulled. */
function streamedBody(chunk: Uint8Array, chunks: number): { request: Request; pulled: () => number } {
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      controller.enqueue(chunk);
      if (pulled >= chunks) controller.close();
    },
  });
  const request = new Request("https://example.test/api/draft", {
    method: "PUT",
    body: stream,
    duplex: "half",
  } as RequestInit);
  return { request, pulled: () => pulled };
}

test("the body caps are 8 MiB for a draft, 60 MiB for a publish and 4 KiB for a newsletter signup", () => {
  assert.equal(MAX_DRAFT_BYTES, 8 * MIB);
  assert.equal(MAX_PUBLISH_BYTES, 60 * MIB);
  assert.equal(MAX_NEWSLETTER_BYTES, 4 * 1024);
});

test("readJsonBodyCapped: a body within the cap is parsed — exactly at the cap included", async () => {
  assert.deepEqual(await readJsonBodyCapped(withBody(JSON.stringify({ a: [1, 2] })), 1000), { ok: true, body: { a: [1, 2] } });

  const atCap = JSON.stringify("x".repeat(98)); // 100 bytes with its quotes
  assert.equal(new TextEncoder().encode(atCap).byteLength, 100);
  assert.deepEqual(await readJsonBodyCapped(withBody(atCap), 100), { ok: true, body: "x".repeat(98) });
  assert.deepEqual(await readJsonBodyCapped(withBody(atCap), 99), { ok: false, error: "payload_too_large" });
});

test("readJsonBodyCapped: a Content-Length over the cap is refused without reading the body", async () => {
  const request = withBody(JSON.stringify({ small: true }), { "Content-Length": "9000000" });
  assert.deepEqual(await readJsonBodyCapped(request, MAX_DRAFT_BYTES), { ok: false, error: "payload_too_large" });
  assert.equal(request.bodyUsed, false);
});

test("readJsonBodyCapped: a body over the cap is refused even with no Content-Length, or a false one", async () => {
  const big = JSON.stringify("x".repeat(MAX_DRAFT_BYTES)); // MAX_DRAFT_BYTES + 2 bytes
  assert.deepEqual(await readJsonBodyCapped(withBody(big), MAX_DRAFT_BYTES), { ok: false, error: "payload_too_large" });
  // The header is only a claim: the bytes that actually arrive are what count.
  assert.deepEqual(await readJsonBodyCapped(withBody(big, { "Content-Length": "10" }), MAX_DRAFT_BYTES), {
    ok: false,
    error: "payload_too_large",
  });
});

test("readJsonBodyCapped: the cap counts bytes, not characters", async () => {
  // 60 Greek letters are 60 characters but 120 bytes, plus 2 for the quotes.
  const greek = JSON.stringify("α".repeat(60));
  assert.equal(greek.length, 62);
  assert.deepEqual(await readJsonBodyCapped(withBody(greek), 100), { ok: false, error: "payload_too_large" });
  assert.deepEqual(await readJsonBodyCapped(withBody(greek), 122), { ok: true, body: "α".repeat(60) });
});

test("readJsonBodyCapped: a chunked upload is cut off at the cap, not read to the end", async () => {
  const { request, pulled } = streamedBody(new Uint8Array(1024).fill(0x20), 100_000);
  assert.deepEqual(await readJsonBodyCapped(request, 10 * 1024), { ok: false, error: "payload_too_large" });
  assert.ok(pulled() < 100, `read ${pulled()} chunks of 100000 — it should stop right after the cap`);
});

test("readJsonBodyCapped: multi-byte characters split across chunks still decode", async () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ name: "Καλημέρα" }));
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte)); // one byte per chunk
      controller.close();
    },
  });
  const request = new Request("https://example.test/api/draft", { method: "PUT", body: stream, duplex: "half" } as RequestInit);
  assert.deepEqual(await readJsonBodyCapped(request, 1000), { ok: true, body: { name: "Καλημέρα" } });
});

test("readJsonBodyCapped: malformed JSON, an empty body and a request with no body are invalid_json", async () => {
  assert.deepEqual(await readJsonBodyCapped(withBody("not json"), 1000), { ok: false, error: "invalid_json" });
  assert.deepEqual(await readJsonBodyCapped(withBody('{"a":'), 1000), { ok: false, error: "invalid_json" });
  assert.deepEqual(await readJsonBodyCapped(withBody(""), 1000), { ok: false, error: "invalid_json" });
  assert.deepEqual(await readJsonBodyCapped(req(), 1000), { ok: false, error: "invalid_json" });
});

test("readJsonBodyCapped: a Content-Length that is not a plain number is ignored — the bytes decide", async () => {
  for (const header of ["abc", "-5", "1e9", ""]) {
    assert.deepEqual(await readJsonBodyCapped(withBody("[1]", { "Content-Length": header }), 1000), { ok: true, body: [1] }, header);
  }
});

test("readBytesCapped: a body within the cap comes back byte for byte — exactly at the cap included, one more is null", async () => {
  const bytes = Uint8Array.from({ length: 300 }, (_, i) => i % 256);
  assert.deepEqual(await readBytesCapped(withBody(bytes), 1000), bytes);
  assert.deepEqual(await readBytesCapped(withBody(bytes), 300), bytes);
  assert.equal(await readBytesCapped(withBody(bytes), 299), null);
});

test("readBytesCapped: chunks are put back together in order", async () => {
  const parts = [Uint8Array.of(1, 2, 3), Uint8Array.of(4), Uint8Array.of(), Uint8Array.of(5, 6)];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const part of parts) controller.enqueue(part);
      controller.close();
    },
  });
  const request = new Request("https://example.test/api/forms/contact", { method: "POST", body: stream, duplex: "half" } as RequestInit);
  assert.deepEqual(await readBytesCapped(request, 100), Uint8Array.of(1, 2, 3, 4, 5, 6));
});

test("readBytesCapped: a Content-Length over the cap is refused without reading the body", async () => {
  const request = withBody("small", { "Content-Length": "9000000" });
  assert.equal(await readBytesCapped(request, MAX_DRAFT_BYTES), null);
  assert.equal(request.bodyUsed, false);
});

test("readBytesCapped: a body over the cap is refused with no Content-Length, or a false one", async () => {
  const big = new Uint8Array(2000);
  assert.equal(await readBytesCapped(withBody(big), 1000), null);
  assert.equal(await readBytesCapped(withBody(big, { "Content-Length": "10" }), 1000), null);
});

test("readBytesCapped: a chunked upload is cut off at the cap, not read to the end", async () => {
  const { request, pulled } = streamedBody(new Uint8Array(1024).fill(0x20), 100_000);
  assert.equal(await readBytesCapped(request, 10 * 1024), null);
  assert.ok(pulled() < 100, `read ${pulled()} chunks of 100000 — it should stop right after the cap`);
});

test("readBytesCapped: no body, or an empty one, is zero bytes; a Content-Length that is not a plain number is ignored", async () => {
  assert.deepEqual(await readBytesCapped(req(), 1000), new Uint8Array(0));
  assert.deepEqual(await readBytesCapped(withBody(""), 1000), new Uint8Array(0));
  for (const header of ["abc", "-5", "1e9", ""]) {
    assert.deepEqual(await readBytesCapped(withBody("hi", { "Content-Length": header }), 1000), Uint8Array.of(104, 105), header);
  }
});
