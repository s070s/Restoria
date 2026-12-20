import { safeAudioEmbedSrc } from "@/lib/safe-urls";
import { parseLink } from "@/lib/video-list";

/**
 * The audio link → player address rule of the media sections (DRK1112). An allow-list of three platforms, each by its
 * exact host: Spotify, Apple Podcasts and SoundCloud. A link to any other site, a look-alike host or a page that has no
 * player (a search, a short link) gives `null`, and the section then shows a plain link. Pure and
 * React-free: the sections, the editor's row notes and `npm test` all call `audioEmbed`.
 *
 * The address built here is only used after the visitor presses play (`audio-facade.tsx`), and is checked once more by
 * `safeAudioEmbedSrc` (`safe-urls.ts`), so a bug in this file cannot frame another host.
 */

type AudioProvider = "spotify" | "apple-podcasts" | "soundcloud";

/** What the facade needs to play one link. */
export interface AudioEmbed {
  provider: AudioProvider;
  /** The platform as the visitor knows it, for the facade's words («Spotify»). */
  providerName: string;
  /** The player address, loaded only after the click. */
  src: string;
  /** The player's height in pixels. */
  height: number;
}

const PROVIDER_NAMES: Readonly<Record<AudioProvider, string>> = {
  spotify: "Spotify",
  "apple-podcasts": "Apple Podcasts",
  soundcloud: "SoundCloud",
};

const SPOTIFY_PAGE_HOSTS: ReadonlySet<string> = new Set(["open.spotify.com"]);
const SPOTIFY_KINDS: ReadonlySet<string> = new Set(["track", "album", "artist", "playlist", "show", "episode"]);
/** A single track or episode fits Spotify's compact player; the rest need the tall one. */
const SPOTIFY_COMPACT_KINDS: ReadonlySet<string> = new Set(["track", "episode"]);
const SPOTIFY_ID_PATTERN = /^[A-Za-z0-9]{10,32}$/;
/** `intl-el` in `open.spotify.com/intl-el/episode/…`: the visitor's language, not part of the address. */
const SPOTIFY_LOCALE_SEGMENT = /^intl-[a-z]{2}(?:-[a-z]{2})?$/i;
const SPOTIFY_COMPACT_HEIGHT = 152;
const SPOTIFY_TALL_HEIGHT = 352;

const APPLE_PAGE_HOSTS: ReadonlySet<string> = new Set(["podcasts.apple.com", "embed.podcasts.apple.com"]);
const APPLE_EMBED_ORIGIN = "https://embed.podcasts.apple.com";
const APPLE_PATH_PATTERN = /^\/[a-z]{2}\/podcast\/[^/]+\/id\d{5,}$/;
const APPLE_EPISODE_ID_PATTERN = /^\d{5,}$/;
const APPLE_EPISODE_HEIGHT = 175;
const APPLE_SHOW_HEIGHT = 450;

const SOUNDCLOUD_PAGE_HOSTS: ReadonlySet<string> = new Set(["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"]);
const SOUNDCLOUD_PLAYER = "https://w.soundcloud.com/player/";
/** The first segments of soundcloud.com that are site pages, not an artist. */
const SOUNDCLOUD_RESERVED: ReadonlySet<string> = new Set([
  "discover",
  "stream",
  "you",
  "upload",
  "search",
  "pages",
  "charts",
  "feed",
  "settings",
  "terms-of-use",
  "popular",
  "mobile",
  "jobs",
  "imprint",
  "people",
]);
/** `soundcloud.com/<artist>/<one of these>` is a tab of the artist's profile, not a track: it plays as the profile. */
const SOUNDCLOUD_PROFILE_TABS: ReadonlySet<string> = new Set(["likes", "followers", "following", "reposts", "albums", "tracks", "popular-tracks", "comments"]);
/** The `secret_token` of a private track: kept in the page address, or the player cannot open it. */
const SOUNDCLOUD_SECRET_TOKEN = /^[A-Za-z0-9_-]{1,64}$/;
const SOUNDCLOUD_SEGMENT_LIMIT = 3;
const SOUNDCLOUD_TRACK_HEIGHT = 166;
const SOUNDCLOUD_LIST_HEIGHT = 352;

