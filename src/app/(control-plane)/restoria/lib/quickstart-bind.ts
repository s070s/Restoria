/**
 * «Αρχείο γρήγορης έναρξης», document → site (plan §5.1, D12). Two parts that share one writer:
 *
 * - `bindBundle` turns a checked document into what the one existing creation path takes: a client preset (the facts
 *   a preset carries, plus the `quickstart` block) and a `prepare` hook that writes the rest into the document the preset
 *   made, before the look is varied.
 * - `writeDocument` is that writer. It puts every catalogue key of a COMPLETE document into a content document, so the
 *   update flow (`quickstart-update.ts`) uses it too: it first completes the file with the site's own values.
 *
 * Keys are the catalogue's instance keys (`services.2.name`); the writer reads them directly, so it needs no catalogue.
 */
import { HERO_BACKGROUND_BLUR_PROP, HERO_BACKGROUND_SOURCE_PROP, HERO_BLURS, type HeroBlur } from "@/lib/doctor-hero";
import { SEED_MAX, SEED_MIN, randomSeed } from "@/lib/variation";
import { parseContent, type Content } from "@/lib/schema";
import { isServiceSlug } from "@/lib/service-pages";
import { greeklishSlug } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { parseMobile } from "@/lib/messengers";
import { isDomainName } from "@/lib/value-formats";
import { ACCOUNT_KINDS, type AccountKind } from "./client-accounts";
import { clearExampleParking, clientPhotoName, labelledProblem, parseClientPreset, QUICKSTART_DEFAULT_WHEN_UNKNOWN_KEYS, QUICKSTART_DESIGN_KEYS, type ClientPreset } from "./client-preset";
import { greekNameForms } from "./greek-name-forms";
import { fillPlaceholderEntries, ownershipSentence, type LegalFacts } from "./legal-pages";
import { invalidDesignChoices, layoutDrawsPortrait } from "./quickstart-design";
import {
  applySmartInclusion,
  CV_GROUPS,
  galleryPhotos,
  hasValue,
  indexesUnder,
  linesOf,
  list,
  newSection,
  pageBySlug,
  pagesOf,
  pairOf,
  propsOf,
  rec,
  sectionsOf,
  sectionsOfType,
  textValue,
  type Doc,
} from "./quickstart-smart";
import type { ImportSummary, QuickstartBundle, QuickstartDocument, QuickstartProblem, QuickstartPhoto, SiteLocale } from "./quickstart-types";
import { isRecord } from "./is-record";
import { OTHER_SPECIALTY, SPECIALTY_CHOICES, specialtyById, specialtyTitle, type SpecialtyChoice } from "./specialties";
import type { PrepareContent } from "./sites";

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const SOCIAL_KEYS = ["facebook", "instagram", "linkedin", "youtube", "tiktok", "x", "threads", "pinterest"] as const;
const PRESENCE_KEYS = ["doctoranytime", "google", "googleMaps", "xrysosOdigos", "vrisko"] as const;
const LEGAL_PAGES: Readonly<Record<string, string>> = { privacy: "legal.privacyText", terms: "legal.termsText", cookies: "legal.cookiesText" };
/** A preset text longer than this is refused by the preset reader; the writer puts the full text in afterwards. */
const PRESET_TEXT_LIMIT = 2000;
const FALLBACK_SERVICE_SLUG = "ypiresia";

/** Where the writer finds a photo field's file in the site: the site path of a name, or `null` when it has none. */
export interface WriteContext {
  readonly mode: "create" | "update";
  readonly photoPath: (name: string) => string | null;
  /** `update` only: the top-level groups of the file that changed; a writer for other groups leaves the site as it is (undefined: all). */
  readonly groups?: ReadonlySet<string>;
  /** `update` only: the keys the update writes. A field whose key is not among them is left as the site holds it (undefined: every key). */
  readonly written?: ReadonlySet<string>;
}

/** Whether a writer that depends on `groups` has anything to write. */
function touches(context: WriteContext, ...groups: string[]): boolean {
  return context.groups === undefined || groups.some((group) => context.groups?.has(group));
}

/** Whether the context writes one of `keys` or anything below it (`services.1` covers `services.1.name`). */
function writes(context: WriteContext, ...keys: string[]): boolean {
  const written = context.written;
  if (written === undefined) return true;
  return [...written].some((key) => keys.some((wanted) => key === wanted || key.startsWith(`${wanted}.`)));
}

/**
 * The site path of photo field `key`; `undefined` when an update must leave the field as it is: the key is not written, or the
 * file names a photo that did not arrive.
 */
function photoFor(context: WriteContext, document: QuickstartDocument, key: string): string | null | undefined {
  if (!writes(context, key)) return undefined;
  const name = textValue(document, key);
  const path = context.photoPath(name);
  if (context.mode === "update" && name !== "" && path === null) return undefined;
  return path;
}

/**
 * The list `previous` with the items `numbers` (1-based) rebuilt by `build`. A create makes a new list. An update keeps every
 * existing item, rebuilds only those whose key `keyOf(number)` it writes, and appends the numbers past the end. An existing item the
 * file no longer holds any value for, after the update wrote (cleared) keys of it, is dropped: every key the site held for it was
 * ticked «Διαγραφή».
 */
