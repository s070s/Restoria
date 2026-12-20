/**
 * The blurred copy of a site photo that the home page's top section draws behind its text (DRK1112, task
 * RS-HERO-BLUR-BG). The editor makes the copy once, with `sharp` (already the editor's image tool), and stores it in
 * the site's own media as `content/media/hero/<name>-<hash>-blur-<level>.jpg` (the hash is of the photo's path, so two
 * photos with the same file name never share a copy): a plain image, so the preview shows it at
 * once, the build makes its AVIF and WebP like any photo, and no CSS blur has to run on a visitor's phone.
 *
 * Every copy has the same width, 1920 px, and the height of its photo at that width, so the size never depends on how
 * big the original was. The blur is made on a small version of the photo and the result is scaled up: a blur has no
 * detail left to lose, and it takes a fraction of the time and the bytes. `scripts/measure-hero-contrast.mjs` uses
 * the same function, so the contrast it measures is the contrast of the copy the editor writes.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { type HeroBlur } from "@/lib/doctor-hero";
import { isResizableMedia } from "@/lib/media-thumb";
import { MEDIA_BASENAME_RE, MEDIA_PATH_PREFIX } from "@/worker/staged-media";

/** The strengths that make a copy. `none` (`HeroBlur`, `src/lib/doctor-hero.ts`) is no copy: the top section then draws the photo as it is. */
export const HERO_BLUR_LEVELS = ["soft", "strong"] as const;
export type HeroBlurLevel = Exclude<HeroBlur, "none">;

/** The width of every copy, in pixels. */
export const HERO_BLUR_WIDTH = 1920;

/** The width the blur is made at; the copy is this many times wider (`HERO_BLUR_WIDTH / WORKING_WIDTH`, a whole number). */
const WORKING_WIDTH = 480;
const SCALE_UP = HERO_BLUR_WIDTH / WORKING_WIDTH;

/**
 * The blur radius (sigma) in pixels of a copy 1920 px wide: `soft` keeps the room's shapes and light, `strong` only its
 * colours. The working copy is `SCALE_UP` times smaller, so it blurs by that much less.
 */
export const HERO_BLUR_SIGMA: Readonly<Record<HeroBlurLevel, number>> = { soft: 36, strong: 72 };

const JPEG_QUALITY = 72;

/** How many hex characters of the path's SHA-256 name a copy. */
const PATH_HASH_LENGTH = 8;

/** The folder of the copies, inside `content/media/`. */
export const HERO_BLUR_FOLDER = `${MEDIA_PATH_PREFIX}hero/`;

/** The name part of a photo's file name for the copy: letters, digits, dot, dash and underscore only, at most 60 characters. */
function stemOf(sourcePath: string): string {
  const file = sourcePath.slice(sourcePath.lastIndexOf("/") + 1);
  const dot = file.lastIndexOf(".");
  const stem = (dot > 0 ? file.slice(0, dot) : file).replace(/[^a-z0-9._-]+/gi, "-").replace(/^[^a-z0-9]+|[-.]+$/gi, "");
  return stem.slice(0, 60) || "photo";
}

/** The first characters of the SHA-256 of the photo's path, written with `/` and no leading `./` or doubled `/`: the same photo always gets the same name. */
function pathHashOf(sourcePath: string): string {
  const normalised = sourcePath.replace(/\\/g, "/").replace(/\/{2,}/g, "/").replace(/^\.\//, "");
  return createHash("sha256").update(normalised).digest("hex").slice(0, PATH_HASH_LENGTH);
}

/**
 * Where the copy of `sourcePath` (a `content/media/…` photo) at `level` is written: `content/media/hero/<name>-<hash>-blur-<level>.jpg`,
 * where `<hash>` is 8 hex characters of the SHA-256 of the source path, so `gallery/office.jpg` and `client/office.jpg` get two copies.
 * A file that is not a photo the editor can scale (an SVG, a GIF) has no copy: `null`.
 */
export function heroBlurPath(sourcePath: string, level: HeroBlurLevel): string | null {
  if (!sourcePath.startsWith(MEDIA_PATH_PREFIX) || !isResizableMedia(sourcePath)) return null;
  const path = `${HERO_BLUR_FOLDER}${stemOf(sourcePath)}-${pathHashOf(sourcePath)}-blur-${level}.jpg`;
  return MEDIA_BASENAME_RE.test(path.slice(HERO_BLUR_FOLDER.length)) ? path : null;
}

/**
 * The blurred copy of a photo: a JPEG, `HERO_BLUR_WIDTH` px wide and as high as the photo is at that width, turned upright and in sRGB.
 * The same photo and strength always give the same bytes. A photo of more than `maxPixels` pixels (`false`: no limit, for
 * a script that reads the owner's own files) is refused before `sharp` allocates, and so is one it cannot read: both throw.
 * The editor passes the file import's bound (`QUICKSTART_LIMITS.maxImagePixels`, `hero-blur-site.ts`); this module imports
 * no quickstart module, so a script may use it (`quickstart-isolation.test.ts`).
 */
export async function blurredCopy(photo: Uint8Array, level: HeroBlurLevel, maxPixels: number | false): Promise<Buffer> {
  const small = await sharp(photo, { limitInputPixels: maxPixels })
    .rotate()
    .resize({ width: WORKING_WIDTH, kernel: "lanczos3" })
    .flatten({ background: "#ffffff" })
    .toColourspace("srgb")
    .blur(HERO_BLUR_SIGMA[level] / SCALE_UP)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = small.info;
  return sharp(small.data, { raw: { width, height, channels } })
    .resize({ width: width * SCALE_UP, height: height * SCALE_UP, fit: "fill", kernel: "cubic" })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toBuffer();
}
