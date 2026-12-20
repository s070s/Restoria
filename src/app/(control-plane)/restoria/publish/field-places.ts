/**
 * Where a field of the document is, in the words the editor shows (finding 9 of the test handover): the pre-publish
 * checks list «Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού (EN)» instead of `pages.0.sections.0.props.doctorName.en`.
 *
 * A page is named as its tab is (`pageLabel`), a section as its outline row (`sectionName`), a field by its label
 * (`editor-labels.el.ts`, the same text `fieldMeta` shows over the field), a page setting under «Ρυθμίσεις σελίδας»
 * and its group, and the language as the field's ΕΛ/EN tab. The dotted path stays only for a field no label names.
 * Pure: the checks pass the raw document.
 */
import { LOCALE_TAB_TEXT, fieldLabelForPath, type FieldLocale } from "@/lib/field-labels";
import { PAGE_GROUP_LEGENDS, PAGE_SETTINGS_NAME } from "@/lib/field-specs/page";
import { pageLabel } from "@/lib/page-labels";
import { editorSectionLabel } from "@/lib/section-ops";
import { sectionName } from "@/lib/editor-crumbs";
import { partLabelAt } from "@/lib/parts/part-at-path";
import { isRecord } from "../lib/is-record";
import { PLACE_SEPARATOR as SEPARATOR } from "../lib/missing-copy";
import { ui } from "@/lib/ui-text";

export type PathPart = string | number;

/** One field's place without its language, and the language, when it is one half of a bilingual text. */
interface FieldPlace {
  readonly where: string;
  readonly locale: FieldLocale | null;
  /** What «Μετάβαση» opens when it is not the field itself (a whole review row, which has no single field). */
  readonly linkPath?: readonly PathPart[];
}

function isLocale(part: PathPart | undefined): part is FieldLocale {
  return part === "el" || part === "en";
}

function dotted(path: readonly PathPart[]): string {
  return path.join(".");
}

/** The label of the field at `path` (positions and all), or `null`. */
function labelOf(path: readonly PathPart[]): string | null {
  return fieldLabelForPath(path);
}

/** The settings of a page that are not its sections: under «Ρυθμίσεις σελίδας» and the group that holds them. */
function pageSettingPlace(rest: readonly PathPart[]): string | null {
  const label = labelOf(["pages", ...rest]);
  if (label === null) return null;
  const group = rest[0] === "seo" || rest[0] === "nav" ? ui(PAGE_GROUP_LEGENDS[rest[0]]) : null;
  // Each part in the interface language (the field's label already is), never the joined text.
  return [ui(PAGE_SETTINGS_NAME), group, label].filter(Boolean).join(SEPARATOR);
}

/** A section's field: the section's name, then the label of its prop (`sections.<type>.<prop>`). */
function sectionPlace(entry: unknown, index: number, rest: readonly PathPart[], blocks: unknown): string | null {
  if (!isRecord(entry)) return null;
  const isPlacement = typeof entry.$ref === "string";
  if (typeof entry.type !== "string" && !isPlacement) return null;
  const label = editorSectionLabel(
    isPlacement ? { $ref: entry.$ref as string, mode: entry.mode === "copy" ? "copy" : "synced" } : { type: entry.type as string },
    isRecord(blocks) ? (blocks as Parameters<typeof editorSectionLabel>[1]) : {},
  );
  const name = sectionName(index, label);
  if (rest.length === 0) return name;
  // A shared block's fields are its block's: named by the block's type.
  const block = isPlacement && isRecord(blocks) ? blocks[entry.$ref as string] : null;
  const type = isRecord(block) && typeof block.type === "string" ? block.type : entry.type;
  const props = rest[0] === "props" ? rest.slice(1) : null;
  const field = props && typeof type === "string" ? labelOf(["sections", type, ...props]) : null;
  // A «Σύνθεση» field has no label of its own: it is named by its part, never by the schema path.
  return [name, field ?? partLabelAt(entry, rest) ?? dotted(rest)].join(SEPARATOR);
}

