/**
 * Where an uploaded or edited image is written: a `content/media/…` path the
 * site's media route will accept.
 *
 * The media route (`<base>/api/media`) refuses a file that breaks the shared
 * rules (`src/worker/staged-media.ts`) — a path of `content/media/` plus up to three directories plus a
 * basename of letters, digits and `.` `_` `-` (starting with a letter or digit,
 * at most 100 characters before the extension, 220 in all) that ends in
 * `.png`, `.jpg`, `.jpeg`, `.webp` or `.gif`; an extension that names a
 * different image type than the file's data URL declares; a type that is not
 * one of those four. A raw upload breaks each of them without trying
 * (`photo.jfif`, a 140-character camera name, `logo.svg`). So the media library builds paths here from the
 * file's *type*, never from its own extension, cuts the name short enough that
 * the suffixes added later ("-2", "-edit") still fit, and turns away a type
 * that the media route would not take at all, at upload. Pure — `npm test` holds it to
 * the rules above.
 *
 * A first-screen video (RS-UI-HERO-VIDEO) goes to `content/media/video/`, which the Worker serves with byte ranges.
 */

import { HERO_VIDEO_DIR } from "@/lib/hero-video";
import { greeklishKebab } from "@/lib/slug";
import { isWindowsSafeName } from "@/lib/windows-names";

type StagedExtension = "png" | "jpg" | "webp" | "gif";

/** The image types the media route takes, each with the one extension it is written
 *  under. A `Map`, not an object: `"constructor"` must not look like a type. */
const EXTENSION_BY_MIME = new Map<string, StagedExtension>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"],
  ["image/gif", "gif"],
]);

/** The video types the media route takes under `HERO_VIDEO_DIR`, each with its extension. */
const VIDEO_EXTENSION_BY_MIME = new Map<string, "webm" | "mp4" | "mov">([
  ["video/webm", "webm"],
  ["video/mp4", "mp4"],
  ["video/quicktime", "mov"],
]);

/** The longest file name (before the extension) the media route accepts (`isValidMediaPath`). */
export const MAX_STEM_LENGTH = 100;

/** A fresh name is cut here, 20 characters under the cap, so a crop ("-edit"),
 *  a crop of that crop and a copy counter ("-12") all still fit. */
const NEW_STEM_LENGTH = 80;

/** `"image/jpeg"` → `"jpg"`; `null` for a type the media route would refuse (SVG,
 *  AVIF, BMP, TIFF, …). */
export function stagedImageExtension(mimeType: string): StagedExtension | null {
  return EXTENSION_BY_MIME.get(mimeType.trim().toLowerCase()) ?? null;
}

/** Lower-case ASCII letters and digits, runs of anything else becoming one
 *  dash — `"Résumé Photo (3)"` → `"resume-photo-3"`. Greek letters are transliterated
 *  (`"Φωτογραφία ιατρείου"` → `"fotografia-iatreiou"`, audit 38 MEDIA-11). Empty
 *  when nothing survives (a name of symbols only). */
function slugify(stem: string): string {
  return greeklishKebab(stem.normalize("NFKD"));
}

/** `base` cut to at most `max` characters, without a separator left hanging at
 *  the cut. */
function fit(base: string, max: number): string {
  return base.slice(0, max).replace(/[-._]+$/, "");
}

/** `<dir><stem>.<ext>`, or a `-2`, `-3`… copy of it when `taken` already has
 *  that path — the copy counter is squeezed in under the 100-character cap. */
function uniquePath(dir: string, stem: string, ext: string, taken: ReadonlySet<string>): string {
  const tail = ext ? `.${ext}` : "";
  let path = `${dir}${stem}${tail}`;
  for (let n = 2; taken.has(path); n++) {
    const suffix = `-${n}`;
    path = `${dir}${fit(stem, MAX_STEM_LENGTH - suffix.length)}${suffix}${tail}`;
  }
  return path;
}

/** A newly uploaded file's name without its extension, as the media route takes it. */
function newStem(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const slug = fit(slugify(dot > 0 ? fileName.slice(0, dot) : fileName), NEW_STEM_LENGTH) || "file";
  // `AUX.png` would be refused by the media route (a Windows device name, SEC-002): it is staged as `aux-1.png` instead.
  return isWindowsSafeName(slug) ? slug : `${slug}-1`;
}

/**
 * The path a newly uploaded file is staged at — `content/media/uploads/<slug>.<ext>`,
 * unique against `taken` (the site's paths) — or `null` when its type
 * is not one the media route takes. The extension comes from `mimeType`, so a
 * `photo.jfif` (JPEG) is staged as `photo.jpg` and a `.png` that is really a
 * JPEG as `.jpg`: the extension always agrees with the data URL the file is
 * sent under.
 */
export function stagedUploadPath(fileName: string, mimeType: string, taken: ReadonlySet<string>): string | null {
  const ext = stagedImageExtension(mimeType);
  return ext ? uniquePath("content/media/uploads/", newStem(fileName), ext, taken) : null;
}

/** `stagedUploadPath` for a video: `content/media/video/<slug>.<ext>`, or `null` for any other type. */
export function stagedVideoPath(fileName: string, mimeType: string, taken: ReadonlySet<string>): string | null {
  const ext = VIDEO_EXTENSION_BY_MIME.get(mimeType.trim().toLowerCase());
  return ext ? uniquePath(HERO_VIDEO_DIR, newStem(fileName), ext, taken) : null;
}

/**
 * The path a crop/rotate result is staged at: the source's directory and name
 * plus `-edit` (or a `-2`, `-3`… copy of that), never the source's own path.
 * `mimeType` is the type the result was re-encoded to — the editor only ever
 * produces PNG or JPEG — and sets the extension, so it always agrees with the
 * data URL. A source name outside what the media route accepts (a space, say) is
 * slugified; one that is fine, or that is already long, is kept as far as the
 * 100-character cap allows.
 */
export function editedMediaPath(sourcePath: string, mimeType: string, taken: ReadonlySet<string>): string {
  const ext = stagedImageExtension(mimeType) ?? "jpg";
  const slash = sourcePath.lastIndexOf("/");
  const dir = sourcePath.slice(0, slash + 1);
  const name = sourcePath.slice(slash + 1);
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const base = /^[a-z0-9][a-z0-9._-]*$/i.test(stem) ? stem : slugify(stem);
  return uniquePath(dir, `${fit(base, MAX_STEM_LENGTH - "-edit".length) || "file"}-edit`, ext, taken);
}
