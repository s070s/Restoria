import assert from "node:assert/strict";
import { test } from "node:test";
import { parseByteRange, passThrough, rangeResponse } from "@/lib/http-range";

// ---- parseByteRange --------------------------------------------------------------------------

test("parseByteRange: one satisfiable range, both ends inclusive, the end clamped to the last byte", () => {
  assert.deepEqual(parseByteRange("bytes=0-99", 1000), { kind: "partial", start: 0, end: 99 });
  assert.deepEqual(parseByteRange("bytes=10-10", 1000), { kind: "partial", start: 10, end: 10 });
  assert.deepEqual(parseByteRange("bytes=900-5000", 1000), { kind: "partial", start: 900, end: 999 });
  assert.deepEqual(parseByteRange("bytes=0-", 1000), { kind: "partial", start: 0, end: 999 });
  assert.deepEqual(parseByteRange("bytes=999-", 1000), { kind: "partial", start: 999, end: 999 });
  assert.deepEqual(parseByteRange("  BYTES=5-9 ", 1000), { kind: "partial", start: 5, end: 9 });
});

test("parseByteRange: a suffix range is the last N bytes, all of them when N exceeds the size", () => {
  assert.deepEqual(parseByteRange("bytes=-100", 1000), { kind: "partial", start: 900, end: 999 });
  assert.deepEqual(parseByteRange("bytes=-5000", 1000), { kind: "partial", start: 0, end: 999 });
  assert.deepEqual(parseByteRange("bytes=-1", 1000), { kind: "partial", start: 999, end: 999 });
});

test("parseByteRange: a range that starts past the end (or an empty suffix) is unsatisfiable", () => {
  assert.deepEqual(parseByteRange("bytes=1000-", 1000), { kind: "unsatisfiable" });
  assert.deepEqual(parseByteRange("bytes=2000-3000", 1000), { kind: "unsatisfiable" });
  assert.deepEqual(parseByteRange("bytes=-0", 1000), { kind: "unsatisfiable" });
  assert.deepEqual(parseByteRange("bytes=0-", 0), { kind: "unsatisfiable" });
});

test("parseByteRange: absent, foreign-unit, multi-range and malformed headers are ignored (serve the whole file)", () => {
  for (const header of [null, "", "items=0-5", "bytes=0-1,5-6", "bytes=", "bytes=-", "bytes=a-b", "bytes=5-1", "0-5", "bytes 0-5", "bytes=1-2-3"]) {
    assert.deepEqual(parseByteRange(header, 1000), { kind: "none" }, String(header));
  }
});

// ---- rangeResponse ---------------------------------------------------------------------------

const BYTES = Uint8Array.from({ length: 100 }, (_, i) => i);
const FILE = new Blob([BYTES]);
const ETAG = '"abc123"';
const META = () => new Headers({ "Content-Type": "video/mp4", ETag: ETAG, "X-Robots-Tag": "noindex" });
const get = (headers: Record<string, string> = {}, method = "GET") =>
  new Request("https://example.com/images/video/intro-720.mp4", { method, headers });

const read = async (res: Response): Promise<number[]> => Array.from(new Uint8Array(await res.arrayBuffer()));
const range = (start: number, end: number) => Array.from(BYTES.subarray(start, end + 1));

test("rangeResponse: no usable Range gives the whole file with 200, its length and Accept-Ranges", async () => {
  const res = rangeResponse(get(), FILE, META());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  assert.equal(res.headers.get("Content-Length"), "100");
  assert.equal(res.headers.get("X-Robots-Tag"), "noindex", "the upstream headers are kept");
  assert.deepEqual(await read(res), range(0, 99));
});

test("rangeResponse: a range gives 206, Content-Range, the exact length and the exact bytes", async () => {
  const res = rangeResponse(get({ Range: "bytes=10-19" }), FILE, META());
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("Content-Range"), "bytes 10-19/100");
  assert.equal(res.headers.get("Content-Length"), "10");
  assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  assert.equal(res.headers.get("Content-Type"), "video/mp4");
  assert.equal(res.headers.get("ETag"), ETAG);
  assert.deepEqual(await read(res), range(10, 19));
});

test("rangeResponse: open-ended, suffix and clamped ranges", async () => {
  const open = rangeResponse(get({ Range: "bytes=90-" }), FILE, META());
  assert.equal(open.headers.get("Content-Range"), "bytes 90-99/100");
  assert.deepEqual(await read(open), range(90, 99));

  const suffix = rangeResponse(get({ Range: "bytes=-5" }), FILE, META());
  assert.equal(suffix.headers.get("Content-Range"), "bytes 95-99/100");
  assert.deepEqual(await read(suffix), range(95, 99));

  const clamped = rangeResponse(get({ Range: "bytes=0-9999" }), FILE, META());
  assert.equal(clamped.status, 206);
  assert.equal(clamped.headers.get("Content-Range"), "bytes 0-99/100");
  assert.equal(clamped.headers.get("Content-Length"), "100");
  assert.deepEqual(await read(clamped), range(0, 99));
});

