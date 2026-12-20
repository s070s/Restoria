import { resolveSectionEntry, type BlockSource } from "@/lib/content-resolve";
import type { SectionSpec } from "@/lib/field-spec";
import { inlineTextFields } from "@/lib/field-spec-helpers";
import { isRecord } from "@/lib/is-record";
import { sectionMotionOff } from "@/lib/motion";
import { componentNames } from "@/lib/parts/component-edits";
import type { SectionAnimation } from "@/lib/animation/schema";
import type { Content } from "@/lib/schema";
import { sectionKey, carryKey } from "@/lib/section-keys";
import { isSectionHidden, sectionLockReason } from "@/lib/section-guards";
import { sectionLabel, sectionTypeLabel } from "@/lib/section-types";
import type { Locale } from "@/lib/types";

/**
 * Every structural write to a page's sections (plan 34, DESIGN §3.8/§3.9): move, insert, duplicate, remove,
 * hide/show and prop updates — from the outline, the canvas toolbar, the keyboard shortcuts and the blocks
 * library alike. Each op is pure and returns a NEW page (the undo stack compares by reference), keeps every
 * untouched entry object as it was, and hands a replaced entry's stable key (`section-keys.ts`) to its
 * replacement, so the selection and the outline row follow the section. An op that would change nothing — an
 * index out of range, a move onto itself, hiding a hidden section — returns the SAME page, so the caller's
 * `setContent` records no undo step and the document does not turn dirty.
 *
 * Indices are RAW indices into `page.sections` (hidden and unresolvable entries included), as everywhere in
 * the editor and the preview protocol.
 *
 * Types only from the schema: nothing here pulls zod or the readers into the editor bundle.
 */

export type Page = Content["pages"][number];
export type SectionEntry = Page["sections"][number];

function inRange(page: Page, index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < page.sections.length;
}

function withSections(page: Page, sections: SectionEntry[]): Page {
  return { ...page, sections };
}

export { isSectionHidden, sectionLockReason };

/** The section at `from` moved so that it ends up at index `to`. */
export function moveSection(page: Page, from: number, to: number): Page {
  if (!inRange(page, from) || !inRange(page, to) || from === to) return page;
  const sections = page.sections.slice();
  const [moved] = sections.splice(from, 1);
  sections.splice(to, 0, moved);
  return withSections(page, sections);
}

/**
 * `entry` inserted so that it ends up at index `at` (clamped to the page: `at >= length` appends). An entry
 * object already on the page is inserted as a shallow copy, so two rows never share one key.
 */
export function insertSection(page: Page, at: number, entry: SectionEntry): Page {
  const index = Math.max(0, Math.min(Number.isInteger(at) ? at : page.sections.length, page.sections.length));
  const placed: SectionEntry = page.sections.includes(entry) ? { ...entry } : entry;
  const sections = page.sections.slice();
  sections.splice(index, 0, placed);
  return withSections(page, sections);
}

/** The stored freeform elements of a section (`props.elements`), as editable records; none for any other section. */
function freeformElements(section: SectionEntry): Record<string, unknown>[] {
  if (!("type" in section) || section.type !== "freeform") return [];
  const props: unknown = section.props;
  const elements = isRecord(props) && Array.isArray(props.elements) ? props.elements : [];
  return elements.filter(isRecord);
}

/** The ids of every freeform element on the page (`props.elements[].id`), the ones a copy must not repeat. */
function freeformElementIds(page: Page): Set<string> {
  const ids = new Set<string>();
  for (const section of page.sections) {
    for (const element of freeformElements(section)) {
      if (typeof element.id === "string") ids.add(element.id);
    }
  }
  return ids;
}

/**
 * A copy's freeform elements with ids of their own (audit ENGINE2-02): keeps the page's stored element ids unique (the
 * placement CSS is already scoped per section, `freeform.tsx`), so the editor never sees two elements under one id.
 * A new id is the old one plus `-copy`, then `-copy2`… until the page has none like it. A section without
 * freeform elements comes back as it is.
 */
function withFreshElementIds(copy: SectionEntry, taken: Set<string>): SectionEntry {
  for (const element of freeformElements(copy)) {
    if (typeof element.id !== "string") continue;
    let number = 1;
    let fresh = `${element.id}-copy`;
    while (taken.has(fresh)) {
      number += 1;
      fresh = `${element.id}-copy${number}`;
    }
    taken.add(fresh);
    element.id = fresh;
  }
  return copy;
}

/** A deep copy of the section at `index` (props included, a new key, new freeform element ids) inserted right after it. */
export function duplicateSection(page: Page, index: number): Page {
  if (!inRange(page, index)) return page;
  const copy = withFreshElementIds(structuredClone(page.sections[index]), freeformElementIds(page));
  return insertSection(page, index + 1, copy);
}

