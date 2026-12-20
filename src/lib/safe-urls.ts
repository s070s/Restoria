/**
 * Fail-closed checks for the URLs an operator types into `content.json` — a link
 * that ends up in an `<a href>`, an embed that ends up in an `<iframe src>`.
 * Content is not trusted: `/admin` is shared between our accounts and the
 * client's, so a careless or compromised editor is who a `javascript:` link, or
 * a framed look-alike login page, would come from. Each function returns the
 * value to render, or `undefined`, and the caller then renders nothing.
 *
 * The allow-list is enforced here, in code, and not by a `frame-src` policy:
 * a site-wide `script-src`/`frame-src` CSP needs an inventory of every third
 * party the sections load and of Next's inline hydration scripts, and
 * `public/_headers` deliberately stays out of it.
 *
 * Pure, dependency-free and content-free (the `URL` global only), so server
 * components, client components and the `/admin` preview bundle can all import it.
 *
 * What does NOT go through here:
 * - Links the engine builds itself from validated facts — `tel:` from
 *   `contact.phone`, the Google Maps directions link, and any chat link
 *   (`https://wa.me/<digits>`, `viber://chat?…`) built from a validated phone
 *   number. They are not content URLs, and `safeHref` would reject `viber://`:
 *   never route one through here, and never widen `Url` (`schema.ts`) for it.
 * - The Cal.com widget: `cal-booking.tsx` loads it from a fixed script origin and
 *   takes only `integrations.calcom.{username, eventType}`, never a URL.
 * - Presence and social links (`presence.*`, `contact.socials.*`): their schema
 *   type (`Url` in `schema.ts`) already requires an http(s) URL, and they are
 *   plain outbound links, so any host is fine.
 */

/** Schemes a content link may use, besides a site path (`/…`) or an in-page anchor (`#…`). */
const LINK_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * YouTube and Vimeo: what a freeform `video` element embeds. The first five are
 * the hosts `freeform.tsx`'s old substring test matched; `www.youtube-nocookie.com`
 * is YouTube's privacy-enhanced player.
 */
const VIDEO_HOSTS: ReadonlySet<string> = new Set([
  "www.youtube.com",
  "youtube.com",
  "youtu.be",
  "player.vimeo.com",
  "vimeo.com",
  "www.youtube-nocookie.com",
]);

/**
 * Google Maps: `www.google.com` serves "Share → Embed a map" (`/maps/embed?pb=…`),
 * and `maps.google.com` the `…/maps?…&output=embed` form the engine builds itself
 * (`buildMapEmbedUrl` in `content-resolve.ts`, `googleMapsEmbedUrl` in
 * `shop-pure.ts`) and a doctor's stored `embedUrl` uses.
 */
const GOOGLE_HOSTS: ReadonlySet<string> = new Set(["www.google.com", "maps.google.com"]);

/**
 * The paths Google serves a map for framing under: "Share → Embed a map"
 * (`/maps/embed`, and the Embed API's `/maps/embed/v1/…`) and My Maps
 * (`/maps/d/embed`, `/maps/d/u/0/embed`). Any other google.com path — search,
 * a place page, a redirect — is not a map, and is not frameable content.
 */
const GOOGLE_EMBED_PATH = /^\/maps\/(?:d\/(?:u\/\d+\/)?)?embed(?:\/|$)/;

/**
 * The players a page may frame for audio (DRK1112): the address each platform serves its embed from, and nothing
 * else. Spotify's and Apple's pages are links, never frames; SoundCloud's player takes the page address as a
 * `url` parameter, which `audio-embed.ts` builds and `safeAudioEmbedSrc` checks again.
 */
const AUDIO_PLAYER_HOSTS: ReadonlySet<string> = new Set(["open.spotify.com", "embed.podcasts.apple.com", "w.soundcloud.com"]);
/** Spotify serves its embed at `/embed/<kind>/<id>` (`/embed-podcast/…` is the old form and is not allowed). */
const SPOTIFY_EMBED_PATH = /^\/embed\/(?:track|album|artist|playlist|show|episode)\/[A-Za-z0-9]{10,32}\/?$/;
/** Apple's embed is `/<country>/podcast/<slug>/id<digits>` (the same path as the page, on the embed host). */
const APPLE_EMBED_PATH = /^\/[a-z]{2}\/podcast\/[^/]+\/id\d{5,}$/;
/** SoundCloud's player is `/player/` with the page address in `url`. */
const SOUNDCLOUD_EMBED_PATH = "/player/";

/**
 * Whether `hostname` is `domain` or one of its subdomains, by whole labels: `m.facebook.com` is under
 * `facebook.com`, while `facebook.com.evil.example`, `notfacebook.com`, `facebook.com.` (a trailing dot) and a
 * look-alike spelled with other letters (`xn--…`) are not. The one test for "which platform is this link to".
 */
export function hostIsOrUnder(hostname: string, domain: string): boolean {
  const host = hostname.toLowerCase();
  return host === domain || host.endsWith(`.${domain}`);
}

/** A control character (C0 or DEL). The URL parser silently drops tab, CR and LF, which is how
 * `java\tscript:` and `/\t/host` slip past a plain prefix check; no URL an operator meant contains one. */
function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/** `raw` trimmed, or `undefined` when it is not a string, is empty, or holds a control character. */
function clean(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  return value !== "" && !hasControlChar(value) ? value : undefined;
}

function parse(value: string): URL | undefined {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
}

/**
 * A link a page may print: a site path (`/menu` — one leading slash, never `//host` or
 * `/\host`, which a browser reads as another site), an in-page anchor (`#modal-x`), or an
 * absolute `http:`, `https:`, `mailto:` or `tel:` URL. Anything else — `javascript:`,
 * `data:`, `vbscript:`, `file:`, an app scheme, a relative path with no leading slash —
 * is `undefined`, and so is a value that is not a string.
 *
 * Returns the trimmed value, unchanged otherwise.
 */
