/**
 * The automatic link-preview check of the guide step «Προεπισκόπηση συνδέσμου» (RS-ONBOARD-06): what WhatsApp,
 * Facebook, Viber, LinkedIn and X show for the site's address. It reads the live home page's Open Graph tags
 * (`og:title`, `og:description`, `og:image`) and the share image's size, with public GET calls to the site's own
 * address(es) only: no key, no body, no form endpoint, no redirect followed, and the image is read only as far as its
 * header (`MAX_IMAGE_BYTES`). A page or image that cannot be read (no answer, a server error) is «δεν διαβάστηκε»: the
 * step stays open, it is never a pass. Server only; tests pass a fake `fetch`.
 */
import type { HandoverVerifyState, LinkPreviewCheck } from "../lib/handover";
import { ui } from "@/lib/ui-text";
import type { HttpFetch } from "./http";

/** The card every platform shows in full: 1200 by 630 (ratio 1.91:1). */
const SHARE_IMAGE_WIDTH = 1200;
const SHARE_IMAGE_HEIGHT = 630;
/** How far the card's shape may differ from 1.91:1 before a platform cuts it. */
const RATIO_TOLERANCE = 0.04;

/** The tags a link preview needs, in the order they are named. */
const REQUIRED_TAGS = ["og:title", "og:description", "og:image"] as const;

/** How long the site may take to answer one request. */
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_PAGE_BYTES = 512 * 1024;
/** Enough for the size of any image: a JPEG's frame header can sit after a long EXIF block. */
const MAX_IMAGE_BYTES = 256 * 1024;

/** One GET of the site's own address; `null` when nothing answered. */
async function getOwn(fetchFn: HttpFetch, url: string, headers: Record<string, string>): Promise<Response | null> {
  try {
    return await fetchFn(url, { method: "GET", headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch {
    return null;
  }
}

/** The first `limit` bytes of a body; the rest is never downloaded. `null` when the body fails while it is read. */
async function readCapped(response: Response, limit: number): Promise<Uint8Array | null> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < limit) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    await reader.cancel();
  } catch {
    return null;
  }
  const bytes = new Uint8Array(Math.min(total, limit));
  let offset = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, Math.max(0, Math.min(chunk.length, bytes.length - offset)));
    bytes.set(part, offset);
    offset += part.length;
  }
  return bytes;
}

// ——— The page's tags ———

/** The value of attribute `name` in one `<meta …>` tag. */
function attributeOf(tag: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return match ? (match[1] ?? match[2] ?? "") : null;
}

function decodeEntities(text: string): string {
  return text.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

/** Every `og:*` tag of the page, the first of each name winning. */
function openGraphTags(html: string): Map<string, string> {
  const tags = new Map<string, string>();
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const property = attributeOf(match[0], "property");
    const content = attributeOf(match[0], "content");
    if (!property?.startsWith("og:") || content === null || tags.has(property)) continue;
    tags.set(property, decodeEntities(content).trim());
  }
  return tags;
}

// ——— The image's size, from its header bytes ———

interface ImageSize {
  readonly width: number;
  readonly height: number;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];
const GIF_SIGNATURE = [0x47, 0x49, 0x46, 0x38];
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

const be16 = (bytes: Uint8Array, at: number) => (bytes[at] << 8) | bytes[at + 1];
const le16 = (bytes: Uint8Array, at: number) => bytes[at] | (bytes[at + 1] << 8);
const le24 = (bytes: Uint8Array, at: number) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);

/** A JPEG's size from its first frame header (SOF0–SOF15, not the tables DHT, JPG and DAC). */
function jpegSize(bytes: Uint8Array): ImageSize | null {
  const NOT_A_FRAME = [0xc4, 0xc8, 0xcc];
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      at += 1;
      continue;
    }
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      at += 2;
      continue;
    }
    if (marker >= 0xc0 && marker <= 0xcf && !NOT_A_FRAME.includes(marker)) return { width: be16(bytes, at + 7), height: be16(bytes, at + 5) };
    at += 2 + be16(bytes, at + 2);
  }
  return null;
}

/** A WebP's size: lossy (`VP8 `), lossless (`VP8L`) or extended (`VP8X`). */
function webpSize(bytes: Uint8Array): ImageSize | null {
  const kind = ascii(bytes, 12, 4);
  if (kind === "VP8X" && bytes.length >= 30) return { width: 1 + le24(bytes, 24), height: 1 + le24(bytes, 27) };
  if (kind === "VP8 " && bytes.length >= 30) return { width: le16(bytes, 26) & 0x3fff, height: le16(bytes, 28) & 0x3fff };
  if (kind === "VP8L" && bytes.length >= 25) {
    const [b0, b1, b2, b3] = [bytes[21], bytes[22], bytes[23], bytes[24]];
    return { width: 1 + (((b1 & 0x3f) << 8) | b0), height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | (b1 >> 6)) };
  }
  return null;
}

/**
 * The width and height named in an image's first bytes (PNG, JPEG, WebP, GIF); `null` for anything else.
 * Test seam: `link-preview-check.test.ts` feeds it each image format's bytes directly (the checker only gives a verdict).
 */
