/**
 * Pure decisions behind the `intro-video` section (a heading, a poster with one play button, then the
 * browser's own player), kept out of the components so a plain unit test needs no renderer. No React, no
 * content import: the section registry hands the URL resolver in (`readers.mediaUrl`).
 *
 * How the section keeps a 4K profile video cheap: the source is transcoded to a few H.264 renditions
 * (docs/developer/DEVELOPER-GUIDE/, "The intro video"), the `<video>` is `preload="none"` (no video byte is fetched
 * before the visitor presses play) and only ONE rendition is chosen at that moment, by `pickVideoSource`.
 *
 * Ported from the `dr-deigmatias` fork's `src/lib/intro-video.ts` (plan 33). Two things differ: the path
 * rule (`fileUrl`) is decided here and not in a content module, and the caller passes plain props, not one
 * bundle.
 */
import { routing } from "@/i18n/routing";
import { SITE_ROOT_PATH } from "@/lib/content-resolve";
import type { VideoCaption, VideoPoster, VideoSource } from "@/lib/intro-video-playback";
import { MEDIA_REF_PREFIX } from "@/lib/media-refs";
import { trimmedText } from "@/lib/trimmed-text";
import type { Locale } from "@/lib/types";

// The player's pieces live in their own file, so the browser gets only those (see that file).
export {
  type VideoCaption,
  type VideoPoster,
  type VideoSource,
  type VideoTrack,
} from "@/lib/intro-video-playback";

/** The player box's `aspect-ratio` when the section states no (usable) size for its video. */
export const DEFAULT_ASPECT_RATIO = "16 / 9";

const MIME_BY_EXTENSION: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
};

const positive = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

/**
 * The URL a section names one of its files by, the ONE place the two path forms are told apart:
 *  - a site-root path (`/images/video/intro-720.mp4`, `SITE_ROOT_PATH`) is a file under `public/`; this is the
 *    form for video, because it is where the Worker answers byte ranges (`src/worker/video.ts`);
 *  - a `content/media/...` path is a media file (a file staged in the editor wins over the `/media/...`
 *    mirror), like every other media prop;
 *  - anything else (`//host/x.mp4`, `https://...`, `video/x.mp4`) is no path: null, and never reaches `toUrl`.
 * Both path forms go through `toUrl` (the readers' `mediaUrl`, `mediaUrlWith` in `content-resolve.ts`), which
 * returns a site-root path as written on the built site and prefixes it with the local editor's `publicBase`
 * in that editor's preview (plan 34 DESIGN §3.6), so the section never learns where the files are served.
 */
function fileUrl(path: string, toUrl: (path: unknown) => string | null): string | null {
  return isFilePath(path) ? toUrl(path) : null;
}

/** Whether `path` is one of the two forms a section may name a file by (see `fileUrl`). */
function isFilePath(path: string): boolean {
  if (SITE_ROOT_PATH.test(path)) return true;
  return path.startsWith(MEDIA_REF_PREFIX) && path.length > MEDIA_REF_PREFIX.length;
}

/** The MIME type of a rendition: the declared one when it is a video type, else the one its extension says. */
function mimeFor(path: string, declared: string): string | null {
  if (declared.toLowerCase().startsWith("video/")) return declared;
  const extension = path.split("?")[0].split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? null;
}

/**
 * `props.sources` of an `intro-video` section (already locale-resolved) to the renditions the player can
 * choose from, smallest first. An entry with no path, no resolvable URL, no positive width or a type that is
 * not a video is dropped; `type` may be left out when the extension is `.mp4`, `.m4v` or `.webm`. Never
 * throws on malformed content.
 */
export function mapVideoSources(
  raw: unknown,
  toUrl: (path: unknown) => string | null,
): VideoSource[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((entry: unknown): VideoSource[] => {
      if (entry === null || typeof entry !== "object") return [];
      const { src, type, width } = entry as Record<string, unknown>;
      const path = trimmedText(src);
      const url = path ? fileUrl(path, toUrl) : null;
      const w = positive(width);
      const mime = url ? mimeFor(path, trimmedText(type)) : null;
      return url && w && mime ? [{ src: url, type: mime, width: w }] : [];
    })
    .sort((a, b) => a.width - b.width);
}

/** `props.posters` of an `intro-video` section to the poster widths, smallest first. Same rules as the sources. */
export function mapVideoPosters(
  raw: unknown,
  toUrl: (path: unknown) => string | null,
): VideoPoster[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((entry: unknown): VideoPoster[] => {
      if (entry === null || typeof entry !== "object") return [];
      const { src, width } = entry as Record<string, unknown>;
      const path = trimmedText(src);
      const url = path ? fileUrl(path, toUrl) : null;
      const w = positive(width);
      return url && w ? [{ src: url, width: w }] : [];
    })
    .sort((a, b) => a.width - b.width);
}

