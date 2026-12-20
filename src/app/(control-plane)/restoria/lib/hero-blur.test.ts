import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import sharp from "sharp";
import { resolveHeroBlur } from "@/lib/doctor-hero";
import { isPhotoBytes } from "./client-form";
import { blurredCopy, HERO_BLUR_FOLDER, HERO_BLUR_SIGMA, HERO_BLUR_WIDTH, heroBlurPath } from "./hero-blur";

/** The size of the copy of a photo `width` × `height`: always 1920 wide, as high as the photo is at that width (the blur is made 480 wide and scaled up 4 times). */
function heroBlurSize(width: number, height: number): { width: number; height: number } {
  return { width: HERO_BLUR_WIDTH, height: Math.round((height * 480) / width) * 4 };
}
import { blurSitePhoto, settleHeroBlur } from "./hero-blur-site";
import { QUICKSTART_LIMITS } from "./quickstart-types";
import { parseBlurRequest } from "./site-requests";
import { createSite, listSiteMedia, readSite, readSiteMediaFile, replaceSiteMedia, resolveSiteFile, SiteError, writeSiteMedia } from "./sites";
import type { Doc } from "./quickstart-smart";

/**
 * The blurred copy of a photo behind the top section (DRK1112, RS-HERO-BLUR-BG): the copy has one fixed size and is a
 * real photo file, the same photo gives the same file, a site writes it into its own media, and the three props of the
 * section are settled after a file chose a strength.
 */

/** The most pixels the editor lets a photo have. */
const LIMIT = QUICKSTART_LIMITS.maxImagePixels;

/** A photo with sharp detail (a checker of coloured squares), as a JPEG. */
async function photo(width: number, height: number, square = 20): Promise<Buffer> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dark = (Math.floor(x / square) + Math.floor(y / square)) % 2 === 0;
      const at = (y * width + x) * 3;
      pixels[at] = dark ? 20 : 235;
      pixels[at + 1] = dark ? 40 : 225;
      pixels[at + 2] = dark ? 90 : 210;
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } }).jpeg({ quality: 90 }).toBuffer();
}

/** How much the neighbouring pixels of a photo differ: a sharp checker is high, a blurred one close to nothing. */
async function sharpness(bytes: Buffer): Promise<number> {
  const { data, info } = await sharp(bytes).greyscale().raw().toBuffer({ resolveWithObject: true });
  let total = 0;
  for (let at = 1; at < data.length; at += 1) total += Math.abs(data[at] - data[at - 1]);
  return total / (info.width * info.height);
}

test("heroBlurSize: always 1920 wide, as high as the photo is at that width, whatever the original", () => {
  assert.deepEqual(heroBlurSize(2400, 1800), { width: 1920, height: 1440 });
  assert.deepEqual(heroBlurSize(2400, 3200), { width: 1920, height: 2560 });
  assert.deepEqual(heroBlurSize(640, 360), { width: 1920, height: 1080 });
  assert.equal(HERO_BLUR_WIDTH, 1920);
});

test("blurredCopy: a fixed size, a real photo file, much smoother than the original, stronger blur smoother still, the same bytes again", async () => {
  const original = await photo(1500, 1000);
  const soft = await blurredCopy(original, "soft", LIMIT);
  const strong = await blurredCopy(original, "strong", LIMIT);
  for (const copy of [soft, strong]) {
    assert.ok(isPhotoBytes(copy), "passes the photo check of the file import");
    assert.deepEqual(copy.subarray(0, 3), Buffer.from([0xff, 0xd8, 0xff]), "a JPEG");
    const { width, height, format } = await sharp(copy).metadata();
    assert.deepEqual({ width, height, format }, { ...heroBlurSize(1500, 1000), format: "jpeg" });
    assert.ok(copy.length < 120 * 1024, `a light file (${copy.length} bytes)`);
  }
  const [before, afterSoft, afterStrong] = [await sharpness(original), await sharpness(soft), await sharpness(strong)];
  assert.ok(afterSoft < before / 5, `soft is smoother: ${afterSoft} vs ${before}`);
  assert.ok(afterStrong <= afterSoft, "strong is at least as smooth as soft");
  assert.ok(HERO_BLUR_SIGMA.strong > HERO_BLUR_SIGMA.soft);
  assert.deepEqual(await blurredCopy(original, "soft", LIMIT), soft, "the same photo and strength give the same bytes");
});