function pagePlace(content: Record<string, unknown>, path: readonly PathPart[]): string | null {
  const [, pageIndex, part, sectionIndex, ...rest] = path;
  const pages = Array.isArray(content.pages) ? content.pages : [];
  const page = typeof pageIndex === "number" ? pages[pageIndex] : undefined;
  if (!isRecord(page) || typeof page.slug !== "string") return null;
  const name = pageLabel(page as { slug: string });
  const after = path.slice(2);
  if (after.length === 0) return name;
  if (part !== "sections") {
    const setting = pageSettingPlace(after);
    return [name, setting ?? dotted(after)].join(SEPARATOR);
  }
  const sections = Array.isArray(page.sections) ? page.sections : [];
  const entry = typeof sectionIndex === "number" ? sections[sectionIndex] : undefined;
  const section = typeof sectionIndex === "number" ? sectionPlace(entry, sectionIndex, rest, content.blocks) : null;
  return [name, section ?? dotted(after)].join(SEPARATOR);
}

function servicePlace(content: Record<string, unknown>, path: readonly PathPart[]): string | null {
  const [, , serviceIndex, ...rest] = path;
  const practice = isRecord(content.practice) ? content.practice : {};
  const services = Array.isArray(practice.services) ? practice.services : [];
  const service = typeof serviceIndex === "number" ? services[serviceIndex] : undefined;
  if (!isRecord(service)) return null;
  const greekName = isRecord(service.name) && typeof service.name.el === "string" ? service.name.el.trim() : "";
  // Its position too: two services may still have the same name (the starter's «Γράψτε εδώ…»).
  const name = ui("Υπηρεσία {number} «{name}»", { number: (serviceIndex as number) + 1, name: greekName || String(service.slug ?? "") });
  if (rest.length === 0) return name;
  return [name, labelOf(["practice", "services", ...rest]) ?? dotted(rest)].join(SEPARATOR);
}

function blockPlace(content: Record<string, unknown>, path: readonly PathPart[]): string | null {
  const [, id, part, ...rest] = path;
  const blocks = isRecord(content.blocks) ? content.blocks : {};
  const block = typeof id === "string" ? blocks[id] : undefined;
  if (!isRecord(block)) return null;
  const name = ui("Κοινή ενότητα «{id}»", { id });
  const field = part === "props" && typeof block.type === "string" ? labelOf(["sections", block.type, ...rest]) : null;
  if (path.length <= 2) return name;
  return [name, field ?? dotted(path.slice(2))].join(SEPARATOR);
}

/** Where the field at `path` is, without its language part. */
function placeOf(content: unknown, path: readonly PathPart[]): string {
  const record = isRecord(content) ? content : {};
  const [head, second] = path;
  let place: string | null = null;
  if (head === "pages") place = pagePlace(record, path);
  else if (head === "practice" && second === "services") place = servicePlace(record, path);
  else if (head === "blocks") place = blockPlace(record, path);
  else place = labelOf(path);
  return place ?? dotted(path);
}

/**
 * A featured review, whichever of its fields the path names (practice handoff 2026-10-13, plan 62): one line, «Κριτικές →
 * «Μαρία Κ.», αρ. 1», that opens the review list with this row focused (`data-server-path` on the row). The reviews
 * are lines of a list, not fields, so there is no field label to show and no field to open.
 */
function reviewPlace(content: unknown, path: readonly PathPart[]): FieldPlace | null {
  const [head, list, index] = path;
  if (head !== "rating" || list !== "featuredReviews" || typeof index !== "number") return null;
  const rating = isRecord(content) && isRecord(content.rating) ? content.rating : {};
  const reviews = Array.isArray(rating.featuredReviews) ? rating.featuredReviews : [];
  const review = reviews[index];
  const author = isRecord(review) && typeof review.author === "string" ? review.author.trim() : "";
  const number = index + 1;
  const where = author ? ui("Κριτικές → «{author}», αρ. {number}", { author, number }) : ui("Κριτικές → αρ. {number}", { number });
  return { where, locale: null, linkPath: ["rating", "featuredReviews", index] };
}

