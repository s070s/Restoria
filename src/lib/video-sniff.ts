/**
 * What a video file really is, read from its first bytes (RS-UI-HERO-VIDEO), as `image-sniff.ts` reads an image: the
 * upload names and labels the file by this, never by its own extension, so the media route's check of the bytes agrees.
 */

/** How many leading bytes `sniffVideoType` needs (an `ftyp` box's brand ends at byte 12). */
export const VIDEO_SNIFF_BYTES = 12;

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

const EBML = [0x1a, 0x45, 0xdf, 0xa3];
const FTYP = [0x66, 0x74, 0x79, 0x70]; // «ftyp», after the four size bytes
const QUICKTIME_BRAND = [0x71, 0x74, 0x20, 0x20]; // «qt  »

/** `"video/webm"`, `"video/mp4"` or `"video/quicktime"` by the file's own bytes; `null` for anything else. */
export function sniffVideoType(bytes: Uint8Array): "video/webm" | "video/mp4" | "video/quicktime" | null {
  if (startsWith(bytes, EBML)) return "video/webm";
  if (!startsWith(bytes, FTYP, 4)) return null;
  return startsWith(bytes, QUICKTIME_BRAND, 8) ? "video/quicktime" : "video/mp4";
}