test("blurredCopy: a portrait photo and a small one get the same width; an upright turn from the camera is applied; unreadable bytes throw", async () => {
  const portrait = await blurredCopy(await photo(600, 900), "soft", LIMIT);
  assert.deepEqual(await sharp(portrait).metadata().then(({ width, height }) => ({ width, height })), heroBlurSize(600, 900));
  const small = await blurredCopy(await photo(200, 120, 10), "strong", LIMIT);
  assert.deepEqual(await sharp(small).metadata().then(({ width, height }) => ({ width, height })), heroBlurSize(200, 120));
  // EXIF orientation 6 (a camera held upright): the copy is the photo turned, so it is as high as the upright photo is.
  const turned = await sharp(await photo(300, 200)).withMetadata({ orientation: 6 }).jpeg().toBuffer();
  const upright = await sharp(await blurredCopy(turned, "soft", LIMIT)).metadata();
  assert.deepEqual({ width: upright.width, height: upright.height }, heroBlurSize(200, 300));
  await assert.rejects(() => blurredCopy(Buffer.from("not a photo at all"), "soft", LIMIT));
});

test("heroBlurPath: content/media/hero/<name>-blur-<level>.jpg, a safe name, nothing for a file that is no scalable photo", () => {
  assert.equal(heroBlurPath("content/media/gallery/gallery-01.jpg", "soft"), "content/media/hero/gallery-01-1439384b-blur-soft.jpg");
  assert.equal(heroBlurPath("content/media/Office Photo (2).PNG", "strong"), "content/media/hero/Office-Photo-2-1f693d47-blur-strong.jpg");
  assert.equal(heroBlurPath("content/media/a.webp", "soft"), "content/media/hero/a-c30eb2dd-blur-soft.jpg");
  assert.ok(heroBlurPath("content/media/x.jpg", "soft")?.startsWith(HERO_BLUR_FOLDER));
  assert.match(heroBlurPath(`content/media/${"long".repeat(40)}.jpg`, "strong") ?? "", /^content\/media\/hero\/[a-z0-9._-]{1,100}\.jpg$/i);
  assert.equal(heroBlurPath("content/media/logo.svg", "soft"), null);
  assert.equal(heroBlurPath("content/media/anim.gif", "soft"), null);
  assert.equal(heroBlurPath("public/images/a.jpg", "soft"), null);
  assert.match(heroBlurPath("content/media/πρόσωπο.jpg", "soft") ?? "", /^content\/media\/hero\/photo-[0-9a-f]{8}-blur-soft\.jpg$/, "a name with no Latin letter gets a plain one");
});

test("heroBlurPath: two photos with the same file name get two copies, the same path always the same name", () => {
  const gallery = heroBlurPath("content/media/gallery/office.jpg", "soft");
  const client = heroBlurPath("content/media/client/office.jpg", "soft");
  const spaced = heroBlurPath("content/media/Office Photo.png", "soft");
  assert.equal(gallery, "content/media/hero/office-696662a8-blur-soft.jpg");
  assert.equal(client, "content/media/hero/office-73032cb1-blur-soft.jpg");
  assert.equal(new Set([gallery, client, spaced]).size, 3, "no two of them share a copy");
  assert.equal(heroBlurPath("content/media/gallery/office.jpg", "soft"), gallery, "deterministic");
  assert.notEqual(heroBlurPath("content/media/gallery/office.jpg", "strong"), gallery, "the strength is in the name too");
  assert.equal(heroBlurPath("content/media//gallery/office.jpg", "soft"), gallery, "a doubled slash is the same path");
});

test("blurredCopy: a photo over the pixel limit is refused before sharp allocates; the limit is the file import's", async () => {
  const side = Math.ceil(Math.sqrt(QUICKSTART_LIMITS.maxImagePixels)) + 1;
  const huge = await sharp({ create: { width: side, height: side, channels: 3, background: "#808080" } }).png({ compressionLevel: 9 }).toBuffer();
  assert.ok(isPhotoBytes(huge) && huge.length < QUICKSTART_LIMITS.maxPhotoBytes, "a small file that decodes to more pixels than the limit");
  await assert.rejects(() => blurredCopy(huge, "soft", QUICKSTART_LIMITS.maxImagePixels), /pixel/i);
});

test("the strength: only soft and strong are a strength, anything else the photo as it is; the request names a photo and a strength", () => {
  assert.deepEqual(["none", "soft", "strong", "STRONG", "", null, undefined, 3, {}].map(resolveHeroBlur), ["none", "soft", "strong", "none", "none", "none", "none", "none", "none"]);
  assert.deepEqual(parseBlurRequest({ source: "content/media/a.jpg", level: "soft" }), { source: "content/media/a.jpg", level: "soft" });
  for (const body of [null, {}, { source: "content/media/a.jpg" }, { source: "", level: "soft" }, { source: "content/media/a.jpg", level: "none" }, { source: 4, level: "soft" }, { source: "x".repeat(301), level: "strong" }]) {
    assert.throws(() => parseBlurRequest(body), (error) => error instanceof SiteError && error.status === 400, JSON.stringify(body));
  }
});

