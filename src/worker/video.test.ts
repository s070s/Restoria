import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import worker from "./index";
import { isVideoPath, MAX_CACHED_BYTES, rememberFile, VIDEO_PREFIXES } from "./video";

/**
 * The video route, driven through the Worker's own `fetch` so that its place at the very start of the handler is
 * part of what is tested. `ASSETS` is a fake with a `fetch`, as the other Worker tests fake their bindings.
 * The module keeps the files it has read per ETag, so every test that reads a file uses ETags of its own.
 */
type WorkerEnv = Parameters<typeof worker.fetch>[1];
type AssetsFetch = (request: Request) => Promise<Response>;

const envWith = (assets: AssetsFetch) => ({ ASSETS: { fetch: assets } }) as unknown as WorkerEnv;

const BYTES = Uint8Array.from({ length: 100 }, (_, i) => i);
const ETAG = '"abc123"';
const URL_720 = "https://example.com/images/video/intro-720.mp4";
const get = (headers: Record<string, string> = {}, method = "GET", url = URL_720) => new Request(url, { method, headers });

const read = async (res: Response): Promise<number[]> => Array.from(new Uint8Array(await res.arrayBuffer()));
const range = (start: number, end: number) => Array.from(BYTES.subarray(start, end + 1));

/** What the assets binding really returns inside a Worker: the whole file, no Content-Length, an ETag. */
const bare = (etag: string, bytes: Uint8Array = BYTES) =>
  new Response(bytes.slice(), { status: 200, headers: { "Content-Type": "video/mp4", ETag: etag } });

test("a range request is answered from the whole file with 206, forwarding only If-None-Match", async () => {
  const seen: Request[] = [];
  const env = envWith(async (request) => (seen.push(request), bare('"worker-1"')));
  const res = await worker.fetch(get({ Range: "bytes=10-19", "If-None-Match": '"zzz"', Cookie: "a=b" }), env);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].method, "GET");
  assert.equal(seen[0].headers.get("Range"), null, "Range is not forwarded: the assets service would ignore it");
  assert.equal(seen[0].headers.get("If-None-Match"), '"zzz"');
  assert.equal(seen[0].headers.get("Cookie"), null);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("Content-Range"), "bytes 10-19/100");
  assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=86400");
  assert.deepEqual(await read(res), range(10, 19));
});

test("the file is kept per ETag: later ranges reuse it, a new ETag reads the new file", async () => {
  const cached = envWith(async () => bare('"worker-2"'));
  assert.deepEqual(await read(await worker.fetch(get({ Range: "bytes=0-4" }), cached)), range(0, 4));

  // same ETag, but the service would now deliver different bytes: the kept whole file is what gets sliced
  const garbage = new Uint8Array(100).fill(255);
  const sameEtag = envWith(async () => bare('"worker-2"', garbage));
  assert.deepEqual(await read(await worker.fetch(get({ Range: "bytes=0-4" }), sameEtag)), range(0, 4), "served from the kept file");

  // a replaced file has a new ETag and is read again
  const replaced = envWith(async () => bare('"worker-3"', garbage));
  assert.deepEqual(await read(await worker.fetch(get({ Range: "bytes=0-4" }), replaced)), [255, 255, 255, 255, 255]);
});

test("the kept files are capped by their total bytes: the oldest go first, a file over the cap is never kept", () => {
  const blob = (size: number) => new Blob([new Uint8Array(size)]);
  const kept = new Map<string, Blob>();
  for (const name of ["a", "b", "c"]) rememberFile(kept, name, blob(100), 300);
  assert.deepEqual([...kept.keys()], ["a", "b", "c"], "300 bytes fit in 300");

  rememberFile(kept, "d", blob(100), 300);
  assert.deepEqual([...kept.keys()], ["b", "c", "d"], "a fourth file pushes the oldest out");

  rememberFile(kept, "e", blob(250), 300);
  assert.deepEqual([...kept.keys()], ["e"], "one big file may push out several small ones");

  rememberFile(kept, "huge", blob(301), 300);
  assert.deepEqual([...kept.keys()], ["e"], "a file over the cap is not kept, and nothing is thrown out for it");

  rememberFile(kept, "e", blob(250), 300);
  assert.deepEqual([...kept.keys()], ["e"], "keeping the same ETag again does not count it twice");
  assert.ok(MAX_CACHED_BYTES >= 25 * 1024 * 1024, "the cap holds at least one asset of the 25 MiB limit");
  assert.ok(MAX_CACHED_BYTES <= 64 * 1024 * 1024, "and leaves most of the isolate's 128 MB free");
});

