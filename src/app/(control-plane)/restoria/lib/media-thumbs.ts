/**
 * The local media route's answer (audit 37 B-2/E-10): a site's media file — or, for `?w=`, a copy of a photo
 * scaled down to that width (`src/lib/media-thumb.ts`) — with an `ETag` and a `Last-Modified`, so the
 * editor's browser keeps it briefly and then gets a `304 Not Modified` instead of the bytes again.
 *
 * Resized copies are made with `sharp` (already the build's image tool, `scripts/optimize-media.mjs`) and kept
 * in memory, up to `CACHE_LIMIT_BYTES`, so the picker grid is resized once per photo, not once per opening.
 * Nothing is written to disk: a linked site's folder is someone's repository. A photo `sharp` cannot read is
 * served as it is.
 */
import { readFileSync, statSync } from "node:fs";
import { isResizableMedia } from "@/lib/media-thumb";
import { fileResponse, MEDIA_CACHE_CONTROL, type FileStamp } from "./route-guards";

/** The most memory the resized copies may take together; the least recently used go first. */
const CACHE_LIMIT_BYTES = 32 * 1024 * 1024;

/** JPEG quality of a resized copy: invisible loss at thumbnail and preview sizes, far smaller files. */
const JPEG_QUALITY = 80;

/** Resized copies by `file|etag` (the ETag names the file version and the width). A `Map` keeps insertion order. */
const resizedCache = new Map<string, Uint8Array<ArrayBuffer>>();
let cachedBytes = 0;

/** The version of `file` as served at `width` (`null` = the original): changes when the file's size or time does. */
export function fileStamp(file: string, width: number | null): FileStamp {
  const stats = statSync(file);
  const version = `${stats.size.toString(36)}-${Math.floor(stats.mtimeMs).toString(36)}-${width ?? "o"}`;
  return { etag: `W/"${version}"`, lastModified: stats.mtime.toUTCString() };
}

/** An ETag without its weak marker, for comparing (`If-None-Match` compares weakly). */
function bareTag(tag: string): string {
  return tag.trim().replace(/^W\//, "");
}

/** Whether the browser's copy is still `stamp`: its `If-None-Match` names it, or (without one) `If-Modified-Since` is not older. */
export function isNotModified(request: Request, stamp: FileStamp): boolean {
  const tags = request.headers.get("if-none-match");
  if (tags !== null) {
    return tags.split(",").some((tag) => tag.trim() === "*" || bareTag(tag) === bareTag(stamp.etag));
  }
  const since = request.headers.get("if-modified-since");
  if (since === null) return false;
  const sinceTime = Date.parse(since);
  return !Number.isNaN(sinceTime) && sinceTime >= Date.parse(stamp.lastModified);
}

function rememberResized(key: string, bytes: Uint8Array<ArrayBuffer>): void {
  // One copy bigger than a quarter of the room would push out too many others: it is made again when asked.
  if (bytes.byteLength > CACHE_LIMIT_BYTES / 4) return;
  resizedCache.set(key, bytes);
  cachedBytes += bytes.byteLength;
  for (const [oldKey, oldBytes] of resizedCache) {
    if (cachedBytes <= CACHE_LIMIT_BYTES) break;
    resizedCache.delete(oldKey);
    cachedBytes -= oldBytes.byteLength;
  }
}

function recallResized(key: string): Uint8Array<ArrayBuffer> | undefined {
  const bytes = resizedCache.get(key);
  if (bytes === undefined) return undefined;
  // Used again: moved to the end, so it is the last to be pushed out.
  resizedCache.delete(key);
  resizedCache.set(key, bytes);
  return bytes;
}

/** `file` scaled down to `width` pixels in its own format (never enlarged, turned upright), or `null` when `sharp` cannot read it. */
async function resizeImage(file: string, width: number): Promise<Uint8Array<ArrayBuffer> | null> {
  try {
    const { default: sharp } = await import("sharp");
    // Read whole first, as `fileResponse` does: no open handle outlives the request (a trash rename on Windows).
    const pipeline = sharp(readFileSync(file)).rotate().resize({ width, withoutEnlargement: true });
    const lower = file.toLowerCase();
    const output = lower.endsWith(".png") ? pipeline.png() : lower.endsWith(".webp") ? pipeline.webp() : pipeline.jpeg({ quality: JPEG_QUALITY });
    const buffer = await output.toBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

/** Test seam: forget every resized copy, so one test's pictures do not answer the next one's. */
export function clearResizedCache(): void {
  resizedCache.clear();
  cachedBytes = 0;
}

/**
 * The response for a contained media `file` (`resolveSiteFile`): `304` when the browser's copy is current, else
 * the file — scaled to `width` when one is asked for and the file is a photo that can be scaled.
 */
export async function mediaFileResponse(request: Request, file: string, width: number | null): Promise<Response> {
  const sized = width !== null && isResizableMedia(file) ? width : null;
  const stamp = fileStamp(file, sized);
  if (isNotModified(request, stamp)) {
    return new Response(null, {
      status: 304,
      headers: { ETag: stamp.etag, "Last-Modified": stamp.lastModified, "Cache-Control": MEDIA_CACHE_CONTROL },
    });
  }
  if (sized === null) return fileResponse(file, "media", { stamp });
  const key = `${file}|${stamp.etag}`;
  const cached = recallResized(key);
  if (cached) return fileResponse(file, "media", { body: cached, stamp });
  const resized = await resizeImage(file, sized);
  if (!resized) return fileResponse(file, "media", { stamp: fileStamp(file, null) });
  rememberResized(key, resized);
  return fileResponse(file, "media", { body: resized, stamp });
}
