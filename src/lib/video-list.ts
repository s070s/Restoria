import type { LogoMedia } from "@/lib/logo-strip";
import { safeHref } from "@/lib/safe-urls";
import { trimmedText } from "@/lib/trimmed-text";

/**
 * Pure decisions behind the `video-list` section (plan 71): which YouTube link is a video, and the rows the site
 * draws. Kept out of the component so the field spec and the row warnings need no React.
 */

/** A YouTube video id is exactly 11 characters. */
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS: ReadonlySet<string> = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const NOCOOKIE_HOSTS: ReadonlySet<string> = new Set(["youtube-nocookie.com", "www.youtube-nocookie.com"]);
const SHORT_HOST = "youtu.be";
/** The path forms that carry the id as their second segment (`/shorts/ID`). */
const ID_PATH_PREFIXES: ReadonlySet<string> = new Set(["shorts", "live", "embed"]);

/** The player address of a video: no cookies before the visitor plays, and it starts at once (the click was the consent). */
export function youtubeEmbedSrc(videoId: string): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`;
}

function validId(candidate: string | null | undefined): string | null {
  return candidate && VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
}

/** A pasted address as a URL: `https://` is added when it was left out; anything but http(s) without credentials or a port is none. */
export function parseLink(raw: string): URL | null {
  const text = raw.trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    const isWeb = url.protocol === "https:" || url.protocol === "http:";
    return isWeb && !url.username && !url.password && !url.port ? url : null;
  } catch {
    return null;
  }
}

/**
 * The id of a YouTube video from its address, or null: `youtube.com/watch?v=ID`, `youtu.be/ID`, `/shorts/ID`,
 * `/live/ID`, `/embed/ID` and `youtube-nocookie.com/embed/ID`. A channel, a playlist, another site, a look-alike
 * host or an id of the wrong length is no video.
 */
export function youtubeVideoId(url: string): string | null {
  const link = parseLink(typeof url === "string" ? url : "");
  if (!link) return null;
  const segments = link.pathname.split("/").filter(Boolean);
  const host = link.hostname.toLowerCase();
  if (host === SHORT_HOST) return segments.length === 1 ? validId(segments[0]) : null;
  if (NOCOOKIE_HOSTS.has(host)) return segments.length === 2 && segments[0] === "embed" ? validId(segments[1]) : null;
  if (!YOUTUBE_HOSTS.has(host)) return null;
  if (segments.length === 1 && segments[0] === "watch") return validId(link.searchParams.get("v"));
  const hasIdPath = segments.length === 2 && ID_PATH_PREFIXES.has(segments[0]);
  return hasIdPath ? validId(segments[1]) : null;
}

/** One video as the component draws it: the id found, the texts of the page's language, the poster resolved. */
export interface VideoListEntry {
  videoId: string;
  title: string;
  description: string;
  /** The `content/media` path of the poster, or null. */
  posterSrc: string | null;
  /** The poster's URL (`readers.mediaUrl`), or null for the neutral play card. */
  posterUrl: string | null;
  posterWidth: number | null;
  posterHeight: number | null;
}

/** The videos of an already-localized `props.videos`: a row whose link is no YouTube video is left out. */
export function videoListEntries(value: unknown, media: LogoMedia): VideoListEntry[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row): VideoListEntry[] => {
    const { url, title, description, poster } = (row ?? {}) as { url?: unknown; title?: unknown; description?: unknown; poster?: unknown };
    const videoId = youtubeVideoId(trimmedText(url));
    if (!videoId) return [];
    const posterSrc = trimmedText(poster) || null;
    const posterUrl = media.mediaUrl(posterSrc);
    const dims = posterUrl ? media.mediaDimensions(posterSrc) : null;
    return [
      {
        videoId,
        title: trimmedText(title),
        description: trimmedText(description),
        posterSrc: posterUrl ? posterSrc : null,
        posterUrl,
        posterWidth: dims?.width ?? null,
        posterHeight: dims?.height ?? null,
      },
    ];
  });
}

/** The channel button's address (`props.channelHref`): a safe link, or null for no button. */
export function channelLink(value: unknown): string | null {
  return safeHref(value) ?? null;
}

const MISSING_LINK_PROBLEM = "Λείπει ο σύνδεσμος";
const NOT_YOUTUBE_PROBLEM = "Δεν είναι σύνδεσμος YouTube";

/** Why the site leaves this row of «Βίντεο» out, or null when it is drawn (the editor's row warning). */
export function youtubeLinkProblem(row: unknown): string | null {
  const url = trimmedText(((row ?? {}) as { url?: unknown }).url);
  if (!url) return MISSING_LINK_PROBLEM;
  return youtubeVideoId(url) ? null : NOT_YOUTUBE_PROBLEM;
}
