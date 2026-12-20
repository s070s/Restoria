/**
 * RS-UI-HERO-VIDEO: the short silent video that can stand in place of the cut-out photo on the first screen's
 * «Χρώμα και φωτογραφία» look. Which stored files make one playable form, which browsers play it, and how big and
 * long a file may be. Pure: the editor, the section registry and the browser's island all read it.
 */
import { LIMITS } from "@/lib/limits";
import type { Content } from "@/lib/schema";

/** The sibling of the colour look's photo prop `portrait`: the video's stored paths. */
export const HERO_VIDEO_PROP = "portraitVideo";
/** The one folder of these videos: the Worker answers `/media/video/*` with byte ranges (`src/worker/video.ts`), which Safari needs. */
export const HERO_VIDEO_DIR = "content/media/video/";
/** A transparent video is a WebM and, for Apple's browsers, a MOV of the same pictures. */
export const HERO_VIDEO_MAX_FILES = 2;
export const HERO_VIDEO_MAX_BYTES = LIMITS.maxVideoBytes;
export const HERO_VIDEO_MAX_SECONDS = 10;
export const HERO_VIDEO_EXTENSIONS = { webm: "video/webm", mov: "video/quicktime", mp4: "video/mp4" } as const;

type HeroVideoExtension = keyof typeof HERO_VIDEO_EXTENSIONS;

export interface HeroVideoFile {
  src: string;
  type: string;
}

/** `transparent`: a WebM and/or a MOV with a see-through background. `flat`: one MP4 filmed on a flat background. */
export type HeroVideoFiles =
  | { form: "transparent"; webm?: HeroVideoFile; hevc?: HeroVideoFile }
  | { form: "flat"; flat: HeroVideoFile };

interface KeptFile {
  extension: HeroVideoExtension;
  file: HeroVideoFile;
}

function videoExtension(path: string): HeroVideoExtension | null {
  const extension = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
  return Object.hasOwn(HERO_VIDEO_EXTENSIONS, extension) ? (extension as HeroVideoExtension) : null;
}

/** One stored entry as a file the page can name, or `null` for anything else. */
function keptFile(path: unknown, toUrl: (path: unknown) => string | null): KeptFile | null {
  if (typeof path !== "string" || !path.startsWith(HERO_VIDEO_DIR)) return null;
  const extension = videoExtension(path);
  const src = extension ? toUrl(path) : null;
  return extension && src ? { extension, file: { src, type: HERO_VIDEO_EXTENSIONS[extension] } } : null;
}

/**
 * The stored list of paths as one playable form, or `null` when nothing in it is usable. Only the first
 * `HERO_VIDEO_MAX_FILES` usable entries count. An MP4 makes the form flat (H.264 has no transparency), and the first
 * one is the video. Never throws on malformed content.
 */
export function heroVideoFiles(raw: unknown, toUrl: (path: unknown) => string | null): HeroVideoFiles | null {
  if (!Array.isArray(raw)) return null;
  const kept = raw.flatMap((path: unknown) => keptFile(path, toUrl) ?? []).slice(0, HERO_VIDEO_MAX_FILES);
  const first = (wanted: HeroVideoExtension) => kept.find((entry) => entry.extension === wanted)?.file;
  const flat = first("mp4");
  if (flat) return { form: "flat", flat };
  const webm = first("webm");
  const hevc = first("mov");
  if (!webm && !hevc) return null;
  return { form: "transparent", ...(webm ? { webm } : {}), ...(hevc ? { hevc } : {}) };
}

/** Whether Safari and every iPhone browser can play it: they show a MOV with transparency, never a transparent WebM. */
export function playsOnApple(files: HeroVideoFiles): boolean {
  return files.form === "flat" || files.hevc !== undefined;
}

/** Whether Chrome, Edge and Firefox can play it. */
export function playsElsewhere(files: HeroVideoFiles): boolean {
  return files.form === "flat" || files.webm !== undefined;
}

/** Whether any section stored under `value` (a page's or a shared block's sections) holds a video. */
function holdsHeroVideo(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(holdsHeroVideo);
  if (value === null || typeof value !== "object") return false;
  return Object.entries(value).some(
    ([key, inner]) => (key === HERO_VIDEO_PROP && Array.isArray(inner) && inner.length > 0) || holdsHeroVideo(inner),
  );
}

/** Whether the site's pages or shared blocks store a video (read from the stored values, whatever the section holding it). */
export function usesHeroVideo(content: Pick<Content, "pages" | "blocks">): boolean {
  return holdsHeroVideo(content.pages) || holdsHeroVideo(content.blocks);
}

/**
 * A flat-background video standing free (a cut-out photo) fades out over this thin share of each of its four edges, so
 * no box shows on the color field. In a frame it has no fade: the frame crops it.
 */
const FLAT_FADE = "4%";
const FLAT_FADE_END = "96%";
const FLAT_MASK = ["to right", "to bottom"]
  .map((direction) => `linear-gradient(${direction},transparent,#000 ${FLAT_FADE},#000 ${FLAT_FADE_END},transparent)`)
  .join(",");

/**
 * A cut-out video is see-through around its figure, so the still under it has to be unseen while the video plays, or
 * the two would show over each other. By opacity: the photo keeps its place and its alt text. Only on a screen that
 * draws the video (never in print or under reduced motion, where the photo is all there is).
 */
const STILL_UNDER_PLAYING_VIDEO =
  "@media screen and (prefers-reduced-motion: no-preference){:has(>[data-hero-video-playing])>:not([data-hero-video-box]){opacity:0}}";

/**
 * The CSS of the sites that store a video; `""` for the others (`usesHeroVideo`). The video lies over its still photo
 * and copies how that photo stands: a cut-out on the lower edge, centered on a phone and right from `md`; a framed
 * photo (`data-hero-video-frame`) filling its frame, cropped by it with no edge fade. The video is never drawn under reduced motion or in print.
 */
export function heroVideoStyleSheet(used: boolean): string {
  if (!used) return "";
  return [
    "[data-hero-video-box]{position:absolute;inset:0;pointer-events:none}",
    STILL_UNDER_PLAYING_VIDEO,
    "[data-hero-video]{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:bottom center}",
    "@media (min-width:768px){[data-hero-video]{object-position:bottom right}}",
    "[data-hero-video-frame] [data-hero-video]{object-fit:cover;object-position:center}",
    `[data-hero-video-flat]{-webkit-mask-image:${FLAT_MASK};-webkit-mask-composite:source-in;mask-image:${FLAT_MASK};mask-composite:intersect}`,
    "[data-hero-video-frame] [data-hero-video-flat]{-webkit-mask-image:none;mask-image:none}",
    "[data-hero-video-toggle]{position:absolute;right:.75rem;bottom:.75rem;pointer-events:auto;display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;border-radius:9999px;border:0;background:color-mix(in oklab,var(--background) 85%,transparent);color:var(--foreground);cursor:pointer}",
    "[data-hero-video-toggle]:focus-visible{outline:2px solid var(--ring);outline-offset:2px}",
    "@media (prefers-reduced-motion: reduce){[data-hero-video-box]{display:none}}",
    "@media print{[data-hero-video-box]{display:none}}",
  ].join("");
}
