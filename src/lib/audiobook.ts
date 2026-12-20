import { isFreeFrame } from "@/lib/image-frame";
import type { LogoMedia } from "@/lib/logo-strip";
import { trimmedText } from "@/lib/trimmed-text";

/** The audiobook's cover as the component draws it: the picture resolved, or none. */
export interface AudiobookCover {
  /** The `content/media` path, for the image's size variants. */
  src: string;
  url: string;
  width: number | null;
  height: number | null;
  /** `coverFrame: "free"`: the cover is drawn whole with no frame. Set only when free, so a cover without it keeps today's object. */
  free?: true;
}

/** `props.cover` (and its `props.coverFrame`): a library picture, or null when none is set or the file is missing. */
export function audiobookCover(value: unknown, media: LogoMedia, frame?: unknown): AudiobookCover | null {
  const src = trimmedText(value);
  const url = src ? media.mediaUrl(src) : null;
  if (!src || !url) return null;
  const dims = media.mediaDimensions(src);
  return { src, url, width: dims?.width ?? null, height: dims?.height ?? null, ...(isFreeFrame(frame) ? { free: true as const } : {}) };
}

/** Whether there is anything to draw: a section with no words, no cover and no link renders nothing. */
export function audiobookHasContent(parts: { kicker?: string; title?: string; body?: string; cover: AudiobookCover | null; linkCount: number }): boolean {
  const words = [parts.kicker, parts.title, parts.body].some((text) => trimmedText(text) !== "");
  return words || parts.cover !== null || parts.linkCount > 0;
}
