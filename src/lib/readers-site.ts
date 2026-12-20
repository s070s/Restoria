import { animationStyleSheet } from "@/lib/animation/css";
import { L } from "@/lib/content-resolve";
import { headerOverHeroStyleSheet } from "@/lib/header-over-hero-css";
import { heroBackdropStyleSheet, usesClearBackdrop } from "@/lib/hero-backdrop";
import { heroVideoStyleSheet, usesHeroVideo } from "@/lib/hero-video";
import { readingStyleSheet } from "@/lib/reading-style";
import type { ReaderBase, RatingInfo } from "@/lib/readers";
import { withReviewerInitials } from "@/lib/reviewer";
import type { Content, FeaturedReview, FormDefinition } from "@/lib/schema";
import { grainStyleSheet, usesGrain } from "@/lib/section-grain";
import { resolveBlendLength, resolveSectionFocus } from "@/lib/section-look";
import { strongColorStyleSheet, usesStrongColor } from "@/lib/strong-color";
import { letterCaseStyleSheet, lookStyleSheet, themeStyleSheet, typographyStyleSheet } from "@/lib/theme";
import { toneStyleSheet, usedPresetTones } from "@/lib/tone-colors";
import type { Locale } from "@/lib/types";

/* ---- «Εμφάνιση συνδέσμων» (plan 62): one switch, applied here once. */

/**
 * The listings the switch hides. `googleMaps` stays: it is the map and the directions, not a profile of the
 * practice; the booking button reads DoctorAnytime through `getDoctorAnytimeBooking`, never through these.
 */
const HIDDEN_LISTINGS = ["google", "doctoranytime", "xrysosOdigos", "vrisko"] as const satisfies readonly (keyof Content["presence"])[];

/** Whether the site shows its outside links: on unless `site.showLinks` is `false` (absent = on). */
export function linksShown(content: Pick<Content, "site">): boolean {
  return content.site.showLinks !== false;
}

/** `presence` with the hidden listings set to null (the other links as they are). */
function presenceWithoutListings(presence: Content["presence"]): Content["presence"] {
  const shown = { ...presence };
  for (const key of HIDDEN_LISTINGS) shown[key] = null;
  return shown;
}

/** A featured review without its link to the original: the review text, its stars and its source name stay. */
function withoutSourceLink(review: FeaturedReview): FeaturedReview {
  return { ...review, sourceUrl: "" };
}

/** `rating` lives in `coreShape` and belongs to every vertical.
 * Every featured review's `author` leaves here as initials («Maria Example» ->
 * «M. E.», `src/lib/reviewer.ts`): no full reviewer name reaches the HTML, the RSC
 * payload or any structured data, whatever the document holds. */
function readRating(content: Content): RatingInfo | null {
  if (!content.rating) return null;
  const { average, count, asOf, featuredReviews, sources } = content.rating;
  // «Εμφάνιση συνδέσμων» off: no review links to the platforms either.
  const reviews = linksShown(content) ? featuredReviews : featuredReviews.map(withoutSourceLink);
  const info: RatingInfo = { average, count, asOf, featuredReviews: withReviewerInitials(reviews) };
  // Only when the document has them, so a hand-typed rating reads exactly as it always did.
  if (sources) info.sources = sources;
  return info;
}

/** The theme style sheet reader; its animation rules are made once, on the first call. */
function themeStyleSheetReader({ content, options }: ReaderBase): () => string {
  /** The animation rules, made once per readers (the document is fixed; the blog posts' files are read once, not per page). */
  let animationRules: string | undefined;

  /** The client's theme as one stylesheet — the palette overrides (`theme.tokens`) then the
   * typography (`theme.textStyles`, `theme.baseFontSize`, the `system` font stacks), then the
   * «Κεφαλαία» switch (`theme.letterCase`), then the roundness and motion variables (`theme.shape`, `theme.motion`),
   * then the «Ανάγνωση κειμένου» choice (`theme.reading`), then the strong colour of a first screen in «Χρώμα και
   * φωτογραφία» (`strong-color.ts`, only for a site that uses it) — or "" when they set none of it. See `src/lib/theme.ts`. */
  function getThemeStyleSheet(): string {
    // The background presets' variables come last, only for the presets the site uses (`tone-colors.ts`).
    const tones = toneStyleSheet(content.theme, usedPresetTones(content));
    // With the sections' focus on, the engine's play lists end with the block's focus animations (`FOCUS_JOIN`).
    animationRules ??= animationStyleSheet(content, options.extraSections?.(), resolveSectionFocus(content.theme) !== null);
    return (
      themeStyleSheet(content.theme.tokens) +
      typographyStyleSheet(content.theme) +
      letterCaseStyleSheet(content.theme) +
      lookStyleSheet(content.theme) +
      readingStyleSheet(content.theme) +
      heroBackdropStyleSheet(usesClearBackdrop(content), resolveBlendLength(content.theme)) +
      heroVideoStyleSheet(usesHeroVideo(content)) +
      grainStyleSheet(usesGrain(content)) +
      headerOverHeroStyleSheet(content.site.header.overHero === true, content.site.header.logoBacking === true) +
      tones +
      strongColorStyleSheet(content.theme, usesStrongColor(content)) +
      animationRules
    );
  }

  return getThemeStyleSheet;
}

