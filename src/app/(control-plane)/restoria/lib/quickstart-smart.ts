/**
 * «Αρχείο γρήγορης έναρξης», smart inclusion (plan §3.2): what a site shows follows what the file gave. One pure
 * function, `applySmartInclusion(content, document)`: sections and pages the facts do not feed are removed, those a
 * value newly feeds are added, nothing else is touched. Each rule is idempotent (add when missing, remove when
 * present), so it runs on a created site and on an updated one alike.
 *
 * The document readers at the top (`textValue`, `hasValue`, `indexesUnder` …) are shared by the bind, update and
 * export code: one way to read a `QuickstartDocument`.
 */
import { defaultPropsFor } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import { heroEditorFields, DOCTOR_HERO_LAYOUTS } from "@/lib/doctor-hero";
import { TAIL_TYPES } from "@/lib/variation";
import { audioEmbed } from "@/lib/audio-embed";
import { ui } from "@/lib/ui-text";
import { isRecord } from "./is-record";
import { list, pageBySlug, pagesOf, propsOf, rec, sectionsOf, type Doc } from "./content-tree";
import { dropSelfLinkingBookingBand } from "./sample-content";
import type { FieldValue, PlaceChange, QuickstartDocument, SiteLocale } from "./quickstart-types";


// ---------------------------------------------------------------------------------------------------------
// Reading a document

/** The value as a Greek/English pair (a plain string is the Greek text). */
export function pairOf(value: FieldValue | undefined): { el: string; en: string } {
  if (value === undefined) return { el: "", en: "" };
  if (typeof value === "string") return { el: value, en: "" };
  return { el: value.el ?? "", en: value.en ?? "" };
}

/** The text of `key` in `locale` (Greek by default); `""` when the file has none. */
export function textValue(document: QuickstartDocument, key: string, locale: SiteLocale = "el"): string {
  return pairOf(document.values.get(key))[locale].trim();
}

/** Whether `key` holds a text in either language. */
export function hasValue(document: QuickstartDocument, key: string): boolean {
  const pair = pairOf(document.values.get(key));
  return pair.el.trim() !== "" || pair.en.trim() !== "";
}

/** Whether any of `keys` holds a value. */
function hasAny(document: QuickstartDocument, keys: readonly string[]): boolean {
  return keys.some((key) => hasValue(document, key));
}

/** The item numbers (1-based, ascending) a repeat has under `prefix` (`services` → 1, 2, 3 …), from keys `prefix.N.…` or `prefix.N` that hold a value. */
export function indexesUnder(document: QuickstartDocument, prefix: string): number[] {
  const found = new Set<number>();
  for (const key of document.values.keys()) {
    if (!key.startsWith(`${prefix}.`) || !hasValue(document, key)) continue;
    const number = Number(key.slice(prefix.length + 1).split(".")[0]);
    if (Number.isInteger(number) && number > 0) found.add(number);
  }
  return [...found].sort((left, right) => left - right);
}

export { list, pageBySlug, pagesOf, propsOf, rec, sectionsOf, type Doc };

