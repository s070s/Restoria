import assert from "node:assert/strict";
import { crc32 } from "node:zlib";
import { test } from "node:test";
import sharp from "sharp";
import { checkPhoto, photoExtension, photoMime, pngFromRaw } from "./quickstart-images";
import { QUICKSTART_LIMITS, QuickstartRefusal } from "./quickstart-types";

/** Photo checks (plan §4.3 Images): magic bytes, SVG never, size and pixel limits, `sharp` must read the header. */

async function refusalCodeOf(action: Promise<unknown>): Promise<string> {
  try {
    await action;
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

const solid = { create: { width: 16, height: 8, channels: 3 as const, background: { r: 90, g: 90, b: 200 } } };

test("photoMime reads JPEG, PNG and WebP by their first bytes, nothing else", async () => {
  assert.equal(photoMime(new Uint8Array(await sharp(solid).jpeg().toBuffer())), "image/jpeg");
  assert.equal(photoMime(new Uint8Array(await sharp(solid).png().toBuffer())), "image/png");
  assert.equal(photoMime(new Uint8Array(await sharp(solid).webp().toBuffer())), "image/webp");
  assert.equal(photoMime(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null);
  assert.equal(photoMime(new TextEncoder().encode("GIF89a....")), null);
  assert.equal(photoMime(new Uint8Array([0xff, 0xd8])), null);
  assert.equal(photoMime(new Uint8Array(0)), null);
  assert.equal(photoExtension("image/jpeg"), "jpg");
  assert.equal(photoExtension("image/png"), "png");
  assert.equal(photoExtension("image/webp"), "webp");
});

test("checkPhoto accepts the three types and keeps the bytes", async () => {
  for (const [make, mime] of [
    [() => sharp(solid).jpeg().toBuffer(), "image/jpeg"],
    [() => sharp(solid).png().toBuffer(), "image/png"],
    [() => sharp(solid).webp().toBuffer(), "image/webp"],
  ] as const) {
    const bytes = new Uint8Array(await make());
    const photo = await checkPhoto("p.img", bytes);
    assert.equal(photo.mime, mime);
    assert.equal(photo.name, "p.img");
    assert.deepEqual(photo.bytes, bytes);
  }
});

test("checkPhoto refuses an SVG, a renamed text file and a truncated image", async () => {
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
  assert.equal(await refusalCodeOf(checkPhoto("logo.jpg", svg)), "photo_unreadable");
  assert.equal(await refusalCodeOf(checkPhoto("a.png", new TextEncoder().encode("hello"))), "photo_unreadable");
  const jpeg = new Uint8Array(await sharp(solid).jpeg().toBuffer());
  const headerOnly = jpeg.subarray(0, 4);
  assert.equal(await refusalCodeOf(checkPhoto("a.jpg", headerOnly)), "photo_too_large");
});

test("checkPhoto refuses a file over the byte cap and an image over the pixel cap", async () => {
  const bigJpeg = new Uint8Array(QUICKSTART_LIMITS.maxPhotoBytes + 1);
  bigJpeg.set([0xff, 0xd8, 0xff]);
  assert.equal(await refusalCodeOf(checkPhoto("big.jpg", bigJpeg)), "photo_too_large");

  // A small real PNG whose header claims 10000 x 10000 pixels (100 million, over the 40 million cap).
  const png = new Uint8Array(await sharp(solid).png().toBuffer());
  const patched = Buffer.from(png);
  patched.writeUInt32BE(10_000, 16);
  patched.writeUInt32BE(10_000, 20);
  patched.writeUInt32BE(crc32(patched.subarray(12, 29)), 29);
  assert.equal(await refusalCodeOf(checkPhoto("bomb.png", new Uint8Array(patched))), "photo_too_large");
});

test("pngFromRaw rebuilds pixels exactly and refuses a bad size", async () => {
  const pixels = Uint8Array.from({ length: 4 * 3 * 3 }, (_, index) => (index * 37) % 256);
  const png = await pngFromRaw(pixels, 4, 3, 3);
  const back = await sharp(Buffer.from(png)).raw().toBuffer({ resolveWithObject: true });
  assert.equal(back.info.width, 4);
  assert.deepEqual(new Uint8Array(back.data), pixels);
  assert.equal(await refusalCodeOf(pngFromRaw(new Uint8Array(3), 4, 3, 3)), "photo_unreadable");
  assert.equal(await refusalCodeOf(pngFromRaw(new Uint8Array(3), 100_000, 100_000, 3)), "photo_too_large");
});