/** The integration and form readers: analytics, Cal.com and Brevo hookups, the Turnstile site key, the forms. */
function integrationReaders({ content }: ReaderBase) {
  /** Cloudflare Web Analytics config (plan 25 §3 task 1) — never localized. */
  function getAnalyticsConfig() {
    return content.integrations.analytics;
  }

  /** Functional third-party hookups (plan 18) — Cal.com, Brevo. */
  function getIntegrations() {
    return content.integrations;
  }

  /** Cloudflare Turnstile site key for the forms pipeline (plan 23 §2) —
   * null until a client site is provisioned. */
  function getTurnstileSiteKey(): string | null {
    return content.integrations.turnstile.siteKey;
  }

  /** A `forms[]` entry by its id (plan 23 §2) — what the `contact-form` section
   * renders — or `null` when the document declares no form by that id, so a
   * section pointing at a removed form renders nothing instead of failing the
   * build. Handed over as authored (`{el, en}` labels), like `getSite()`. */
  function getFormDefinition(id: string): FormDefinition | null {
    return content.forms.find((form) => form.id === id) ?? null;
  }

  return { getAnalyticsConfig, getIntegrations, getTurnstileSiteKey, getFormDefinition };
}

/**
 * The site-settings readers of one `createReaders` call: the theme style sheet, the rating, the vertical, the
 * presence links, the site chrome copy, the contact block, the integrations and the forms.
 */
export function siteReaders(base: ReaderBase) {
  const { content } = base;

  /** Which vertical this document is, for code that must branch on it. */
  function getVertical() {
    return content.vertical;
  }

  /** `presence` as the site shows it: the hidden listings null while «Εμφάνιση συνδέσμων» is off. */
  const shownPresence = linksShown(content) ? content.presence : presenceWithoutListings(content.presence);

  /** Outbound platform-profile links (plan 14 `presence` block) — never localized. While «Εμφάνιση συνδέσμων» is
   * off (`linksShown`), the listings are null; the map and directions link (`googleMaps`) stays. */
  function getPresence() {
    return shownPresence;
  }

  /** The DoctorAnytime page as a booking link (the doctor hero's booking button): booking stays whatever
   * «Εμφάνιση συνδέσμων» says, unlike the same page as a listing (`getPresence`). */
  function getDoctorAnytimeBooking(): string | null {
    return content.presence.doctoranytime;
  }

  /** Site chrome copy — the header CTA, footer blurb/newsletter and 404 text
   * (`site` on `coreShape`, so any vertical). Handed over as authored: `{el, en}`
   * pairs the caller resolves with `L()`, not locale-resolved strings. */
  function getSite() {
    return content.site;
  }

  /** Contact info + hours + socials (`coreShape`) — never localized. */
  function getContact() {
    return content.contact;
  }

  /**
   * The Owner's closed days (`contact.closures`) with each reason in `locale` (`""` when none was given), for the contact
   * section's «open now» line (UXF2-B6-B). Not a part of `getContactFacts()`: the footer receives that object whole.
   */
  function getHoursClosures(locale: Locale) {
    return content.contact.closures.map((closure) => ({
      from: closure.from,
      to: closure.to,
      label: closure.label ? L(closure.label, locale) : "",
    }));
  }

  return {
    getThemeStyleSheet: themeStyleSheetReader(base),
    getRating: () => readRating(content),
    getVertical,
    getPresence,
    getDoctorAnytimeBooking,
    getSite,
    getContact,
    getHoursClosures,
    ...integrationReaders(base),
  };
}
