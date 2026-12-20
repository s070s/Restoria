import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import sharp from "sharp";
import { AVIF_EFFORT, AVIF_QUALITY, encodeVariants } from "../../scripts/media-encode.mjs";

/*
 * Plan 53 CODE-001: a phone photo stored on its side with an EXIF orientation tag gets upright AVIF/webp variants
 * (those formats keep no tag), and an upright photo gives exactly the bytes it gave before.
 */

const folder = mkdtempSync(join(tmpdir(), "media-encode-"));
after(() => rmSync(folder, { recursive: true, force: true }));

/** A small JPEG of `width`×`height` pixels with a pattern (so the encoders have real work), tagged `orientation`. */
async function photo(width: number, height: number, orientation?: number): Promise<Buffer> {
  const pixels = Buffer.alloc(width * height * 3);
  for (let index = 0; index < pixels.length; index += 1) pixels[index] = (index * 7) % 251;
  const image = sharp(pixels, { raw: { width, height, channels: 3 } });
  if (orientation === undefined) return image.jpeg().toBuffer();
  return image.withMetadata({ orientation }).jpeg().toBuffer();
}

test("a photo tagged orientation 6 (stored on its side) gets upright variants and its upright size", async () => {
  const source = await photo(400, 200, 6);
  const stem = join(folder, "sideways");
  const encoded = await encodeVariants(source, stem);
  assert.deepEqual(encoded.dimensions, { width: 200, height: 400 });
  assert.deepEqual(encoded.files, ["200.webp", "200.avif"]);
  for (const suffix of encoded.files) {
    const variant = await sharp(`${stem}-${suffix}`).metadata();
    assert.deepEqual({ width: variant.width, height: variant.height }, { width: 200, height: 400 }, suffix);
  }
});

test("an upright photo gives the same bytes as the encoder without auto-orientation", async () => {
  const source = await photo(900, 600);
  const stem = join(folder, "upright");
  const encoded = await encodeVariants(source, stem);
  assert.deepEqual(encoded.dimensions, { width: 900, height: 600 });
  for (const width of [400, 800, 900]) {
    const resized = sharp(source).resize({ width, withoutEnlargement: true });
    assert.deepEqual(readFileSync(`${stem}-${width}.webp`), await resized.clone().webp().toBuffer(), `${width}.webp`);
    assert.deepEqual(readFileSync(`${stem}-${width}.avif`), await resized.clone().avif({ quality: AVIF_QUALITY, effort: AVIF_EFFORT }).toBuffer(), `${width}.avif`);
  }
});

test("no variant is ever wider than the source: a 700 px photo gets files of 400 and 700 px only", async () => {
  const source = await photo(700, 500);
  const stem = join(folder, "narrow");
  const encoded = await encodeVariants(source, stem);
  const widths: number[] = [];
  for (const suffix of encoded.files) widths.push((await sharp(readFileSync(`${stem}-${suffix}`)).metadata()).width ?? 0);
  assert.deepEqual([...new Set(widths)].sort((a, b) => a - b), [400, 700]);
});