/** One line per item of a `list` value. */
export function linesOf(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

// ---------------------------------------------------------------------------------------------------------
// Reading and changing a content document as plain data

/** Every inline section of `type` with its page, in document order. */
export function sectionsOfType(content: Doc, type: string): { page: Doc; section: Doc }[] {
  return pagesOf(content).flatMap((page) => sectionsOf(page).filter((section) => section.type === type).map((section) => ({ page, section })));
}

/** Removes every inline section of `type` from every page; answers how many went. */
function removeSections(content: Doc, type: string): number {
  let removed = 0;
  for (const page of pagesOf(content)) {
    const kept = list(page.sections).filter((entry) => !(isRecord(entry) && entry.type === type));
    removed += list(page.sections).length - kept.length;
    page.sections = kept;
  }
  return removed;
}

/** Removes the page `slug`; answers whether there was one. */
function removePage(content: Doc, slug: string): boolean {
  const before = list(content.pages).length;
  content.pages = list(content.pages).filter((page) => !(isRecord(page) && page.slug === slug));
  return list(content.pages).length < before;
}

/** Adds `section` to `page` before its closing contact/map/legal tail (`TAIL_TYPES`). */
function insertBeforeTail(page: Doc, section: Doc): void {
  const sections = list(page.sections);
  let index = sections.length;
  while (index > 1 && isRecord(sections[index - 1]) && TAIL_TYPES.has(String(rec(sections[index - 1]).type))) index -= 1;
  page.sections = [...sections.slice(0, index), section, ...sections.slice(index)];
}

/** A new section of `type` with the editor's own default props, overlaid with `props`. */
export function newSection(type: string, props: Doc): Doc {
  const spec = specFor(type);
  return { type, props: { ...(spec ? defaultPropsFor(spec) : {}), ...props } };
}

// ---------------------------------------------------------------------------------------------------------
// Places (what a user reads in «Θα προστεθούν» / «Θα αφαιρεθούν»)

/** The sections smart inclusion adds or removes, by the words the editor uses. */
function sectionLabel(type: string): string {
  switch (type) {
    case "faq":
      return ui("Συχνές ερωτήσεις");
    case "services":
      return ui("Υπηρεσίες");
    case "credentials":
      return ui("Διαπιστεύσεις");
    case "insurance":
      return ui("Ασφάλιση");
    case "cv":
      return ui("Βιογραφικό");
    case "expertise":
      return ui("Εξειδίκευση");
    case "reviews-strip":
      return ui("Κριτικές");
    case "map-embed":
      return ui("Χάρτης");
    case "presence-links":
      return ui("Σύνδεσμοι προφίλ");
    case "cal-booking":
      return ui("Ημερολόγιο ραντεβού");
    case "video-list":
      return ui("Βίντεο");
    case "episode-list":
      return ui("Podcast");
    case "audiobook":
      return ui("Ηχητικό βιβλίο");
    case "photo-gallery":
      return ui("Φωτογραφίες");
    default:
      return type;
  }
}

/** Every page and every section type on it, as `page` / `page/type` → change entry. */
export function placesOf(content: Doc): Map<string, PlaceChange> {
  const places = new Map<string, PlaceChange>();
  for (const page of pagesOf(content)) {
    const slug = String(page.slug);
    const label = rec(rec(page.nav).label);
    places.set(slug, { page: slug, label: typeof label.el === "string" && label.el ? label.el : slug });
    for (const section of sectionsOf(page)) {
      const type = String(section.type);
      places.set(`${slug}/${type}`, { page: slug, sectionType: type, label: sectionLabel(type) });
    }
  }
  return places;
}

/** The places in `after` that `before` lacks (`added`) and the other way round (`removed`). */
export function diffPlaces(before: Doc, after: Doc): { added: PlaceChange[]; removed: PlaceChange[] } {
  const was = placesOf(before);
  const now = placesOf(after);
  return {
    added: [...now].filter(([key]) => !was.has(key)).map(([, place]) => place),
    removed: [...was].filter(([key]) => !now.has(key)).map(([, place]) => place),
  };
}

// ---------------------------------------------------------------------------------------------------------
// The rules

export const CV_GROUPS = ["education", "experience", "collaborations", "memberships", "publications"] as const;
const WEEKDAY_KEYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const PRESENCE_KEYS = ["doctoranytime", "google", "googleMaps", "xrysosOdigos", "vrisko"] as const;
const PAGE_OF_MEDIA = "media";
const MEDIA_LISTS = ["video-list", "episode-list", "audiobook"] as const;

/** What the document says exists, as booleans the rules read. */
export function factsOf(document: QuickstartDocument) {
  const cv = CV_GROUPS.some((group) => indexesUnder(document, `about.${group}`).length > 0);
  return {
    bio: hasValue(document, "doctor.bio"),
    cv,
    credentials: indexesUnder(document, "about.credentials").length > 0,
    insurance: indexesUnder(document, "about.insurance").length > 0,
    expertise: indexesUnder(document, "about.expertise").length > 0,
    services: indexesUnder(document, "services").length > 0,
    faq: indexesUnder(document, "faq").length > 0,
    reviewItems: indexesUnder(document, "reviews.items").length > 0,
    videos: indexesUnder(document, "media.videos").length > 0,
    podcast: indexesUnder(document, "media.podcast").length > 0,
    audiobook: hasAny(document, ["media.audiobook.title", "media.audiobook.url"]),
    audio: audioRows(document).length > 0,
    gallery: indexesUnder(document, "gallery").length > 0,
    hours: hasAny(document, WEEKDAY_KEYS.map((day) => `hours.${day}`)),
    address: hasAny(document, ["contact.street", "contact.zip", "contact.area", "contact.city"]) || (hasValue(document, "contact.lat") && hasValue(document, "contact.lng")),
    presence: hasAny(document, [...PRESENCE_KEYS.map((key) => `links.${key}`)]),
    calcom: hasValue(document, "booking.calcomUser") && hasValue(document, "booking.calcomEvent"),
    doctoranytime: hasValue(document, "links.doctoranytime"),
    newsletter: textValue(document, "newsletter.enabled") === "true",
    announcement: hasValue(document, "announcement.message"),
    portrait: hasValue(document, "doctor.portrait"),
    heroPhoto: hasValue(document, "practice.heroPhoto"),
    logo: hasValue(document, "practice.logo"),
  };
}
export type Facts = ReturnType<typeof factsOf>;

interface SmartOptions {
  /** `create`: also clears the example's share cards (D16). `update` leaves them alone. */
  readonly mode: "create" | "update";
  /** The design choice for the home hero, when the file names one (it then wins over the portrait-free rule). */
  readonly design?: { readonly home?: string };
  /** `update` only: the top-level groups of the file whose values changed; the rules that rewrite a list run only for their own group (undefined: all). */
  readonly groups?: ReadonlySet<string>;
  /** `update` only: the keys the update writes (undefined: all). The photo rules run only when one of their photo keys is among them. */
  readonly written?: ReadonlySet<string>;
}

/** Whether a rule that rewrites the lists of `group` may run. */
function inScope(options: SmartOptions, group: string): boolean {
  return options.groups === undefined || options.groups.has(group);
}

/** Whether a rule that depends on any of `groups` may run (an update: the file changed one of them). */
function inAnyScope(options: SmartOptions, ...groups: string[]): boolean {
  return groups.some((group) => inScope(options, group));
}

/** Whether the update writes one of `keys` (a create, or a call without `written`, counts every key as written). */
function wroteKey(options: SmartOptions, ...keys: string[]): boolean {
  return options.written === undefined || keys.some((key) => options.written?.has(key));
}

type Rule = (content: Doc, facts: Facts, document: QuickstartDocument, options: SmartOptions) => void;

/** Whether the update writes a key of one of the lists `prefixes` (`about.insurance` covers `about.insurance.2`); a create counts every key as written. */
function wroteUnder(options: SmartOptions, prefixes: readonly string[]): boolean {
  const written = options.written;
  if (written === undefined) return true;
  return [...written].some((key) => prefixes.some((prefix) => key === prefix || key.startsWith(`${prefix}.`)));
}

/**
 * Removes a data-driven section type from every page when its list is empty. An update looks at the list only when the file wrote
 * or cleared a key of that very list (`prefixes`), never because another list of the same group changed.
 */
function dropWhenEmpty(type: string, present: (facts: Facts) => boolean, group: string, prefixes: readonly string[]): Rule {
  return (content, facts, _document, options) => {
    if (!inScope(options, group) || !wroteUnder(options, prefixes)) return;
    if (!present(facts)) removeSections(content, type);
  };
}

/** Section types that belong to the page of a rule: a page is removed only when it holds nothing else (an update never takes another section with it). */
const ABOUT_TYPES: readonly string[] = ["about-doctor", "cv", "credentials", "insurance", "expertise"];

/** Removes page `slug`; in an update only when every section on it is one of `ownTypes`. */
function removeOwnPage(content: Doc, slug: string, ownTypes: readonly string[], options: SmartOptions): void {
  const page = pageBySlug(content, slug);
  if (!page) return;
  if (options.mode === "update" && sectionsOf(page).some((section) => !ownTypes.includes(String(section.type)))) return;
  removePage(content, slug);
}

const aboutRule: Rule = (content, facts, _document, options) => {
  if (!inAnyScope(options, "about", "doctor")) return;
  if (!facts.bio && !facts.cv && !facts.credentials && !facts.insurance && !facts.expertise) removeOwnPage(content, "about", ABOUT_TYPES, options);
};

const servicesRule: Rule = (content, facts, _document, options) => {
  if (!inScope(options, "services")) return;
  if (facts.services) return;
  removeOwnPage(content, "services", ["services"], options);
  removeSections(content, "services");
  const header = rec(rec(content.site).header);
  header.groups = list(header.groups).filter((group) => !(isRecord(group) && group.key === "services"));
  for (const page of pagesOf(content)) {
    const nav = rec(page.nav);
    if (nav.group === "services") nav.group = null;
  }
};

/** The faq items as the section holds them. */
function faqItems(document: QuickstartDocument): Doc[] {
  return indexesUnder(document, "faq").map((number) => ({
    q: pairOf(document.values.get(`faq.${number}.question`)),
    a: pairOf(document.values.get(`faq.${number}.answer`)),
    group: null,
  }));
}

const faqRule: Rule = (content, facts, document, options) => {
  if (!inScope(options, "faq")) return;
  const home = pageBySlug(content, "home");
  if (!facts.faq) {
    removeSections(content, "faq");
    return;
  }
  if (!home) return;
  const existing = sectionsOf(home).find((section) => section.type === "faq");
  if (existing) {
    const before = list(propsOf(existing).items).filter(isRecord);
    propsOf(existing).items = faqItems(document).map((item, index) => (before[index]?.group === undefined ? item : { ...item, group: before[index].group }));
  }
  else insertBeforeTail(home, newSection("faq", { items: faqItems(document) }));
};

/** The rating and its quoted reviews; `null` while the file does not publish an average. */
export function ratingOf(document: QuickstartDocument): Doc | null {
  const average = Number(textValue(document, "reviews.average"));
  if (textValue(document, "reviews.publish") !== "true" || !Number.isFinite(average) || average <= 0) return null;
  const sourceUrl = textValue(document, "reviews.source");
  const items = indexesUnder(document, "reviews.items").map((number) => ({
    author: textValue(document, `reviews.items.${number}.author`),
    stars: Number(textValue(document, `reviews.items.${number}.stars`)) || 5,
    text: textValue(document, `reviews.items.${number}.text`),
    originalDate: textValue(document, `reviews.items.${number}.date`),
    sourceUrl,
    source: null,
  }));
  const count = Number(textValue(document, "reviews.count"));
  return { average, count: Number.isInteger(count) && count >= 0 ? count : items.length, asOf: textValue(document, "reviews.asOf"), featuredReviews: items, candidates: [] };
}

const reviewsRule: Rule = (content, facts, document, options) => {
  if (!inScope(options, "reviews")) return;
  const rating = ratingOf(document);
  // What the file cannot say (the platforms' own figures, the unchosen candidates) stays with the site.
  const kept = rec(content.rating);
  content.rating = rating ? { ...rating, candidates: list(kept.candidates), ...(kept.sources === undefined ? {} : { sources: kept.sources }) } : null;
  if (!rating || !facts.reviewItems) removeSections(content, "reviews-strip");
};

/** One audio player link of the audiobook section: the file's `media.audio.N.title` and `.url`. */
interface AudioRow {
  label: string;
  href: string;
}

/** The audio links the file lists (`media.audio.*`), in order; a row with no link is not one (the site would not draw it). */
function audioRows(document: QuickstartDocument): AudioRow[] {
  return indexesUnder(document, "media.audio").flatMap((number) => {
    const href = textValue(document, `media.audio.${number}.url`);
    return href ? [{ label: textValue(document, `media.audio.${number}.title`), href }] : [];
  });
}

/**
 * The links of the audiobook section the file gives: the audiobook's own link first (labelled with its title, which is
 * how `readAudiobookLinks` in quickstart-update.ts tells it from the players), then every audio link.
 */
export function audiobookLinks(document: QuickstartDocument): AudioRow[] {
  const title = pairOf(document.values.get("media.audiobook.title"));
  const url = textValue(document, "media.audiobook.url");
  return [...(url ? [{ label: title.el, href: url }] : []), ...audioRows(document)];
}

/** The most `media.audio.*` rows an export writes (the template's list is bounded the same way). */
export const MAX_AUDIO_ROWS = 20;

/**
 * Whether the first link of an audiobook section's `props` is the book's own link (`media.audiobook.url`) rather than
 * a player. Without the switch every link is a button and the first is the book's. With it, a first link that is an
 * allow-listed player address (`audioEmbed`) is a player: the section was made of players alone.
 */
export function firstLinkIsOwn(props: Doc): boolean {
  const links = list(props.links).filter(isRecord);
  if (links.length === 0) return false;
  return props.playInPage !== true || audioEmbed(links[0].href) === null;
}

/** The sections of the «Πολυμέσα» page the media lists give. */
function mediaSections(document: QuickstartDocument, facts: Facts, options: SmartOptions, existing?: Doc): Doc[] {
  const sections: Doc[] = [];
  if (facts.videos) {
    const videos = indexesUnder(document, "media.videos").map((number) => ({
      url: textValue(document, `media.videos.${number}.url`),
      title: pairOf(document.values.get(`media.videos.${number}.title`)),
      description: { el: "", en: "" },
      poster: null,
    }));
    sections.push(newSection("video-list", { videos }));
  }
  if (facts.podcast) {
    const episodes = indexesUnder(document, "media.podcast").map((number) => ({
      title: pairOf(document.values.get(`media.podcast.${number}.title`)),
      description: { el: "", en: "" },
      date: textValue(document, `media.podcast.${number}.date`),
      href: textValue(document, `media.podcast.${number}.url`),
    }));
    sections.push(newSection("episode-list", { episodes }));
  }
  if (facts.audiobook || facts.audio) {
    const title = pairOf(document.values.get("media.audiobook.title"));
    // An update that writes no media.audio.* key keeps the section's buttons and its switch: a file exported without the
    // switch holds only the book's own link, and rebuilding the links from it would drop the other buttons.
    const oldProps = existing === undefined ? null : propsOf(existing);
    const keepsPlayers = oldProps !== null && !wroteUnder(options, ["media.audio"]);
    // A section without the switch whose update writes audio rows keeps its store links too: the rows go after them.
    const keepsStoreLinks = oldProps !== null && !keepsPlayers && oldProps.playInPage !== true;
    const ownLink = textValue(document, "media.audiobook.url") ? audiobookLinks(document).slice(0, 1) : [];
    let fed: Doc;
    if (oldProps !== null && (keepsPlayers || keepsStoreLinks)) {
      const oldLinks = list(oldProps.links).filter(isRecord);
      const oldIsOwn = firstLinkIsOwn(oldProps);
      const oldPlayers = oldLinks.slice(oldIsOwn ? 1 : 0);
      // The old own link stays only when the file left its key alone: a cleared media.audiobook.url («Διαγραφή») removes it.
      const first = ownLink.length > 0 || wroteUnder(options, ["media.audiobook.url"]) ? ownLink : oldIsOwn ? oldLinks.slice(0, 1) : [];
      const known = new Set([...first, ...oldPlayers].map((link) => String(link.href)));
      // At most 20 links after the own one in all, because an export writes no more than 20 audio rows back: a row past that
      // is left out (documented in CONTENT-SCHEMA; a doctor's audiobook has a handful of links).
      const room = Math.max(0, MAX_AUDIO_ROWS - oldPlayers.length);
      const added = keepsStoreLinks ? audioRows(document).filter((row) => !known.has(row.href)).slice(0, room) : [];
      // The audio rows the file wrote are on the page now: the switch goes on, as for a new section.
      fed = { title, links: [...first, ...oldPlayers, ...added], ...(added.length > 0 ? { playInPage: true } : {}) };
    } else {
      fed = { title, links: audiobookLinks(document), ...(facts.audio ? { playInPage: true } : {}) };
    }
    // An audiobook the site already has keeps what the file cannot name (its text, cover text, tone) and is shown.
    const kept = existing ? { ...existing, props: { ...propsOf(existing), ...fed } } : newSection("audiobook", fed);
    delete kept.hidden;
    sections.push(kept);
  }
  return sections;
}

const mediaRule: Rule = (content, facts, document, options) => {
  if (!inScope(options, "media")) return;
  const given = facts.videos || facts.podcast || facts.audiobook || facts.audio;
  const existing = pageBySlug(content, PAGE_OF_MEDIA);
  if (!given) return;
  const sections = mediaSections(document, facts, options, existing ? sectionsOf(existing).find((section) => section.type === "audiobook") : undefined);
  if (existing) {
    // Keep what the page holds besides the lists the file feeds, then put the lists in.
    const others = sectionsOf(existing).filter((section) => !(MEDIA_LISTS as readonly string[]).includes(String(section.type)));
    existing.sections = [...sections, ...others];
    return;
  }
  const pages = pagesOf(content);
  const headerOrders = pages.map((page) => Number(rec(page.nav).order)).filter(Number.isFinite);
  const groups = list(rec(rec(content.site).header).groups).filter(isRecord);
  const inAbout = groups.some((group) => group.key === "about");
  const page: Doc = {
    slug: PAGE_OF_MEDIA,
    enabled: true,
    seo: null,
    nav: { label: { el: "Πολυμέσα", en: "Media" }, order: Math.max(0, ...headerOrders) + 1, area: "header", group: inAbout ? "about" : null }, // ui-text-keep: site text, not interface text
    sections,
  };
  const contactIndex = pages.findIndex((candidate) => candidate.slug === "contact");
  const all = list(content.pages);
  const at = contactIndex >= 0 ? all.indexOf(pages[contactIndex]) : all.length;
  content.pages = [...all.slice(0, at), page, ...all.slice(at)];
};

/** The gallery's photos as the section holds them; `resolve` maps a photo field's file name to its site path. */
export function galleryPhotos(document: QuickstartDocument, resolve: (name: string) => string | null): Doc[] {
  return indexesUnder(document, "gallery").flatMap((number) => {
    const path = resolve(textValue(document, `gallery.${number}.photo`));
    if (!path) return [];
    const caption = pairOf(document.values.get(`gallery.${number}.caption`));
    return [{ photo: path, alt: pairOf(document.values.get(`gallery.${number}.alt`)), caption: caption.el || caption.en ? caption : null }];
  });
}

const galleryRule: Rule = (content, facts, _document, options) => {
  if (!inScope(options, "gallery")) return;
  if (!facts.gallery) removeOwnPage(content, "gallery", ["photo-gallery"], options);
};

const hoursRule: Rule = (content, facts, _document, options) => {
  if (inScope(options, "hours") && !facts.hours) rec(content.contact).hours = [];
};

const mapRule: Rule = (content, facts, _document, options) => {
  if (!inScope(options, "contact")) return;
  if (!facts.address) removeSections(content, "map-embed");
};

const linksRule: Rule = (content, facts, _document, options) => {
  if (!inScope(options, "links")) return;
  if (!facts.presence) removeSections(content, "presence-links");
};

const bookingRule: Rule = (content, facts, document, options) => {
  if (!inScope(options, "booking") && !inScope(options, "links")) return;
  const header = rec(rec(content.site).header);
  const label = pairOf(document.values.get("booking.ctaLabel"));
  const text = label.el || label.en ? label : { el: "Ραντεβού", en: "Book" }; // ui-text-keep: site text, not interface text
  if (facts.calcom) {
    const contact = pageBySlug(content, "contact");
    if (contact && !sectionsOf(contact).some((section) => section.type === "cal-booking")) insertBeforeTail(contact, newSection("cal-booking", {}));
    header.cta = { label: { el: text.el, en: text.en }, href: "/contact" };
    // The contact page's booking band follows the header button, so it would link to its own page (UXF2-B6-E review).
    dropSelfLinkingBookingBand(content);
    return;
  }
  removeSections(content, "cal-booking");
  header.cta = facts.doctoranytime ? { label: { el: text.el, en: text.en }, href: "" } : null;
};

const newsletterRule: Rule = (content, facts, document, options) => {
  if (!inScope(options, "newsletter")) return;
  const footer = rec(rec(content.site).footer);
  if (!facts.newsletter) {
    footer.newsletter = null;
    return;
  }
  const consent = pairOf(document.values.get("newsletter.consent"));
  const kept = rec(footer.newsletter);
  footer.newsletter = {
    ...(kept.successMessage === undefined ? {} : { successMessage: kept.successMessage }),
    enabled: true,
    title: pairOf(document.values.get("newsletter.title")),
    body: pairOf(document.values.get("newsletter.body")),
    ...(consent.el || consent.en ? { consentText: consent } : {}),
  };
};

const announcementRule: Rule = (content, facts, document, options) => {
  if (!inScope(options, "announcement")) return;
  if (!facts.announcement) {
    content.announcement = { enabled: false, message: null, link: null, showUntil: null };
    return;
  }
  const tone = textValue(document, "announcement.tone");
  const link = textValue(document, "announcement.linkUrl");
  const keptFrom = rec(content.announcement).showFrom;
  content.announcement = {
    ...(keptFrom === undefined ? {} : { showFrom: keptFrom }),
    enabled: true,
    message: pairOf(document.values.get("announcement.message")),
    link: link || null,
    showUntil: textValue(document, "announcement.until") || null,
    ...(tone === "info" || tone === "warning" ? { tone } : {}),
  };
};

/** The hero layout names that draw no portrait. */
function portraitFreeLayouts(): readonly string[] {
  return DOCTOR_HERO_LAYOUTS.filter((layout) => !heroEditorFields(layout).includes("portrait"));
}

const portraitRule: Rule = (content, facts, _document, options) => {
  // An update touches a picture only when the file wrote that picture's field, and never changes a layout.
  const updating = options.mode === "update";
  const heroPhoto = wroteKey(options, "practice.heroPhoto");
  const portrait = wroteKey(options, "doctor.portrait");
  for (const { section } of sectionsOfType(content, "doctor-hero")) {
    const props = propsOf(section);
    if (heroPhoto && !facts.heroPhoto) {
      props.background = null;
      delete props.backgroundSource;
      delete props.backgroundBlur;
    }
    if (!portrait || facts.portrait) continue;
    props.portrait = null;
    if (updating) continue;
    const named = options.design?.home;
    const layout = typeof props.layout === "string" ? props.layout : "centered";
    if (!named && !portraitFreeLayouts().includes(layout)) props.layout = portraitFreeLayouts()[0] ?? "centered";
  }
  if (portrait && !facts.portrait) {
    for (const { section } of sectionsOfType(content, "about-doctor")) propsOf(section).portrait = null;
  }
  if (wroteKey(options, "practice.logo") && !facts.logo) rec(content.identity).logo = null;
};

/** Header groups no page names and no generated source feeds: the schema needs every nav group to resolve, and an empty one is only a dead menu item. */
function dropEmptyGroups(content: Doc): void {
  const header = rec(rec(content.site).header);
  const used = new Set(pagesOf(content).map((page) => rec(page.nav).group));
  header.groups = list(header.groups).filter((group) => isRecord(group) && (used.has(group.key) || group.source === "services"));
}

const createOnlyRule: Rule = (content, _facts, _document, options) => {
  if (options.mode !== "create") return;
  for (const page of pagesOf(content)) {
    if (isRecord(page.seo)) page.seo.ogImage = null;
  }
};

const RULES: readonly Rule[] = [
  aboutRule,
  dropWhenEmpty("credentials", (facts) => facts.credentials, "about", ["about.credentials"]),
  dropWhenEmpty("insurance", (facts) => facts.insurance, "about", ["about.insurance"]),
  dropWhenEmpty("expertise", (facts) => facts.expertise, "about", ["about.expertise"]),
  dropWhenEmpty("cv", (facts) => facts.cv, "about", CV_GROUPS.map((group) => `about.${group}`)),
  servicesRule,
  faqRule,
  reviewsRule,
  mediaRule,
  galleryRule,
  hoursRule,
  mapRule,
  linksRule,
  bookingRule,
  newsletterRule,
  announcementRule,
  portraitRule,
  createOnlyRule,
];

/**
 * `content` with the smart rules applied for `document` (a copy; `content` is not changed). Every rule is a function of
 * the document's facts alone, so the same call twice gives the same site.
 */
export function applySmartInclusion(content: Doc, document: QuickstartDocument, options: SmartOptions): Doc {
  const copy = structuredClone(content);
  const facts = factsOf(document);
  const pagesBefore = pagesOf(copy).length;
  for (const rule of RULES) rule(copy, facts, document, options);
  // An update leaves the menu as it is unless a rule took a page away.
  if (options.mode === "create" || pagesOf(copy).length !== pagesBefore) dropEmptyGroups(copy);
  return copy;
}

