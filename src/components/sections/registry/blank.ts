import { insuranceFees } from "@/components/sections/insurance";
import { concernEntries } from "@/lib/concerns";
import { buildMapEmbedUrl, type ResolvedSection } from "@/lib/content-resolve";
import { resolveCtaBandLayout } from "@/lib/cta-band";
import { hiddenCvParts, nonEmptyCvGroups } from "@/lib/cv-groups";
import { faqEntries } from "@/lib/faq";
import { logoStripEntries } from "@/lib/logo-strip";
import { mapEmbedLoadsOnDemand, resolveReviewsLayout, splitMapLoadsOnDemand } from "@/lib/media-layouts";
import { numberEntries } from "@/lib/numbers";
import type { Readers } from "@/lib/readers";
import { rowPhoto } from "@/lib/row-photo";
import { stripQuotes } from "@/lib/parts/presets/reviews-strip";
import { firstServices } from "@/lib/parts/presets/services";
import { PRESENCE_KEYS_BY_VERTICAL, presenceForPage } from "@/lib/presence-platforms";
import { safeEmbedSrc, safeHref } from "@/lib/safe-urls";
import { bringEntries, stepEntries } from "@/lib/steps";
import { resolveContactDetailsLayout } from "@/lib/text-variants";
import type { Locale } from "@/lib/types";
import { countProp, textProp, type DrawsNothingMap } from "./props";

/**
 * Section type → "with these props the section draws NOTHING at all" (an empty list, a missing setup), for the types whose
 * emptiness `DrawsNothingMap` does not say: it answers a different question («no heading of its own»), so its entries for
 * `map-embed` and `cal-booking` are always true although they draw a map and a calendar. The page and the editor's preview skip
 * the band wrapper of such a section (`bandPositions`), so it uses up no band colour. Each rule is the one the section's own
 * preset applies when it returns no tree (`src/lib/parts/presets/*.ts`); `index.tsx` lays it over `DrawsNothingMap`.
 */
export const BLANK_SECTIONS: DrawsNothingMap = {
  // Neither a map of its own nor one the site's facts build.
  "map-embed": ({ props, locale, readers }) =>
    !safeEmbedSrc(props.embedUrl) && !buildMapEmbedUrl(readers.getPresence().googleMaps, readers.getContact().coords, readers.getContactFacts(locale).address.full),
  // Nothing while Cal.com lacks either half (`calBookingPreset`).
  "cal-booking": ({ readers }) => {
    const { username, eventType } = readers.getIntegrations().calcom;
    return !username || !eventType;
  },
  // Insurers and fees both empty (`insurancePreset`).
  insurance: ({ props, locale, readers }) => readers.getPractice(locale).insurance.length === 0 && insuranceFees(props.fees).length === 0,
  expertise: ({ locale, readers }) => readers.getPractice(locale).expertise.length === 0,
  credentials: ({ locale, readers }) => {
    const { credentials, registrationNo } = readers.getPractice(locale);
    return credentials.length === 0 && !registrationNo;
  },
  cv: ({ props, locale, readers }) => {
    const { cv, languages, registrationNo } = readers.getPractice(locale);
    const hidden = hiddenCvParts(props.hiddenGroups);
    const groups = nonEmptyCvGroups(cv).filter((group) => !hidden.includes(group));
    const spoken = hidden.includes("languages") ? [] : languages.filter((language) => language.trim() !== "");
    const registration = Boolean(registrationNo?.trim()) && Boolean(textProp(props.registrationNoLabel)?.trim());
    return groups.length === 0 && spoken.length === 0 && !registration;
  },
  faq: ({ props }) => faqEntries(props.items).length === 0,
  steps: ({ props }) => stepEntries(props.items).length === 0 && bringEntries(props.bring).length === 0,
  "logo-strip": ({ props, readers }) => logoStripEntries(props.items, readers).length === 0,
  concerns: ({ props }) => concernEntries(props.items).length === 0,
  numbers: ({ props }) => numberEntries(props.items).length === 0,
  // No profile link that passes the safe-link gate (`PresenceLinks`).
  "presence-links": ({ readers, pageHasMap }) => {
    const presence = presenceForPage(readers.getPresence(), pageHasMap === true);
    return !PRESENCE_KEYS_BY_VERTICAL[readers.getVertical()].some((key) => Boolean(safeHref(presence[key])));
  },
  // No service to show (`servicesPreset`: the first `limit` services, none).
  services: ({ props, locale, readers }) => firstServices(readers.getPractice(locale).services, countProp(props.limit)).length === 0,
  // No quote and no rating (`reviewsStripPreset`); the aggregate layout shows no quote, so it needs the rating.
  "reviews-strip": ({ props, locale, readers }) => {
    const rating = readers.getRating();
    const quotes = stripQuotes({ limit: countProp(props.limit), rating, layout: resolveReviewsLayout(props.layout), testimonials: readers.getTestimonials(locale) });
    return quotes.length === 0 && !rating;
  },
  // No title, no text and neither button (`ctaBandPreset`); «Φωτογραφία με φράση» with its photo always draws.
  "cta-band": ({ props, locale, readers }) => {
    if (resolveCtaBandLayout(props.layout) === "photo" && rowPhoto(props.photo, readers)) return false;
    const { call, book } = readers.getSiteActions(locale);
    return !textProp(props.title) && !textProp(props.text) && !call && !book;
  },
  // No element on the canvas (`freeformPreset`): the editor's preview numbers its bands with the same rule (`bandPositions`).
  freeform: ({ props }) => !Array.isArray(props.elements) || props.elements.length === 0,
};

/**
 * Whether one of a page's sections draws a map that loads on demand (UXF2-B6-D, B6-16): a `map-embed` with something to
 * show, or a `contact-details` in the split layout with an address to build its map from. The page's profile links then
 * leave out the «Google Maps» one (`presenceForPage`): the on-demand map has its own «Άνοιγμα στους Χάρτες Google» link.
 * A map behind its click-to-load card has no such link, so beside it the profile link stays (UXF2-B6-D review).
 */
export function pageDrawsMap(sections: readonly ResolvedSection[], locale: Locale, readers: Readers): boolean {
  return sections.some((section) => {
    if (section.type === "map-embed") {
      if (!mapEmbedLoadsOnDemand(section.props.requireConsent)) return false;
      return !BLANK_SECTIONS["map-embed"]({ props: section.props, locale, as: "h2", readers });
    }
    if (section.type !== "contact-details" || resolveContactDetailsLayout(section.props.layout) !== "split-with-map") return false;
    if (!splitMapLoadsOnDemand(section.props.requireConsent)) return false;
    const address = readers.getContactFacts(locale).address.full;
    return buildMapEmbedUrl(readers.getPresence().googleMaps, readers.getContact().coords, address) !== null;
  });
}
