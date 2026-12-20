/**
 * Photo checks for the quick-start file (plan §4.3, §4.4): the first bytes must be a JPEG, PNG or WebP (an SVG is
 * never accepted from a file: it can carry script), the size and the pixel count are capped, and `sharp` must be
 * able to read the header. Also `pngFromRaw`, which the PDF reader uses to turn decoded pixels back into a PNG.
 */
import sharp from "sharp";
import { ui } from "@/lib/ui-text";
import { refusal } from "./quickstart-xml-safe";
import { QUICKSTART_LIMITS, type QuickstartPhoto } from "./quickstart-types";

const JPEG_START = [0xff, 0xd8, 0xff];
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];
const WEBP_OFFSET = 8;

function startsWith(bytes: Uint8Array, expected: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + expected.length) return false;
  return expected.every((byte, index) => bytes[offset + index] === byte);
}

/** The photo type the first bytes name, or `null` when they are none of the three. */
export function photoMime(bytes: Uint8Array): QuickstartPhoto["mime"] | null {
  if (startsWith(bytes, JPEG_START)) return "image/jpeg";
  if (startsWith(bytes, PNG_START)) return "image/png";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, WEBP_OFFSET)) return "image/webp";
  return null;
}

/** The file extension of a photo type. */
export function photoExtension(mime: QuickstartPhoto["mime"]): "jpg" | "png" | "webp" {
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  return "webp";
}

function shortName(name: string): string {
  return name.length > 60 ? `${name.slice(0, 60)}…` : name;
}

/**
 * Checks one photo: size, type by magic bytes, and a header `sharp` can read within the pixel limit.
 * Throws a `QuickstartRefusal` (`photo_too_large` or `photo_unreadable`).
 */
export async function checkPhoto(name: string, bytes: Uint8Array): Promise<QuickstartPhoto> {
  if (bytes.byteLength > QUICKSTART_LIMITS.maxPhotoBytes) {
    throw refusal("photo_too_large", ui("Η φωτογραφία {name} είναι πολύ μεγάλη.", { name: shortName(name) }));
  }
  const mime = photoMime(bytes);
  if (!mime) {
    throw refusal("photo_unreadable", ui("Το αρχείο {name} δεν είναι φωτογραφία JPEG, PNG ή WebP.", { name: shortName(name) }));
  }
  let width: number | undefined;
  let height: number | undefined;
  try {
    const metadata = await sharp(Buffer.from(bytes), { limitInputPixels: QUICKSTART_LIMITS.maxImagePixels }).metadata();
    ({ width, height } = metadata);
  } catch {
    throw refusal("photo_too_large", ui("Η φωτογραφία {name} δεν διαβάζεται ή έχει υπερβολικά πολλά pixel.", { name: shortName(name) }));
  }
  const pixels = (width ?? 0) * (height ?? 0);
  if (pixels === 0 || pixels > QUICKSTART_LIMITS.maxImagePixels) {
    throw refusal("photo_too_large", ui("Η φωτογραφία {name} δεν διαβάζεται ή έχει υπερβολικά πολλά pixel.", { name: shortName(name) }));
  }
  return { name, bytes, mime };
}

/** Raw 8-bit pixels (1, 3 or 4 channels) as a PNG. The pixel count is checked before `sharp` allocates. */
export async function pngFromRaw(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: 1 | 3 | 4,
): Promise<Uint8Array> {
  if (width <= 0 || height <= 0 || width * height > QUICKSTART_LIMITS.maxImagePixels) {
    throw refusal("photo_too_large", ui("Η φωτογραφία δεν διαβάζεται ή έχει υπερβολικά πολλά pixel."));
  }
  if (pixels.byteLength < width * height * channels) {
    throw refusal("photo_unreadable", ui("Η φωτογραφία δεν διαβάζεται."));
  }
  const png = await sharp(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), {
    raw: { width, height, channels },
    limitInputPixels: QUICKSTART_LIMITS.maxImagePixels,
  })
    .png({ compressionLevel: 9 })
    .toBuffer();
  return new Uint8Array(png.buffer, png.byteOffset, png.byteLength);
}
