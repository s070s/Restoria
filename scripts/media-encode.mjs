/**
 * How `optimize-media.mjs` encodes one photo's AVIF and webp variants. A module of its own (no `await main()`), so
 * `src/lib/media-encode.test.ts` can run the real encoder on a temp folder.
 */
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";
import { mediaDimensionsFrom, variantFileSuffix, widthsFor } from "../src/lib/media-optimize.ts";

/**
 * libaom's encoder effort for the AVIF variants (sharp's default is 4). Measured on the doctor's 27 photos
 * (plan 36 follow-ups, one image at a time): effort 4 = 1,646 KB in 54 s, effort 2 = 1,963 KB in 15 s, webp =
 * 2,716 KB in 15 s. Effort 2 keeps about 28 of the 39 points AVIF saves over webp at webp's speed: the operator's
 * choice, so a publish stays fast.
 */
export const AVIF_EFFORT = 2;

/**
 * The AVIF variants' quality (sharp's default is 50, which looks soft on photos). Measured on the doctor's photos
 * (2026-10-28, SSIM against the original at the same width): 1200 px gallery photo q50 = 41 KB / 0.947, q60 = 59 KB /
 * 0.956; portrait q50 = 0.970, q60 = 0.975. q60 is about the size of the webp at sharp's default quality and sharper.
 */
export const AVIF_QUALITY = 60;

/** Encodes every variant of one source to `<outputStem>-<suffix>` (`variantFileSuffix`). Returns `{ files, dimensions,
 * unreadable }`: the suffixes it wrote (`400.webp`), the source's upright pixel size, and whether sharp could not read
 * a width.
 *
 * The source is read once by the caller and each width's resize pipeline is built
 * once and `clone()`d for each encode, instead of re-opening
 * the file for every single one — a 4-width image used to run 9 whole
 * pipelines (1 metadata + 8 encodes) over the same file. libvips still
 * receives the same *compressed* bytes, so JPEG shrink-on-load picks the
 * same DCT scale factor it always did and the output is byte-identical;
 * decoding to raw pixels once and resizing from those would skip
 * shrink-on-load and change every JPEG variant (measured — don't). */
export async function encodeVariants(source, outputStem) {
  const metadata = await sharp(source).metadata();
  const dimensions = mediaDimensionsFrom(metadata);
  // The widths are the upright photo's: a photo turned a quarter by its tag is as wide as it is tall when stored.
  const nativeWidth = dimensions?.width ?? metadata.width;
  if (!nativeWidth) return { files: [], dimensions, unreadable: true };

  mkdirSync(dirname(outputStem), { recursive: true });
  const files = [];
  for (const width of widthsFor(nativeWidth)) {
    // `.rotate()` turns the variant upright by the EXIF tag (plan 53 CODE-001): AVIF and webp keep no tag, so a phone
    // photo stored on its side would show on its side. An upright photo gives the same bytes as without it (sharp 0.35.5).
    const resized = sharp(source).rotate().resize({ width, withoutEnlargement: true });
    const webpSuffix = variantFileSuffix(width, "webp");
    const avifSuffix = variantFileSuffix(width, "avif");

    await resized.clone().webp().toFile(`${outputStem}-${webpSuffix}`);
    // The first <source> <ResponsiveImage> lists. AVIF_EFFORT and AVIF_QUALITY say why not sharp's defaults.
    await resized.clone().avif({ quality: AVIF_QUALITY, effort: AVIF_EFFORT }).toFile(`${outputStem}-${avifSuffix}`);
    files.push(webpSuffix, avifSuffix);
  }
  return { files, dimensions, unreadable: false };
}
