/**
 * The card image of a YouTube video (RS-VIDEO-THUMB): the editor's route `POST /restoria/sites/<slug>/api/media/youtube-thumb`
 * fetches the video's still from YouTube's image host on the editor's server and keeps it in the site's media library, so
 * the published site never contacts YouTube before the visitor presses play. The file goes in through `writeSiteMedia`,
 * the same code path as an upload, and is named `youtube-<id>.jpg`; asking again for the same video reuses that file.
 */
import sharp from "sharp";
import { LIMITS } from "@/lib/limits";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { logOutboundFailure } from "@/lib/slow-log";
import { ui } from "@/lib/ui-text";
import { youtubeVideoId } from "@/lib/video-list";
import { QUICKSTART_LIMITS } from "./quickstart-types";
import { SiteError } from "./site-error";
import { assertWritableSite, listSiteMedia, readSiteMediaFile, writeSiteMedia } from "./sites";

/** The only host a still is fetched from, over https. */
export const YOUTUBE_IMAGE_HOST = "i.ytimg.com";
/** How long the whole fetch of one still (headers and body) may take. */
const YOUTUBE_THUMB_TIMEOUT_MS = 10_000;
/** The largest still accepted: the media library's own upload limit. */
export const YOUTUBE_THUMB_MAX_BYTES = LIMITS.maxFileBytes;
/** The size of the grey image YouTube answers (with status 200) for a still it does not have. */
export const YOUTUBE_PLACEHOLDER_SIZE = { width: 120, height: 90 } as const;
/** The stills to try, best first: the full-size one only exists for some videos, the 480 x 360 one for all. */
const YOUTUBE_THUMB_QUALITIES = ["maxresdefault", "hqdefault"] as const;

const JPEG_TYPE = "image/jpeg";

/** What the route answers: the path of the file, whether it was already there, and the site's media list with it. */
interface YoutubeThumbResult {
  path: string;
  reused: boolean;
  media: MediaLibraryEntry[];
}

/** The still of `videoId` (an id `youtubeVideoId` accepted) at `quality`. */
export function youtubeThumbUrl(videoId: string, quality: (typeof YOUTUBE_THUMB_QUALITIES)[number]): string {
  return `https://${YOUTUBE_IMAGE_HOST}/vi/${videoId}/${quality}.jpg`;
}

/** Where the still of a video is kept in the site's media library. */
export function youtubeThumbPath(videoId: string): string {
  return `content/media/youtube-${videoId}.jpg`;
}

const notYoutube = () => new SiteError("invalid_request", 400, ui("Αυτός δεν είναι σύνδεσμος βίντεο YouTube. Επικολλήστε τη διεύθυνση του βίντεο, π.χ. https://www.youtube.com/watch?v=…"));
const unreachable = () => new SiteError("io_error", 502, ui("Δεν ήταν δυνατή η επικοινωνία με το YouTube. Ελέγξτε τη σύνδεσή σας στο διαδίκτυο και δοκιμάστε ξανά."));
const noImage = () => new SiteError("not_found", 404, ui("Το YouTube δεν έχει εικόνα για αυτό το βίντεο. Ελέγξτε τον σύνδεσμο ή διαλέξτε μια δική σας εικόνα."));
const badAnswer = () => new SiteError("invalid_media", 502, ui("Το YouTube δεν έστειλε έγκυρη εικόνα. Δοκιμάστε ξανά ή διαλέξτε μια δική σας εικόνα."));
const tooBig = () => new SiteError("invalid_media", 502, ui("Η εικόνα του YouTube υπερβαίνει το όριο των 25 MB ανά αρχείο."));

/** The body of `response`, refused as soon as it passes `YOUTUBE_THUMB_MAX_BYTES` (a declared length is checked first). */
async function readLimitedBody(response: Response): Promise<Buffer> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > YOUTUBE_THUMB_MAX_BYTES) throw tooBig();
  const reader = response.body?.getReader();
  if (!reader) throw badAnswer();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > YOUTUBE_THUMB_MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw tooBig();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** `true` for the grey 120 x 90 image YouTube serves in place of a missing still; throws `badAnswer` for bytes `sharp` cannot read. */
async function isPlaceholder(bytes: Buffer): Promise<boolean> {
  try {
    const { width, height, format } = await sharp(bytes, { limitInputPixels: QUICKSTART_LIMITS.maxImagePixels }).metadata();
    if (format !== "jpeg") throw badAnswer();
    return width === YOUTUBE_PLACEHOLDER_SIZE.width && height === YOUTUBE_PLACEHOLDER_SIZE.height;
  } catch (error) {
    throw error instanceof SiteError ? error : badAnswer();
  }
}

/** One still: its bytes, or `null` when YouTube has none at this quality (a 404, or the placeholder image). */
async function downloadStill(url: string, fetchImpl: typeof fetch): Promise<Buffer | null> {
  let bytes: Buffer;
  try {
    // `redirect: "error"`: the host stays the one checked above. The signal also covers reading the body.
    const response = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(YOUTUBE_THUMB_TIMEOUT_MS), headers: { Accept: JPEG_TYPE } });
    // A body that is not read is cancelled, so the connection is freed; not awaited, as a cancel of a shared (tee'd) body only settles when its other branch is dropped too.
    if (response.status === 404) {
      void response.body?.cancel().catch(() => undefined);
      return null;
    }
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      throw badAnswer();
    }
    const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (type !== JPEG_TYPE) {
      void response.body?.cancel().catch(() => undefined);
      throw badAnswer();
    }
    bytes = await readLimitedBody(response);
  } catch (error) {
    // Offline, a timeout, a refused redirect: one sentence; our own refusals keep theirs.
    if (error instanceof SiteError) throw error;
    logOutboundFailure("youtube", error);
    throw unreachable();
  }
  return (await isPlaceholder(bytes)) ? null : bytes;
}

/**
 * Keeps the still of the YouTube video at `link` in the site's media as `content/media/youtube-<id>.jpg`: an existing file
 * of that name is reused (nothing is fetched), else the full-size still is fetched, falling back to the 480 x 360 one when
 * the full-size one is missing. `fetchImpl` is the network (a test passes its own).
 */
export async function saveYoutubeThumb(slug: string, link: string, fetchImpl: typeof fetch = fetch): Promise<YoutubeThumbResult> {
  const videoId = youtubeVideoId(link);
  if (videoId === null) throw notYoutube();
  assertWritableSite(slug);
  const path = youtubeThumbPath(videoId);
  if (readSiteMediaFile(slug, path) !== null) return { path, reused: true, media: listSiteMedia(slug) };
  for (const quality of YOUTUBE_THUMB_QUALITIES) {
    const bytes = await downloadStill(youtubeThumbUrl(videoId, quality), fetchImpl);
    if (bytes === null) continue;
    try {
      const media = writeSiteMedia(slug, [{ path, dataUrl: `data:${JPEG_TYPE};base64,${bytes.toString("base64")}` }]);
      return { path, reused: false, media };
    } catch (error) {
      // A second request for the same video wrote the file while this one was fetching: its file is the answer.
      if (error instanceof SiteError && error.code === "exists") return { path, reused: true, media: listSiteMedia(slug) };
      throw error;
    }
  }
  throw noImage();
}
