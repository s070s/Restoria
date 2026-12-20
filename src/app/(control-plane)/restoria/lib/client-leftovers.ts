/**
 * The example's own prose still left in a new site made from a client file (plan 39 task 2a): what the client
 * file could not replace — the example's specialty («ουρολόγος», «κυστεοσκόπηση»), its placeholder legal sentences
 * (the parking line is no leftover: a new site starts without it, RS-ONBOARD-09-d) — each as a place in the editor's words (`fieldPlace`) with the field's path for a «Μετάβαση»
 * link (`editor-field-url.ts`). Parts already listed as a whole (`unfilled`, e.g. the CV) are not listed again.
 *
 * RS-UX-FIX-04: the same list is the pre-publish check `example_leftovers` and «Τι λείπει πριν τη δημοσίευση». So it
 * reads the document as it is now, never a list written once at creation: `siteLeftovers` keeps a part of the stored
 * `handoff.unfilled` only while the document still holds the example's value there (`remainingUnfilled`), and finds the
 * example's prose (`exampleLeftovers`) without the client file, from the document's own specialty, line and services.
 * Pure: it reads no file and changes no page.
 */
import { isHiddenSectionField } from "@/lib/section-field-visibility";
import { fieldPlace, type PathPart } from "../publish/field-places";
import { UNFILLED_LABELS, UNFILLED_PATHS, type UnfilledField } from "./client-preset";
import { isRecord } from "./is-record";
import { PLACEHOLDER_MARKERS } from "./legal-pages";
import type { ClearablePart } from "./missing-copy";

/** One leftover: where it is, and the dotted path of its first field. */
export interface Leftover {
  readonly where: string;
  readonly path: string;
}

/** The most places listed: more than this is the whole example, which the unfilled list already says. */
const MAX_LEFTOVERS = 40;

/** A word stem must be at least this long to mean the specialty and not some other word. */
const MIN_STEM_LENGTH = 5;
/** The letters a Greek or English ending changes at most («ουρολόγος», «ουρολογικό»; «urologist», «urology»). */
const ENDING_LENGTH = 3;
/** Shorter words of the example's specialty are too common to mark anything. */
const MIN_WORD_LENGTH = 6;

/** Section texts that are the example's facts whatever they say: listed while they are the example's very words. */
const EXAMPLE_FACT_PROPS: Readonly<Record<string, readonly string[]>> = {
  "doctor-hero": ["trustLine"],
};

/** Lower case, without accents, final sigma as σ: «Ουρολόγος» and «ΟΥΡΟΛΟΓΟΣ» compare equal. */
function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ς/g, "σ"); // ui-text-keep: a match key, never shown
}

function localizedTexts(value: unknown): string[] {
  if (!isRecord(value)) return [];
  return [value.el, value.en].filter((text): text is string => typeof text === "string" && text.trim() !== "");
}

/** The stems of the example specialty's words («Ουρολόγος – Χειρουργός» → «ουρολο», «χειρουρ»). */
function specialtyStems(example: Record<string, unknown>): string[] {
  const practice = isRecord(example.practice) ? example.practice : {};
  const words = localizedTexts(practice.specialty).flatMap((text) => normalizeText(text).split(/[^\p{L}]+/u));
  return words.filter((word) => word.length >= MIN_WORD_LENGTH).map((word) => word.slice(0, Math.max(MIN_STEM_LENGTH, word.length - ENDING_LENGTH)));
}

/**
 * The example's service names (the services themselves, while they are the example's, are listed as a whole:
 * `practice.services`). One that names its specialty («Ουρολογική εξέταση») marks a text anywhere; a generic one
 * («Κυστεοσκόπηση», «Ιατρική Συμβουλή») only where the example has it at the same place, since anywhere else it may be
 * the doctor's own word (`markersOf`).
 */
function exampleServiceNames(example: Record<string, unknown>): string[] {
  const practice = isRecord(example.practice) ? example.practice : {};
  const services = Array.isArray(practice.services) ? practice.services : [];
  return services.flatMap((service) => (isRecord(service) ? localizedTexts(service.name) : [])).map(normalizeText);
}

/**
 * What the site says in the client's own words: its specialty, line, name and service names, each unless the example's
 * value is still there (`unfilled`). A marker found in them is his word too («Γενικός Χειρουργός»); the example's own
 * specialty never counts as his.
 */
