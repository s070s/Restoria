/**
 * Pure logic behind the editor's image picker (`MediaPathField` in
 * `src/app/admin/field-kit.tsx`): which files it offers, how a search narrows
 * them, and how a path is captioned on a small tile. Kept here, not beside the
 * widget, because `npm test` runs over `src/lib` only — this repo has no
 * component renderer.
 *
 * Nothing here makes a request. The list it works from is already in memory in
 * the editor: the site's files (`src/lib/media-library.ts`). A structural input
 * type keeps this module free of that one (it imports `node:fs`).
 */
import { sizedMediaUrl, THUMB_WIDTH } from "@/lib/media-thumb";

export interface PickableMedia {
  /** `content/media/...` — exactly what the field stores. */
  path: string;
  /** What the tile draws: the served file (a small resized copy where the
   *  server makes one, `sizedMediaUrl`). */
  thumbUrl: string;
}

/** How many tiles the picker draws at once. A search reaches the rest — the
 *  library holds a couple of hundred files, and a grid of that many
 *  full-size thumbnails is not something to mount in one go. */
export const PICK_LIMIT = 60;

/** The files an image picker can offer: a font or a document under
 *  `content/media/` has no thumbnail to show. */
const IMAGE_PATH = /\.(jpe?g|png|webp|gif|avif|svg)$/i;

/**
 * The picker's whole list: the site's files, images only. `filterPickable`
 * orders them.
 */
export function pickableMedia(committed: readonly { path: string; url: string }[]): PickableMedia[] {
  return committed
    .filter((m) => IMAGE_PATH.test(m.path))
    .map((m) => ({ path: m.path, thumbUrl: sizedMediaUrl(m.url, THUMB_WIDTH) }));
}

/** A video of the site's media: the first screen's cut-out video lives in this one folder (RS-UI-HERO-VIDEO). */
export interface PickableVideo {
  /** `content/media/video/...` — exactly what the field stores. */
  path: string;
  /** The served file. */
  url: string;
}

const VIDEO_PATH = /^content\/media\/video\/[^/]+\.(webm|mp4|mov)$/i;

/** Whether `path` is one of the site's videos. */
export function isHeroVideoPath(path: string): boolean {
  return VIDEO_PATH.test(path);
}

/** The videos the editor can offer, alphabetical; the image pickers never list them. */
export function pickableVideos(committed: readonly { path: string; url: string }[]): PickableVideo[] {
  return committed
    .filter((m) => isHeroVideoPath(m.path))
    .map((m) => ({ path: m.path, url: m.url }))
    .sort(byPickerOrder);
}

function matchesQuery(item: PickableMedia, query: string): boolean {
  const q = query.trim().toLowerCase();
  return q === "" || item.path.toLowerCase().includes(q);
}

/** By path — plain code-unit order, so the result never depends on the
 *  browser's locale. */
function byPickerOrder(a: { path: string }, b: { path: string }): number {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

/**
 * The tiles to draw for `query`: every item whose path contains it (case-
 * insensitive, surrounding spaces ignored; an empty query matches all),
 * alphabetical, capped at `limit`. Never mutates `items`.
 */
export function filterPickable(items: readonly PickableMedia[], query: string, limit: number = PICK_LIMIT): PickableMedia[] {
  return items
    .filter((item) => matchesQuery(item, query))
    .sort(byPickerOrder)
    .slice(0, Math.max(0, limit));
}

/** How many items `query` matches before the cap — for the «N από M» note when
 *  the grid is showing only the first `PICK_LIMIT`. */
export function countPickable(items: readonly PickableMedia[], query: string): number {
  return items.filter((item) => matchesQuery(item, query)).length;
}

/** A path as a tile caption: without the `content/media/` every file shares
 *  (the tile is ~100px wide; its tooltip and name say «Εικόνα: <caption>», never the storage path). */
export function pickCaption(path: string): string {
  return path.replace(/^content\/media\//, "");
}