test("a later range request for a kept file is sliced from the kept bytes, not read again", async () => {
  const fill = (n: number) => new Uint8Array(100).fill(n);
  const serve = (etag: string, n: number) => envWith(async () => bare(etag, fill(n)));
  const first = async (etag: string, n: number) => (await read(await worker.fetch(get({ Range: "bytes=0-0" }), serve(etag, n))))[0];
  assert.equal(await first('"kept-1"', 1), 1);
  assert.equal(await first('"kept-1"', 99), 1, "the service now hands over other bytes: the kept file is sliced");
});

test("a request without Range is streamed straight through with Accept-Ranges", async () => {
  const seen: Request[] = [];
  const env = envWith(async (request) => (seen.push(request), bare('"worker-4"')));
  const res = await worker.fetch(get(), env);
  assert.equal(seen.length, 1);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Accept-Ranges"), "bytes");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=86400");
  assert.deepEqual(await read(res), range(0, 99));
});

test("Range answers: a range past the end is 416, a stale If-Range is the whole file, HEAD has no body", async () => {
  const env = envWith(async () => bare('"worker-5"'));

  const past = await worker.fetch(get({ Range: "bytes=500-" }), env);
  assert.equal(past.status, 416);
  assert.equal(past.headers.get("Content-Range"), "bytes */100");
  assert.equal((await past.arrayBuffer()).byteLength, 0);

  const stale = await worker.fetch(get({ Range: "bytes=0-9", "If-Range": '"old"' }), env);
  assert.equal(stale.status, 200);
  assert.deepEqual(await read(stale), range(0, 99));
  const current = await worker.fetch(get({ Range: "bytes=0-9", "If-Range": '"worker-5"' }), env);
  assert.equal(current.status, 206);

  const seen: Request[] = [];
  const headEnv = envWith(async (request) => (seen.push(request), bare('"worker-5"')));
  const head = await worker.fetch(get({ Range: "bytes=10-19" }, "HEAD"), headEnv);
  assert.equal(head.status, 206);
  assert.equal(head.headers.get("Content-Range"), "bytes 10-19/100");
  assert.equal(head.headers.get("Content-Length"), "10");
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const headWhole = await worker.fetch(get({}, "HEAD"), headEnv);
  assert.equal(headWhole.status, 200);
  assert.equal((await headWhole.arrayBuffer()).byteLength, 0);
  assert.ok(seen.every((request) => request.method === "GET"), "the assets service is always asked with GET, for the whole file");
});

test("a 304 keeps the video's Cache-Control, a 404 comes back untouched; other methods go straight to the assets service", async () => {
  const notModified = new Response(null, { status: 304, headers: { ETag: ETAG, "Cache-Control": "public, max-age=0, must-revalidate" } });
  const revalidated = await worker.fetch(get({ Range: "bytes=0-1", "If-None-Match": ETAG }), envWith(async () => notModified));
  assert.equal(revalidated.status, 304);
  assert.equal(revalidated.headers.get("ETag"), ETAG);
  assert.equal(revalidated.headers.get("Cache-Control"), "public, max-age=86400");

  const missing = new Response("nope", { status: 404 });
  assert.equal(await worker.fetch(get({ Range: "bytes=0-1" }), envWith(async () => missing)), missing);

  const seen: Request[] = [];
  const post = new Request("https://example.com/images/video/x.mp4", { method: "POST", body: "x" });
  const res = await worker.fetch(post, envWith(async (request) => (seen.push(request), new Response("no", { status: 405 }))));
  assert.equal(res.status, 405);
  assert.equal(seen.length, 1);
  assert.equal(seen[0], post, "the very same request, untouched");
});

test("a failing assets service gives 502 with an empty body, for a Range request and a plain GET (AUD-05-d-004)", async () => {
  const env = envWith(async () => {
    throw new TypeError("x");
  });
  const logged: string[] = [];
  const originalError = console.error;
  console.error = (...args: unknown[]) => void logged.push(args.join(" "));
  try {
    for (const headers of [{ Range: "bytes=0-9" }, {}] as Record<string, string>[]) {
      const res = await worker.fetch(get(headers), env);
      assert.equal(res.status, 502);
      assert.equal((await res.arrayBuffer()).byteLength, 0);
    }
  } finally {
    console.error = originalError;
  }
  assert.deepEqual(logged, ["[video] the assets service failed: error=TypeError", "[video] the assets service failed: error=TypeError"]);
});