function patchList<T>(
  context: WriteContext,
  previous: readonly T[],
  numbers: readonly number[],
  keyOf: (number: number) => string,
  build: (old: T | undefined, known: boolean, number: number) => unknown,
): unknown[] {
  const updating = context.mode === "update";
  const result: unknown[] = updating ? [...previous] : [];
  for (const number of numbers) {
    const known = updating && number <= previous.length;
    if (known && !writes(context, keyOf(number))) continue;
    const item = build(previous[number - 1], known, number);
    if (item === undefined) continue;
    if (known) result[number - 1] = item;
    else result.push(item);
  }
  if (!updating) return result;
  const held = new Set(numbers);
  const gone = new Set<number>();
  for (let number = 1; number <= previous.length; number++) {
    if (!held.has(number) && writes(context, keyOf(number))) gone.add(number - 1);
  }
  return result.filter((_item, index) => !gone.has(index));
}

// ---------------------------------------------------------------------------------------------------------
// Small readers

type Pair = { el: string; en: string };

function pairOf2(document: QuickstartDocument, key: string): Pair {
  const pair = pairOf(document.values.get(key));
  return { el: pair.el.trim(), en: pair.en.trim() };
}

/** The pair, or `null` when both languages are empty. */
function pairOrNull(document: QuickstartDocument, key: string): Pair | null {
  const pair = pairOf2(document, key);
  return pair.el || pair.en ? pair : null;
}

function textOrNull(document: QuickstartDocument, key: string): string | null {
  return textValue(document, key) || null;
}

function numberOrNull(document: QuickstartDocument, key: string): number | null {
  const text = textValue(document, key);
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : null;
}

function yesNo(document: QuickstartDocument, key: string, otherwise: boolean): boolean {
  const text = textValue(document, key);
  if (text === "true") return true;
  if (text === "false") return false;
  return otherwise;
}

/** Sets `target[key]` to `value`, or removes the key when `value` is `undefined` (an optional key never written empty). */
function setOrDelete(target: Doc, key: string, value: unknown): void {
  if (value === undefined) delete target[key];
  else target[key] = value;
}

// ---------------------------------------------------------------------------------------------------------
// Specialty and hours

/** The doctor's specialty as the site writes it. */
export function specialtyOf(document: QuickstartDocument): { specialty: Pair | null; medical: string | null; brand: Pair | null } {
  const value = textValue(document, "doctor.specialty");
  if (value === OTHER_SPECIALTY) return { specialty: pairOrNull(document, "doctor.specialtyOther"), medical: null, brand: null };
  const choice = specialtyChoice(value);
  if (!choice) return { specialty: pairOrNull(document, "doctor.specialtyOther"), medical: null, brand: null };
  const female = greekNameForms(textValue(document, "doctor.name")).female;
  return {
    specialty: { el: specialtyTitle(choice, female), en: choice.en },
    medical: choice.medicalSpecialty,
    brand: { el: choice.brandEl, en: choice.brandEn },
  };
}

/** A specialty by id, or by one of its words (Greek, the woman's form, English), accent- and case-insensitive. */
export function specialtyChoice(value: string): SpecialtyChoice | null {
  const byId = specialtyById(value);
  if (byId) return byId;
  const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(); // ui-text-keep: a match key, never shown
  const wanted = plain(value);
  return SPECIALTY_CHOICES.find((choice) => [choice.el, choice.elFemale ?? "", choice.en].some((word) => plain(word) === wanted)) ?? null;
}

/** `"09:00-14:00, 17:00-20:00"` as ranges; `[]` for a closed day. */
export function rangesOf(text: string): { open: string; close: string }[] {
  return text
    .split(",")
    .map((part) => /^\s*(\d{1,2}[:.]\d{2})\s*[-–]\s*(\d{1,2}[:.]\d{2})\s*$/.exec(part))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => ({ open: match[1].replace(".", ":").padStart(5, "0"), close: match[2].replace(".", ":").padStart(5, "0") }));
}

// ---------------------------------------------------------------------------------------------------------
// The writer

