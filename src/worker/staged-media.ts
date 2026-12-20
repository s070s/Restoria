/**
 * Staged-media validation, first written for the retired `/admin` publish route (plan 34 W0), now the rules the local
 * control plane's media route applies to a file it writes straight to disk: a path under
 * `content/media/` with an image basename, an extension that names the data URL's declared type, one of four
 * raster types (never SVG), a size cap, and bytes that start with that type's magic number. Under
 * `content/media/video/` alone, a small WebM, MP4 or MOV passes the same checks (RS-UI-HERO-VIDEO).
 */
import { HERO_VIDEO_DIR, HERO_VIDEO_EXTENSIONS } from "@/lib/hero-video";
import { LIMITS } from "@/lib/limits";
import { isWindowsSafeName } from "@/lib/windows-names";

/** The fields the media route actually needs out of `media-library.tsx`'s
 *  `StagedMediaFile` — deliberately not importing that type directly (it
 *  lives in a `"use client"` admin-UI file); a caller may send the full
 *  shape and the extra fields are simply ignored. */
interface PublishStagedMedia {
  path: string;
  dataUrl: string;
}

/** Every uploaded file must land under this prefix — a client-controlled
 *  `path` reaching the disk unchecked would let a buggy or hostile request
 *  overwrite arbitrary files of the site (e.g. `.github/workflows/*`), not just
 *  media. */
export const MEDIA_PATH_PREFIX = "content/media/";
/** One directory segment under `content/media/`: starts alphanumeric (so no
 *  `.`/`..`, hidden files, or `_headers`/`_redirects`-style names), then
 *  letters, digits, `.`, `_`, `-` only. The client's `slugifyFilename` only
 *  ever emits `[a-z0-9-]`; the wider set covers the committed tree (and
 *  hand-authored names like `Photo.PNG`). */
export const MEDIA_SEGMENT_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
/** The final segment: the same characters, but it must end in one of the four
 *  image extensions this endpoint accepts. `scripts/optimize-media.mjs`
 *  mirrors every file under `content/media/` **verbatim** into `public/media/`,
 *  and the site serves it with a Content-Type chosen from that file's
 *  extension — so an `.html` basename committed with an `image/png` data URL
 *  would go live as a page on the site's own origin (stored XSS/phishing on
 *  the client's domain). */
export const MEDIA_BASENAME_RE = /^[a-z0-9][a-z0-9._-]{0,99}\.(png|jpe?g|webp|gif)$/i;
/** The one other basename, accepted only directly under `HERO_VIDEO_DIR`: for the same reason as above (the basename
 *  sets the Content-Type the site serves), only these three video types join. */
const VIDEO_BASENAME_RE = /^[a-z0-9][a-z0-9._-]{0,99}\.(webm|mp4|mov)$/i;
/** The one type each accepted extension stands for. */
export const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ...HERO_VIDEO_EXTENSIONS,
};
/** What `media-library.tsx`'s uploader can ever actually produce (a raw
 *  `image/*` file-input pick, or a canvas re-encode to png/jpeg) —
 *  deliberately excludes `image/svg+xml`: an SVG is XML that can carry a
 *  `<script>`/event-handler payload, and `media-optimize.ts` already
 *  documents that this repo does no SVG sanitization at build time. A
 *  pictogram `.svg` (`schema.ts`'s `services[].icon`) is a legitimate
 *  content type in this multi-vertical codebase, but it isn't something
 *  this endpoint should accept unsanitized from a client-controlled
 *  `dataUrl` — it needs its own sanitized path if/when that's built. */
const ALLOWED_MEDIA_MIME_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
/** The video types of `VIDEO_BASENAME_RE`. */
const ALLOWED_VIDEO_MIME_TYPES = new Set<string>(Object.values(HERO_VIDEO_EXTENSIONS));
/** Bounds both the GitHub API call count (one blob POST per staged file, on
 *  top of the ~6 fixed calls a publish always makes) and how much of a
 *  single request body this endpoint will process — a real editing session
 *  stages a handful of images per Publish, never hundreds. */
