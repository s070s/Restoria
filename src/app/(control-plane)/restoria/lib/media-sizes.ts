/**
 * Gives the editor's media list the pixel size of each photo (IMAGE-FRAME-DESIGN §4.1). A site's `_index.json` rarely
 * holds sizes, and the build that writes `media-dimensions.json` (`scripts/optimize-media.mjs`) never runs for the
 * editor, so without this the preview cannot draw a free photo at its own ratio, as the published site does.
 * `sharp` decodes only the file's header here, and the size is the upright one the build records (`mediaDimensionsFrom`).
 */
import { statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { mediaDimensionsFrom, type MediaDimensions } from "@/lib/media-optimize";
import { isResizableMedia } from "@/lib/media-thumb";
import { MEDIA_PATH_PREFIX } from "@/worker/staged-media";
import { QUICKSTART_LIMITS } from "./quickstart-types";
import { resolveSiteFile } from "./sites";

/** The size of one file, or `null` when it is not a photo `sharp` reads (an unreadable file is simply unsized). */
async function decodedSize(file: string) {
  try {
    // Read whole first, as `media-thumbs.ts` does: given a path, `sharp` keeps a WebP open after the call, and on Windows
    // the open file stops the site's folder from moving to the trash until the editor restarts.
    const bytes = await readFile(file);
    const metadata = await sharp(bytes, { limitInputPixels: QUICKSTART_LIMITS.maxImagePixels }).metadata();
    return mediaDimensionsFrom(metadata);
  } catch {
    return null;
  }
}

/** How many headers are read at once: enough to overlap the disk, few enough not to crowd the editor's other requests. */
const READ_CHUNK = 4;

/** The most files whose size is kept; the oldest entry goes first (deleted files and sites would otherwise stay until a restart). */
const SIZE_CACHE_LIMIT = 4096;

/**
 * The sizes read so far, by resolved file path. `key` is the file's version (`media-thumbs.ts` `fileStamp`'s pattern).
 * Only a successful read is kept, so a file the antivirus held open once is read again on the next call.
 */
const sizeCache = new Map<string, { key: string; size: MediaDimensions }>();

function rememberSize(file: string, key: string, size: MediaDimensions): void {
  sizeCache.delete(file);
  sizeCache.set(file, { key, size });
  while (sizeCache.size > SIZE_CACHE_LIMIT) {
    const oldest = sizeCache.keys().next().value;
    if (oldest === undefined) break;
    sizeCache.delete(oldest);
  }
}

/** The version key of `file` (its size and time change when it is rewritten), or `null` when it cannot be read. */
function versionKey(file: string): string | null {
  try {
    const stats = statSync(file);
    return `${stats.size}-${stats.mtimeMs}`;
  } catch {
    return null;
  }
}

/** The cached size of `file` for `key`, or `undefined` when the file is new or changed. */
function cachedSize(file: string, key: string): MediaDimensions | undefined {
  const known = sizeCache.get(file);
  return known?.key === key ? known.size : undefined;
}

/**
 * `entries` with `width` and `height` filled from the files where `_index.json` leaves one of them out (an authored
 * number stays, per field, as in `mergeMediaDimensions`). A file's header is read once per version of the file; the
 * files not seen yet are read four at a time. `read` is the header reader (a test counts its calls).
 */
export async function withMediaSizes(
  slug: string,
  entries: readonly MediaLibraryEntry[],
  read: (file: string) => Promise<MediaDimensions | null> = decodedSize,
): Promise<MediaLibraryEntry[]> {
  const files = entries.map((entry) => {
    const wanted = (entry.width === null || entry.height === null) && isResizableMedia(entry.path);
    return wanted ? resolveSiteFile(slug, "media", entry.path.slice(MEDIA_PATH_PREFIX.length).split("/")) : null;
  });
  const keys = files.map((file) => (file === null ? null : versionKey(file)));
  const missing = files.flatMap((file, index) => {
    const key = keys[index];
    return file === null || key === null || cachedSize(file, key) !== undefined ? [] : [{ file, key }];
  });
  const readNow = new Map<string, MediaDimensions>();
  for (let start = 0; start < missing.length; start += READ_CHUNK) {
    const chunk = missing.slice(start, start + READ_CHUNK);
    const sizes = await Promise.all(chunk.map(({ file }) => read(file)));
    chunk.forEach(({ file, key }, index) => {
      const size = sizes[index];
      if (size === null) return;
      rememberSize(file, key, size);
      readNow.set(file, size);
    });
  }
  return entries.map((entry, index) => {
    const file = files[index];
    const key = keys[index];
    const size = file === null || key === null ? null : (readNow.get(file) ?? cachedSize(file, key) ?? null);
    return size === null ? entry : { ...entry, width: entry.width ?? size.width, height: entry.height ?? size.height };
  });
}