function clientWords(content: Record<string, unknown>, unfilled: readonly string[]): string {
  const identity = isRecord(content.identity) ? content.identity : {};
  const practice = isRecord(content.practice) ? content.practice : {};
  const services = Array.isArray(practice.services) ? practice.services : [];
  const own = (field: UnfilledField, value: unknown): string[] => (unfilled.includes(field) ? [] : localizedTexts(value));
  const texts = [
    ...own("practice.specialty", practice.specialty),
    ...own("identity.brandLine", identity.brandLine),
    ...own("identity.name", identity.name),
    ...(unfilled.includes("practice.services") ? [] : services.flatMap((service) => (isRecord(service) ? localizedTexts(service.name) : []))),
  ];
  return normalizeText(texts.join(" "));
}

/** What marks a text as the example's: `anywhere` in the site, or `samePlace` only where the example's text has it too. */
interface Markers {
  readonly anywhere: readonly string[];
  readonly samePlace: readonly string[];
}

function markersOf(example: Record<string, unknown>, content: Record<string, unknown>, unfilled: readonly string[]): Markers {
  const own = clientWords(content, unfilled);
  const stems = specialtyStems(example);
  const usable = (marker: string) => marker.length >= MIN_STEM_LENGTH && !own.includes(marker);
  const names = exampleServiceNames(example).filter(usable);
  const named = (name: string) => stems.some((stem) => name.includes(stem));
  return {
    anywhere: [...new Set([...stems.filter(usable), ...names.filter(named), ...PLACEHOLDER_MARKERS])],
    samePlace: [...new Set(names.filter((name) => !named(name)))],
  };
}

/** Calls `visit` with every string in `value` and its path. */
function walk(value: unknown, path: PathPart[], visit: (text: string, path: PathPart[]) => void): void {
  if (typeof value === "string") {
    visit(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walk(item, [...path, index], visit));
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) walk(child, [...path, key], visit);
}

/** `pages[i].sections[j].props.<prop>` of a section type, in a document. */
function sectionProps(doc: Record<string, unknown>, type: string): { path: PathPart[]; props: Record<string, unknown> }[] {
  const found: { path: PathPart[]; props: Record<string, unknown> }[] = [];
  const pages = Array.isArray(doc.pages) ? doc.pages : [];
  pages.forEach((page, pageIndex) => {
    const sections = isRecord(page) && Array.isArray(page.sections) ? page.sections : [];
    sections.forEach((section, sectionIndex) => {
      if (isRecord(section) && section.type === type && isRecord(section.props)) {
        found.push({ path: ["pages", pageIndex, "sections", sectionIndex, "props"], props: section.props });
      }
    });
  });
  return found;
}

/** The paths in one section's props (at `path`) whose text is one of the example's own texts. */
function sectionFactPaths(path: PathPart[], values: Record<string, unknown>, props: readonly string[], exampleTexts: ReadonlySet<string>): PathPart[][] {
  const paths: PathPart[][] = [];
  for (const prop of props) {
    const value = values[prop];
    if (!isRecord(value)) continue;
    for (const locale of ["el", "en"] as const) {
      if (typeof value[locale] === "string" && exampleTexts.has((value[locale] as string).trim())) paths.push([...path, prop, locale]);
    }
  }
  return paths;
}

/** The example's fact texts (`EXAMPLE_FACT_PROPS`) the new site still has word for word. */
function exampleFactPaths(example: Record<string, unknown>, content: Record<string, unknown>): PathPart[][] {
  const paths: PathPart[][] = [];
  for (const [type, props] of Object.entries(EXAMPLE_FACT_PROPS)) {
    const exampleTexts = new Set(sectionProps(example, type).flatMap(({ props: values }) => props.flatMap((prop) => localizedTexts(values[prop]))).map((text) => text.trim()));
    for (const { path, props: values } of sectionProps(content, type)) {
      paths.push(...sectionFactPaths(path, values, props, exampleTexts));
    }
  }
  return paths;
}

/** Whether `path` lies in a part the unfilled list names already. */
function insideUnfilled(path: readonly PathPart[], unfilled: readonly string[]): boolean {
  return unfilled.some((field) => {
    const prefix = UNFILLED_PATHS[field as UnfilledField];
    return prefix ? prefix.every((part, index) => path[index] === part) : false;
  });
}