const MAX_STAGED_MEDIA_FILES = 50;

/** `"data:image/png;base64,AAAA..."` -> `"AAAA..."` — the file is written from
 *  the base64 payload alone, not the `data:` URL wrapper.
 *  Only called after `parseStagedMedia` has already validated the dataUrl
 *  shape, mime type and decoded size, so this never needs to fail. */
export function base64FromDataUrl(dataUrl: string): string {
  return dataUrl.slice(dataUrl.indexOf(",") + 1);
}

const DATA_URL_RE = /^data:([^;,]+);base64,([A-Za-z0-9+/]*={0,2})$/;

/** How many leading bytes of a file `hasImageSignature` reads — the longest
 *  signature below (WebP's `RIFF`, four size bytes, `WEBP`). */
export const SIGNATURE_BYTES = 12;

/** What a file of each accepted image type has to start with (its "magic
 *  number"), as byte values; `null` matches any byte (WebP's RIFF header
 *  carries the file's size there). The data URL's label and the path's
 *  extension are only claims the client makes — this is the one check of the
 *  bytes themselves. An empty file has no signature, so it fails too. */
const IMAGE_SIGNATURES = new Map<string, ReadonlyArray<ReadonlyArray<number | null>>>([
  ["image/png", [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]]], // 0x89 "PNG" CR LF 0x1A LF
  ["image/jpeg", [[0xff, 0xd8, 0xff]]], // start-of-image marker, then the first marker's 0xFF
  [
    "image/gif",
    [
      [0x47, 0x49, 0x46, 0x38, 0x37, 0x61], // "GIF87a"
      [0x47, 0x49, 0x46, 0x38, 0x39, 0x61], // "GIF89a"
    ],
  ],
  ["image/webp", [[0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50]]], // "RIFF", size, "WEBP"
]);

/** `ftyp` after the four size bytes: how an MP4 and a QuickTime file both start. */
const FTYP_SIGNATURE = [null, null, null, null, 0x66, 0x74, 0x79, 0x70];
/** The same first-bytes rule for the three video types (RS-UI-HERO-VIDEO). */
const VIDEO_SIGNATURES = new Map<string, ReadonlyArray<ReadonlyArray<number | null>>>([
  ["video/webm", [[0x1a, 0x45, 0xdf, 0xa3]]], // the EBML magic number
  ["video/mp4", [FTYP_SIGNATURE]],
  ["video/quicktime", [FTYP_SIGNATURE]],
]);

function startsWithOne(head: string, signatures: ReadonlyArray<ReadonlyArray<number | null>>): boolean {
  return signatures.some((signature) => signature.every((byte, i) => byte === null || head.charCodeAt(i) === byte));
}

/** Whether `head` — a decoded file's first bytes, one character per byte, as
 *  `atob` returns them — starts with one of `mimeType`'s signatures. A type
 *  with no signature listed never matches. */
export function hasImageSignature(mimeType: string, head: string): boolean {
  return startsWithOne(head, IMAGE_SIGNATURES.get(mimeType) ?? []);
}

/** `hasImageSignature` for a video type. */
function hasVideoSignature(mimeType: string, head: string): boolean {
  return startsWithOne(head, VIDEO_SIGNATURES.get(mimeType) ?? []);
}

/** Whether the declared type is an accepted one, the file is within that kind's size cap and its bytes are that type. */
function isAcceptedFile({ mimeType, byteLength, head }: { mimeType: string; byteLength: number; head: string }): boolean {
  if (ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) return byteLength <= LIMITS.maxVideoBytes && hasVideoSignature(mimeType, head);
  return ALLOWED_MEDIA_MIME_TYPES.has(mimeType) && byteLength <= LIMITS.maxFileBytes && hasImageSignature(mimeType, head);
}

