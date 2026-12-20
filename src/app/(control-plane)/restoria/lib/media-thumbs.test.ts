import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { THUMB_WIDTH } from "@/lib/media-thumb";
import { GET } from "../sites/[slug]/media/[...path]/route";
import { clearResizedCache, fileStamp, isNotModified, mediaFileResponse } from "./media-thumbs";
import { MEDIA_CACHE_CONTROL } from "./route-guards";
import { createSite, siteDir } from "./sites";

/**
 * The local media route with `?w=` (audit 37 B-2/E-10): resized photos, a short private cache with ETag and
 * Last-Modified, a 304 for a copy that is still current, and the same path safety as before. Sites live in a
 * temp `RESTORIA_SITES_DIR`; the photo is made by `sharp` itself.
 */

const SLUG = "dr-thumbs";
const HOST = { Host: "127.0.0.1:3200" };

/** A 2000×1000 JPEG. */
function photo(): Promise<Buffer> {
  return sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 200, g: 120, b: 40 } } }).jpeg().toBuffer();
}

/** A temp sites root with one blank site holding `content/media/photo.jpg`, `logo.svg` and `anim.gif`. */
async function siteWithPhoto(t: TestContext): Promise<string> {
  const base = mkdtempSync(join(tmpdir(), "restoria-thumbs-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  clearResizedCache();
  createSite({ slug: SLUG, displayName: "Thumbs", source: { kind: "blank", vertical: "doctor" } });
  const media = join(siteDir(SLUG), "content", "media");
  mkdirSync(media, { recursive: true });
  writeFileSync(join(media, "photo.jpg"), await photo());
  writeFileSync(join(media, "logo.svg"), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  writeFileSync(join(base, "secret.jpg"), await photo());
  return join(media, "photo.jpg");
}

function get(path: string[], query = "", headers: Record<string, string> = {}): Promise<Response> {
  const url = `http://127.0.0.1:3200/restoria/sites/${SLUG}/media/${path.join("/")}${query}`;
  const ctx = { params: Promise.resolve({ slug: SLUG, path }) } as Parameters<typeof GET>[1];
  return GET(new Request(url, { headers: { ...HOST, ...headers } }), ctx);
}

async function widthOf(response: Response): Promise<number | undefined> {
  const bytes = Buffer.from(await response.arrayBuffer());
  return (await sharp(bytes).metadata()).width;
}

test("?w=320 answers a JPEG 320 pixels wide, briefly cacheable, with an ETag naming that width", async (t) => {
  await siteWithPhoto(t);
  const response = await get(["photo.jpg"], `?w=${THUMB_WIDTH}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "image/jpeg");
  assert.equal(response.headers.get("Cache-Control"), MEDIA_CACHE_CONTROL);
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.match(response.headers.get("ETag") ?? "", /^W\/".+-320"$/);
  assert.ok(response.headers.get("Last-Modified"));
  assert.equal(await widthOf(response), THUMB_WIDTH);
  // Asked again: the same bytes from memory, the same ETag.
  const again = await get(["photo.jpg"], `?w=${THUMB_WIDTH}`);
  assert.equal(again.headers.get("ETag"), response.headers.get("ETag"));
  assert.equal(await widthOf(again), THUMB_WIDTH);
});

test("without ?w= the original is served, now with an ETag and a short private cache", async (t) => {
  await siteWithPhoto(t);
  const response = await get(["photo.jpg"]);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), MEDIA_CACHE_CONTROL);
  assert.match(response.headers.get("ETag") ?? "", /-o"$/);
  assert.equal(await widthOf(response), 2000);
});

test("a copy that is still current gets a 304 without a body; a changed file gets the new bytes", async (t) => {
  const file = await siteWithPhoto(t);
  const first = await get(["photo.jpg"], "?w=320");
  const etag = first.headers.get("ETag") ?? "";
  const lastModified = first.headers.get("Last-Modified") ?? "";
  const unchanged = await get(["photo.jpg"], "?w=320", { "If-None-Match": etag });
  assert.equal(unchanged.status, 304);
  assert.equal(await unchanged.text(), "");
  assert.equal(unchanged.headers.get("ETag"), etag);
  assert.equal((await get(["photo.jpg"], "?w=320", { "If-Modified-Since": lastModified })).status, 304);
  // Another width is another version.
  assert.equal((await get(["photo.jpg"], "?w=1600", { "If-None-Match": etag })).status, 200);

  utimesSync(file, new Date(), new Date(Date.now() + 5000));
  const changed = await get(["photo.jpg"], "?w=320", { "If-None-Match": etag });
  assert.equal(changed.status, 200);
  assert.notEqual(changed.headers.get("ETag"), etag);
});

test("a width off the list is refused, and an SVG or a missing file is not resized", async (t) => {
  await siteWithPhoto(t);
  for (const query of ["?w=321", "?w=", "?w=0320", "?w=320&w=1600x", "?w=abc"]) {
    const response = await get(["photo.jpg"], query);
    if (query === "?w=320&w=1600x") {
      // `searchParams.get` reads the first one: the route answers as for ?w=320.
      assert.equal(response.status, 200, query);
      continue;
    }
    assert.equal(response.status, 400, query);
    assert.deepEqual(await response.json(), { error: "invalid_request" });
  }
  const svg = await get(["logo.svg"], "?w=320");
  assert.equal(svg.status, 200);
  assert.equal(svg.headers.get("Content-Type"), "image/svg+xml");
  assert.equal(svg.headers.get("Content-Security-Policy"), "default-src 'none'; style-src 'unsafe-inline'");
  assert.match(svg.headers.get("ETag") ?? "", /-o"$/, "served as it is");
  assert.equal((await get(["missing.jpg"], "?w=320")).status, 404);
});

test("path safety is as strict with ?w= as without: nothing outside the site's media is reachable", async (t) => {
  await siteWithPhoto(t);
  const escapes = [
    ["..", "content.json"],
    ["..", "..", "..", "secret.jpg"],
    ["%2e%2e", "%2e%2e", "%2e%2e", "secret.jpg"],
    ["..%2f..%2f..%2fsecret.jpg"],
    ["a\\..\\..\\secret.jpg"],
    ["C:", "secret.jpg"],
    ["photo.jpg%00.png"],
    [],
  ];
  for (const path of escapes) {
    for (const query of ["", "?w=320"]) {
      const response = await get(path, query);
      assert.equal(response.status, 404, `${JSON.stringify(path)} ${query}`);
    }
  }
});

test("the guard still runs first: a foreign Host or a cross-site read is refused before any file is read", async (t) => {
  await siteWithPhoto(t);
  const ctx = { params: Promise.resolve({ slug: SLUG, path: ["photo.jpg"] }) } as Parameters<typeof GET>[1];
  const foreign = await GET(new Request(`http://127.0.0.1:3200/x?w=320`, { headers: { Host: "evil.example" } }), ctx);
  assert.equal(foreign.status, 403);
  const crossSite = await GET(new Request(`http://127.0.0.1:3200/x?w=320`, { headers: { ...HOST, "Sec-Fetch-Site": "cross-site" } }), ctx);
  assert.equal(crossSite.status, 403);
});

test("isNotModified: If-None-Match lists and weak tags match; a stale If-Modified-Since does not", async (t) => {
  const file = await siteWithPhoto(t);
  const stamp = fileStamp(file, 320);
  const bare = stamp.etag.replace(/^W\//, "");
  const request = (headers: Record<string, string>) => new Request("http://127.0.0.1:3200/", { headers });
  assert.ok(isNotModified(request({ "If-None-Match": `"other", ${bare}` }), stamp));
  assert.ok(isNotModified(request({ "If-None-Match": "*" }), stamp));
  assert.ok(!isNotModified(request({ "If-None-Match": '"other"' }), stamp));
  assert.ok(!isNotModified(request({ "If-Modified-Since": "Thu, 01 Jan 1970 00:00:00 GMT" }), stamp));
  assert.ok(!isNotModified(request({ "If-Modified-Since": "not a date" }), stamp));
  assert.ok(!isNotModified(request({}), stamp));
  // If-None-Match wins over If-Modified-Since, as HTTP says.
  assert.ok(!isNotModified(request({ "If-None-Match": '"other"', "If-Modified-Since": stamp.lastModified }), stamp));
});

test("a photo sharp cannot read is served as it is", async (t) => {
  const file = await siteWithPhoto(t);
  writeFileSync(file, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]));
  const response = await mediaFileResponse(new Request("http://127.0.0.1:3200/"), file, 320);
  assert.equal(response.status, 200);
  assert.equal(Buffer.from(await response.arrayBuffer()).length, 6);
  assert.match(response.headers.get("ETag") ?? "", /-o"$/);
});