// ---- what the route must not touch --------------------------------------------------------------

test("a path outside the video prefix goes to the assets service untouched, and /api/* is not the video route's business", async () => {
  const seen: Request[] = [];
  const env = envWith(async (request) => (seen.push(request), new Response("asset", { status: 200 })));

  const page = get({ Range: "bytes=0-1" }, "GET", "https://example.com/en/about");
  assert.equal((await worker.fetch(page, env)).status, 200);
  const image = get({ Range: "bytes=0-1" }, "GET", "https://example.com/images/logo.png");
  await worker.fetch(image, env);
  assert.equal(seen.length, 2);
  assert.equal(seen[0], page, "the very same request, Range and all: no byte-range handling outside the prefix");
  assert.equal(seen[1], image);

  seen.length = 0;
  for (const url of [
    "https://example.com/api/nothing-here",
    "https://example.com/api/images/video/intro-720.mp4",
    "https://example.com/images/video/../../api/nothing-here", // the URL parser resolves the dots: this IS /api/nothing-here
  ]) {
    const res = await worker.fetch(get({ Range: "bytes=0-1" }, "GET", url), env);
    assert.equal(res.status, 404, url);
    assert.deepEqual(await res.json(), { error: "not_found" }, url);
  }
  assert.equal(seen.length, 0, "an /api/* request never reaches the assets service, and never the video route");
});

test("the media library's videos get byte ranges too: /media/video/ is a video prefix, a sibling is not", async () => {
  assert.deepEqual([...VIDEO_PREFIXES], ["/images/video/", "/media/video/"]);
  assert.equal(isVideoPath("/media/video/clip.mp4"), true);
  assert.equal(isVideoPath("/media/clip.mp4"), false);
  assert.equal(isVideoPath("/media/videos/clip.mp4"), false);
  const env = envWith(async () => bare('"media-video-1"'));
  const res = await worker.fetch(get({ Range: "bytes=10-19" }, "GET", "https://example.com/media/video/clip.mp4"), env);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("Content-Range"), "bytes 10-19/100");
  assert.deepEqual(await read(res), range(10, 19));
});

test("every video prefix is a directory, as its wrangler.jsonc glob is: a sibling folder or the bare name is not the route", async () => {
  assert.equal(VIDEO_PREFIXES[0], "/images/video/");
  const seen: Request[] = [];
  const env = envWith(async (request) => (seen.push(request), new Response("asset", { status: 200 })));
  const siblings = ["https://example.com/images/videos/intro.mp4", "https://example.com/images/video"];
  for (const url of siblings) {
    const request = get({ Range: "bytes=0-1" }, "GET", url);
    assert.equal((await worker.fetch(request, env)).status, 200, url);
    assert.equal(seen.at(-1), request, url + " goes to the assets service as it came");
  }
  assert.equal(seen.length, siblings.length);
});

// ---- wrangler.jsonc: code and config cannot drift apart --------------------------------------------

/** `wrangler.jsonc` as an object: comments and trailing commas removed, the contents of strings left alone. */
function parseJsonc(text: string): Record<string, unknown> {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      out += text.slice(i, end + 1);
      i = end + 1;
    } else if (char === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (char === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
    } else {
      out += char;
      i++;
    }
  }
  return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1")) as Record<string, unknown>;
}

test("wrangler.jsonc sends /api/* and the video prefixes through the Worker, and nothing else", () => {
  const config = parseJsonc(readFileSync(join(process.cwd(), "wrangler.jsonc"), "utf8"));
  const assets = config.assets as Record<string, unknown>;
  assert.deepEqual(assets.run_worker_first, ["/api/*", ...VIDEO_PREFIXES.map((prefix) => `${prefix}*`)]);
  assert.equal(assets.binding, "ASSETS", "the binding the video route reads");
  assert.equal(config.main, "src/worker/index.ts");
});

test("the wrangler.jsonc reader really strips comments (a `//` inside a string is not one) and trailing commas", () => {
  const parsed = parseJsonc('// a comment\n{ /* block */ "a": "https://example.com/x", "b": [1, 2,], // tail\n "c": { "d": true, }, }\n');
  assert.deepEqual(parsed, { a: "https://example.com/x", b: [1, 2], c: { d: true } });
});