/** Validates shape, declared mime type, base64 well-formedness, and decoded
 *  size all at once — `atob` both proves the payload is well-formed base64
 *  and hands back the exact decoded byte length for the size cap, so there
 *  is no separate regex-vs-decode step to keep in sync. `head` is the file's
 *  first bytes, for `hasImageSignature`; the rest of the decoded string is
 *  not kept. */
function decodedMediaInfo(dataUrl: string): { mimeType: string; byteLength: number; head: string } | null {
  const match = DATA_URL_RE.exec(dataUrl);
  if (!match) return null;
  const [, mimeType, payload] = match;
  try {
    const bytes = atob(payload);
    return { mimeType, byteLength: bytes.length, head: bytes.slice(0, SIGNATURE_BYTES) };
  } catch {
    return null;
  }
}

/** `content/media/` plus at most three directories and an image basename
 *  (`<name>.png|jpg|jpeg|webp|gif`), no traversal, no trailing slash, no
 *  control characters, at most 220 characters — a client-controlled path
 *  reaching the disk unvalidated would let a buggy or hostile request
 *  overwrite arbitrary files of the site, not just media, and one whose
 *  basename isn't an image would be served as-is from the site's own origin
 *  (see `MEDIA_BASENAME_RE`). A video basename (`VIDEO_BASENAME_RE`) passes
 *  only for a file directly under `content/media/video/`. `parseStagedMedia`
 *  separately checks that the extension matches the data URL's declared type
 *  and that the decoded bytes start with that type's magic number
 *  (`IMAGE_SIGNATURES`, `VIDEO_SIGNATURES`). */
export function isValidMediaPath(path: string): boolean {
  if (!path.startsWith(MEDIA_PATH_PREFIX) || path.endsWith("/")) return false;
  if (path.includes("..")) return false;
  if (/[\x00-\x1f]/.test(path)) return false;
  const segments = path.slice(MEDIA_PATH_PREFIX.length).split("/");
  if (segments.length === 0 || segments.length > 4 || path.length > 220) return false;
  // A name Windows cannot hold (`aux.png`, `a./`) would break the Owner's clone of the site (SEC-002).
  if (!segments.every(isWindowsSafeName)) return false;
  const basename = segments.pop()!;
  if (!segments.every((segment) => MEDIA_SEGMENT_RE.test(segment))) return false;
  const inVideoFolder = path === `${HERO_VIDEO_DIR}${basename}`;
  return MEDIA_BASENAME_RE.test(basename) || (inVideoFolder && VIDEO_BASENAME_RE.test(basename));
}

export function parseStagedMedia(body: unknown): PublishStagedMedia[] | null {
  if (body === null || typeof body !== "object") return null;
  const raw = (body as { stagedMedia?: unknown }).stagedMedia;
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > MAX_STAGED_MEDIA_FILES) return null;
  const result: PublishStagedMedia[] = [];
  for (const entry of raw) {
    if (
      typeof entry !== "object" ||
      entry === null ||
      typeof (entry as { path?: unknown }).path !== "string" ||
      typeof (entry as { dataUrl?: unknown }).dataUrl !== "string"
    ) {
      return null;
    }
    const path = (entry as { path: string }).path;
    const dataUrl = (entry as { dataUrl: string }).dataUrl;
    if (!isValidMediaPath(path)) return null;

    const info = decodedMediaInfo(dataUrl);
    // The extension is what the site serves the file's Content-Type from, so
    // it has to name the same image type the data URL declares (a `.png` path
    // carrying `image/jpeg` is refused, not silently committed mislabelled).
    // The bytes have to be that image type too: a committed `.png` that is
    // empty, or really an HTML page or a renamed JPEG, is served under an
    // image's Content-Type, and `scripts/optimize-media.mjs` fails the build on
    // a `.png`/`.jpg` it cannot read at every build after. The signature is
    // checked last.
    const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
    if (!info || MIME_BY_EXT[ext] !== info.mimeType || !isAcceptedFile(info)) return null;
    result.push({ path, dataUrl });
  }
  return result;
}
