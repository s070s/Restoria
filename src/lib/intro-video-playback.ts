/**
 * What the intro video's player (`intro-video-player.tsx`, a client component) needs in the browser: the file
 * shapes, the poster `sizes`/`srcset` and the choice of ONE rendition when the visitor presses play.
 *
 * Its own file (plan 43) so the player's JavaScript stays small: `intro-video.ts` also holds the content mappers
 * and the editor's Greek row warnings, which import the content path rules, and none of that has to reach a
 * visitor's browser. `intro-video.ts` re-exports everything here, so other code keeps importing from there.
 */
import type { Locale } from "@/lib/types";

/** One playable rendition of the video. */
export interface VideoSource {
  /** Public URL, e.g. `/images/video/intro-720.mp4`. */
  src: string;
  /** MIME type, e.g. `video/mp4`. */
  type: string;
  /** Frame width in pixels (1280 for the 720p file): what `pickVideoSource` compares with the player. */
  width: number;
}

/** One width of the poster image, for the `srcset` of the still shown before play. */
export interface VideoPoster {
  src: string;
  width: number;
}

/** One caption file (WebVTT) of the video and the language it is written in. */
export interface VideoCaption {
  /** Public URL, e.g. `/images/video/intro.el.vtt`. */
  src: string;
  locale: Locale;
}

/** A caption file as the player draws it: a `<track>` with its language's name, the page's language the default. */
export interface VideoTrack extends VideoCaption {
  /** The language's name in the page's language, e.g. «Ελληνικά» (`languageNames` messages). */
  label: string;
  isDefault: boolean;
}

/** What the browser tells us about the player and the connection when the visitor presses play. */
interface PlaybackEnv {
  /** Rendered width of the player, in CSS pixels. */
  playerWidth: number;
  /** `window.devicePixelRatio`. */
  dpr: number;
  /** `navigator.connection.saveData`, when the browser exposes it. */
  saveData?: boolean;
  /** `navigator.connection.effectiveType` ("slow-2g" | "2g" | "3g" | "4g"), when exposed. */
  effectiveType?: string;
}

/** Connection types that get the smallest rendition however large the screen is. */
const SLOW_CONNECTIONS: ReadonlySet<string> = new Set(["slow-2g", "2g", "3g"]);

/** Whether the visitor's connection asks for as little video as possible: Data Saver, or 3G or slower. */
export function prefersStill(env: Pick<PlaybackEnv, "saveData" | "effectiveType">): boolean {
  return Boolean(env.saveData) || (env.effectiveType !== undefined && SLOW_CONNECTIONS.has(env.effectiveType));
}

/**
 * The `sizes` of the poster `<img>`: at most the width of the section's `max-w-4xl` column (56rem, 896 px at
 * the default 16 px root) and the full viewport width below that. It only steers which poster width the
 * browser picks, so a theme with a larger root font size merely makes it pick the next width up.
 */
export const POSTER_SIZES = "(min-width: 896px) 896px, 100vw";

/** The `srcset` of the poster (`url 640w, url 1280w`); "" when there is no poster. */
export function posterSrcSet(posters: VideoPoster[]): string {
  return posters.map((p) => `${p.src} ${p.width}w`).join(", ");
}

/**
 * Which rendition to load when the visitor presses play (any order; `mapVideoSources` returns them smallest
 * first):
 *  - on Data Saver or a 3G-or-slower connection, the smallest;
 *  - otherwise the smallest rendition at least as wide as the player's physical width
 *    (`playerWidth x dpr`), so a 340 px phone at 3x (1020 px) gets a 1280 px file, a 900 px desktop at 1x
 *    also gets it, and a retina desktop (1800 px) gets a 1920 px file;
 *  - the largest, when even that is narrower than the player.
 * A width or ratio that is not a finite number counts as 0 and 1. Returns null when there is no source at all.
 */
export function pickVideoSource(sources: VideoSource[], env: PlaybackEnv): VideoSource | null {
  if (sources.length === 0) return null;
  const bySize = [...sources].sort((a, b) => a.width - b.width);
  if (prefersStill(env)) return bySize[0];
  const width = Number.isFinite(env.playerWidth) ? Math.max(env.playerWidth, 0) : 0;
  const ratio = Number.isFinite(env.dpr) ? Math.max(env.dpr, 1) : 1;
  return bySize.find((s) => s.width >= width * ratio) ?? bySize[bySize.length - 1];
}