/**
 * The places holding what the client file wrote itself, which is never the example's whatever words it uses («χειρουργικές
 * επεμβάσεις» of a urologist, «δεν αποτελεί ιατρική συμβουλή» of a cardiologist): the biography when the stored
 * `unfilled` lacks `practice.bio` (the file gave one), and the services when it lacks `practice.services`. Dotted
 * path prefixes.
 */
function textsTheClientWrote(content: Record<string, unknown>, stored: readonly string[]): string[] {
  const places: string[] = [];
  if (!stored.includes("practice.bio")) places.push(...sectionProps(content, BIO_SECTION).map(({ path }) => `${path.join(".")}.body`));
  if (!stored.includes("practice.services")) places.push("practice.services");
  return places;
}

/**
 * The example prose left in `content` (the new site's document) compared with `example` (the doctor example), one
 * entry per editor place — the marked texts in document order, then the example's fact texts — at most
 * `MAX_LEFTOVERS`. `unfilled`: the parts still the example's as a whole (`remainingUnfilled`): not listed again,
 * and not the client's words. `stored`: the site's `handoff.unfilled`, which says what the client file wrote.
 */
export function exampleLeftovers(example: unknown, content: unknown, unfilled: readonly string[], stored: readonly string[] = unfilled): Leftover[] {
  if (!isRecord(example) || !isRecord(content)) return [];
  const markers = markersOf(example, content, unfilled);
  const clientWrote = textsTheClientWrote(content, stored);
  const paths: PathPart[][] = [];
  walk(content, [], (text, path) => {
    if (clientWrote.some((prefix) => path.join(".").startsWith(prefix))) return;
    const normalized = normalizeText(text);
    if (markers.anywhere.some((marker) => normalized.includes(marker))) {
      paths.push(path);
      return;
    }
    const exampleText = markers.samePlace.length > 0 ? normalizeText(String(valueAt(example, path) ?? "")) : "";
    if (markers.samePlace.some((marker) => normalized.includes(marker) && exampleText.includes(marker))) paths.push(path);
  });
  paths.push(...exampleFactPaths(example, content));
  const places = new Map<string, string>();
  for (const path of paths) {
    if (insideUnfilled(path, unfilled) || isHiddenSectionField(content, path)) continue;
    const { where } = fieldPlace(content, path);
    if (!places.has(where)) places.set(where, path.join("."));
  }
  return [...places].slice(0, MAX_LEFTOVERS).map(([where, path]) => ({ where, path }));
}

// ---------------------------------------------------------------------------------------------------------
// The unfilled parts the document still holds as the example's

/** The section props that hold a photo the Owner replaces («Φωτογραφίες του παραδείγματος»): not icons or share cards. */
const PHOTO_PROPS: readonly string[] = ["photo", "background", "image"];
const MEDIA_PREFIX = "content/media/"; // ui-text-keep: a match key, never shown
/** The section the biography fills (`client-texts.ts` `fillBio`) and the props that hold the portrait. */
const BIO_SECTION = "about-doctor";
const PORTRAIT_PROP = "portrait";
const SERVICES_SECTION = "services";

/** A part of the document the unfilled list names and the document still holds as the example's. */
interface RemainingPart {
  readonly field: UnfilledField;
  readonly path: PathPart[];
}

function valueAt(doc: unknown, path: readonly PathPart[]): unknown {
  let value: unknown = doc;
  for (const part of path) {
    if (Array.isArray(value) && typeof part === "number") value = value[part];
    else if (isRecord(value) && typeof part === "string") value = value[part];
    else return undefined;
  }
  return value;
}

/** A `JSON.stringify` replacer: extra spaces around a text do not make it another text (AUD-09-c-004). */
function trimStrings(_key: string, value: unknown): unknown {
  return typeof value === "string" ? value.trim() : value;
}

/** Whether two parts of documents are the same JSON: the example's value copied into a site keeps its key order. */
function sameValue(first: unknown, second: unknown): boolean {
  return first !== undefined && JSON.stringify(first, trimStrings) === JSON.stringify(second, trimStrings);
}

/** The path of the first string in `content` that `isExamples` accepts for its last key and its text, in document order. */
function firstSharedText(content: unknown, isExamples: (key: PathPart | undefined, text: string) => boolean): PathPart[] | null {
  let found: PathPart[] | null = null;
  walk(content, [], (text, path) => {
    if (found === null && path[0] === "pages" && !isHiddenSectionField(content, path) && isExamples(path[path.length - 1], text)) found = path;
  });
  return found;
}