/** The page without the section at `index`. The last visible section of the home or a legal page stays. */
export function removeSection(page: Page, index: number): Page {
  if (!inRange(page, index) || sectionLockReason(page, index) !== null) return page;
  return withSections(page, page.sections.filter((_, i) => i !== index));
}

/**
 * «Τοποθέτηση»: entry `index` of the document's «Χωρίς θέση» (`content.unassigned`) moved onto
 * `page`, to end up at raw index `at` (clamped, `insertSection`). The entry object itself is placed, so its key —
 * and with it the selection and the focus the frame sets — follows it.
 *
 * `null` when there is no such entry.
 */
export function placeUnassigned(content: Content, page: Page, index: number, at: number): Content | null {
  const entry = content.unassigned[index];
  if (!entry) return null;
  return { ...replacePage(content, insertSection(page, at, entry)), unassigned: content.unassigned.filter((_, i) => i !== index) };
}

/**
 * Whether the section at `index` can be hidden (DESIGN §3.7): a section that is shown. False for a section
 * already hidden or an index out of range; the outline, the canvas toolbar and the shortcut offer «Απόκρυψη»
 * only where this is true. Showing a hidden section again is always allowed. The last visible section of the home
 * or a legal page cannot be hidden (`sectionLockReason`).
 */
export function canHideSection(page: Page, index: number): boolean {
  return inRange(page, index) && !isSectionHidden(page.sections[index]) && sectionLockReason(page, index) === null;
}

/**
 * The section at `index` hidden (`hidden: true`) or shown again (the key removed, so a shown section stores
 * nothing new). The same page back when it already is so, or for an index out of range.
 */
export function setSectionHidden(page: Page, index: number, hidden: boolean): Page {
  if (!inRange(page, index)) return page;
  const current = page.sections[index];
  if (isSectionHidden(current) === hidden) return page;
  if (hidden && sectionLockReason(page, index) !== null) return page;
  // `hidden` is an optional schema key (DESIGN §3.7), written only while true.
  const next: SectionEntry = { ...current };
  if (hidden) next.hidden = true;
  else delete next.hidden;
  return replaceEntry(page, index, carryKey(current, next));
}

/**
 * Whether the entry keeps itself still (`motion: "off"`, DRK1112). Only an inline section can: a placement of a block
 * has no such key (its block is drawn the way the site draws it).
 */
export function isSectionMotionOff(entry: SectionEntry): boolean {
  return "type" in entry && sectionMotionOff(entry);
}

/**
 * The section at `index` set to keep still (`motion: "off"`) or to follow the site's motion again (the key removed, so a
 * section that follows the site stores nothing new). The same page back when it already is so, for an index out of
 * range, and for a placement of a block (it has no `motion` of its own).
 */
export function setSectionMotionOff(page: Page, index: number, off: boolean): Page {
  if (!inRange(page, index)) return page;
  const current = page.sections[index];
  if (!("type" in current) || isSectionMotionOff(current) === off) return page;
  const next = { ...current };
  if (off) next.motion = "off";
  else delete next.motion;
  return replaceEntry(page, index, carryKey(current, next));
}

/**
 * The section at `index` with its animation set (`animation`, the section's entrance and what the elements inside inherit) or, with
 * `null`, with the key deleted, so a section that follows the site stores nothing (RS-ANIM-05). The same page back for an index out of
 * range, for a placement of a block (it has no `animation` of its own) and when the section already holds that value.
 */
export function setSectionAnimation(page: Page, index: number, animation: SectionAnimation | null): Page {
  if (!inRange(page, index)) return page;
  const current = page.sections[index];
  if (!("type" in current)) return page;
  if (animation === null && current.animation === undefined) return page;
  if (animation !== null && JSON.stringify(current.animation) === JSON.stringify(animation)) return page;
  const next = { ...current };
  if (animation === null) delete next.animation;
  else next.animation = animation;
  return replaceEntry(page, index, carryKey(current, next));
}

/**
 * The section at `index` with new props: an inline section's own `props`, a detached copy's (`$ref` with
 * `mode: "copy"`) own `props`. A synced block placement has no props of its own (it renders the shared
 * block, edited in «Κοινές ενότητες»), so the page is returned unchanged.
 */
export function updateSectionProps(page: Page, index: number, props: Record<string, unknown>): Page {
  if (!inRange(page, index)) return page;
  const current = page.sections[index];
  if ("$ref" in current && current.mode === "synced") return page;
  if (current.props === props) return page;
  return replaceEntry(page, index, carryKey(current, { ...current, props }));
}