export function imageSizeOf(bytes: Uint8Array): ImageSize | null {
  if (bytes.length >= 24 && startsWith(bytes, PNG_SIGNATURE)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (bytes.length >= 10 && startsWith(bytes, GIF_SIGNATURE)) return { width: le16(bytes, 6), height: le16(bytes, 8) };
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) return jpegSize(bytes);
  if (bytes.length >= 16 && startsWith(bytes, RIFF_SIGNATURE) && ascii(bytes, 8, 4) === "WEBP") return webpSize(bytes);
  return null;
}

// ——— The verdict ———

const verdict = (state: HandoverVerifyState, note: string): LinkPreviewCheck => ({ state, note });

const HEADER_NOT_REACHED = "Η κεφαλίδα της εικόνας προεπισκόπησης δεν βρέθηκε στα πρώτα byte του αρχείου, οπότε το μέγεθός της δεν διαβάστηκε· ελέγξτε το με το χέρι.";
const IMAGE_UNREAD = "Η αρχική σελίδα διαβάστηκε, αλλά η εικόνα προεπισκόπησης όχι (χωρίς απάντηση)· ξαναπατήστε «Έλεγχος προεπισκόπησης».";

/** Whether a card is at least 1200×630 and of that shape (1.91:1), so no platform cuts or shrinks it. */
function sizeIsRight(size: ImageSize): boolean {
  const wantedRatio = SHARE_IMAGE_WIDTH / SHARE_IMAGE_HEIGHT;
  const bigEnough = size.width >= SHARE_IMAGE_WIDTH && size.height >= SHARE_IMAGE_HEIGHT;
  return bigEnough && Math.abs(size.width / size.height - wantedRatio) <= RATIO_TOLERANCE;
}

/** The share image `imageUrl` names, asked only when it is on one of the site's own `addresses` (the tag is resolved against the `address` that served the page). */
async function judgeImage(fetchFn: HttpFetch, addresses: readonly string[], address: string, imageUrl: string): Promise<LinkPreviewCheck> {
  let target: URL;
  try {
    target = new URL(imageUrl, `${address}/`);
  } catch {
    return verdict("fail", ui("Η διεύθυνση της εικόνας προεπισκόπησης (og:image) δεν είναι έγκυρη."));
  }
  if (!addresses.includes(target.origin)) {
    return verdict("fail", ui("Η εικόνα προεπισκόπησης (og:image) δείχνει άλλη διεύθυνση ({host}), όχι τον ιστότοπο.", { host: target.host }));
  }
  const response = await getOwn(fetchFn, target.href, { Accept: "image/*", Range: `bytes=0-${MAX_IMAGE_BYTES - 1}` });
  if (!response || response.status >= 500) return verdict("unreadable", ui(IMAGE_UNREAD));
  if (!response.ok) return verdict("fail", ui("Η εικόνα προεπισκόπησης (og:image) δεν βρέθηκε στον ιστότοπο (απάντηση {status}).", { status: response.status }));
  const bytes = await readCapped(response, MAX_IMAGE_BYTES);
  if (!bytes) return verdict("unreadable", ui(IMAGE_UNREAD));
  const size = imageSizeOf(bytes);
  // A JPEG whose frame header lies beyond the cap is a good file we could not measure, not a bad image.
  if (!size && bytes.length >= MAX_IMAGE_BYTES && bytes[0] === 0xff && bytes[1] === 0xd8) return verdict("unreadable", ui(HEADER_NOT_REACHED));
  if (!size) return verdict("fail", ui("Το αρχείο του og:image δεν διαβάζεται ως εικόνα (PNG, JPEG, WebP ή GIF)."));
  if (!sizeIsRight(size)) {
    return verdict("fail", ui("Η εικόνα προεπισκόπησης είναι {width}×{height}· χρειάζεται {wantedWidth}×{wantedHeight}, με λόγο πλευρών 1,91:1.", { width: size.width, height: size.height, wantedWidth: SHARE_IMAGE_WIDTH, wantedHeight: SHARE_IMAGE_HEIGHT }));
  }
  return verdict("pass", ui("Η προεπισκόπηση συνδέσμου είναι σωστή: τίτλος, περιγραφή και εικόνα {width}×{height}.", { width: size.width, height: size.height }));
}

/**
 * The link preview of the site at `addresses` (`liveAddresses`, the domain first): the first address whose home page
 * answers is judged. Nothing answering at any of them, or the image not answering, is «δεν διαβάστηκε».
 */
export async function checkLinkPreview(fetchFn: HttpFetch, addresses: readonly string[]): Promise<LinkPreviewCheck> {
  for (const address of addresses) {
    const response = await getOwn(fetchFn, `${address}/`, { Accept: "text/html" });
    if (!response?.ok) continue;
    const body = await readCapped(response, MAX_PAGE_BYTES);
    if (!body) continue;
    const tags = openGraphTags(new TextDecoder().decode(body));
    const missing = REQUIRED_TAGS.filter((name) => !tags.get(name));
    if (missing.length > 0) return verdict("fail", ui("Στην αρχική σελίδα λείπουν: {tags}.", { tags: missing.join(", ") }));
    return judgeImage(fetchFn, addresses, address, tags.get("og:image") ?? "");
  }
  return verdict("unreadable", ui("Ο ιστότοπος δεν απάντησε, οπότε η προεπισκόπηση συνδέσμου δεν διαβάστηκε."));
}