function embedOf(provider: AudioProvider, src: string, height: number): AudioEmbed | null {
  return safeAudioEmbedSrc(src) === undefined ? null : { provider, providerName: PROVIDER_NAMES[provider], src, height };
}

/** `open.spotify.com/<kind>/<id>`, with an optional language segment or the `embed` form. */
function spotifyEmbed(url: URL): AudioEmbed | null {
  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0] !== undefined && SPOTIFY_LOCALE_SEGMENT.test(segments[0])) segments.shift();
  if (segments[0] === "embed") segments.shift();
  if (segments.length !== 2) return null;
  const [kind, id] = segments;
  if (!SPOTIFY_KINDS.has(kind) || !SPOTIFY_ID_PATTERN.test(id)) return null;
  const height = SPOTIFY_COMPACT_KINDS.has(kind) ? SPOTIFY_COMPACT_HEIGHT : SPOTIFY_TALL_HEIGHT;
  return embedOf("spotify", `https://open.spotify.com/embed/${kind}/${id}`, height);
}

/** `podcasts.apple.com/<country>/podcast/<name>/id<digits>`, with `?i=<episode>` for one episode. */
function appleEmbed(url: URL): AudioEmbed | null {
  if (!APPLE_PATH_PATTERN.test(url.pathname)) return null;
  const episode = url.searchParams.get("i");
  const hasEpisode = episode !== null && APPLE_EPISODE_ID_PATTERN.test(episode);
  const src = `${APPLE_EMBED_ORIGIN}${url.pathname}${hasEpisode ? `?i=${episode}` : ""}`;
  return embedOf("apple-podcasts", src, hasEpisode ? APPLE_EPISODE_HEIGHT : APPLE_SHOW_HEIGHT);
}

/**
 * `soundcloud.com/<artist>` (a profile), `/<artist>/<track>` or `/<artist>/sets/<name>`; the player takes the page address.
 * A profile tab (`/<artist>/likes`) plays as the profile. A private link's `secret_token` stays in the page address.
 */
function soundcloudEmbed(url: URL): AudioEmbed | null {
  const allSegments = url.pathname.split("/").filter(Boolean);
  const isTab = allSegments.length === 2 && SOUNDCLOUD_PROFILE_TABS.has(allSegments[1].toLowerCase());
  const segments = isTab ? allSegments.slice(0, 1) : allSegments;
  const isPage = segments.length >= 1 && segments.length <= SOUNDCLOUD_SEGMENT_LIMIT && !SOUNDCLOUD_RESERVED.has(segments[0].toLowerCase());
  if (!isPage) return null;
  const token = url.searchParams.get("secret_token");
  const secret = !isTab && token !== null && SOUNDCLOUD_SECRET_TOKEN.test(token) ? `?secret_token=${token}` : "";
  const page = `https://soundcloud.com/${segments.join("/")}${secret}`;
  const options = "auto_play=true&hide_related=true&show_comments=false&visual=false";
  const isTrack = segments.length === 2 && segments[1] !== "sets";
  return embedOf("soundcloud", `${SOUNDCLOUD_PLAYER}?url=${encodeURIComponent(page)}&${options}`, isTrack ? SOUNDCLOUD_TRACK_HEIGHT : SOUNDCLOUD_LIST_HEIGHT);
}

/**
 * The player of an audio link, or null when the link is not one the page may play: another site, a look-alike host
 * (`open.spotify.com.evil.example`), a page with no player (a SoundCloud short link, a Spotify search) or a value that
 * is no web address. A missing `https://` is added; a link with credentials or a port is refused.
 */
export function audioEmbed(raw: unknown): AudioEmbed | null {
  const url = typeof raw === "string" ? parseLink(raw) : null;
  if (!url) return null;
  const host = url.hostname;
  if (SPOTIFY_PAGE_HOSTS.has(host)) return spotifyEmbed(url);
  if (APPLE_PAGE_HOSTS.has(host)) return appleEmbed(url);
  if (SOUNDCLOUD_PAGE_HOSTS.has(host)) return soundcloudEmbed(url);
  return null;
}