/**
 * `content` with the props of section `key` on page `slug` replaced by `update(what it renders with now)` —
 * what `resolveSectionEntry` resolves it to — found by key, so a reorder meanwhile is harmless. A copy that
 * still borrows its block's props gets its own.
 * The same document back when the page or section is gone, or for a synced placement (edited in «Κοινές ενότητες»).
 */
export function updateSectionPropsByKey(
  content: Content,
  slug: string,
  key: string,
  update: (props: Record<string, unknown>) => Record<string, unknown>,
): Content {
  const page = content.pages.find((candidate) => candidate.slug === slug);
  const index = page ? indexOfKey(page, key) : -1;
  const props = page && index >= 0 ? resolveSectionEntry(content, page.sections[index])?.props : undefined;
  return page && props ? replacePage(content, updateSectionProps(page, index, update(props))) : content;
}

function replaceEntry(page: Page, index: number, entry: SectionEntry): Page {
  const sections = page.sections.slice();
  sections[index] = entry;
  return withSections(page, sections);
}

/** The raw index of the section whose stable key is `key`, or −1 (it was removed meanwhile). */
export function indexOfKey(page: Page, key: string): number {
  return page.sections.findIndex((entry) => sectionKey(entry) === key);
}

/** `content` with the page of the same slug replaced by `page` (slugs are fixed after creation). */
export function replacePage(content: Content, page: Page): Content {
  const index = content.pages.findIndex((candidate) => candidate.slug === page.slug);
  if (index < 0 || content.pages[index] === page) return content;
  const pages = content.pages.slice();
  pages[index] = page;
  return { ...content, pages };
}

/**
 * A section type's name in the editor: the registry's Greek label (`SECTION_TYPES`), else the raw type — a
 * hand-edited or newer document still gets a row.
 */
export function editorTypeLabel(type: string): string {
  return sectionTypeLabel(type);
}

/**
 * `sectionLabel` for the editor: a typed section by `editorTypeLabel`, a block placement as `sectionLabel` words it —
 * a saved component by its Greek name when `blocks` are given (sale audit D8), else by its block id.
 */
export function editorSectionLabel(
  entry: { type: string } | { $ref: string; mode: "synced" | "copy" },
  blocks: BlockSource["blocks"] = {},
): string {
  if (!("$ref" in entry)) return editorTypeLabel(entry.type);
  return sectionLabel(entry, componentNames(blocks)[entry.$ref]);
}

/** Longest part of a section's own text shown after its type in an outline row. */
export const ROW_TEXT_MAX = 40;

/**
 * What an outline row (and its handle's accessible name) calls a section: the type's Greek label plus the
 * first non-empty text of its canvas-editable fields (`spec`: top-level, localized, single-line, not opted
 * out of inline editing), truncated — «Ελεύθερο κείμενο — Ιατρείο & πρόσβαση» — so two sections of one type
 * read differently. A text that only repeats the type's label is passed over for the next one: a «Υπηρεσίες»
 * section whose kicker is «Υπηρεσίες» reads by its title, or by the label alone — never «Υπηρεσίες —
 * Υπηρεσίες». A block placement reads «Κοινή ενότητα «…» (συγχρονισμένη)» and takes its text from
 * the block (`blocks`) or, for a detached copy, from its own props. `spec` is the spec of the section's
 * (resolved) type, `undefined` when it has none: then the type label alone.
 */
export function sectionRowLabel(
  entry: SectionEntry,
  spec: SectionSpec | undefined,
  locale: Locale,
  blocks: BlockSource["blocks"] = {},
): string {
  const label = editorSectionLabel(entry, blocks);
  const resolved = resolveSectionEntry({ blocks }, entry);
  const text = spec && resolved ? firstInlineText(spec, resolved.props, locale, editorTypeLabel(resolved.type)) : null;
  if (!text) return label;
  const short = text.length > ROW_TEXT_MAX ? `${text.slice(0, ROW_TEXT_MAX - 1).trimEnd()}…` : text;
  return `${label} — ${short}`;
}

/** The first inline text of the section that says more than `typeLabel`, its type's own name. */
function firstInlineText(spec: SectionSpec, props: Record<string, unknown>, locale: Locale, typeLabel: string): string | null {
  const said = typeLabel.toLocaleLowerCase("el");
  for (const name of inlineTextFields(spec)) {
    const text = textOf(props[name], locale);
    if (text && text.toLocaleLowerCase("el") !== said) return text;
  }
  return null;
}

function textOf(value: unknown, locale: Locale): string {
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim();
  if (typeof value !== "object" || value === null) return "";
  const pair = value as Record<string, unknown>;
  const own = typeof pair[locale] === "string" ? (pair[locale] as string) : "";
  const el = typeof pair.el === "string" ? pair.el : "";
  return (own.trim() ? own : el).replace(/\s+/g, " ").trim();
}