/**
 * `props.captions` of an `intro-video` section to the caption files the player lists as `<track>`s, in content
 * order. Same path rules as the video files (`fileUrl`); an entry whose `locale` is not one of the site's languages
 * (`routing.locales`) or that repeats a language already listed is dropped, so each language has one file and a
 * name the `languageNames` messages know. Never throws on malformed content.
 */
export function mapVideoCaptions(
  raw: unknown,
  toUrl: (path: unknown) => string | null,
): VideoCaption[] {
  if (!Array.isArray(raw)) return [];
  const captions: VideoCaption[] = [];
  for (const entry of raw) {
    if (entry === null || typeof entry !== "object") continue;
    const { src, locale } = entry as Record<string, unknown>;
    const language = trimmedText(locale);
    const known = (routing.locales as readonly string[]).includes(language);
    const listed = captions.some((caption) => caption.locale === language);
    const path = trimmedText(src);
    const url = path ? fileUrl(path, toUrl) : null;
    if (known && !listed && url) captions.push({ src: url, locale: language as Locale });
  }
  return captions;
}

/* ---- The editor's row warnings (plan 39, SECTA-05): the tests the mappers above apply, said in Greek. ---- */

const NO_PATH_PROBLEM = "Γράψτε τη διαδρομή του αρχείου. Χωρίς αυτήν η γραμμή δεν θα χρησιμοποιηθεί.";
const BAD_PATH_PROBLEM =
  "Η διαδρομή πρέπει να αρχίζει με / (π.χ. /images/video/intro-720.mp4) ή με content/media/. Αλλιώς η γραμμή δεν θα χρησιμοποιηθεί.";
const NO_TYPE_PROBLEM =
  "Το όνομα του αρχείου δεν δείχνει τι βίντεο είναι: διαλέξτε τον «Τύπο αρχείου». Αλλιώς η γραμμή δεν θα χρησιμοποιηθεί.";
const NO_WIDTH_PROBLEM = "Γράψτε το πλάτος του αρχείου σε pixel. Χωρίς αυτό η γραμμή δεν θα χρησιμοποιηθεί.";

/** A list row as a bag of values (the editor's rows are plain objects; anything else is an empty row). */
function rowValues(row: unknown): Record<string, unknown> {
  return row !== null && typeof row === "object" ? (row as Record<string, unknown>) : {};
}

/** What is wrong with a row's file path, or null; the same two path forms `fileUrl` accepts. */
function filePathProblem(raw: unknown): string | null {
  const path = trimmedText(raw);
  if (!path) return NO_PATH_PROBLEM;
  return isFilePath(path) ? null : BAD_PATH_PROBLEM;
}

/** Why `mapVideoSources` would drop this row of «Αρχεία βίντεο» (path, type, width), or null when it is usable. */
export function videoSourceProblem(row: unknown): string | null {
  const { src, type, width } = rowValues(row);
  const pathProblem = filePathProblem(src);
  if (pathProblem) return pathProblem;
  if (mimeFor(trimmedText(src), trimmedText(type)) === null) return NO_TYPE_PROBLEM;
  return positive(width) === null ? NO_WIDTH_PROBLEM : null;
}

/** Why `mapVideoPosters` would drop this row of «Εξώφυλλο» (path, width), or null. */
export function videoPosterProblem(row: unknown): string | null {
  const { src, width } = rowValues(row);
  const pathProblem = filePathProblem(src);
  if (pathProblem) return pathProblem;
  return positive(width) === null ? NO_WIDTH_PROBLEM : null;
}

/** Why `mapVideoCaptions` would drop this row of «Υπότιτλοι» for its file path, or null. */
export function videoCaptionProblem(row: unknown): string | null {
  return filePathProblem(rowValues(row).src);
}

/**
 * The CSS `aspect-ratio` of the player from the video's pixel size (`props.width`, `props.height`):
 * `1920 / 1080`, or `16 / 9` when the section gives no usable size. Reserves the box before anything loads
 * (no layout shift) and fits a portrait or square video too.
 */
export function videoAspectRatio(width: unknown, height: unknown): string {
  const w = positive(width);
  const h = positive(height);
  return w && h ? `${w} / ${h}` : DEFAULT_ASPECT_RATIO;
}