export function safeHref(raw: unknown): string | undefined {
  const value = clean(raw);
  if (value === undefined) return undefined;
  if (value.startsWith("#")) return value;
  if (value.startsWith("/")) return value[1] === "/" || value[1] === "\\" ? undefined : value;
  const url = parse(value);
  return url && LINK_PROTOCOLS.has(url.protocol) ? value : undefined;
}

/** A Google Maps URL Google serves for framing: an embed path, or `/maps` asked for `output=embed`. */
function isGoogleMapsEmbed(url: URL): boolean {
  if (GOOGLE_EMBED_PATH.test(url.pathname)) return true;
  return url.pathname === "/maps" && url.searchParams.get("output") === "embed";
}

/**
 * The `src` an `<iframe>` may load: `https` only, no credentials and no port, on an
 * allow-listed host — YouTube/Vimeo (any path) or Google Maps (only the embed shapes
 * `isGoogleMapsEmbed` names). Anything else is `undefined`, including a string that
 * merely mentions a good host somewhere (`https://evil.example/?youtube.com`).
 *
 * The check runs on the parsed URL, the same parse the browser applies to the
 * attribute, so `https://www.youtube.com@evil.example/` is judged by its real host.
 * Returns the trimmed value, not a re-serialised one, so what the operator pasted
 * is what renders.
 */
export function safeEmbedSrc(raw: unknown): string | undefined {
  const value = clean(raw);
  if (value === undefined) return undefined;
  const url = parse(value);
  if (!url || url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.port !== "") {
    return undefined;
  }
  if (VIDEO_HOSTS.has(url.hostname)) return value;
  return GOOGLE_HOSTS.has(url.hostname) && isGoogleMapsEmbed(url) ? value : undefined;
}

/**
 * The `src` an `<iframe>` may load for audio: `https` only, no credentials and no port, on the exact player host of
 * Spotify, Apple Podcasts or SoundCloud, at the path shape that host serves its player under. A page address of
 * those platforms (`open.spotify.com/episode/…`) is not a player and is refused, like any look-alike host
 * (`open.spotify.com.evil.example`, `open.spotify.com@evil.example`, `open-spotify.com`). Returns the trimmed value.
 */
export function safeAudioEmbedSrc(raw: unknown): string | undefined {
  const value = clean(raw);
  if (value === undefined) return undefined;
  const url = parse(value);
  if (!url || url.protocol !== "https:" || url.username !== "" || url.password !== "" || url.port !== "") return undefined;
  if (!AUDIO_PLAYER_HOSTS.has(url.hostname)) return undefined;
  if (url.hostname === "open.spotify.com") return SPOTIFY_EMBED_PATH.test(url.pathname) ? value : undefined;
  if (url.hostname === "embed.podcasts.apple.com") return APPLE_EMBED_PATH.test(url.pathname) ? value : undefined;
  return url.pathname === SOUNDCLOUD_EMBED_PATH && isSoundcloudPageUrl(url.searchParams.get("url")) ? value : undefined;
}

/** SoundCloud's `url` parameter: a `https://soundcloud.com/<user>…` page, nothing else. */
function isSoundcloudPageUrl(raw: string | null): boolean {
  const page = raw === null ? undefined : parse(raw);
  if (!page || page.protocol !== "https:" || page.username !== "" || page.password !== "" || page.port !== "") return false;
  return page.hostname === "soundcloud.com" && page.pathname.length > 1;
}

/**
 * Whether `raw` is an http(s) URL on a YouTube or Vimeo host — what a freeform `video`
 * element frames instead of playing a file. A shape test only: it says the URL is meant as
 * a video embed, not that it may be framed (that is `safeEmbedSrc`). A host name in a query
 * string or path (`https://evil.example/?youtube.com`) does not count.
 */
export function isVideoEmbedUrl(raw: unknown): boolean {
  const value = clean(raw);
  const url = value === undefined ? undefined : parse(value);
  return url !== undefined && (url.protocol === "https:" || url.protocol === "http:") && VIDEO_HOSTS.has(url.hostname);
}

/** The `src="…"` of the first `<iframe …>` in a pasted snippet (the quote is `"` or `'`). */
const IFRAME_SRC = /<iframe\b[^>]*?\ssrc\s*=\s*(["'])([^]*?)\1/i;

/**
 * What an address field should keep when the operator pastes Google's or YouTube's whole `<iframe …></iframe>`
 * snippet: just its `src` address (with `&amp;` read as `&`, as an HTML attribute is). Any other text, including
 * a snippet with no `src`, comes back unchanged. It only reshapes the text; whether the address may be framed is
 * still `safeEmbedSrc`'s call.
 */
export function embedSrcFromPaste(raw: string): string {
  const found = IFRAME_SRC.exec(raw);
  if (!found) return raw;
  return found[2].replaceAll("&amp;", "&").trim();
}

/**
 * Whether `raw` names a file of the site's own media library, the only kind of value a freeform `video` element
 * plays besides a YouTube/Vimeo embed: `content/media/…`, or a site path `/…` (never `//host` or `/\host`), with
 * no scheme, backslash or control character. `videos/clip.mp4`, `https://…` and `javascript:…` are not.
 */
export function isMediaFilePath(raw: unknown): boolean {
  const value = clean(raw);
  if (value === undefined || value.includes("\\")) return false;
  if (value.startsWith("/")) return value[1] !== "/";
  return value.startsWith("content/media/") && value.length > "content/media/".length;
}
