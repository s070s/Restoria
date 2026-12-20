import { useLocale, useTranslations } from "next-intl";
import { IntroVideoPlayer } from "@/components/sections/intro-video-player";
import { ctaKind } from "@/components/services/service-detail";
import { RichText } from "@/components/shared/rich-text";
import { SectionHeading } from "./section-heading";
import { NewTabText } from "@/components/shared/new-tab-notice";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { childHeading } from "@/lib/heading-level";
import { DEFAULT_ASPECT_RATIO, type VideoCaption, type VideoPoster, type VideoSource, type VideoTrack } from "@/lib/intro-video";
import { localizedHref } from "@/lib/localized-href";
import type { IntroVideoLayout } from "@/lib/people-layouts";
import { splitParagraphs } from "@/lib/service-pages";

/*
 * The FROZEN old markup of the `intro-video` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws the section from its preset around the same player island, and `parts-equivalence-wave-c.test.ts` keeps
 * comparing it with this copy of what `IntroVideo` drew before. Its class strings are literal on purpose (not the
 * recipes), so a changed recipe shows up as a difference. Test code only; never change it.
 */

interface IntroVideoOracleProps {
  /** "stacked" (default, today's markup) or "split" (`resolveIntroVideoLayout`). */
  layout?: IntroVideoLayout;
  /** A short text under the heading; paragraphs separated by a blank line. Empty: nothing is drawn. */
  intro?: string;
  /** The small line over the title. Empty: the messages file's neutral «Meet the doctor». */
  kicker?: string;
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

export function IntroVideoOracle({
  layout = "stacked",
  intro,
  kicker,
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
}: IntroVideoOracleProps) {
  const t = useTranslations("introVideo");
  const tLang = useTranslations("languageNames");
  const locale = useLocale();
  if (sources.length === 0) return null;

  // The heading has no title fallback (an empty title lets the kicker be the heading); the video's accessible
  // name keeps one.
  const label = videoTitle || (doctorName ? t("videoLabel", { name: doctorName }) : title || t("title"));

  const player = (
    <IntroVideoPlayer
      sources={sources}
      posters={posters}
      aspectRatio={aspectRatio}
      label={label}
      playLabel={t("play")}
      tracks={videoTracks(captions, locale, tLang)}
    />
  );
  const paragraphs = splitParagraphs(intro);
  const link = introLink(linkLabel, linkHref);

  if (layout === "split") {
    return (
      <section className="mx-auto max-w-6xl px-4 section-y md:px-6">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-14">
          <div className="min-w-0">
            <SectionHeading kicker={kicker || t("kicker")} title={title} as={as} align="left" />
            <IntroText paragraphs={paragraphs} as={as} />
            {link}
          </div>
          <div className="min-w-0">{player}</div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-4xl px-4 section-y md:px-6">
      <SectionHeading kicker={kicker || t("kicker")} title={title} as={as} />
      {paragraphs.length > 0 || link ? (
        <div className="mx-auto max-w-2xl text-center">
          <IntroText paragraphs={paragraphs} as={as} />
          {link}
        </div>
      ) : null}
      <div className="mt-8 md:mt-10">{player}</div>
    </section>
  );
}

/** The caption files as `<track>`s: each named in the page's language, the page's own language shown by default. */
function videoTracks(captions: VideoCaption[], locale: string, tLang: (key: VideoCaption["locale"]) => string): VideoTrack[] {
  return captions.map((caption) => ({ ...caption, label: tLang(caption.locale), isDefault: caption.locale === locale }));
}

const INTRO_TEXT_CLASS = "mt-4 text-base leading-relaxed text-muted-foreground md:text-lg";

/** The intro's paragraphs, muted like a section subtitle; nothing when there are none. A sub-heading sits one
 * level under the section's heading (`SectionHeading` always draws one). */
function IntroText({ paragraphs, as }: { paragraphs: string[]; as: "h1" | "h2" }) {
  return (
    <RichText
      paragraphs={paragraphs}
      paragraphClassName={INTRO_TEXT_CLASS}
      listClassName={INTRO_TEXT_CLASS}
      subheadingClassName="mt-6"
      subheadingAs={childHeading(as)}
    />
  );
}

/**
 * The button under the intro (audit I32: a way from «meet the doctor» to the full CV), or null without both a label
 * and a link. A site path goes through the locale-aware `Link` (a bare `/about` would lose the `/el` prefix); a full
 * http(s) link opens in a new tab; a `tel:`, `mailto:` or `#` link is a plain anchor.
 */
function introLink(label: string | undefined, href: string | undefined) {
  if (!label?.trim() || !href) return null;
  const kind = ctaKind(href);
  const anchor =
    kind === "internal" ? (
      // A typed `/el/contact` keeps one language, not `/el/el/contact` (audit 38 BUILD-03).
      <Link href={localizedHref(href)}>{label}</Link>
    ) : kind === "external" ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {label}
        <NewTabText />
      </a>
    ) : (
      <a href={href}>{label}</a>
    );
  return (
    <Button asChild variant="outline" className="mt-6 h-12 rounded-full px-8 text-sm tracking-wide">
      {anchor}
    </Button>
  );
}
