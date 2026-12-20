import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { mediaSizesOf } from "@/lib/media-sizes";
import { withMediaSizes } from "./media-sizes";
import { createSite, listSiteMedia, writeSiteMedia } from "./sites";

/** A temp sites root with one blank site, `RESTORIA_SITES_DIR` pointing at it for the test. */
function blankSite(t: TestContext): { slug: string; mediaDir: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-sizes-"));
  const root = join(base, "sites");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  createSite({ slug: "sized", displayName: "Sized", source: { kind: "blank", vertical: "doctor" } });
  const mediaDir = join(root, "sized", "content", "media");
  mkdirSync(mediaDir, { recursive: true });
  return { slug: "sized", mediaDir };
}

const upload = (slug: string, path: string, type: string, bytes: Buffer) =>
  writeSiteMedia(slug, [{ path, dataUrl: `data:${type};base64,${bytes.toString("base64")}` }]);

test("withMediaSizes: an uploaded photo's width and height come from its file, the upright size the build records", async (t) => {
  const { slug } = blankSite(t);
  const portrait = await sharp({ create: { width: 240, height: 300, channels: 4, background: "#c4553a" } }).png().toBuffer();
  // Stored 400x200 and turned a quarter by EXIF: it shows 200x400.
  const turned = await sharp({ create: { width: 400, height: 200, channels: 3, background: "#336699" } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  upload(slug, "content/media/e2e/portrait.png", "image/png", portrait);
  upload(slug, "content/media/e2e/turned.jpg", "image/jpeg", turned);
  const listed = listSiteMedia(slug);
  assert.deepEqual(listed.map((entry) => [entry.width, entry.height]), [[null, null], [null, null]], "the plain listing knows no size");

  const sized = await withMediaSizes(slug, listed);
  const byPath = Object.fromEntries(sized.map((entry) => [entry.path, [entry.width, entry.height]]));
  assert.deepEqual(byPath, { "content/media/e2e/portrait.png": [240, 300], "content/media/e2e/turned.jpg": [200, 400] });
  assert.deepEqual(mediaSizesOf(sized), {
    "content/media/e2e/portrait.png": { width: 240, height: 300 },
    "content/media/e2e/turned.jpg": { width: 200, height: 400 },
  });
});

test("withMediaSizes: no photo stays open after its size is read, so the site's folder can still be moved (a WebP on Windows)", async (t) => {
  const { slug, mediaDir } = blankSite(t);
  const photo = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#336699" } }).webp().toBuffer();
  upload(slug, "content/media/client/gallery.webp", "image/webp", photo);

  const sized = await withMediaSizes(slug, listSiteMedia(slug));
  assert.deepEqual(sized.map((entry) => [entry.width, entry.height]), [[64, 48]]);

  // Windows refuses to rename a folder that holds an open file: what a move to the trash does.
  const siteDir = dirname(dirname(mediaDir));
  assert.doesNotThrow(() => renameSync(siteDir, `${siteDir}-moved`));
});

test("withMediaSizes: a size written in _index.json stays, per field; an SVG and an unreadable file stay unsized, and nothing throws", async (t) => {
  const { slug, mediaDir } = blankSite(t);
  const photo = await sharp({ create: { width: 120, height: 90, channels: 3, background: "#ffffff" } }).png().toBuffer();
  upload(slug, "content/media/a.png", "image/png", photo);
  upload(slug, "content/media/b.png", "image/png", photo);
  writeFileSync(join(mediaDir, "broken.png"), "not a picture");
  writeFileSync(join(mediaDir, "logo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>');
  writeFileSync(join(mediaDir, "_index.json"), JSON.stringify({ "content/media/a.png": { width: 1000 } }));

  const sized = await withMediaSizes(slug, listSiteMedia(slug));
  const byPath = Object.fromEntries(sized.map((entry) => [entry.path, [entry.width, entry.height]]));
  assert.deepEqual(byPath["content/media/a.png"], [1000, 90], "the authored width stays, the height is read");
  assert.deepEqual(byPath["content/media/b.png"], [120, 90]);
  assert.deepEqual(byPath["content/media/broken.png"], [null, null]);
  assert.deepEqual(byPath["content/media/logo.svg"], [null, null]);
  assert.deepEqual(Object.keys(mediaSizesOf(sized)).sort(), ["content/media/a.png", "content/media/b.png"]);
});

test("withMediaSizes: a file's header is read once per version of the file, and again after it is rewritten", async (t) => {
  const { slug, mediaDir } = blankSite(t);
  const photo = await sharp({ create: { width: 120, height: 90, channels: 3, background: "#ffffff" } }).png().toBuffer();
  const names = ["a", "b", "c", "d", "e", "f"].map((letter) => `content/media/${letter}.png`);
  for (const path of names) upload(slug, path, "image/png", photo);
  const reads: string[] = [];
  const reader = async (file: string) => {
    reads.push(file);
    return { width: 7, height: 5 };
  };

  const first = await withMediaSizes(slug, listSiteMedia(slug), reader);
  assert.equal(reads.length, names.length, "every new file is read once (in chunks of four)");
  assert.deepEqual(first.map((entry) => [entry.width, entry.height]), names.map(() => [7, 5]));

  await withMediaSizes(slug, listSiteMedia(slug), reader);
  assert.equal(reads.length, names.length, "an unchanged file is not read again");

  const rewritten = join(mediaDir, "c.png");
  const later = new Date(Date.now() + 60_000);
  utimesSync(rewritten, later, later);
  await withMediaSizes(slug, listSiteMedia(slug), reader);
  assert.equal(reads.length, names.length + 1, "a new modified time reads that file again");
  assert.equal(reads.at(-1), rewritten);

  writeFileSync(rewritten, Buffer.concat([photo, Buffer.alloc(8)]));
  await withMediaSizes(slug, listSiteMedia(slug), reader);
  assert.equal(reads.length, names.length + 2, "a new size reads that file again");
});