/** The strings of `example` at a key of `keys` («content/media/portrait.svg» at `portrait`), to compare a site with. */
function exampleTextsAt(example: unknown, keys: readonly string[], accepts: (text: string) => boolean = () => true): Set<string> {
  const texts = new Set<string>();
  walk(example, [], (text, path) => {
    const key = path[path.length - 1];
    if (typeof key === "string" && keys.includes(key) && accepts(text)) texts.add(text.trim());
  });
  return texts;
}

/** Words before or around a name that are no name: the titles and the articles. */
const NAME_FILLER = ["δρ", "dr", "ο", "η", "του", "της", "τον", "την", "the"]; // ui-text-keep: match keys, never shown
/** Letters a name may end differently in («Παπαδόπουλος», «Παπαδόπουλου»): dropped from its stem. */
const NAME_ENDING = 2;
/** A name of this many letters or more loses `NAME_ENDING` letters in its stem, a shorter one a single letter. */
const LONG_NAME = 7;
const NON_LETTERS = /[^\p{L}\p{N}]+/gu;

/** The stems of the words of the doctor's name in `doc` (`practice.doctorName`, either language). */
function nameStems(doc: Record<string, unknown>): string[] {
  const practice = isRecord(doc.practice) ? doc.practice : {};
  const words = localizedTexts(practice.doctorName).flatMap((text) => normalizeText(text).split(/[^\p{L}]+/u));
  const names = words.filter((word) => word.length >= 3 && !NAME_FILLER.includes(word));
  return names.map((word) => (word.length >= LONG_NAME ? word.slice(0, -NAME_ENDING) : word.slice(0, -1)));
}

/**
 * A biography text with the doctor's name taken out in every case, and the titles and articles with it: the example's
 * About text and the site's compare equal when only `replaceExampleIdentity` (the client's name written over the
 * example's) changed it.
 */
function withoutName(text: string, stems: readonly string[]): string {
  let masked = normalizeText(text);
  for (const stem of stems) masked = masked.replace(new RegExp(`(?<![\\p{L}])${stem}\\p{L}*`, "gu"), " ");
  const filler = new RegExp(`(?<![\\p{L}])(?:${NAME_FILLER.join("|")})(?![\\p{L}])`, "gu");
  return masked.replace(filler, " ").replace(NON_LETTERS, " ").trim();
}

/** The biography: the first «Ο ιατρός» text that is still the example's («el» or «en»), whoever's name it carries. */
function bioPath(example: Record<string, unknown>, content: Record<string, unknown>): PathPart[] | null {
  const exampleStems = nameStems(example);
  const siteStems = nameStems(content);
  const exampleBodies = new Set(sectionProps(example, BIO_SECTION).flatMap(({ props }) => localizedTexts(props.body)).map((text) => withoutName(text, exampleStems)));
  for (const { path, props } of sectionProps(content, BIO_SECTION)) {
    const body = props.body;
    if (!isRecord(body)) continue;
    for (const locale of ["el", "en"] as const) {
      if (typeof body[locale] === "string" && exampleBodies.has(withoutName(body[locale] as string, siteStems))) return [...path, "body", locale];
    }
  }
  return null;
}

function portraitPath(example: Record<string, unknown>, content: Record<string, unknown>): PathPart[] | null {
  const examplePortraits = exampleTextsAt(example, [PORTRAIT_PROP]);
  return firstSharedText(content, (key, text) => key === PORTRAIT_PROP && examplePortraits.has(text.trim()));
}

/** The example's gallery and hero photos: the first one the site still shows. */
function photosPath(example: Record<string, unknown>, content: Record<string, unknown>): PathPart[] | null {
  const examplePhotos = exampleTextsAt(example, PHOTO_PROPS, (text) => text.startsWith(MEDIA_PREFIX));
  return firstSharedText(content, (key, text) => typeof key === "string" && PHOTO_PROPS.includes(key) && examplePhotos.has(text.trim()));
}

/** No services in the document while a section shows them, or still the example's. */
function servicesPath(example: Record<string, unknown>, content: Record<string, unknown>): PathPart[] | null {
  const path: PathPart[] = ["practice", "services"];
  const services = valueAt(content, path);
  const isEmpty = !Array.isArray(services) || services.length === 0;
  if (sameValue(services, valueAt(example, path))) return path;
  return isEmpty && sectionProps(content, SERVICES_SECTION).length > 0 ? path : null;
}

