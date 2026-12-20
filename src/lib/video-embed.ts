import { safeEmbedSrc } from "@/lib/safe-urls";
import { youtubeEmbedSrc, youtubeVideoId } from "@/lib/video-list";

/**
 * The address a video part or a freeform video frames (audit ENGINE2-01). YouTube and Vimeo refuse to be framed from
 * their watch pages (`X-Frame-Options`), so the page address an editor pastes (`youtube.com/watch?v=…`, `youtu.be/…`,
 * `vimeo.com/123456`) becomes the player address of the same video. An address that already is a player address
 * (`youtube.com/embed/…`, `player.vimeo.com/video/…`) stays as it was typed, so a site that has one draws what it drew;
 * so does any `vimeo.com` address that ends in `/embed` (a showcase or an event player). A YouTube playlist page becomes
 * the playlist player, and the start time of a watch address (`t=` / `start=`) is carried over.
 * Pure and React-free: the renderers and the editor's checks use this one function.
 */

const VIMEO_PAGE_HOSTS: ReadonlySet<string> = new Set(["vimeo.com", "www.vimeo.com"]);
const VIMEO_PLAYER_HOST = "player.vimeo.com";
const YOUTUBE_PLAYER_HOSTS: ReadonlySet<string> = new Set(["youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const VIMEO_ID_PATTERN = /^\d+$/;
/** The hash of an unlisted Vimeo video (`vimeo.com/ID/HASH`). */
const VIMEO_HASH_PATTERN = /^[A-Za-z0-9]+$/;
const YOUTUBE_PAGE_HOSTS: ReadonlySet<string> = new Set(["youtube.com", "www.youtube.com"]);
const YOUTUBE_PLAYLIST_PLAYER = "https://www.youtube-nocookie.com/embed/videoseries";
/** A YouTube playlist id (`PL…`, `UU…`, `OLAK5uy_…`). */
const PLAYLIST_ID_PATTERN = /^[A-Za-z0-9_-]+$/;
/** A start time as YouTube writes it: plain seconds, `90s`, `1m30s`, `1h2m3s`. */
const START_TIME_PATTERN = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;

/** The player address of a Vimeo page address (`vimeo.com/ID` or `vimeo.com/ID/HASH`), or undefined. */
function vimeoPlayerSrc(url: URL): string | undefined {
  const segments = url.pathname.split("/").filter(Boolean);
  const [id, hash] = segments;
  if (segments.length < 1 || segments.length > 2 || !VIMEO_ID_PATTERN.test(id)) return undefined;
  if (hash === undefined) return `https://${VIMEO_PLAYER_HOST}/video/${id}`;
  return VIMEO_HASH_PATTERN.test(hash) ? `https://${VIMEO_PLAYER_HOST}/video/${id}?h=${hash}` : undefined;
}

/** The player address of a YouTube playlist page (`youtube.com/playlist?list=ID`), or undefined. */
function youtubePlaylistSrc(url: URL): string | undefined {
  const list = url.searchParams.get("list");
  if (!YOUTUBE_PAGE_HOSTS.has(url.hostname) || url.pathname !== "/playlist") return undefined;
  return list !== null && PLAYLIST_ID_PATTERN.test(list) ? `${YOUTUBE_PLAYLIST_PLAYER}?list=${list}` : undefined;
}

/** The seconds of a start time (`90`, `90s`, `1m30s`), or 0 when there is none or it is not one. */
function startSeconds(value: string | null): number {
  const parts = value === null || value === "" ? null : START_TIME_PATTERN.exec(value);
  if (parts === null) return 0;
  const [, hours = "0", minutes = "0", seconds = "0"] = parts;
  return Number(hours) * SECONDS_PER_HOUR + Number(minutes) * SECONDS_PER_MINUTE + Number(seconds);
}

/** A watch address's player address, starting where the address says (`t=` or `start=`). */
function youtubeWatchSrc(allowed: string, url: URL): string | undefined {
  const videoId = youtubeVideoId(allowed);
  if (videoId === null) return undefined;
  const start = startSeconds(url.searchParams.get("t") ?? url.searchParams.get("start"));
  const player = youtubeEmbedSrc(videoId);
  return start > 0 ? `${player}&start=${start}` : player;
}

/**
 * The `src` an `<iframe>` may load for a pasted video address, or undefined when it cannot be framed: not https, not
 * YouTube/Vimeo (`safeEmbedSrc`), or a page that has no player (a channel, a playlist, a Vimeo profile).
 */
export function videoEmbedSrc(raw: unknown): string | undefined {
  const allowed = safeEmbedSrc(raw);
  if (allowed === undefined) return undefined;
  const url = new URL(allowed);
  const segments = url.pathname.split("/").filter(Boolean);
  if (YOUTUBE_PLAYER_HOSTS.has(url.hostname) && segments[0] === "embed") return allowed;
  if (url.hostname === VIMEO_PLAYER_HOST) return segments[0] === "video" ? allowed : undefined;
  if (VIMEO_PAGE_HOSTS.has(url.hostname)) return segments.at(-1) === "embed" ? allowed : vimeoPlayerSrc(url);
  return youtubePlaylistSrc(url) ?? youtubeWatchSrc(allowed, url);
}
