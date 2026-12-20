import { resolveLocale } from "@/lib/content-resolve";
import { formatRanges } from "@/lib/hours";
import { isRecord } from "@/lib/is-record";
import { PRESENCE_KEYS_BY_VERTICAL } from "@/lib/presence-platforms";
import type { Readers } from "@/lib/readers";
import { WEEK_FROM_MONDAY } from "@/lib/shop-pure";
import type { Locale } from "@/lib/types";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";
import type { ListSource, SiteField } from "./bindings";
import type { PartIcon } from "./tokens";

/*
 * The site's data a part tree binds to (plan 42 phase 2, DESIGN-PHASES-2-5 §2.6): one record per item of each list
 * source, holding exactly the fields `LIST_SOURCE_FIELDS` whitelists (plus `<field>Alt`, a picture's description),
 * and the site's single facts. Read from the readers in the page's language, so the preview binds the draft.
 */

type ItemRecord = Record<string, unknown>;

/** A platform's name as its own brand writes it (the same in both languages). */
const PLATFORM_NAMES: Record<string, string> = {
  google: "Google",
  googleMaps: "Google Maps",
  doctoranytime: "DoctorAnytime",
  xrysosOdigos: "Χρυσός Οδηγός",
  vrisko: "vrisko",
};

/**
 * The icon each platform's item draws (an icon part bound to `icon`, plan 53 CODE-011): one of the part icons that says
 * what the visitor finds there — reviews, the map, booking, a directory listing.
 */
const PLATFORM_ICONS: Record<string, PartIcon> = {
  google: "lucide:star",
  googleMaps: "lucide:map-pin",
  doctoranytime: "lucide:calendar-days",
  xrysosOdigos: "lucide:globe",
  vrisko: "lucide:globe",
};

/** What a closed day shows where its times would be: the page language's `common.closed`, as the footer and the contact card print it. */
const CLOSED_WORD: Record<Locale, string> = { el: elMessages.common.closed, en: enMessages.common.closed };

/** The weekday names the site's own hours table prints (`days` in the next-intl catalogues), by language. */
const DAY_NAMES: Record<Locale, Record<string, string>> = { el: elMessages.days, en: enMessages.days };

/**
 * A day's opening and closing time, only for a day with one range: on a split shift («09:00-13:00, 17:00-20:00»)
 * a first-open / last-close pair would say the business is open through the break, so it gives nothing (`times`
 * has every range).
 */
function singleRangeTimes(ranges: readonly { open: string; close: string }[]): { open?: string; close?: string } {
  if (ranges.length !== 1) return {};
  return { open: ranges[0].open, close: ranges[0].close };
}

function services(readers: Readers, locale: Locale): ItemRecord[] {
  const pageOf = new Map(readers.getServicePages(locale).map((page) => [page.slug, page] as const));
  return readers.getPractice(locale).services.map((service) => ({
    name: service.name,
    description: service.description,
    photo: service.image,
    photoAlt: service.imageAlt,
    icon: service.icon,
    // The service's own page when the site has them, else no link (the card stays a plain block).
    href: pageOf.get(service.slug)?.path,
    // The minutes as a number's text: the unit is the tree's own words around it.
    duration: service.duration === null ? undefined : String(service.duration),
    group: service.group ?? undefined,
    body: pageOf.get(service.slug)?.paragraphs.join("\n\n"),
  }));
}

/** The owner-chosen reviews with their source, else the testimonials of the site's reviews section. */
function reviews(readers: Readers, locale: Locale): ItemRecord[] {
  const featured = readers.getRating()?.featuredReviews ?? [];
  if (featured.length > 0) {
    return featured.map((review) => ({ quote: review.text, author: review.author, source: review.source ?? undefined, rating: String(review.stars) }));
  }
  return readers.getTestimonials(locale).map((testimonial) => ({ quote: testimonial.quote, author: testimonial.author }));
}

/** The week Monday first, as the site's hours table: the day's name in the page's language and all its ranges. */
function hours(readers: Readers, locale: Locale): ItemRecord[] {
  const facts = readers.getContactFacts(locale);
  // No opening hours entered: no rows, so the list shows its empty state, not seven «Κλειστά» (like the footer and the contact card).
  if (!facts.hasHours) return [];
  const week = facts.hours;
  return WEEK_FROM_MONDAY.flatMap((weekday) => week.filter((day) => day.day === weekday)).map((day) => ({
    day: DAY_NAMES[locale][day.day] ?? day.day,
    times: day.open ? formatRanges(day.ranges) : undefined,
    ...(day.open ? singleRangeTimes(day.ranges) : {}),
    closed: day.open ? undefined : CLOSED_WORD[locale],
  }));
}

function presence(readers: Readers): ItemRecord[] {
  const links = readers.getPresence();
  return PRESENCE_KEYS_BY_VERTICAL[readers.getVertical()]
    .filter((platform) => typeof links[platform] === "string")
    .map((platform) => ({ platform, url: links[platform], label: PLATFORM_NAMES[platform], icon: PLATFORM_ICONS[platform] }));
}

/** The pictures of the site's first photo gallery (`photo-gallery` section), each with its description. */
function gallery(readers: Readers, locale: Locale): ItemRecord[] {
  for (const page of readers.content.pages) {
    for (const section of page.sections) {
      if (!("type" in section) || section.type !== "photo-gallery" || !Array.isArray(section.props.photos)) continue;
      const photos = resolveLocale(section.props.photos, locale) as unknown[];
      // The section stores the path under `photo` (`mapPhotoGalleryItems`); a row without one is not shown there either.
      return photos.filter(isRecord).filter((photo) => typeof photo.photo === "string" && photo.photo.trim() !== "").map((photo) => ({ src: photo.photo, alt: photo.alt }));
    }
  }
  return [];
}

/** The items of one list source, each a record of its whitelisted fields, in the page's language. */
export function listSourceItems(source: Exclude<ListSource, "own">, readers: Readers, locale: Locale): ItemRecord[] {
  switch (source) {
    case "services":
      return services(readers, locale);
    case "reviews":
      return reviews(readers, locale);
    case "credentials":
      return readers.getPractice(locale).credentials.map((credential) => ({
        title: credential.title,
        year: credential.year === null ? undefined : String(credential.year),
        institution: credential.institution,
      }));
    case "cv":
      return Object.values(readers.getPractice(locale).cv)
        .flat()
        .map((entry) => ({ title: entry.title, subtitle: entry.subtitle ?? undefined, period: entry.period ?? undefined }));
    case "insurance":
      return readers.getPractice(locale).insurance.map((name) => ({ name }));
    case "expertise":
      return readers.getPractice(locale).expertise.map((name) => ({ name }));
    case "languages":
      return readers.getPractice(locale).languages.map((name) => ({ name }));
    case "hours":
      return hours(readers, locale);
    case "presence":
      return presence(readers);
    case "gallery":
      return gallery(readers, locale);
  }
}

/**
 * One of the site's facts: a text, a picture (`logo`), or — for `book` and `call` — the site action a button
 * leads to, so a bound button always follows the site's own booking link and phone.
 */
export function siteFieldValue(field: SiteField, readers: Readers, locale: Locale): unknown {
  switch (field) {
    case "name":
      return readers.getPractice(locale).doctorName;
    case "specialty":
      return readers.getPractice(locale).specialty;
    case "phone":
      return readers.getContact().phone ?? undefined;
    case "email":
      return readers.getContact().email ?? undefined;
    case "address":
      return readers.getContactFacts(locale).address.full;
    case "book":
    case "call":
      return { type: "action", action: field };
    case "logo":
      return readers.getIdentity().logo ?? undefined;
  }
}
