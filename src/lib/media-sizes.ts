/**
 * The sizes of a site's media files, for the editor's preview (IMAGE-FRAME-DESIGN §4.1): the published site knows
 * every photo's size from `media-dimensions.json` (written at build time), so a free photo is drawn at its own ratio
 * there. The editor has no build, so its media list carries the sizes (`withMediaSizes`, the editor's server) and
 * this turns the list into the map the preview's readers take as `generatedMediaDimensions`.
 *
 * No import of a value: the editor's bundle reaches this file.
 */
import type { MediaDimensionsMap } from "./media-optimize";

/** The part of a media list entry this reads (`MediaLibraryEntry` is assignable). */
interface SizedEntry {
  path: string;
  width: number | null;
  height: number | null;
}

/** `content/media/<rel>` → its size, for every entry whose width and height are both known. */
export function mediaSizesOf(entries: readonly SizedEntry[]): MediaDimensionsMap {
  const sizes: MediaDimensionsMap = {};
  for (const { path, width, height } of entries) {
    if (width !== null && height !== null && width > 0 && height > 0) sizes[path] = { width, height };
  }
  return sizes;
}