function serviceSlugs(document: QuickstartDocument, numbers: readonly number[]): string[] {
  const used = new Set<string>();
  const slugs: string[] = [];
  for (const number of numbers) {
    const given = textValue(document, `services.${number}.slug`);
    const base = isServiceSlug(given) ? given : greeklishSlug(textValue(document, `services.${number}.name`)) || FALLBACK_SERVICE_SLUG;
    let slug = base;
    for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`;
    used.add(slug);
    slugs.push(slug);
  }
  return slugs;
}

function writeServices(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "services")) return;
  const practice = rec(content.practice);
  const existing = list(practice.services).filter(isRecord);
  const numbers = indexesUnder(document, "services");
  const slugs = serviceSlugs(document, numbers);
  // A create starts from the example's item at the same place; an update changes only the fields its keys wrote.
  practice.services = patchList(context, existing, numbers, (number) => `services.${number}`, (old, known, number) => {
    const at = `services.${number}`;
    const has = (suffix: string): boolean => !known || writes(context, `${at}.${suffix}`);
    const item: Doc = { ...(old ?? {}) };
    // A cleared slug stays as it was: a new one from the name would change the page's address.
    if (has("slug") && !(known && textValue(document, `${at}.slug`) === "")) item.slug = slugs[numbers.indexOf(number)];
    if (has("name")) item.name = pairOf2(document, `${at}.name`);
    if (has("description")) item.description = pairOf2(document, `${at}.description`);
    if (has("duration")) item.duration = numberOrNull(document, `${at}.duration`);
    if (has("body")) item.body = pairOrNull(document, `${at}.body`);
    const photo = has("photo") ? photoFor(context, document, `${at}.photo`) : undefined;
    if (photo !== undefined || !known) item.image = photo ?? null;
    if (has("imageAlt")) item.imageAlt = pairOrNull(document, `${at}.imageAlt`);
    if (has("seoTitle") || has("seoDescription")) {
      const seoTitle = pairOrNull(document, `${at}.seoTitle`);
      const seoDescription = pairOrNull(document, `${at}.seoDescription`);
      item.seo = seoTitle || seoDescription ? { title: seoTitle, description: seoDescription } : null;
    }
    if (has("group")) setOrDelete(item, "group", pairOrNull(document, `${at}.group`) ?? undefined);
    if (has("sections")) {
      const before = list(old?.sections).filter(isRecord);
      const sections = indexesUnder(document, `${at}.sections`).map((n) => ({
        ...(known ? before[n - 1] : {}),
        heading: pairOf2(document, `${at}.sections.${n}.heading`),
        text: pairOf2(document, `${at}.sections.${n}.body`),
      }));
      setOrDelete(item, "sections", sections.length > 0 ? sections : undefined);
    }
    if (has("faq")) {
      const before = list(old?.faq).filter(isRecord);
      const faq = indexesUnder(document, `${at}.faq`).map((n) => ({
        ...(known ? before[n - 1] : {}),
        q: pairOf2(document, `${at}.faq.${n}.question`),
        a: pairOf2(document, `${at}.faq.${n}.answer`),
      }));
      setOrDelete(item, "faq", faq.length > 0 ? faq : undefined);
    }
    if (has("related")) {
      const related = linesOf(textValue(document, `${at}.related`)).filter(isServiceSlug);
      setOrDelete(item, "related", related.length > 0 ? related : undefined);
    }
    if (has("reviewedAt")) setOrDelete(item, "reviewedAt", textOrNull(document, `${at}.reviewedAt`) ?? undefined);
    return item;
  });
}

function writeCv(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "about")) return;
  const practice = rec(content.practice);
  const updating = context.mode === "update";
  const cv: Doc = updating ? { ...rec(practice.cv) } : {};
  for (const group of CV_GROUPS) {
    const previousItems = list(rec(practice.cv)[group]).filter(isRecord);
    cv[group] = patchList(context, previousItems, indexesUnder(document, `about.${group}`), (n) => `about.${group}.${n}`, (previous, known, n) => {
      const at = `about.${group}.${n}`;
      const has = (suffix: string): boolean => !known || writes(context, `${at}.${suffix}`);
      const item: Doc = known ? { ...previous } : { ...(previous && typeof previous.url === "string" ? { url: previous.url } : {}) };
      if (has("title")) item.title = pairOf2(document, `${at}.title`);
      if (has("place")) item.subtitle = pairOrNull(document, `${at}.place`);
      if (has("years")) {
        const years = textValue(document, `${at}.years`);
        // The file holds the Greek period only: the English one stays while the Greek one is the same.
        const before = rec(previous?.period);
        const english = before.el === years && typeof before.en === "string" && before.en !== "" ? before.en : years;
        item.period = years ? { el: years, en: english } : null;
      }
      return item;
    });
  }
  practice.cv = cv;
  practice.credentials = patchList(context, list(practice.credentials).filter(isRecord), indexesUnder(document, "about.credentials"), (n) => `about.credentials.${n}`, (previous, known, n) => {
    const at = `about.credentials.${n}`;
    const has = (suffix: string): boolean => !known || writes(context, `${at}.${suffix}`);
    const item: Doc = known ? { ...previous } : {};
    if (has("title")) item.title = pairOf2(document, `${at}.title`);
    if (has("year")) item.year = numberOrNull(document, `${at}.year`);
    if (has("institution")) item.institution = pairOf2(document, `${at}.institution`);
    return item;
  });
  practice.expertise = patchList(context, list(practice.expertise), indexesUnder(document, "about.expertise"), (n) => `about.expertise.${n}`, (_previous, _known, n) => pairOf2(document, `about.expertise.${n}`));
  // The file holds an insurer by its Greek name; an English name the site has stays.
  practice.insurance = patchList(context, list(practice.insurance), indexesUnder(document, "about.insurance"), (n) => `about.insurance.${n}`, (previous, known, n) => {
    const pair = pairOf2(document, `about.insurance.${n}`);
    const english = known && isRecord(previous) && typeof previous.en === "string" ? previous.en : pair.en;
    return { el: pair.el, en: pair.en || english };
  });
}

/** Every `el`/`en` text of `value` with `pattern` replaced (the example's e-mail inside its legal texts). */
function replaceInTexts(value: unknown, pattern: RegExp, replacement: { el: string; en: string }): void {
  if (Array.isArray(value)) {
    value.forEach((item) => replaceInTexts(item, pattern, replacement));
    return;
  }
  if (!isRecord(value)) return;
  for (const locale of ["el", "en"] as const) {
    const text = value[locale];
    if (typeof text === "string") value[locale] = text.replace(pattern, replacement[locale]);
  }
  for (const child of Object.values(value)) replaceInTexts(child, pattern, replacement);
}

/** A new site names the file's e-mail where the example named its own; with none, the texts say «με το ιατρείο». */
function replaceExampleEmail(content: Doc, document: QuickstartDocument): void {
  const old = rec(content.contact).email;
  const email = textValue(document, "legal.privacyEmail") || textValue(document, "contact.email");
  if (typeof old !== "string" || old === "" || old === email) return;
  const escaped = old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (email) {
    replaceInTexts(content, new RegExp(escaped, "g"), { el: email, en: email });
    return;
  }
  const article = "(?:\\s+(?:στο|στη|στην))?\\s+"; // ui-text-keep: a match key, never shown
  const withArticle = new RegExp(article + escaped, "g");
  replaceInTexts(content, withArticle, { el: " με το ιατρείο", en: " the office" }); // ui-text-keep: site text, not interface text
}

/** A create writes all seven days. An update changes only the days the file wrote, in the site's own list and order (an empty list stays empty otherwise). */
function writeHours(contact: Doc, document: QuickstartDocument, context: WriteContext): void {
  const dayOf = (day: string) => {
    const ranges = rangesOf(textValue(document, `hours.${day}`));
    return { day, open: ranges.length > 0, ranges };
  };
  if (context.mode === "create") {
    contact.hours = WEEKDAYS.map(dayOf);
    return;
  }
  const written = WEEKDAYS.filter((day) => writes(context, `hours.${day}`));
  if (written.length === 0) return;
  const hours = [...list(contact.hours)];
  for (const day of written) {
    const at = hours.findIndex((entry) => isRecord(entry) && entry.day === day);
    if (at >= 0) hours[at] = { ...rec(hours[at]), ...dayOf(day) };
    else hours.push(dayOf(day));
  }
  contact.hours = hours;
}

function writeContact(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "contact", "hours", "links")) return;
  if (context.mode === "create") replaceExampleEmail(content, document);
  const contact = rec(content.contact);
  const updating = context.mode === "update";
  if (writes(context, "contact.phone")) contact.phone = textValue(document, "contact.phone");
  if (writes(context, "contact.mobile")) {
    const mobile = textValue(document, "contact.mobile");
    contact.mobile = mobile && parseMobile(mobile) ? mobile : null;
  }
  if (writes(context, "contact.whatsapp", "contact.viber")) contact.mobileApps = { whatsapp: yesNo(document, "contact.whatsapp", true), viber: yesNo(document, "contact.viber", true) };
  if (writes(context, "contact.email")) contact.email = textOrNull(document, "contact.email");
  // An update keeps every part of the address the file did not name (and the whole `full` line); a create starts it empty.
  const address: Doc = updating ? { ...rec(contact.address) } : {};
  for (const [part, key] of [["street", "contact.street"], ["area", "contact.area"], ["city", "contact.city"]] as const) {
    if (!writes(context, key)) continue;
    const pair = pairOf2(document, key);
    address[part] = pair.el;
    setOrDelete(address, `${part}En`, pair.en || undefined);
  }
  if (writes(context, "contact.zip")) address.zip = textValue(document, "contact.zip");
  if (!updating) address.full = "";
  if (writes(context, "contact.street", "contact.area", "contact.city", "contact.zip")) contact.address = address;
  if (writes(context, "contact.lat", "contact.lng")) {
    const lat = numberOrNull(document, "contact.lat");
    const lng = numberOrNull(document, "contact.lng");
    contact.coords = lat !== null && lng !== null ? { lat, lng } : null;
  }
  writeHours(contact, document, context);
  if (writes(context, "links")) {
    const socials: Doc = updating ? { ...rec(contact.socials) } : {};
    for (const key of SOCIAL_KEYS) {
      if (writes(context, `links.${key}`)) socials[key] = textOrNull(document, `links.${key}`);
    }
    contact.socials = socials;
    const presence = rec(content.presence);
    for (const key of PRESENCE_KEYS) {
      if (writes(context, `links.${key}`)) presence[key] = textOrNull(document, `links.${key}`);
    }
    content.presence = presence;
  }
  // The map's own address: the file's maps link, never the example's.
  if (writes(context, "contact.mapsUrl")) {
    for (const { section } of sectionsOfType(content, "map-embed")) setOrDelete(propsOf(section), "embedUrl", textOrNull(document, "contact.mapsUrl") ?? undefined);
  }
  // The parking line is the example's fact about another practice; the file has no field for it.
  if (context.mode === "create") clearExampleParking(content);
}

/** D17: `site.languages` says it; without it English is on when the file gives any English text. */
export function wantsEnglish(document: QuickstartDocument): boolean {
  const languages = textValue(document, "site.languages");
  if (languages === "el") return false;
  if (languages === "el-en") return true;
  return [...document.values.keys()].some((key) => !key.startsWith("site.") && pairOf(document.values.get(key)).en.trim() !== "");
}

function writeIdentity(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "practice", "seo", "legal", "handover")) return;
  const identity = rec(content.identity);
  if (writes(context, "practice.name")) identity.name = pairOf2(document, "practice.name");
  if (writes(context, "practice.brandLine")) setOrDelete(identity, "brandLine", pairOrNull(document, "practice.brandLine") ?? undefined);
  if (writes(context, "practice.wordmark")) identity.wordmark = pairOrNull(document, "practice.wordmark");
  if (writes(context, "seo.siteName")) identity.seoSiteName = pairOrNull(document, "seo.siteName") ?? { el: "", en: "" };
  const logo = photoFor(context, document, "practice.logo");
  if (logo !== undefined) identity.logo = logo;
  const legalParts = {
    legalName: pairOrNull(document, "legal.legalName"),
    vatNumber: textOrNull(document, "legal.vatNumber"),
    doy: textOrNull(document, "legal.doy"),
    gemi: textOrNull(document, "legal.gemi"),
    registeredAddress: textOrNull(document, "legal.registeredAddress"),
  };
  if (writes(context, ...Object.keys(legalParts).map((part) => `legal.${part}`))) {
    // An update changes the parts the file wrote and keeps the others as the site holds them.
    const legal: Doc = context.mode === "update" ? { legalName: null, vatNumber: null, doy: null, gemi: null, registeredAddress: null, ...rec(identity.legal) } : {};
    for (const [part, value] of Object.entries(legalParts)) {
      if (writes(context, `legal.${part}`)) legal[part] = value;
    }
    identity.legal = Object.values(legal).some((part) => part !== null) ? legal : null;
  }
  if (context.mode === "create") identity.englishEnabled = wantsEnglish(document);
  // The domain is the site's own; the Cloudflare account id is never a content field (a create keeps it in the handover block).
  const domain = textValue(document, "handover.domain").toLowerCase();
  if (writes(context, "handover.domain") && domain !== "" && isDomainName(domain)) identity.domain = domain;
  if (writes(context, "practice.blurb")) rec(rec(content.site).footer).blurb = pairOf2(document, "practice.blurb");
}

/** `practice.heroBlur`: the strength the file names; `undefined` = the file does not write it, so the site keeps its own. */
function heroBlurOf(context: WriteContext, document: QuickstartDocument): HeroBlur | undefined {
  if (!writes(context, "practice.heroBlur")) return undefined;
  const value = textValue(document, "practice.heroBlur");
  return (HERO_BLURS as readonly string[]).includes(value) ? (value as HeroBlur) : "none";
}

function writeDoctor(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "doctor", "practice")) return;
  const practice = rec(content.practice);
  if (writes(context, "doctor.name")) practice.doctorName = pairOf2(document, "doctor.name");
  if (writes(context, "doctor.specialty", "doctor.specialtyOther")) {
    const { specialty, medical } = specialtyOf(document);
    practice.specialty = specialty ?? { el: "", en: "" };
    practice.medicalSpecialty = medical;
  }
  if (writes(context, "doctor.registrationNo")) practice.registrationNo = pairOrNull(document, "doctor.registrationNo");
  if (writes(context, "doctor.association")) setOrDelete(practice, "association", pairOrNull(document, "doctor.association") ?? undefined);
  if (writes(context, "doctor.languages")) practice.languages = linesOf(textValue(document, "doctor.languages"));
  if (writes(context, "practice.serviceNote")) setOrDelete(practice, "serviceNote", pairOrNull(document, "practice.serviceNote") ?? undefined);
  const portrait = photoFor(context, document, "doctor.portrait");
  const heroPhoto = photoFor(context, document, "practice.heroPhoto");
  const heroBlur = heroBlurOf(context, document);
  const title = pairOrNull(document, "doctor.title");
  // A create fills every such section. An update writes the section the value was exported from (the first), nothing else.
  const updating = context.mode === "update";
  const heroes = sectionsOfType(content, "doctor-hero");
  const abouts = sectionsOfType(content, "about-doctor");
  for (const { section } of heroes) {
    if (portrait !== undefined) propsOf(section).portrait = portrait;
  }
  for (const { section } of updating ? heroes.slice(0, 1) : heroes) {
    const props = propsOf(section);
    if (heroPhoto !== undefined) {
      // A new photo is drawn as it is until its blurred copy is made (`settleHeroBlur`, the server's step after the file is read).
      props.background = heroPhoto;
      delete props[HERO_BACKGROUND_SOURCE_PROP];
    }
    if (heroBlur !== undefined) setOrDelete(props, HERO_BACKGROUND_BLUR_PROP, heroBlur === "none" ? undefined : heroBlur);
    if (writes(context, "doctor.title")) setOrDelete(props, "trustLine", title ?? undefined);
  }
  for (const { section } of updating ? abouts.slice(0, 1) : abouts) {
    if (writes(context, "doctor.bio")) propsOf(section).body = pairOf2(document, "doctor.bio");
  }
  for (const { section } of abouts) {
    if (portrait !== undefined) propsOf(section).portrait = portrait;
  }
}

function writeGallery(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "gallery")) return;
  const exported = sectionsOfType(content, "photo-gallery")[0]?.section;
  if (context.mode === "update" && exported) {
    // The gallery the site has: only the photos, captions and texts the file wrote change; no photo is dropped or reordered.
    const props = propsOf(exported);
    props.photos = patchList(context, list(props.photos).filter(isRecord), indexesUnder(document, "gallery"), (n) => `gallery.${n}`, (old, known, n) => {
      const at = `gallery.${n}`;
      const has = (suffix: string): boolean => !known || writes(context, `${at}.${suffix}`);
      const path = has("photo") ? photoFor(context, document, `${at}.photo`) : undefined;
      if (!known && !path) return undefined;
      const item: Doc = { ...(old ?? {}) };
      if (path) item.photo = path;
      if (has("alt")) item.alt = pairOf2(document, `${at}.alt`);
      if (has("caption")) item.caption = pairOrNull(document, `${at}.caption`);
      return item;
    });
    return;
  }
  const photos = galleryPhotos(document, (name) => context.photoPath(name));
  if (photos.length === 0) return;
  let page = pageBySlug(content, "gallery");
  if (!page) {
    const hasAbout = list(rec(rec(content.site).header).groups).some((group) => isRecord(group) && group.key === "about");
    page = {
      slug: "gallery",
      enabled: true,
      seo: null,
      nav: { label: { el: "Ο Χώρος", en: "The Office" }, order: pagesOf(content).length, area: "header", group: hasAbout ? "about" : null }, // ui-text-keep: site text, not interface text
      sections: [newSection("photo-gallery", { photos })],
    };
    const all = list(content.pages);
    const contactAt = all.findIndex((candidate) => isRecord(candidate) && candidate.slug === "contact");
    content.pages = contactAt >= 0 ? [...all.slice(0, contactAt), page, ...all.slice(contactAt)] : [...all, page];
    return;
  }
  const gallery = sectionsOf(page).find((section) => section.type === "photo-gallery");
  if (gallery) propsOf(gallery).photos = photos;
  else page.sections = [...list(page.sections), newSection("photo-gallery", { photos })];
}

function writeSeo(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "seo")) return;
  for (const page of pagesOf(content)) {
    const slug = String(page.slug);
    if (slug === "privacy" || slug === "terms" || slug === "cookies") continue;
    if (!document.values.has(`seo.${slug}.title`) && !document.values.has(`seo.${slug}.description`)) continue;
    if (!writes(context, `seo.${slug}.title`, `seo.${slug}.description`)) continue;
    const previous = rec(page.seo);
    const pairBefore = (value: unknown): Pair => ({ el: typeof rec(value).el === "string" ? String(rec(value).el) : "", en: typeof rec(value).en === "string" ? String(rec(value).en) : "" });
    const title = writes(context, `seo.${slug}.title`) ? pairOf2(document, `seo.${slug}.title`) : pairBefore(previous.title);
    const description = writes(context, `seo.${slug}.description`) ? pairOf2(document, `seo.${slug}.description`) : pairBefore(previous.description);
    const ogImage = typeof previous.ogImage === "string" ? previous.ogImage : null;
    page.seo = title.el || title.en || description.el || description.en || ogImage ? { title, description, ogImage } : null;
  }
}

/** What the legal pages' ownership sentence says, read from the document's keys. */
function legalFactsOfDocument(document: QuickstartDocument): LegalFacts {
  return {
    legalName: pairOf2(document, "legal.legalName"),
    practiceName: pairOf2(document, "practice.name"),
    doctorName: pairOf2(document, "doctor.name"),
    vatNumber: textValue(document, "legal.vatNumber"),
    registeredAddress: textValue(document, "legal.registeredAddress"),
    street: textValue(document, "contact.street"),
    city: textValue(document, "contact.city"),
    email: textValue(document, "legal.privacyEmail") || textValue(document, "contact.email"),
  };
}

function writeLegal(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "legal")) return;
  const sentence = ownershipSentence(legalFactsOfDocument(document));
  const updated = textValue(document, "legal.updated");
  for (const [slug, key] of Object.entries(LEGAL_PAGES)) {
    const page = pageBySlug(content, slug);
    const section = page ? sectionsOf(page).find((candidate) => candidate.type === "legal") : undefined;
    if (!section) continue;
    const props = propsOf(section);
    const full = writes(context, key) ? pairOrNull(document, key) : null;
    if (full) {
      props.sections = [{ h: isRecord(props.title) ? props.title : { el: "", en: "" }, p: full }];
    } else if (context.mode === "create") {
      props.sections = fillPlaceholderEntries(props.sections, sentence);
    }
    if (updated && writes(context, "legal.updated")) props.lastUpdated = { el: `Τελευταία ενημέρωση: ${updated}`, en: `Last updated: ${updated}` }; // ui-text-keep: site text, not interface text
  }
}

function writeIntegrations(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  if (!touches(context, "booking", "newsletter")) return;
  const integrations = rec(content.integrations);
  const calcom = rec(integrations.calcom);
  if (writes(context, "booking.calcomUser")) calcom.username = textOrNull(document, "booking.calcomUser");
  if (writes(context, "booking.calcomEvent")) calcom.eventType = textOrNull(document, "booking.calcomEvent");
  if (writes(context, "booking.calcomUser", "booking.calcomEvent")) integrations.calcom = calcom;
  const brevo = rec(integrations.brevo);
  const listId = textValue(document, "newsletter.brevoListId");
  if (writes(context, "newsletter.brevoListId")) {
    brevo.listId = listId ? (Number.isInteger(Number(listId)) ? Number(listId) : listId) : null;
    integrations.brevo = brevo;
  }
  content.integrations = integrations;
}

/**
 * «Παραλήπτης φόρμας» (`integrations.formDelivery.recipient`, RS-UX-FIX-06) from `forms.email`. A written key sets it, or
 * removes it when emptied (the contact e-mail is then used); an update that does not write the key leaves it as it is.
 */
function writeFormRecipient(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  const integrations = rec(content.integrations);
  const formDelivery = rec(integrations.formDelivery);
  if (!writes(context, "forms.email")) return;
  setOrDelete(formDelivery, "recipient", textOrNull(document, "forms.email") ?? undefined);
  integrations.formDelivery = formDelivery;
  content.integrations = integrations;
}

/** Every catalogue key of `document` written into `content` (changed in place): the facts a file can name, nothing else. */
function writeDocument(content: Doc, document: QuickstartDocument, context: WriteContext): void {
  writeDoctor(content, document, context);
  writeIdentity(content, document, context);
  writeContact(content, document, context);
  writeServices(content, document, context);
  writeCv(content, document, context);
  writeGallery(content, document, context);
  writeSeo(content, document, context);
  writeLegal(content, document, context);
  writeIntegrations(content, document, context);
  writeFormRecipient(content, document, context);
}

/** The whole job on a content document: the writer, then the smart rules (`applySmartInclusion`); a copy comes back. */
export function fillContent(content: Doc, document: QuickstartDocument, context: WriteContext): Doc {
  const copy = structuredClone(content);
  writeDocument(copy, document, context);
  const named = document.header.design.home;
  const filled = applySmartInclusion(copy, document, { mode: context.mode, design: { home: named }, groups: context.groups, written: context.written });
  // The media lists' pictures: the audiobook cover is the one photo the lists hold.
  const cover = photoFor(context, document, "media.audiobook.cover");
  if (cover !== undefined) {
    for (const { section } of sectionsOfType(filled, "audiobook")) setOrDelete(propsOf(section), "cover", cover ?? undefined);
  }
  return filled;
}

// ---------------------------------------------------------------------------------------------------------
// Bind: document → preset + prepare

interface BindSite {
  readonly folder: string;
  readonly listName: string;
}

interface BoundImport {
  /** The client file the site is made from (with `photosFolder` when `photosFolder` was given) and keeps (without it). */
  readonly preset: Record<string, unknown>;
  readonly keptFile: Record<string, unknown>;
  readonly prepare: PrepareContent;
  /** The photos to stage, under the names the site will hold. */
  readonly stagedPhotos: { name: string; bytes: Uint8Array }[];
  readonly problems: QuickstartProblem[];
  readonly summary: ImportSummary;
}

function stageNames(photos: ReadonlyMap<string, QuickstartPhoto>): { byName: Map<string, string>; staged: { name: string; bytes: Uint8Array }[] } {
  const used = new Set<string>();
  const byName = new Map<string, string>();
  const staged: { name: string; bytes: Uint8Array }[] = [];
  let index = 0;
  for (const [name, photo] of photos) {
    const stagedName = clientPhotoName(photo.name || name, index, used);
    byName.set(name, stagedName);
    staged.push({ name: stagedName, bytes: photo.bytes });
    index += 1;
  }
  return { byName, staged };
}

function accountsOf(document: QuickstartDocument): Record<string, { login: string; recovery: string }> | undefined {
  const accounts: Record<string, { login: string; recovery: string }> = {};
  for (const kind of ACCOUNT_KINDS as readonly AccountKind[]) {
    const login = textValue(document, `handover.accounts.${kind}.login`);
    const recovery = textValue(document, `handover.accounts.${kind}.recovery`);
    if (login || recovery) accounts[kind] = { login, recovery };
  }
  return Object.keys(accounts).length > 0 ? accounts : undefined;
}

function limited(pair: Pair | null): Pair | undefined {
  if (!pair || !pair.el) return undefined;
  return pair.el.length > PRESET_TEXT_LIMIT || pair.en.length > PRESET_TEXT_LIMIT ? undefined : pair;
}

function presetOf(document: QuickstartDocument, site: BindSite, names: ReadonlyMap<string, string>, seed: number): Record<string, unknown> {
  const { specialty, medical, brand } = specialtyOf(document);
  const portrait = names.get(textValue(document, "doctor.portrait"));
  const logo = names.get(textValue(document, "practice.logo"));
  const week = hasWeek(document) ? Object.fromEntries(WEEKDAYS.map((day) => [day, rangesOf(textValue(document, `hours.${day}`)).map((range) => `${range.open}-${range.close}`)])) : undefined;
  const numbers = indexesUnder(document, "services");
  const slugs = serviceSlugs(document, numbers);
  const services = numbers.map((number, index) => ({
    slug: slugs[index],
    name: limited(pairOf2(document, `services.${number}.name`)) ?? pairOf2(document, `services.${number}.name`).el.slice(0, PRESET_TEXT_LIMIT),
    description: limited(pairOf2(document, `services.${number}.description`)) ?? "",
    duration: numberOrNull(document, `services.${number}.duration`) ?? undefined,
  }));
  const lat = numberOrNull(document, "contact.lat");
  const lng = numberOrNull(document, "contact.lng");
  const street = pairOf2(document, "contact.street");
  const area = pairOf2(document, "contact.area");
  const city = pairOf2(document, "contact.city");
  const links: Record<string, string> = {};
  for (const key of [...PRESENCE_KEYS, ...SOCIAL_KEYS]) {
    const url = textValue(document, `links.${key}`);
    if (url) links[key] = url;
  }
  const design = Object.fromEntries(QUICKSTART_DESIGN_KEYS.flatMap((key) => (document.header.design[key] ? [[key, document.header.design[key]]] : [])));
  const formsEmail = textOrNull(document, "forms.email");
  const file: Record<string, unknown> = {
    presetVersion: 1,
    vertical: "doctor",
    displayName: site.listName,
    slug: site.folder,
    doctor: {
      name: limited(pairOrNull(document, "doctor.name")),
      specialty: specialty ? limited(specialty) : undefined,
      medicalSpecialty: medical ?? undefined,
      registrationNo: textOrNull(document, "doctor.registrationNo") ?? undefined,
      association: limited(pairOrNull(document, "doctor.association")),
      languages: linesOf(textValue(document, "doctor.languages")).slice(0, 20),
      bio: limited(pairOrNull(document, "doctor.bio")),
    },
    practice: { name: limited(pairOrNull(document, "practice.name")), brandLine: limited(pairOrNull(document, "practice.brandLine") ?? brand) },
    contact: {
      phone: textOrNull(document, "contact.phone") ?? undefined,
      mobile: textOrNull(document, "contact.mobile") ?? undefined,
      email: textOrNull(document, "contact.email") ?? undefined,
      address: street.el && city.el ? { street: street.el, zip: textValue(document, "contact.zip"), area: area.el, city: city.el, areaEn: area.en, cityEn: city.en } : undefined,
      coords: lat !== null && lng !== null ? { lat, lng } : undefined,
    },
    hours: week,
    services: services.length > 0 ? services : undefined,
    links,
    photos: { portrait, logo },
    legal: {
      legalName: limited(pairOrNull(document, "legal.legalName")),
      vatNumber: textOrNull(document, "legal.vatNumber") ?? undefined,
      doy: textOrNull(document, "legal.doy") ?? undefined,
      gemi: textOrNull(document, "legal.gemi") ?? undefined,
      registeredAddress: textOrNull(document, "legal.registeredAddress") ?? undefined,
    },
    cloudflare: textOrNull(document, "handover.cloudflareAccountId") ? { accountId: textValue(document, "handover.cloudflareAccountId") } : undefined,
    domain: textOrNull(document, "handover.domain")?.toLowerCase(),
    accounts: accountsOf(document),
    quickstart: { seed, ...(Object.keys(design).length > 0 ? { design } : {}), ...(formsEmail ? { formsEmail } : {}) },
  };
  // Through JSON once: the `undefined` parts disappear, exactly as in a saved file.
  return JSON.parse(JSON.stringify(file)) as Record<string, unknown>;
}

function hasWeek(document: QuickstartDocument): boolean {
  return WEEKDAYS.some((day) => hasValue(document, `hours.${day}`));
}

const COUNTED_GROUPS = [
  ["services", "services"],
  ["faq", "faq"],
  ["gallery", "gallery"],
  ["reviews", "reviews.items"],
  ["media", "media.videos"],
] as const;

function summaryOf(bundle: QuickstartBundle): ImportSummary {
  const { document } = bundle;
  const counts: ImportSummary["counts"] = {};
  for (const [group, prefix] of COUNTED_GROUPS) {
    const count = indexesUnder(document, prefix).length;
    if (count > 0) counts[group] = count;
  }
  const about = CV_GROUPS.reduce((sum, group) => sum + indexesUnder(document, `about.${group}`).length, 0);
  if (about > 0) counts.about = about;
  return {
    doctorName: textValue(document, "doctor.name"),
    specialty: specialtyOf(document).specialty?.el ?? "",
    locales: [...document.header.locales],
    counts,
    photosFound: bundle.photos.size,
    photosMissing: 0,
    design: document.header.design,
  };
}

function designProblems(document: QuickstartDocument): QuickstartProblem[] {
  const problems: QuickstartProblem[] = invalidDesignChoices(document.header.design).map(({ key, value }) => ({
    code: "invalid_choice" as const,
    severity: "warning" as const,
    key: `design.${key}`,
    message: QUICKSTART_DEFAULT_WHEN_UNKNOWN_KEYS.has(key)
      ? ui("Η επιλογή «{value}» δεν υπάρχει· θα μείνει η προεπιλογή.", { value })
      : ui("Η επιλογή «{value}» δεν υπάρχει· θα επιλεγεί τυχαία.", { value }),
  }));
  const home = document.header.design.home;
  if (home && layoutDrawsPortrait(home) && !hasValue(document, "doctor.portrait")) {
    problems.push({ code: "design_conflict", severity: "warning", key: "design.home", message: ui("Η διάταξη «{home}» δείχνει πορτρέτο, αλλά το αρχείο δεν έχει πορτρέτο.", { home }) });
  }
  const { seed } = document.header.design;
  if (seed !== undefined && !(Number.isInteger(seed) && seed >= SEED_MIN && seed <= SEED_MAX)) {
    problems.push({ code: "invalid_value", severity: "warning", key: "design.seed", message: ui("Η παραλλαγή εμφάνισης πρέπει να είναι από {min} έως {max}· θα επιλεγεί τυχαία.", { min: SEED_MIN, max: SEED_MAX }) });
  }
  return problems;
}

/**
 * The document of a bundle as what the creation path takes. `photosFolder` (the staging folder, absolute) is named in the
 * preset the site is made from and left out of the file that is kept. Refusals of the preset reader come back as
 * `invalid_value` problems; nothing is written here.
 */
export function bindBundle(bundle: QuickstartBundle, site: BindSite, photosFolder: string | null): BoundImport {
  const { document } = bundle;
  const { byName, staged } = stageNames(bundle.photos);
  const named = document.header.design.seed;
  const seed = named !== undefined && Number.isInteger(named) && named >= SEED_MIN && named <= SEED_MAX ? named : randomSeed();
  const kept = presetOf(document, site, byName, seed);
  const problems = designProblems(document);
  const parsed = parseClientPreset({ ...kept, ...(photosFolder ? { photosFolder } : {}) });
  if (!parsed.ok) {
    for (const problem of parsed.problems.map(labelledProblem)) problems.push({ code: "invalid_value", severity: "refusal", key: problem.field, message: problem.message });
  }
  const stagedDocument = remapPhotos(document, byName);
  const prepare: PrepareContent = (content, context) => {
    const filled = fillContent(content as unknown as Doc, stagedDocument, { mode: "create", photoPath: (name) => context.photoPath(name) });
    return parseContent(filled) as Content;
  };
  return { preset: { ...kept, ...(photosFolder ? { photosFolder } : {}) }, keptFile: kept, prepare, stagedPhotos: staged, problems, summary: summaryOf(bundle) };
}

/** The photo-typed values of a document renamed to the names the staged photos got (`clientPhotoName`). */
const PHOTO_KEY = /^(doctor\.portrait|practice\.(logo|heroPhoto)|services\.\d+\.photo|gallery\.\d+\.photo|media\.audiobook\.cover)$/;

function remapPhotos(document: QuickstartDocument, names: ReadonlyMap<string, string>): QuickstartDocument {
  const values = new Map(document.values);
  for (const [key, value] of document.values) {
    if (!PHOTO_KEY.test(key) || typeof value !== "string") continue;
    const stagedName = names.get(value.trim());
    values.set(key, stagedName ?? "");
  }
  return { header: document.header, values };
}