// ---- a site's own media ---------------------------------------------------------------------------------------------------

/** A temp sites root with one blank site that holds a photo at `content/media/gallery/office.jpg`. */
async function siteWithPhoto(t: TestContext): Promise<{ slug: string; root: string; bytes: Buffer }> {
  const base = mkdtempSync(join(tmpdir(), "restoria-blur-"));
  const root = join(base, "sites");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  createSite({ slug: "blurry", displayName: "Blurry", source: { kind: "blank", vertical: "doctor" } });
  const bytes = await photo(1200, 800);
  writeSiteMedia("blurry", [{ path: "content/media/gallery/office.jpg", dataUrl: `data:image/jpeg;base64,${bytes.toString("base64")}` }]);
  return { slug: "blurry", root, bytes };
}

test("blurSitePhoto: writes content/media/hero/<name>-blur-<level>.jpg into the site, lists it, and asking again changes nothing", async (t) => {
  const { slug, root, bytes } = await siteWithPhoto(t);
  const first = await blurSitePhoto(slug, "content/media/gallery/office.jpg", "soft");
  assert.equal(first.path, "content/media/hero/office-696662a8-blur-soft.jpg");
  const file = join(root, slug, "content", "media", "hero", "office-696662a8-blur-soft.jpg");
  assert.ok(existsSync(file));
  const written = readFileSync(file);
  assert.ok(isPhotoBytes(written));
  assert.deepEqual(await sharp(written).metadata().then(({ width, height }) => ({ width, height })), heroBlurSize(1200, 800));
  const entry = first.media.find((item) => item.path === first.path);
  assert.equal(entry?.url, "/restoria/sites/blurry/media/hero/office-696662a8-blur-soft.jpg");
  assert.ok(first.media.some((item) => item.path === "content/media/gallery/office.jpg"), "the original stays in the library");
  assert.deepEqual(readFileSync(join(root, slug, "content", "media", "gallery", "office.jpg")), bytes, "the original is untouched");
  const again = await blurSitePhoto(slug, "content/media/gallery/office.jpg", "soft");
  assert.deepEqual(readFileSync(file), written);
  assert.equal(again.media.length, first.media.length);
  const strong = await blurSitePhoto(slug, "content/media/gallery/office.jpg", "strong");
  assert.equal(strong.path, "content/media/hero/office-696662a8-blur-strong.jpg");
  assert.ok(listSiteMedia(slug).some((item) => item.path === strong.path) && listSiteMedia(slug).some((item) => item.path === first.path));
  assert.equal(resolveSiteFile(slug, "media", ["hero", "office-696662a8-blur-soft.jpg"]), file, "served like any media file");
});

test("blurSitePhoto: two photos with the same file name in different folders keep two copies, neither overwrites the other", async (t) => {
  const { slug, root } = await siteWithPhoto(t);
  const other = await photo(900, 600, 40);
  writeSiteMedia(slug, [{ path: "content/media/client/office.jpg", dataUrl: `data:image/jpeg;base64,${other.toString("base64")}` }]);
  const first = await blurSitePhoto(slug, "content/media/gallery/office.jpg", "soft");
  const second = await blurSitePhoto(slug, "content/media/client/office.jpg", "soft");
  assert.notEqual(first.path, second.path);
  const bytesOf = (path: string) => readFileSync(join(root, slug, ...path.split("/")));
  assert.equal(await sharp(bytesOf(first.path)).metadata().then(({ height }) => height), heroBlurSize(1200, 800).height, "the first copy is still the first photo's");
  assert.equal(await sharp(bytesOf(second.path)).metadata().then(({ height }) => height), heroBlurSize(900, 600).height);
  assert.equal(listSiteMedia(slug).filter((item) => item.path.startsWith("content/media/hero/")).length, 2);
});

test("blurSitePhoto: bytes that are no photo, a file over the size cap and a photo over the pixel limit are 400 before sharp works on them", async (t) => {
  const { slug, root } = await siteWithPhoto(t);
  const refused = (error: unknown) => error instanceof SiteError && error.status === 400 && error.code === "invalid_media";
  const folder = join(root, slug, "content", "media", "gallery");
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "text.jpg"), "plain text named .jpg");
  await assert.rejects(() => blurSitePhoto(slug, "content/media/gallery/text.jpg", "soft"), refused);
  const oversized = Buffer.alloc(QUICKSTART_LIMITS.maxPhotoBytes + 1);
  oversized.set([0xff, 0xd8, 0xff]);
  writeFileSync(join(folder, "big.jpg"), oversized);
  await assert.rejects(() => blurSitePhoto(slug, "content/media/gallery/big.jpg", "soft"), refused);
  const side = Math.ceil(Math.sqrt(QUICKSTART_LIMITS.maxImagePixels)) + 1;
  writeFileSync(join(folder, "wide.png"), await sharp({ create: { width: side, height: side, channels: 3, background: "#808080" } }).png({ compressionLevel: 9 }).toBuffer());
  await assert.rejects(() => blurSitePhoto(slug, "content/media/gallery/wide.png", "soft"), refused);
  assert.equal(listSiteMedia(slug).some((item) => item.path.startsWith("content/media/hero/")), false, "no copy was written");
});

