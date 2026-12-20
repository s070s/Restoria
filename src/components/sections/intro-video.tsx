import { useLocale, useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { DEFAULT_ASPECT_RATIO, type VideoCaption, type VideoPoster, type VideoSource, type VideoTrack } from "@/lib/intro-video";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { introVideoPreset } from "@/lib/parts/presets/intro-video";
import type { IntroVideoLayout } from "@/lib/people-layouts";

interface IntroVideoProps extends SiteMotion {
  /** "stacked" (default, today's markup) or "split" (`resolveIntroVideoLayout`). */
  layout?: IntroVideoLayout;
  /** A short text under the heading; paragraphs separated by a blank line. Empty: nothing is drawn. */
  intro?: string;
  /** The small line over the title. Empty: the messages file's neutral «Meet the doctor». */
  kicker?: string;
  /** True: no small line at all, not even the messages' default. Unset = false = today's markup. With no title either, the section has no heading. */
  hideKicker?: boolean;
  /** The title. Empty: the messages file's neutral «An introduction». */
  title?: string;
  /** The accessible name of the video. Empty: «Introductory video: <doctor's name>» when the document has a
   * doctor (`doctorName`), else the title. */
  videoTitle?: string;
  /** `practice.doctorName`, for the fallback name above; blank when the document sets none. */
  doctorName?: string;
  /** Renditions, smallest first (`mapVideoSources`). With none the section renders nothing. */
  sources: VideoSource[];
  /** Poster widths, smallest first (`mapVideoPosters`). */
  posters?: VideoPoster[];
  /** CSS `aspect-ratio` of the player box (`videoAspectRatio`); 16 / 9 when unset. */
  aspectRatio?: string;
  /** Caption files, one per language (`mapVideoCaptions`); none = a video without captions. */
  captions?: VideoCaption[];
  /** The text of the button under the intro, e.g. «Βιογραφικό» (plan 36 WP4). Empty: no button. */
  linkLabel?: string;
  /** Where that button goes, already checked by `safeHref`: a site path such as `/about` (the locale is added) or a
   * full link (opens in a new tab). Unset: no button. */
  linkHref?: string;
  /** "h1" when this is a page's first section (exactly one h1 per page), else "h2". */
  as?: "h1" | "h2";
}

/**
 * The «Μια εισαγωγή» / «An introduction» section: a heading and one video (`IntroVideoPlayer`), ported from
 * the `dr-deigmatias` fork (plan 33). A synchronous server component: the registry entry
 * (`src/components/sections/index.tsx`) resolves the URLs and the doctor's name with the readers it is given
 * and hands over plain props; only the player is a client component. Drawn from its preset tree (plan 42 phase 3,
 * `introVideoPreset`); this component reads its messages once.
 *
 * A section without a usable source renders nothing, so a missing or misspelt file never leaves an empty
 * heading over a dead box.
 */
export function IntroVideo({
  layout = "stacked",
  intro,
  kicker,
  hideKicker = false,
  title,
  videoTitle,
  doctorName,
  sources,
  posters = [],
  aspectRatio = DEFAULT_ASPECT_RATIO,
  captions = [],
  linkLabel,
  linkHref,
  as = "h2",
  components,
  section,
}: IntroVideoProps) {
  const t = useTranslations("introVideo");
  const tLang = useTranslations("languageNames");
  const locale = useLocale();
  // The heading has no title fallback (an empty title lets the kicker be the heading); the video's accessible
  // name keeps one.
  const label = videoTitle || (doctorName ? t("videoLabel", { name: doctorName }) : title || t("title"));
  const player = { sources, posters, aspectRatio, label, playLabel: t("play"), tracks: videoTracks(captions, locale, tLang) };
  const preset = introVideoPreset({ layout, kicker: hideKicker ? "" : kicker || t("kicker"), title, intro, linkLabel, linkHref, as, player });
  return drawPreset(preset, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}

/** The caption files as `<track>`s: each named in the page's language, the page's own language shown by default. */
function videoTracks(captions: VideoCaption[], locale: string, tLang: (key: VideoCaption["locale"]) => string): VideoTrack[] {
  return captions.map((caption) => ({ ...caption, label: tLang(caption.locale), isDefault: caption.locale === locale }));
}
