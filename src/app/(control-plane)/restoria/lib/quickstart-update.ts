/**
 * «Αρχείο γρήγορης έναρξης», site → document → site (plan §5.2, §5.3, D13, D14):
 *
 * - `siteToDocument` reads a site's facts into a `QuickstartDocument` (the export; the inverse of the writer in
 *   `quickstart-bind.ts`).
 * - `diffDocuments` says what a file would change against the site's own document (`QuickstartDiff`).
 * - `planUpdate` merges the file into the site's document by the update rules and, only when something changes, writes
 *   the result into a copy of the content (`fillContent`), so what the file cannot name is never touched.
 *
 * Pure: no disk, no database. `quickstart-server.ts` reads the site and applies the plan.
 */
import { isDeepStrictEqual } from "node:util";
import { HERO_BACKGROUND_SOURCE_PROP, resolveHeroBlur } from "@/lib/doctor-hero";
import { parseContent, type Content } from "@/lib/schema";
import { ui, type UiLanguage } from "@/lib/ui-text";
import { ACCOUNT_KINDS, type ClientAccounts } from "./client-accounts";
import { readDesign } from "./quickstart-design";
import { fillContent, rangesOf, specialtyChoice, type WriteContext } from "./quickstart-bind";
import { QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import {
  CV_GROUPS,
  diffPlaces,
  firstLinkIsOwn,
  list,
  MAX_AUDIO_ROWS,
  pagesOf,
  pairOf,
  propsOf,
  rec,
  sectionsOf,
  sectionsOfType,
  type Doc,
} from "./quickstart-smart";
import {
  QUICKSTART_KIND,
  TEMPLATE_VERSION,
  type DiffField,
  type FieldValue,
  type PlaceChange,
  type QuickstartDiff,
  type QuickstartDocument,
  type QuickstartProblem,
  type SiteLocale,
} from "./quickstart-types";
import { isRecord } from "./is-record";
import { SPECIALTY_CHOICES } from "./specialties";

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const SOCIAL_KEYS = ["facebook", "instagram", "linkedin", "youtube", "tiktok", "x", "threads", "pinterest"] as const;
const PRESENCE_KEYS = ["doctoranytime", "google", "googleMaps", "xrysosOdigos", "vrisko"] as const;
const SEO_PAGES = ["home", "about", "services", "gallery", "media", "contact"] as const;
const LEGAL_PAGES: Readonly<Record<string, string>> = { privacy: "legal.privacyText", terms: "legal.termsText", cookies: "legal.cookiesText" };
const CLOSED = "closed";

/** Keys a file may hold that no site part carries: read, listed as ignored, never written (D14). */
const NO_PLACE_KEYS = new Set(["hours.note", "newsletter.button", "newsletter.brevoFormUrl", "links.iatronet", "links.website", "handover.cloudflareAccountId"]);

// ---------------------------------------------------------------------------------------------------------
// Site → document

export interface SiteExtras {
  readonly labels: UiLanguage;
  /** The site's folder and list name (`site.*`, shown, never written back). */
  readonly folder: string;
  readonly listName: string;
  /** The linked record's «Λογαριασμοί»; absent when no record is linked. */
  readonly accounts?: ClientAccounts;
  /** The kept client file's forms e-mail and seed. */
  readonly formsEmail?: string;
  readonly seed?: number;
  /** The file name a photo path is exported under (unique across fields), `""` when it cannot be. */
  readonly photoName: (path: string) => string;
}

type Values = Map<string, FieldValue>;

function put(values: Values, key: string, value: FieldValue | null | undefined): void {
  if (value === null || value === undefined || value === "") return;
  if (typeof value !== "string") {
    const el = (value.el ?? "").trim();
    const en = (value.en ?? "").trim();
    if (!el && !en) return;
    values.set(key, { el, en });
    return;
  }
  values.set(key, value);
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const pairOfDoc = (value: unknown): { el: string; en: string } => ({ el: text(rec(value).el), en: text(rec(value).en) });
/** A `LocalizedFromText` (a plain string or a pair). */
const pairOfText = (value: unknown): { el: string; en: string } => (typeof value === "string" ? { el: value, en: "" } : pairOfDoc(value));

function readDoctor(values: Values, content: Doc, extras: SiteExtras): void {
  const practice = rec(content.practice);
  put(values, "doctor.name", pairOfDoc(practice.doctorName));
  const specialty = pairOfDoc(practice.specialty);
  const choice = SPECIALTY_CHOICES.find((candidate) => candidate.el === specialty.el || candidate.elFemale === specialty.el) ?? specialtyChoice(specialty.el);
  if (choice) values.set("doctor.specialty", choice.id);
  else if (specialty.el || specialty.en) {
    values.set("doctor.specialty", "other");
    put(values, "doctor.specialtyOther", specialty);
  }
  const hero = sectionsOfType(content, "doctor-hero")[0]?.section;
  const heroProps = hero ? propsOf(hero) : {};
  put(values, "doctor.title", heroProps.trustLine === undefined ? null : pairOfDoc(heroProps.trustLine));
  put(values, "doctor.registrationNo", pairOfText(practice.registrationNo));
  put(values, "doctor.association", pairOfDoc(practice.association));
  const about = sectionsOfType(content, "about-doctor")[0]?.section;
  put(values, "doctor.bio", about ? pairOfDoc(propsOf(about).body) : null);
  const portrait = text(heroProps.portrait) || (about ? text(propsOf(about).portrait) : "");
  put(values, "doctor.portrait", portrait ? extras.photoName(portrait) : "");
  put(values, "doctor.languages", list(practice.languages).filter((item): item is string => typeof item === "string").join("\n"));
  // The photo the owner chose, not its blurred copy (`backgroundSource`, set by the editor's blur): the file names what a person can find.
  const heroPhoto = text(heroProps[HERO_BACKGROUND_SOURCE_PROP]) || text(heroProps.background);
  put(values, "practice.heroPhoto", heroPhoto ? extras.photoName(heroPhoto) : "");
  const blur = resolveHeroBlur(heroProps.backgroundBlur);
  put(values, "practice.heroBlur", blur === "none" ? "" : blur);
}

function readIdentity(values: Values, content: Doc, extras: SiteExtras): void {
  const identity = rec(content.identity);
  put(values, "practice.name", pairOfDoc(identity.name));
  put(values, "practice.brandLine", pairOfDoc(identity.brandLine));
  put(values, "practice.wordmark", pairOfDoc(identity.wordmark));
  put(values, "practice.blurb", pairOfDoc(rec(rec(content.site).footer).blurb));
  put(values, "practice.logo", text(identity.logo) ? extras.photoName(text(identity.logo)) : "");
  put(values, "practice.serviceNote", pairOfDoc(rec(content.practice).serviceNote));
  put(values, "seo.siteName", pairOfDoc(identity.seoSiteName));
  const legal = rec(identity.legal);
  put(values, "legal.legalName", pairOfDoc(legal.legalName));
  put(values, "legal.vatNumber", text(legal.vatNumber));
  put(values, "legal.doy", text(legal.doy));
  put(values, "legal.gemi", text(legal.gemi));
  put(values, "legal.registeredAddress", text(legal.registeredAddress));
  put(values, "handover.domain", text(identity.domain));
}

function readContact(values: Values, content: Doc): void {
  const contact = rec(content.contact);
  put(values, "contact.phone", text(contact.phone));
  put(values, "contact.mobile", text(contact.mobile));
  if (text(contact.mobile)) {
    const apps = rec(contact.mobileApps);
    values.set("contact.whatsapp", apps.whatsapp === false ? "false" : "true");
    values.set("contact.viber", apps.viber === false ? "false" : "true");
  }
  put(values, "contact.email", text(contact.email));
  const address = rec(contact.address);
  put(values, "contact.street", { el: text(address.street), en: text(address.streetEn) });
  put(values, "contact.zip", text(address.zip));
  put(values, "contact.area", { el: text(address.area), en: text(address.areaEn) });
  put(values, "contact.city", { el: text(address.city), en: text(address.cityEn) });
  const coords = rec(contact.coords);
  if (typeof coords.lat === "number" && typeof coords.lng === "number") {
    values.set("contact.lat", String(coords.lat));
    values.set("contact.lng", String(coords.lng));
  }
  const map = sectionsOfType(content, "map-embed")[0]?.section;
  put(values, "contact.mapsUrl", map ? text(propsOf(map).embedUrl) : "");
  for (const entry of list(contact.hours).filter(isRecord)) {
    const day = text(entry.day);
    if (!(WEEKDAYS as readonly string[]).includes(day)) continue;
    const ranges = list(entry.ranges).filter(isRecord).map((range) => `${text(range.open)}-${text(range.close)}`);
    values.set(`hours.${day}`, entry.open === true && ranges.length > 0 ? ranges.join(", ") : CLOSED);
  }
  const socials = rec(contact.socials);
  for (const key of SOCIAL_KEYS) put(values, `links.${key}`, text(socials[key]));
  for (const key of PRESENCE_KEYS) put(values, `links.${key}`, text(rec(content.presence)[key]));
}

function readServices(values: Values, content: Doc, extras: SiteExtras): void {
  list(rec(content.practice).services).filter(isRecord).forEach((service, index) => {
    const at = `services.${index + 1}`;
    put(values, `${at}.name`, pairOfDoc(service.name));
    put(values, `${at}.slug`, text(service.slug));
    put(values, `${at}.description`, pairOfDoc(service.description));
    put(values, `${at}.body`, pairOfDoc(service.body));
    if (typeof service.duration === "number") values.set(`${at}.duration`, String(service.duration));
    put(values, `${at}.group`, pairOfDoc(service.group));
    put(values, `${at}.photo`, text(service.image) ? extras.photoName(text(service.image)) : "");
    put(values, `${at}.imageAlt`, pairOfDoc(service.imageAlt));
    put(values, `${at}.seoTitle`, pairOfDoc(rec(service.seo).title));
    put(values, `${at}.seoDescription`, pairOfDoc(rec(service.seo).description));
    put(values, `${at}.reviewedAt`, text(service.reviewedAt));
    put(values, `${at}.related`, list(service.related).filter((slug): slug is string => typeof slug === "string").join("\n"));
    list(service.faq).filter(isRecord).forEach((item, n) => {
      put(values, `${at}.faq.${n + 1}.question`, pairOfDoc(item.q));
      put(values, `${at}.faq.${n + 1}.answer`, pairOfDoc(item.a));
    });
    list(service.sections).filter(isRecord).forEach((item, n) => {
      put(values, `${at}.sections.${n + 1}.heading`, pairOfDoc(item.heading));
      put(values, `${at}.sections.${n + 1}.body`, pairOfDoc(item.text));
    });
  });
}

function readAbout(values: Values, content: Doc): void {
  const practice = rec(content.practice);
  for (const group of CV_GROUPS) {
    list(rec(practice.cv)[group]).filter(isRecord).forEach((entry, index) => {
      const at = `about.${group}.${index + 1}`;
      put(values, `${at}.title`, pairOfDoc(entry.title));
      put(values, `${at}.place`, pairOfDoc(entry.subtitle));
      put(values, `${at}.years`, pairOfDoc(entry.period).el);
    });
  }
  list(practice.credentials).filter(isRecord).forEach((entry, index) => {
    const at = `about.credentials.${index + 1}`;
    put(values, `${at}.title`, pairOfDoc(entry.title));
    if (typeof entry.year === "number") values.set(`${at}.year`, String(entry.year));
    put(values, `${at}.institution`, pairOfText(entry.institution));
  });
  list(practice.expertise).forEach((entry, index) => put(values, `about.expertise.${index + 1}`, pairOfText(entry)));
  list(practice.insurance).forEach((entry, index) => put(values, `about.insurance.${index + 1}`, pairOfText(entry).el));
}

/**
 * The audiobook section's links as the file holds them: the first is the audiobook's own link (`media.audiobook.url`),
 * the rest are the audio players (`media.audio.N.title` and `.url`), written only when the section plays on the page
 * (a section without the switch keeps its other buttons on the site: the file would hold them as players and the next
 * update would switch the page on) and at most `MAX_AUDIO_ROWS`. With the switch, a first link that is an allow-listed
 * player address is no audiobook link (`firstLinkIsOwn`): the section was made of players alone, so every link is a player.
 */
function readAudiobookLinks(values: Values, props: Doc): void {
  const links = list(props.links).filter(isRecord);
  const firstIsOwn = firstLinkIsOwn(props);
  if (firstIsOwn) put(values, "media.audiobook.url", text(rec(links[0]).href));
  if (props.playInPage !== true) return;
  const players = (firstIsOwn ? links.slice(1) : links).slice(0, MAX_AUDIO_ROWS);
  players.forEach((link, index) => {
    put(values, `media.audio.${index + 1}.title`, text(link.label));
    put(values, `media.audio.${index + 1}.url`, text(link.href));
  });
}

function readLists(values: Values, content: Doc, extras: SiteExtras): void {
  const faq = sectionsOfType(content, "faq")[0]?.section;
  list(faq ? propsOf(faq).items : []).filter(isRecord).forEach((item, index) => {
    put(values, `faq.${index + 1}.question`, pairOfDoc(item.q));
    put(values, `faq.${index + 1}.answer`, pairOfDoc(item.a));
  });
  const rating = content.rating;
  if (isRecord(rating)) {
    values.set("reviews.publish", "true");
    values.set("reviews.average", String(rating.average));
    values.set("reviews.count", String(rating.count));
    put(values, "reviews.asOf", text(rating.asOf));
    const featured = list(rating.featuredReviews).filter(isRecord);
    put(values, "reviews.source", text(featured[0]?.sourceUrl));
    featured.forEach((review, index) => {
      put(values, `reviews.items.${index + 1}.author`, text(review.author));
      put(values, `reviews.items.${index + 1}.text`, text(review.text));
      put(values, `reviews.items.${index + 1}.stars`, String(review.stars));
      put(values, `reviews.items.${index + 1}.date`, text(review.originalDate));
    });
  }
  const videos = sectionsOfType(content, "video-list")[0]?.section;
  list(videos ? propsOf(videos).videos : []).filter(isRecord).forEach((video, index) => {
    put(values, `media.videos.${index + 1}.title`, pairOfDoc(video.title));
    put(values, `media.videos.${index + 1}.url`, text(video.url));
  });
  const episodes = sectionsOfType(content, "episode-list")[0]?.section;
  list(episodes ? propsOf(episodes).episodes : []).filter(isRecord).forEach((episode, index) => {
    put(values, `media.podcast.${index + 1}.title`, pairOfDoc(episode.title));
    put(values, `media.podcast.${index + 1}.url`, text(episode.href));
    put(values, `media.podcast.${index + 1}.date`, text(episode.date));
  });
  const audiobook = sectionsOfType(content, "audiobook")[0]?.section;
  if (audiobook) {
    const props = propsOf(audiobook);
    put(values, "media.audiobook.title", pairOfDoc(props.title));
    readAudiobookLinks(values, props);
    put(values, "media.audiobook.cover", text(props.cover) ? extras.photoName(text(props.cover)) : "");
  }
  const gallery = sectionsOfType(content, "photo-gallery")[0]?.section;
  list(gallery ? propsOf(gallery).photos : []).filter(isRecord).forEach((photo, index) => {
    put(values, `gallery.${index + 1}.photo`, text(photo.photo) ? extras.photoName(text(photo.photo)) : "");
    put(values, `gallery.${index + 1}.caption`, pairOfDoc(photo.caption));
    put(values, `gallery.${index + 1}.alt`, pairOfDoc(photo.alt));
  });
}

function readSiteParts(values: Values, content: Doc, extras: SiteExtras): void {
  const integrations = rec(content.integrations);
  put(values, "booking.calcomUser", text(rec(integrations.calcom).username));
  put(values, "booking.calcomEvent", text(rec(integrations.calcom).eventType));
  const header = rec(rec(content.site).header);
  put(values, "booking.ctaLabel", header.cta === null || header.cta === undefined ? null : pairOfDoc(rec(header.cta).label));
  const listId = rec(integrations.brevo).listId;
  put(values, "newsletter.brevoListId", listId === null || listId === undefined ? "" : String(listId));
  const newsletter = rec(rec(rec(content.site).footer).newsletter);
  if (newsletter.enabled === true) {
    values.set("newsletter.enabled", "true");
    put(values, "newsletter.title", pairOfDoc(newsletter.title));
    put(values, "newsletter.body", pairOfDoc(newsletter.body));
    put(values, "newsletter.consent", pairOfDoc(newsletter.consentText));
  }
  const announcement = rec(content.announcement);
  if (announcement.enabled === true) {
    put(values, "announcement.message", pairOfDoc(announcement.message));
    put(values, "announcement.linkUrl", text(announcement.link));
    put(values, "announcement.until", text(announcement.showUntil));
    put(values, "announcement.tone", text(announcement.tone));
  }
  for (const page of pagesOf(content)) {
    const slug = String(page.slug);
    if (!(SEO_PAGES as readonly string[]).includes(slug)) continue;
    put(values, `seo.${slug}.title`, pairOfDoc(rec(page.seo).title));
    put(values, `seo.${slug}.description`, pairOfDoc(rec(page.seo).description));
  }
  for (const [slug, key] of Object.entries(LEGAL_PAGES)) {
    const page = pagesOf(content).find((candidate) => candidate.slug === slug);
    const sections = page ? sectionsOf(page).find((section) => section.type === "legal") : undefined;
    const parts = sections ? list(propsOf(sections).sections).filter(isRecord) : [];
    // Only the one-section form the file writes is exported as text; a structured page stays as it is.
    if (parts.length === 1) put(values, key, pairOfDoc(parts[0].p));
  }
  put(values, "site.folder", extras.folder);
  put(values, "site.listName", extras.listName);
  values.set("site.languages", content.identity && rec(content.identity).englishEnabled === false ? "el" : "el-en");
  // The site's own «Παραλήπτης φόρμας» (RS-UX-FIX-06); the kept file's older `quickstart.formsEmail` is not shown here.
  put(values, "forms.email", text(rec(integrations.formDelivery).recipient));
  for (const kind of ACCOUNT_KINDS) {
    put(values, `handover.accounts.${kind}.login`, extras.accounts?.[kind].login);
    put(values, `handover.accounts.${kind}.recovery`, extras.accounts?.[kind].recovery);
  }
}

/** A site's facts as a `QuickstartDocument` (every catalogue key the site holds a value for). */
export function siteToDocument(content: Content, extras: SiteExtras): QuickstartDocument {
  const doc = content as unknown as Doc;
  const values: Values = new Map();
  readDoctor(values, doc, extras);
  readIdentity(values, doc, extras);
  readContact(values, doc);
  readServices(values, doc, extras);
  readAbout(values, doc);
  readLists(values, doc, extras);
  readSiteParts(values, doc, extras);
  const english = [...values.values()].some((value) => typeof value !== "string" && value.en.trim() !== "");
  return {
    header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales: english ? ["el", "en"] : ["el"], labels: extras.labels, design: readDesign(content, extras.seed) },
    values,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Diff

/** `services.2.faq.1.question` → `services.*.faq.*.question`, the catalogue's key. */
export function templateKey(key: string): string {
  return key
    .split(".")
    .map((part) => (/^[1-9][0-9]{0,2}$/.test(part) ? "*" : part))
    .join(".");
}

function labelOf(key: string): string {
  return QUICKSTART_CATALOGUE.fields.get(templateKey(key))?.label.el ?? key;
}

/** The top-level group of an instance key (`services.2.name` → `services`). */
export function groupOfKey(key: string): string {
  return key.split(".")[0];
}

function localesOf(document: QuickstartDocument): readonly SiteLocale[] {
  return document.header.locales.length > 0 ? document.header.locales : ["el"];
}

/** The keys of `file` that the update reads (all but those the site keeps as they are), and the ones it lists as ignored. */
function isIgnoredKey(key: string): boolean {
  return groupOfKey(key) === "site" || groupOfKey(key) === "design" || NO_PLACE_KEYS.has(key);
}

function ignoredReason(key: string): string {
  if (groupOfKey(key) === "site") return ui("Ισχύει μόνο για νέο ιστότοπο.");
  if (groupOfKey(key) === "design") return ui("Η εμφάνιση δεν αλλάζει από το αρχείο.");
  if (key === "handover.cloudflareAccountId") return ui("Ο λογαριασμός ορίζεται στη δημοσίευση.");
  return ui("Δεν υπάρχει θέση για αυτό το στοιχείο στον ιστότοπο.");
}

interface UpdatePlan {
  readonly diff: Omit<QuickstartDiff, "base" | "warnings">;
  /** The merged document: the site's own, with the file's values over it. */
  readonly merged: QuickstartDocument;
  /** Photo field values of the file that name a photo the site lacks (the server writes them and tells `photoPath`). */
  readonly newPhotoNames: string[];
  /** The keys the apply may write (changed, added, and emptied ones that were ticked). */
  readonly writtenKeys: string[];
  /** The top-level groups that changed. */
  readonly groups: ReadonlySet<string>;
  readonly empty: boolean;
  /** The site's content after the update (the same content when nothing changes). */
  readonly content: Content;
}

const PHOTO_KEY = /^(doctor\.portrait|practice\.(logo|heroPhoto)|services\.\d+\.photo|gallery\.\d+\.photo|media\.audiobook\.cover)$/;
/** Keys that live in the client record and its kept file, not in the site's content. */
const RECORD_KEY = /^(forms\.|handover\.accounts\.)/;

/** The content as plain JSON data, so a comparison ignores key order and `undefined` parts. */
function plainData(content: Content): unknown {
  return JSON.parse(JSON.stringify(content));
}

function overlay(base: FieldValue | undefined, incoming: FieldValue, locales: readonly SiteLocale[], clear: boolean): FieldValue {
  const before = pairOf(base);
  const after = pairOf(incoming);
  const pick = (locale: SiteLocale): string => {
    const next = after[locale].trim();
    if (!locales.includes(locale)) return before[locale];
    return next || (clear ? "" : before[locale]);
  };
  const merged = { el: pick("el"), en: pick("en") };
  return typeof base === "string" && typeof incoming === "string" ? merged.el : merged;
}

function isBlank(value: FieldValue | undefined): boolean {
  const pair = pairOf(value);
  return pair.el.trim() === "" && pair.en.trim() === "";
}

/**
 * A required part of an item that stays (a service's name, a gallery item's photo) is never emptied alone: the item would
 * be left without it. Its ticked emptying is undone and listed as ignored; ticking every field of the item removes it.
 */
function keepRequiredParts(current: QuickstartDocument, merged: QuickstartDocument, written: string[], ignored: QuickstartDiff["ignored"]): void {
  for (const key of [...written]) {
    const item = /^(.+\.\d+)\./.exec(key)?.[1];
    const field = QUICKSTART_CATALOGUE.fields.get(templateKey(key));
    if (!item || field?.required !== true || !isBlank(merged.values.get(key))) continue;
    const itemStays = [...merged.values].some(([other, value]) => other !== key && other.startsWith(`${item}.`) && !isBlank(value));
    if (!itemStays) continue;
    const before = current.values.get(key);
    if (before === undefined) merged.values.delete(key);
    else merged.values.set(key, before);
    written.splice(written.indexOf(key), 1);
    ignored.push({ key, label: labelOf(key), reason: ui("Το στοιχείο χρειάζεται αυτό το πεδίο· για να φύγει όλο, επιλέξτε «Διαγραφή» σε όλα τα πεδία του.") });
  }
}

/**
 * Sorts one key's differences per locale into `lists`; true when the key is to be written (a changed or added text, or an
 * emptying the Owner ticked).
 */
function diffKeyLocales(
  key: string,
  currentValue: FieldValue | undefined,
  incoming: FieldValue,
  locales: readonly SiteLocale[],
  clear: ReadonlySet<string>,
  unexportablePhotoNames: ReadonlySet<string>,
  lists: { changed: DiffField[]; added: DiffField[]; emptied: DiffField[] },
): boolean {
  const before = pairOf(currentValue);
  const after = pairOf(incoming);
  let touched = false;
  for (const locale of locales) {
    const was = before[locale].trim();
    const now = after[locale].trim();
    if (was === now) continue;
    const field: DiffField = { key, label: labelOf(key), locale: locale === "el" && typeof incoming === "string" ? null : locale, before: was, after: now };
    // The export named this photo without its bytes (an SVG logo), so the reader finds nothing: that is no emptying.
    if (!now && PHOTO_KEY.test(key) && unexportablePhotoNames.has(was)) continue;
    if (!now) {
      lists.emptied.push(field);
      if (clear.has(key)) touched = true;
      continue;
    }
    (was ? lists.changed : lists.added).push(field);
    touched = true;
  }
  return touched;
}

/**
 * What `file` changes in `current` (the site's own document). `clear`: the keys whose emptying the Owner ticked. A key the
 * file lacks is untouched; an empty one that the site has a value for is only listed (`emptied`) unless ticked.
 */
export function diffDocuments(
  current: QuickstartDocument,
  file: QuickstartDocument,
  clear: ReadonlySet<string>,
  unexportablePhotoNames: ReadonlySet<string> = new Set(),
): { diff: Omit<QuickstartDiff, "base" | "warnings" | "addedPlaces" | "removedPlaces">; merged: QuickstartDocument; written: string[] } {
  const locales = localesOf(file);
  const changed: DiffField[] = [];
  const added: DiffField[] = [];
  const emptied: DiffField[] = [];
  const ignored: QuickstartDiff["ignored"] = [];
  const merged: QuickstartDocument = { header: current.header, values: new Map(current.values) };
  const written: string[] = [];
  for (const [key, incoming] of file.values) {
    if (isIgnoredKey(key)) {
      const now = pairOf(incoming);
      const was = pairOf(current.values.get(key));
      const differs = now.el.trim() !== was.el.trim() || now.en.trim() !== was.en.trim();
      if (differs && (now.el.trim() || now.en.trim())) ignored.push({ key, label: labelOf(key), reason: ignoredReason(key) });
      continue;
    }
    const touched = diffKeyLocales(key, current.values.get(key), incoming, locales, clear, unexportablePhotoNames, { changed, added, emptied });
    if (touched) {
      merged.values.set(key, overlay(current.values.get(key), incoming, locales, clear.has(key)));
      written.push(key);
    }
  }
  keepRequiredParts(current, merged, written, ignored);
  for (const [key, value] of Object.entries(file.header.design)) {
    const unchanged = (current.header.design as Record<string, unknown>)[key] === value;
    if (value !== undefined && value !== "" && !unchanged) ignored.push({ key: `design.${key}`, label: labelOf(`design.${key}`), reason: ignoredReason("design.x") });
  }
  return { diff: { changed, added, emptied, ignored }, merged, written };
}

/**
 * The whole plan of an update: the diff, the merged document and — when something is to be written — the new content.
 * `existingPhotoPaths` maps the photo names the site already exports to their paths; `photoPathFor` answers the path a new
 * photo will get (a preview uses a stand-in, the apply the written file's own).
 */
export function planUpdate(input: {
  content: Content;
  current: QuickstartDocument;
  file: QuickstartDocument;
  clear: ReadonlySet<string>;
  existingPhotoPaths: ReadonlyMap<string, string>;
  photoPathFor: (name: string) => string | null;
  /** The photo names the export gives without bytes (an SVG logo): a file that lacks them has not emptied them. */
  unexportablePhotoNames?: ReadonlySet<string>;
}): UpdatePlan {
  const { diff, merged, written } = diffDocuments(input.current, input.file, input.clear, input.unexportablePhotoNames);
  const groups = new Set(written.map(groupOfKey));
  const newPhotoNames = written.filter((key) => PHOTO_KEY.test(key)).map((key) => pairOf(merged.values.get(key)).el.trim()).filter((name) => name !== "" && !input.existingPhotoPaths.has(name));
  let empty = written.length === 0;
  let content = input.content;
  let places: { added: PlaceChange[]; removed: PlaceChange[] } = { added: [], removed: [] };
  if (!empty) {
    const context: WriteContext = { mode: "update", groups, written: new Set(written), photoPath: (name) => (name === "" ? null : (input.existingPhotoPaths.get(name) ?? input.photoPathFor(name))) };
    const filled = fillContent(input.content as unknown as Doc, merged, context);
    places = diffPlaces(input.content as unknown as Doc, filled);
    content = parseContent(filled);
    // What counts is what the site would really hold: written keys that leave the content and the record as they are change nothing.
    empty = !written.some((key) => RECORD_KEY.test(key)) && isDeepStrictEqual(plainData(input.content), plainData(content));
    if (empty) content = input.content;
  }
  return {
    diff: { ...diff, addedPlaces: places.added, removedPlaces: places.removed },
    merged,
    newPhotoNames: [...new Set(newPhotoNames)],
    writtenKeys: written,
    groups,
    empty,
    content,
  };
}

/** A diff for the answer: the plan's diff with its places, the warnings and the base. */
export function diffOf(plan: UpdatePlan, warnings: QuickstartProblem[], base: QuickstartDiff["base"]): QuickstartDiff {
  return { ...plan.diff, warnings, base };
}