test("rangeResponse: Safari's first probe, bytes=0-1, is a 2-byte 206", async () => {
  const res = rangeResponse(get({ Range: "bytes=0-1" }), FILE, META());
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("Content-Range"), "bytes 0-1/100");
  assert.equal(res.headers.get("Content-Length"), "2");
  assert.deepEqual(await read(res), [0, 1]);
});

test("rangeResponse: a range past the end is 416 with the size, no body, no length", async () => {
  const res = rangeResponse(get({ Range: "bytes=500-" }), FILE, META());
  assert.equal(res.status, 416);
  assert.equal(res.headers.get("Content-Range"), "bytes */100");
  assert.equal(res.headers.get("Content-Length"), null);
  assert.equal((await res.arrayBuffer()).byteLength, 0);
});

test("rangeResponse: a multi-range or malformed Range is ignored (whole file, 200)", async () => {
  for (const Range of ["bytes=0-1,5-6", "items=0-5", "bytes=9-2"]) {
    const res = rangeResponse(get({ Range }), FILE, META());
    assert.equal(res.status, 200, Range);
    assert.equal(res.headers.get("Content-Length"), "100");
    assert.deepEqual(await read(res), range(0, 99));
  }
});

test("rangeResponse: If-Range honours the range only for the current ETag", async () => {
  const fresh = rangeResponse(get({ Range: "bytes=0-9", "If-Range": ETAG }), FILE, META());
  assert.equal(fresh.status, 206);
  assert.deepEqual(await read(fresh), range(0, 9));
  for (const validator of ['"old"', "Wed, 21 Oct 2015 07:28:00 GMT"]) {
    const stale = rangeResponse(get({ Range: "bytes=0-9", "If-Range": validator }), FILE, META());
    assert.equal(stale.status, 200, validator);
    assert.deepEqual(await read(stale), range(0, 99));
  }
});

test("rangeResponse: HEAD gets the headers of the answer and no body", async () => {
  const whole = rangeResponse(get({}, "HEAD"), FILE, META());
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("Content-Length"), "100");
  assert.equal(whole.headers.get("Accept-Ranges"), "bytes");
  assert.equal((await whole.arrayBuffer()).byteLength, 0);

  const part = rangeResponse(get({ Range: "bytes=10-19" }, "HEAD"), FILE, META());
  assert.equal(part.status, 206);
  assert.equal(part.headers.get("Content-Length"), "10");
  assert.equal(part.headers.get("Content-Range"), "bytes 10-19/100");
  assert.equal((await part.arrayBuffer()).byteLength, 0);
});

test("rangeResponse: the cacheControl option replaces the upstream Cache-Control on every answer", () => {
  const options = { cacheControl: "public, max-age=86400" };
  const meta = () => {
    const headers = META();
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
    return headers;
  };
  const requests: Record<string, string>[] = [{}, { Range: "bytes=0-9" }, { Range: "bytes=500-" }];
  for (const headers of requests) {
    assert.equal(rangeResponse(get(headers), FILE, meta(), options).headers.get("Cache-Control"), "public, max-age=86400");
  }
});

// ---- passThrough -----------------------------------------------------------------------------

const upstream200 = () =>
  new Response(BYTES.slice(), { status: 200, headers: { "Content-Type": "video/mp4", ETag: ETAG, "Cache-Control": "public, max-age=0, must-revalidate" } });

test("passThrough: the whole body streamed as is, with Accept-Ranges and the replacement Cache-Control", async () => {
  const res = passThrough(get(), upstream200(), { cacheControl: "public, max-age=86400" });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=86400");
  assert.equal(res.headers.get("ETag"), ETAG);
  assert.deepEqual(await read(res), range(0, 99));
});

test("passThrough: HEAD has no body; a 404 or 500 is returned untouched", async () => {
  const head = passThrough(get({}, "HEAD"), upstream200());
  assert.equal(head.status, 200);
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  for (const status of [404, 500]) {
    const original = new Response("nope", { status });
    assert.equal(passThrough(get({ Range: "bytes=0-1" }), original), original, String(status));
  }
});

test("passThrough: a 304 keeps its validators and takes the replacement Cache-Control", () => {
  const notModified = () => new Response(null, { status: 304, headers: { ETag: ETAG, "Cache-Control": "public, max-age=0, must-revalidate" } });
  const res = passThrough(get({ "If-None-Match": ETAG }), notModified(), { cacheControl: "public, max-age=86400" });
  assert.equal(res.status, 304);
  assert.equal(res.headers.get("ETag"), ETAG);
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=86400");
  // nothing to replace it with: the upstream header stays
  assert.equal(passThrough(get({ "If-None-Match": ETAG }), notModified()).headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
});