test("blurSitePhoto: a missing photo is 404, a file that is no scalable photo or no photo at all is 400, a path outside the media is refused", async (t) => {
  const { slug, root } = await siteWithPhoto(t);
  const refused = (status: number) => (error: unknown) => error instanceof SiteError && error.status === status;
  await assert.rejects(() => blurSitePhoto(slug, "content/media/gallery/missing.jpg", "soft"), refused(404));
  await assert.rejects(() => blurSitePhoto(slug, "content/media/logo.svg", "soft"), refused(400));
  await assert.rejects(() => blurSitePhoto(slug, "../../etc/passwd.jpg", "soft"), refused(400));
  await assert.rejects(() => blurSitePhoto(slug, "content/media/gallery/../../../site.json", "soft"), refused(400));
  mkdirSync(join(root, slug, "content", "media", "gallery"), { recursive: true });
  writeFileSync(join(root, slug, "content", "media", "gallery", "broken.jpg"), "this is not a photo");
  await assert.rejects(() => blurSitePhoto(slug, "content/media/gallery/broken.jpg", "soft"), refused(400));
  assert.equal(readSiteMediaFile(slug, "content/media/gallery/missing.jpg"), null);
  assert.throws(() => replaceSiteMedia(slug, "content/media/hero/../x.jpg", Buffer.from([0xff, 0xd8, 0xff])), refused(400));
  assert.deepEqual(readSite(slug).meta.slug, slug);
});

/** A document with one doctor-hero whose props are `props`. */
const documentWith = (props: Doc): Doc => ({ pages: [{ slug: "home", sections: [{ type: "doctor-hero", props }] }] });
const heroOf = (document: Doc): Doc => ((document.pages as Doc[])[0].sections as Doc[])[0].props as Doc;

test("settleHeroBlur: a strength makes the copy and points the background at it, keeping the photo it came from", async (t) => {
  const { slug } = await siteWithPhoto(t);
  const document = documentWith({ layout: "centered", background: "content/media/gallery/office.jpg", backgroundBlur: "soft" });
  const written = await settleHeroBlur(slug, document);
  assert.deepEqual(written, ["content/media/hero/office-696662a8-blur-soft.jpg"]);
  assert.deepEqual(heroOf(document), { layout: "centered", background: "content/media/hero/office-696662a8-blur-soft.jpg", backgroundBlur: "soft", backgroundSource: "content/media/gallery/office.jpg" });
  // Settled already: nothing is made again.
  assert.deepEqual(await settleHeroBlur(slug, document), []);
  // Another strength starts from the source photo, never from the copy.
  heroOf(document).backgroundBlur = "strong";
  assert.deepEqual(await settleHeroBlur(slug, document), ["content/media/hero/office-696662a8-blur-strong.jpg"]);
  assert.equal(heroOf(document).background, "content/media/hero/office-696662a8-blur-strong.jpg");
  assert.equal(heroOf(document).backgroundSource, "content/media/gallery/office.jpg");
});

test("settleHeroBlur: none gives the sharp photo back and drops the two helper props; a hero with no photo or no strength is left alone", async (t) => {
  const { slug } = await siteWithPhoto(t);
  const back = documentWith({ background: "content/media/hero/office-696662a8-blur-soft.jpg", backgroundSource: "content/media/gallery/office.jpg", backgroundBlur: "none" });
  assert.deepEqual(await settleHeroBlur(slug, back), []);
  assert.deepEqual(heroOf(back), { background: "content/media/gallery/office.jpg" });
  const plain = documentWith({ background: "content/media/gallery/office.jpg" });
  assert.deepEqual(await settleHeroBlur(slug, plain), []);
  assert.deepEqual(heroOf(plain), { background: "content/media/gallery/office.jpg" });
  const none = documentWith({ background: null, backgroundSource: "content/media/gallery/office.jpg", backgroundBlur: "soft" });
  assert.deepEqual(await settleHeroBlur(slug, none), []);
  assert.deepEqual(heroOf(none), { background: null }, "no photo: no strength to keep");
  await assert.rejects(() => settleHeroBlur(slug, documentWith({ background: "content/media/gallery/missing.jpg", backgroundBlur: "soft" })), (error) => error instanceof SiteError && error.status === 404);
});
