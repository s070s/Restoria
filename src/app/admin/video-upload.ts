import { HERO_VIDEO_MAX_BYTES, HERO_VIDEO_MAX_SECONDS } from "@/lib/hero-video";
import { stagedVideoPath } from "@/lib/staged-media-paths";
import { quoted, ui } from "@/lib/ui-text";
import { sniffVideoType, VIDEO_SNIFF_BYTES } from "@/lib/video-sniff";
import type { UploadFiles } from "./media-library";

/**
 * One chosen video for the first screen (RS-UI-HERO-VIDEO), read, checked and named like a photo (`prepareFile`,
 * `media-library.tsx`). The editor converts nothing and removes no background: the file goes up as it is.
 */

/** How long the browser gets to read a video's length before it counts as unknown. */
const DURATION_TIMEOUT_MS = 5000;
/** `String.fromCharCode` takes only so many arguments at once. */
const BASE64_CHUNK_BYTES = 0x8000;
const NOT_A_VIDEO = "ανεβάστε βίντεο WebM, MP4 ή MOV.";

type PreparedVideo = { file: { path: string; dataUrl: string }; error: null } | { file: null; error: string };

/** The video's length in seconds by the browser's own player, or `null` where it cannot read it (a MOV on Windows Chrome). */
function browserDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (seconds: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => done(null), DURATION_TIMEOUT_MS);
    video.preload = "metadata";
    video.onloadedmetadata = () => done(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

async function dataUrlOf(file: File, mimeType: string): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK_BYTES) {
    binary += String.fromCharCode(...bytes.subarray(start, start + BASE64_CHUNK_BYTES));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

/** The upload of one chosen video, or the sentence saying why it was left out: its size, then its bytes, then its length. */
export async function prepareVideoFile(
  file: File,
  paths: ReadonlySet<string>,
  readDuration: (file: File) => Promise<number | null> = browserDuration,
): Promise<PreparedVideo> {
  const fail = (reason: string): PreparedVideo => ({ file: null, error: `${quoted(file.name)}: ${reason}` });
  if (file.size > HERO_VIDEO_MAX_BYTES) {
    return fail(ui("το βίντεο είναι μεγαλύτερο από {mb} MB. Ανεβάστε ένα μικρότερο αρχείο.", { mb: HERO_VIDEO_MAX_BYTES / (1024 * 1024) }));
  }
  try {
    const mimeType = sniffVideoType(new Uint8Array(await file.slice(0, VIDEO_SNIFF_BYTES).arrayBuffer()));
    const path = mimeType === null ? null : stagedVideoPath(file.name, mimeType, paths);
    if (mimeType === null || path === null) return fail(ui(NOT_A_VIDEO));
    const seconds = await readDuration(file);
    if (seconds !== null && seconds > HERO_VIDEO_MAX_SECONDS) {
      return fail(ui("το βίντεο διαρκεί περισσότερο από {seconds} δευτερόλεπτα. Ανεβάστε ένα έως {seconds} δευτερόλεπτα.", { seconds: HERO_VIDEO_MAX_SECONDS }));
    }
    return { file: { path, dataUrl: await dataUrlOf(file, mimeType) }, error: null };
  } catch {
    return fail(ui("αποτυχία ανάγνωσης του αρχείου."));
  }
}

/**
 * Writes one chosen video into the site's folder and chooses it (`onChoose`). Answers the sentence of what failed, or
 * `null`; on a failure nothing is chosen.
 */
export async function uploadVideoAndChoose(
  file: File,
  taken: ReadonlySet<string>,
  upload: UploadFiles,
  onChoose: (path: string) => void,
): Promise<string | null> {
  const prepared = await prepareVideoFile(file, taken);
  if (prepared.error !== null) return prepared.error;
  const { written, failure } = await upload([prepared.file]);
  if (written === 1) onChoose(prepared.file.path);
  return failure;
}
