/**
 * Resized copies of a local site's photos (audit 37 B-2/E-10): the local editor's media route
 * (`/restoria/sites/<slug>/media/<path>`) answers `?w=<width>` with the photo scaled down to that width, so the
 * picker grid, the media library and each image field's small preview stop downloading and decoding the
 * full-size camera original, and the local preview shows a screen-sized copy.
 *
 * Only the local route resizes. A deployed `/admin` and the published site serve their `/media/…` files as
 * they are (and the published site has its own build-time variants), so `sizedMediaUrl` leaves every other URL
 * unchanged — a `data:` or `blob:` URL of a file not saved yet, a published `/media/…` URL, an SVG or a GIF.
 *
 * Pure and dependency-free: the editor (client), the preview's resolver and the route (server) share it.
 */

/** A tile or a small preview: about 160 CSS pixels wide, twice that for a sharp picture on a high-density screen. */
export const THUMB_WIDTH = 320;

/** The local preview's photos: wide enough for a hero across a large monitor, far lighter than a camera original. */
export const PREVIEW_WIDTH = 1600;

/** The only widths the route makes: a short fixed list, so a request cannot make it resize to any size it likes. */
export const MEDIA_THUMB_WIDTHS: readonly number[] = [THUMB_WIDTH, PREVIEW_WIDTH];

/** Photo types the route can scale (the same format comes back); SVG needs no copy and an animated GIF would lose its motion. */
const RESIZABLE_FILE = /\.(jpe?g|png|webp)$/i;

/** A file under the local media route: `/restoria/sites/<slug>/media/<path>`, with no query yet (`HostUrls.mediaBase`). */
const LOCAL_MEDIA_URL = /^\/restoria\/sites\/[^/?#]+\/media\/[^?#]+$/;

/** Whether a file name or URL path names a photo the route can scale. */
export function isResizableMedia(path: string): boolean {
  return RESIZABLE_FILE.test(path);
}

/**
 * The `?w=` of a media request: `null` when there is none (the original file is served), the width when it is
 * one of `MEDIA_THUMB_WIDTHS`, and `"invalid"` for anything else (the route then refuses the request).
 */
export function parseThumbWidth(raw: string | null): number | null | "invalid" {
  if (raw === null) return null;
  // Written exactly as the list has it: " 320", "0320" or "320.0" is refused, so each width has one URL to cache.
  const width = MEDIA_THUMB_WIDTHS.find((allowed) => String(allowed) === raw);
  return width ?? "invalid";
}

/** The `?w=` that `sizedMediaUrl` adds to a local media URL. */
const SIZE_QUERY = /\?w=\d+$/;

/** The full-size file behind a small copy's URL (`sizedMediaUrl` undone); any other URL unchanged. */
export function originalMediaUrl(url: string): string {
  const withoutSize = url.replace(SIZE_QUERY, "");
  return LOCAL_MEDIA_URL.test(withoutSize) ? withoutSize : url;
}

/** `url` asking the local media route for a copy `width` pixels wide; any other URL unchanged (see the module note). */
export function sizedMediaUrl(url: string, width: number): string {
  if (!LOCAL_MEDIA_URL.test(url) || !isResizableMedia(url)) return url;
  return `${url}?w=${width}`;
}