/** Where the part is when the document still holds the example's value there, else `null`. */
function remainingPath(example: Record<string, unknown>, content: Record<string, unknown>, field: UnfilledField): PathPart[] | null {
  if (field === "practice.bio") return bioPath(example, content);
  if (field === "practice.portrait") return portraitPath(example, content);
  if (field === "media") return photosPath(example, content);
  if (field === "practice.services") return servicesPath(example, content);
  const path = UNFILLED_PATHS[field];
  // The page texts as a whole («pages») have no field: the marked texts (`exampleLeftovers`) are listed one by one.
  if (!path) return null;
  return sameValue(valueAt(content, path), valueAt(example, path)) ? [...path] : null;
}

/**
 * The parts of `unfilled` (the site's stored `handoff.unfilled`) that `content` still holds as `example` has them,
 * each with the path «Μετάβαση» opens. A part the Owner has changed since is gone from the list; one the client file
 * did give (a urologist's specialty is the example's too) was never in it.
 */
export function remainingUnfilled(example: unknown, content: unknown, unfilled: readonly string[]): RemainingPart[] {
  if (!isRecord(example) || !isRecord(content)) return [];
  const parts: RemainingPart[] = [];
  // The services are always asked about: an older preset site never listed an empty services section as unfilled.
  const asked = Object.keys(UNFILLED_LABELS).filter((field) => field === "practice.services" || unfilled.includes(field));
  for (const field of asked) {
    const path = remainingPath(example, content, field as UnfilledField);
    if (path) parts.push({ field: field as UnfilledField, path });
  }
  return parts;
}

/**
 * Everything of the example a new site made from a client file still holds, one row per place, each with the path
 * «Μετάβαση» opens: first the parts the client file left out (`remainingUnfilled`, in the editor's words of
 * `UNFILLED_LABELS`), then the example's prose (`exampleLeftovers`).
 */
export function siteLeftovers(example: unknown, content: unknown, unfilled: readonly string[]): Leftover[] {
  const remaining = remainingUnfilled(example, content, unfilled);
  const parts = remaining.map(({ field, path }) => ({ where: UNFILLED_LABELS[field], path: path.join(".") }));
  const prose = exampleLeftovers(example, content, remaining.map((part) => part.field), unfilled);
  // One row per field: the example's prose row says where in the editor it is, so it stays when both name the same path.
  const prosePaths = new Set(prose.map((row) => row.path));
  return [...parts.filter((part) => !prosePaths.has(part.path)), ...prose];
}

// ---------------------------------------------------------------------------------------------------------
// Emptying the example's leftovers at once (UXF-12)

/**
 * The unfilled parts that are lists or link sets the example filled with someone else's data (the CV, the credentials,
 * the expertise chips, the insurance funds, the listing links): empty, their sections hide themselves. Text, photos
 * and the contact details are not here: they need the client's real value, not an empty one.
 */
const CLEARABLE_FIELDS: readonly UnfilledField[] = ["practice.credentials", "practice.expertise", "practice.cv", "practice.insurance", "links"];

/** The same shape with nothing in it: a list is `[]`, a link is `null`, and a group of them keeps its keys. */
function emptyLike(value: unknown): unknown {
  if (Array.isArray(value)) return [];
  if (!isRecord(value)) return null;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, emptyLike(child)]));
}

/**
 * The parts of `content` that are still, as a whole, the example's value (`remainingUnfilled`) and can be emptied at
 * once, each with that value: the editor empties one only while its document still holds exactly it
 * (`applyExampleClear`), so a part the Owner changed since is never touched. A site that was not made from a client
 * file has no `unfilled` list, so it has none of these: nothing is ever offered for a site like Dr. Deigmatias'.
 */
export function clearableParts(example: unknown, content: unknown, unfilled: readonly string[]): ClearablePart[] {
  return remainingUnfilled(example, content, unfilled)
    .filter((part) => CLEARABLE_FIELDS.includes(part.field))
    .map((part) => {
      const exampleValue = valueAt(example, part.path);
      return { label: UNFILLED_LABELS[part.field], path: part.path, example: exampleValue, empty: emptyLike(exampleValue) };
    });
}