export function fieldPlace(content: unknown, path: readonly PathPart[]): FieldPlace {
  const review = reviewPlace(content, path);
  if (review) return review;
  const last = path[path.length - 1];
  // A whole section of a page is named as its outline row («2. Σύνθεση»), not as a row of the page's list.
  const isWholeSection = path.length === 4 && path[0] === "pages" && path[2] === "sections";
  if (isWholeSection) return { where: placeOf(content, path), locale: null };
  // A whole row of a list (a sample review): the list's place and the row's number.
  if (typeof last === "number") return { where: ui("{place}, αρ. {number}", { place: placeOf(content, path.slice(0, -1)), number: last + 1 }), locale: null };
  if (!isLocale(last)) return { where: placeOf(content, path), locale: null };
  return { where: placeOf(content, path.slice(0, -1)), locale: last };
}

/** «(ΕΛ)», «(EN)» or «(ΕΛ και EN)»: the languages a place was found in, in the tabs' order. */
function localeNote(locales: ReadonlySet<FieldLocale>): string {
  const ordered = (["el", "en"] as const).filter((locale) => locales.has(locale)).map((locale) => LOCALE_TAB_TEXT[locale]);
  return ordered.length > 0 ? ` (${ordered.join(ui(" και "))})` : "";
}

/**
 * One place of `fieldPlaceList` and the path of its first field: what «Μετάβαση» opens in the editor. `page`: the title
 * of the page the field is on, set where the list is built (`pageTitleOf`), for a list that groups by page.
 */
export interface FieldLink {
  readonly label: string;
  readonly path: readonly PathPart[];
  readonly page?: string;
}

/** The tab name of the page a field path (`pages.<index>…`) is on, `undefined` for a field that is not on a page. */
export function pageTitleOf(content: unknown, path: readonly PathPart[]): string | undefined {
  const [head, pageIndex] = path;
  if (head !== "pages" || typeof pageIndex !== "number" || !isRecord(content) || !Array.isArray(content.pages)) return undefined;
  const page: unknown = content.pages[pageIndex];
  return isRecord(page) && typeof page.slug === "string" ? pageLabel(page as { slug: string }) : undefined;
}

/** The places of `paths` grouped as `fieldPlaceList` groups them, each with the path it was first found at. */
function groupedPlaces(content: unknown, paths: readonly (readonly PathPart[])[]): Map<string, { locales: Set<FieldLocale>; path: readonly PathPart[] }> {
  const grouped = new Map<string, { locales: Set<FieldLocale>; path: readonly PathPart[] }>();
  for (const path of paths) {
    const { where, locale, linkPath } = fieldPlace(content, path);
    const group = grouped.get(where) ?? { locales: new Set<FieldLocale>(), path: linkPath ?? path };
    if (locale) group.locales.add(locale);
    grouped.set(where, group);
  }
  return grouped;
}

/**
 * The places of `paths`, in order, each once: the two languages of one field, and the same field of several rows of
 * a list, become one line («Αρχική → 1. Κεντρική εικόνα → Όνομα ιατρού (ΕΛ και EN)»).
 */
export function fieldPlaceList(content: unknown, paths: readonly (readonly PathPart[])[]): string[] {
  return fieldPlaceLinks(content, paths).map((link) => link.label);
}

/** `fieldPlaceList` with the path of each place, so the publish dialog can offer «Μετάβαση» to the field. */
export function fieldPlaceLinks(content: unknown, paths: readonly (readonly PathPart[])[]): FieldLink[] {
  return [...groupedPlaces(content, paths)].map(([where, group]) => ({ label: where + localeNote(group.locales), path: group.path }));
}

/**
 * A dotted path as `contentIssuePath` writes it (`practice.services.0.seo.title.el`) in the editor's words: the place
 * `fieldPlaceList` gives when the document has the field, else the label of the field without its row, else the path
 * itself (a file name, a key no label names). For a problem that is shown to the Owner, never the raw schema path.
 */
export function placeOfDottedPath(content: unknown, dottedPath: string): string {
  const parts: PathPart[] = dottedPath.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
  const { where, locale } = fieldPlace(content, parts);
  const fellBackToPath = where === dotted(locale ? parts.slice(0, -1) : parts);
  if (!fellBackToPath) return fieldPlaceList(content, [parts])[0] ?? dottedPath;
  const withoutLocale = locale ? parts.slice(0, -1) : parts;
  const label = labelOf(withoutLocale.filter((part): part is string => typeof part === "string"));
  return label ? label + localeNote(new Set(locale ? [locale] : [])) : dottedPath;
}
