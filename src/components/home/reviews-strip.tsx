import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import { STAR_COUNT } from "@/components/parts/review-parts";
import { routing } from "@/i18n/routing";
import type { SiteMotion } from "@/lib/animation/components";
import type { ReviewLinkStyle, ReviewsLayout } from "@/lib/media-layouts";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { reviewsStripPreset, type ReviewsStripWords } from "@/lib/parts/presets/reviews-strip";
import type { Readers } from "@/lib/readers";
import type { Presence } from "@/lib/schema";
import type { SectionSizing } from "@/lib/section-size";
import type { SectionTone } from "@/lib/tone";
import type { Locale } from "@/lib/types";

interface ReviewsStripProps extends SiteMotion {
  locale: Locale;
  /** `readers.getRating()` — null when the site has no aggregate rating. */
  rating: ReturnType<Readers["getRating"]>;
  /** `readers.getTestimonials(locale)` — the static fallback quotes. */
  testimonials: ReturnType<Readers["getTestimonials"]>;
  /** `readers.getPresence()` — where each `reviewSources` link points. */
  presence: Presence;
  /** Whether `/reviews` is a page this site serves (`readers.getNav(locale).routableSlugs`) — the single
   * all-reviews link renders only then; a link to a page that is not there is the site's own 404. */
  reviewsRoutable: boolean;
  kicker?: string;
  title?: string;
  /** How many quotes to show (default 3) — the doctor fork shows 6. `0` leaves the average alone. */
  limit?: number;
  /** Small print under the caption, e.g. "per DoctorAnytime" when the average reflects one source; `{doctorAnytime}`
   * and `{google}` print that platform's count (`renderRatingNote`). */
  note?: string;
  /** The caption template — see `renderBasedOn`. Unset: no caption. */
  basedOn?: string;
  /** The text of the single `/reviews` link. Unset: no such link. */
  cta?: string;
  /** Ordered `presence` keys, one "all reviews on {platform}" link each (the fork: google, then doctoranytime).
   * Non-empty, it replaces the `/reviews` link; a key whose URL is unset draws no link. */
  reviewSources?: string[];
  /** The link text for a `reviewSources` key: `{platform}` is the platform's neutral name («Google»). Unset:
   * the link reads the platform name alone. */
  allOn?: string;
  /** The title line of the `group` card («Όλες οι κριτικές»), shown only with `linkStyle: "group"`. Unset or empty: no title line. */
  linksTitle?: string;
  /** "classic" (the default) is today's spacing; "compact" is the doctor fork's. */
  rhythm?: "classic" | "compact";
  /** "auto" (default): featured reviews scroll in a carousel, else the card grid; "grid": always the card grid;
   * "aggregate": the average, its caption, the note and the links only — no quotes (plan 34, DESIGN §5.2). */
  layout?: ReviewsLayout;
  /** "plain" (default) draws the platform links as small gold capitals; "card" draws each in a card (DRK1112); "group" draws
   * one card with the title line and a pill button per platform (DRK1113). */
  linkStyle?: ReviewLinkStyle;
  /** "surface" (default) is today's tinted band; "plain" is the page background. */
  tone?: SectionTone;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** The quote cards' «Μέγεθος» (`sizeProp`); unset = today's cards. */
  size?: SectionSizing | null;
  /** RS-UI-C01 «Εύκολη χρήση» (`site.easyUse`): the carousel's larger, worded controls. */
  easy?: boolean;
}

/**
 * The average rating and a few quotes (plan 04's `rating` block — shared core, not
 * vertical-specific). Owner-curated featured reviews win when there are any and
 * scroll in the shared carousel; the static testimonials are the fallback card grid.
 * Every wording and every link is a prop (engine-doctor-parity spec §3.6): the
 * caption is a template (`renderBasedOn`), the all-reviews links are per platform,
 * and none of it reads site text from the messages file. With none of the props set
 * the strip shows three testimonials and an average, exactly as before. Drawn from
 * its preset tree (plan 42 phase 3, `reviewsStripPreset`); this component reads its
 * messages once.
 */
export function ReviewsStrip({ rhythm = "classic", layout = "auto", tone = "surface", as = "h2", size = null, components, section, easy = false, ...rest }: ReviewsStripProps) {
  const t = useTranslations("home.reviews");
  const easyTexts = useTranslations("easyUse");
  const tPresence = useTranslations("presence");
  const words: ReviewsStripWords = {
    kicker: t("kicker"),
    carousel: { region: t("carouselLabel"), previous: t("previous"), next: t("next"), pause: t("pause"), play: t("play") },
    goToPage: (n) => t("goToPage", { n }),
    moreReviews: t("moreReviews"),
    quote: { more: t("showMore"), less: t("showLess"), open: t("quoteOpen"), close: t("quoteClose") },
    platformName: (key) => tPresence(key),
    starsLabel: (score) => t("starsOutOf", { value: score, max: STAR_COUNT }),
    ratingLabel: (score, count) => t("ratingLabel", { value: score, max: STAR_COUNT, count }),
    sourceLink: (source, author) => t("sourceLink", { source, author }),
    sourceProfile: (source) => t("sourceProfile", { source }),
    headline: (count, average, stars) => t("headline", { count, average, stars }),
  };
  // A review is stored in the language its author wrote it, which is not recorded: the site's own language.
  const reviewLang = rest.locale === routing.defaultLocale ? undefined : routing.defaultLocale;
  const easyWords = easy ? { pause: easyTexts("pause"), play: easyTexts("play") } : undefined;
  const tree = reviewsStripPreset({ ...rest, rhythm, layout, tone, size, reviewLang, words, easy: easyWords });
  return drawPreset(tree, as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
