/**
 * What an image file really is, read from its first bytes (audit 38 MEDIA-06). The browser names a file's type from
 * its extension, so a JPEG saved as `photo.png` was sent as a PNG and refused by the site's check (which reads the
 * bytes). The upload reads the true type here and names and labels the file by it. Pure, so `npm test` pins it.
 */

/** How many leading bytes `sniffImageType` needs (a WebP's «WEBP» tag ends at byte 12). */
export const SNIFF_BYTES = 12;

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

const JPEG = [0xff, 0xd8, 0xff];
const PNG = [0x89, 0x50, 0x4e, 0x47];
const GIF = [0x47, 0x49, 0x46, 0x38]; // «GIF8»
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/** `"image/jpeg"`, `"image/png"`, `"image/gif"` or `"image/webp"` by the file's own bytes; `null` for anything else. */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (startsWith(bytes, JPEG)) return "image/jpeg";
  if (startsWith(bytes, PNG)) return "image/png";
  if (startsWith(bytes, GIF)) return "image/gif";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return "image/webp";
  return null;
}

/** `dataUrl` with its type replaced (`data:image/png;base64,…` → `data:image/jpeg;base64,…`), so the label agrees with the bytes. */
export function withDataUrlType(dataUrl: string, mimeType: string): string {
  const comma = dataUrl.indexOf(",");
  if (!dataUrl.startsWith("data:") || comma < 0) return dataUrl;
  return `data:${mimeType};base64,${dataUrl.slice(comma + 1)}`;
}
