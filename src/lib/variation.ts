import type { ChoiceOption, FieldSpec, SectionSpec } from "@/lib/field-spec";
import { asBag, isFieldShown, variantOf, withVariant } from "@/lib/field-spec-helpers";
import type { Content } from "@/lib/schema";
import { carryKey } from "@/lib/section-keys";
import type { Page, SectionEntry } from "@/lib/section-ops";
import { applyKit, kitOf, type ThemeKit } from "@/lib/theme-kits";
import { ui } from "@/lib/ui-text";

/**
 * Site variation — «Τυχαία παραλλαγή» (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): makes sites
 * differ from each other with one click, by choosing among what the field specs already offer — a section's
 * variant (layout, style, width…) and its look settings (background tone, photo aspect, map height…) — and among
 * the curated look kits (`theme-kits.ts`). Nothing else is touched: texts, photos, contact and practice facts,
 * slugs, the legal pages and the shared blocks stay byte for byte.
 *
 * Seeded and pure: the same seed gives the same look whatever the site looks like now (choices are drawn from the
 * full lists, never "anything but the current one"), so a variation can be named («Παραλλαγή #1234») and typed back
 * in. No React, no zod; the editor's dialog, the section dice and the Στυλ tab call it.
 */

type Bag = Record<string, unknown>;
type Theme = Content["theme"];

/** A source of numbers in [0, 1). */
type Rng = () => number;

/** Seeds are 1…9999: short enough to read out and type back in. */
export const SEED_MIN = 1;
export const SEED_MAX = 9999;

/** A small seeded generator (mulberry32): the same seed gives the same sequence on every machine. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** One element of a non-empty list. */
export function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

/** A fresh seed, from `Math.random` (or the generator given). */
export function randomSeed(rng: Rng = Math.random): number {
  return SEED_MIN + Math.floor(rng() * (SEED_MAX - SEED_MIN + 1));
}

/** How a seed is shown: «Παραλλαγή #1234». */
export function seedLabel(seed: number): string {
  return ui("Παραλλαγή #{seed}", { seed });
}

/** A typed seed («1234», «#1234», «Παραλλαγή #1234») as a number, or `null` when it is not one in range. */
export function parseSeed(text: string): number | null {
  const digits = /^\s*(?:(?:Παραλλαγή|Look)\s*)?#?\s*(\d{1,4})\s*$/i.exec(text);
  if (!digits) return null;
  const seed = Number(digits[1]);
  return seed >= SEED_MIN && seed <= SEED_MAX ? seed : null;
}

/** Why a typed seed cannot be used (Greek), or `null`. */
export function seedProblem(text: string): string | null {
  return parseSeed(text) === null ? ui("Γράψτε έναν αριθμό από {min} έως {max}.", { min: SEED_MIN, max: SEED_MAX }) : null;
}

/**
 * Variants that do not draw the section's heading as the page's `<h1>` when the section opens a page. Never chosen
 * for a page's first section. `variation.test.ts` renders every variant of every first section of the doctor
 * example as the page's first section and fails when one without an `<h1>` is missing here.
 */
export const NO_H1_VARIANTS: Readonly<Record<string, readonly string[]>> = {};

/** The look settings a section's spec declares: top-level choices of the «Εμφάνιση» group. */
function lookFields(spec: SectionSpec): Extract<FieldSpec, { kind: "choice" }>[] {
  return spec.fields.filter((field): field is Extract<FieldSpec, { kind: "choice" }> => field.kind === "choice" && field.group === "style");
}

/** Whether a spec offers anything to vary. */
export function canVary(spec: SectionSpec | undefined): spec is SectionSpec {
  if (!spec) return false;
  return (spec.variant?.options.length ?? 0) > 1 || lookFields(spec).some((field) => field.options.length > 1);
}

interface SectionVariationOptions {
  /** The section opens its page: only variants that draw an `<h1>`. */
  first?: boolean;
  /** Choose a variant other than the current one when there is another (the section dice: a click always shows a change). */
  change?: boolean;
}

/** The variant values `randomizeSection` may choose for `type`. */
function variantChoices(spec: SectionSpec, current: string | undefined, options: SectionVariationOptions): string[] {
  const all = spec.variant?.options.map((option) => option.value) ?? [];
  const excluded = options.first ? (NO_H1_VARIANTS[spec.type] ?? []) : [];
  const allowed = all.filter((value) => !excluded.includes(value));
  if (!options.change) return allowed;
  const others = allowed.filter((value) => value !== current);
  return others.length > 0 ? others : allowed;
}

/** A choice field's options as values. */
const values = (options: readonly ChoiceOption[]) => options.map((option) => option.value);

type LookField = Extract<FieldSpec, { kind: "choice" }>;

/** The value a look field shows: the stored one when it is a listed option, else the field's default. */
function shownLookValue(field: LookField, bag: Bag): string {
  const stored = bag[field.name];
  return typeof stored === "string" && values(field.options).includes(stored) ? stored : field.default;
}

/**
 * `props` with a randomly chosen variant (when the spec has one) and look settings (the «Εμφάνιση» choices drawn
 * for that variant). A key whose chosen value is already what the section shows is left as it is, so nothing
 * else in the bag changes; a hidden setting is not touched. With `options.change`, a section whose variant did not
 * change (it has none, or only one) still changes one look setting, when it has one to change (audit 38 SECTB-03).
 */
export function randomizeSection(props: Bag, spec: SectionSpec, rng: Rng, options: SectionVariationOptions = {}): Bag {
  let next = props;
  const variant = spec.variant;
  if (variant) {
    const current = variantOf(spec, props);
    const choices = variantChoices(spec, current, options);
    if (choices.length > 0) {
      const chosen = pick(rng, choices);
      if (chosen !== current) next = withVariant(spec, next, chosen);
    }
  }
  const shownVariant = variantOf(spec, next);
  const shownFields = lookFields(spec).filter((field) => isFieldShown(field, next, shownVariant) && field.options.length > 1);
  // The look setting that must differ from now, so a click on the section dice never shows no change.
  const mustChange = options.change && next === props && shownFields.length > 0 ? pick(rng, shownFields) : undefined;
  for (const field of shownFields) {
    const current = shownLookValue(field, next);
    const candidates = field === mustChange ? values(field.options).filter((value) => value !== current) : values(field.options);
    const chosen = pick(rng, candidates);
    if (chosen !== current) next = { ...next, [field.name]: chosen };
  }
  return next;
}

/**
 * One of `kits`, chosen at random — never the kit the theme already shows, when there is another; `undefined` when
 * there are no kits. The Στυλ tab's «Τυχαίο στυλ» uses it (not seeded: a click always shows a change).
 */
export function pickThemeKit(theme: Theme, kits: readonly ThemeKit[], rng: Rng): ThemeKit | undefined {
  if (kits.length === 0) return undefined;
  const current = kitOf(theme, kits);
  const others = kits.filter((kit) => kit !== current);
  return pick(rng, others.length > 0 ? others : kits);
}

/**
 * The theme with a kit chosen from the whole list by `rng` alone (unchanged when there are no kits). The current
 * look is not left out, so a seed gives the same kit whatever the site shows now (audit 38 THEME-08).
 */
export function randomizeTheme(theme: Theme, kits: readonly ThemeKit[], rng: Rng): Theme {
  if (kits.length === 0) return theme;
  return applyKit(theme, pick(rng, kits));
}

/** Section types that close a page — its contact, map and legal tail — and stay in place when the order varies. */
export const TAIL_TYPES: ReadonlySet<string> = new Set(["contact-details", "contact-form", "map-embed", "presence-links", "legal", "cal-booking"]);

/** The type of an inline section, or `undefined` for a block placement. */
function entryType(entry: SectionEntry): string | undefined {
  return "type" in entry ? entry.type : undefined;
}

/** A legal page (privacy, terms…): never varied. */
export function isLegalPage(page: Page): boolean {
  return page.sections.some((entry) => entryType(entry) === "legal");
}

/** The index the page's unmovable tail starts at: the trailing contact/map/legal sections. */
function tailStart(sections: readonly SectionEntry[]): number {
  let start = sections.length;
  while (start > 1 && TAIL_TYPES.has(entryType(sections[start - 1]) ?? "")) start -= 1;
  return start;
}

/** `value` as JSON with every object's keys sorted, so two equal values always give the same text. */
function sortedJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(sortedJson).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  const record = value as Bag;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${sortedJson(record[key])}`).join(",")}}`;
}

/** The prop names variation may write for a spec: its variant, its look choices and every variant's own props. */
function variedNames(spec: SectionSpec | undefined): Set<string> {
  const names = new Set<string>();
  if (!spec) return names;
  for (const field of lookFields(spec)) names.add(field.name);
  if (!spec.variant) return names;
  names.add(spec.variant.name);
  for (const option of spec.variant.options) for (const name of Object.keys(option.props ?? {})) names.add(name);
  return names;
}

/** A section as variation cannot change it: its type and its other props (a placement as it is). */
function fixedText(entry: SectionEntry, specFor: (type: string) => SectionSpec | undefined): string {
  if (!("type" in entry)) return sortedJson(entry);
  const props = { ...asBag(entry.props) };
  for (const name of variedNames(specFor(entry.type))) delete props[name];
  return sortedJson({ ...entry, props });
}

/**
 * The sections between the first one and the tail in one fixed order (by what variation cannot change), so a
 * shuffle by a seed gives the same order whatever order an earlier variation left (audit 38 THEME-08).
 */
function canonicalMiddle(sections: readonly SectionEntry[], specFor: (type: string) => SectionSpec | undefined): SectionEntry[] {
  const end = tailStart(sections);
  if (end <= 2) return [...sections];
  const middle = sections.slice(1, end).map((entry, offset) => ({ index: offset + 1, text: fixedText(entry, specFor) }));
  middle.sort(byText);
  return [sections[0], ...middle.map((item) => sections[item.index]), ...sections.slice(end)];
}

/** Sorts by `text`; equal texts keep their order (the sort is stable). */
function byText(a: { text: string }, b: { text: string }): number {
  if (a.text === b.text) return 0;
  return a.text < b.text ? -1 : 1;
}

/**
 * The order the layouts are drawn in: the first section, then the others by what variation cannot change — so a
 * section's layout comes from the seed, not from the place an earlier variation moved it to (THEME-08).
 */
function drawOrder(sections: readonly SectionEntry[], specFor: (type: string) => SectionSpec | undefined): number[] {
  const others = sections.slice(1).map((entry, offset) => ({ index: offset + 1, text: fixedText(entry, specFor) }));
  others.sort(byText);
  return sections.length === 0 ? [] : [0, ...others.map((item) => item.index)];
}

/** Every inline section's layout and look settings varied, in `drawOrder`; the first one keeps an `<h1>`. */
function randomizeLayouts(sections: readonly SectionEntry[], rng: Rng, specFor: (type: string) => SectionSpec | undefined): SectionEntry[] {
  const out = [...sections];
  for (const index of drawOrder(sections, specFor)) {
    const entry = out[index];
    if (!("type" in entry)) continue;
    const spec = specFor(entry.type);
    if (!canVary(spec)) continue;
    const props = randomizeSection(asBag(entry.props), spec, rng, { first: index === 0 });
    if (props !== entry.props) out[index] = carryKey(entry, { ...entry, props });
  }
  return out;
}

/** The sections between the first one and the tail, shuffled (Fisher–Yates); the entry objects keep their keys. */
function shuffleMiddle(sections: readonly SectionEntry[], rng: Rng): SectionEntry[] {
  const out = [...sections];
  const end = tailStart(out);
  for (let index = end - 1; index > 1; index -= 1) {
    const other = 1 + Math.floor(rng() * index);
    [out[index], out[other]] = [out[other], out[index]];
  }
  return out;
}

export interface SiteVariationChoices {
  /** «Χρώματα και γραμματοσειρές». */
  theme: boolean;
  /** «Διατάξεις ενοτήτων». */
  layouts: boolean;
  /** «Σειρά ενοτήτων» (off by default). */
  order: boolean;
}

export const DEFAULT_SITE_CHOICES: SiteVariationChoices = { theme: true, layouts: true, order: false };

/** One page varied: its inline sections' layouts (the first one keeps an `<h1>`), then the middle's order. */
function randomizePage(page: Page, rng: Rng, choices: SiteVariationChoices, specFor: (type: string) => SectionSpec | undefined): Page {
  let sections = choices.layouts ? randomizeLayouts(page.sections, rng, specFor) : page.sections;
  // The shuffle starts from one fixed order, so it gives the same order whatever order the page has now.
  if (choices.order) sections = shuffleMiddle(canonicalMiddle(sections, specFor), rng);
  const changed = sections.some((entry, index) => entry !== page.sections[index]);
  return changed ? { ...page, sections } : page;
}

/**
 * The whole site varied by `seed`: the look kit (`choices.theme`), every section's layout and look settings
 * (`choices.layouts`) and, when asked, the order of each page's middle sections (`choices.order`). Legal pages
 * stay as they are. The same seed and choices give the same document.
 */
export function randomizeSite(
  content: Content,
  seed: number,
  choices: SiteVariationChoices,
  kits: readonly ThemeKit[],
  specFor: (type: string) => SectionSpec | undefined,
): Content {
  const rng = createRng(seed);
  const theme = choices.theme ? randomizeTheme(content.theme, kits, rng) : content.theme;
  const pages = content.pages.map((page) => {
    if (isLegalPage(page)) return page;
    return randomizePage(page, rng, choices, specFor);
  });
  return { ...content, theme, pages };
}

/** Whether two documents hold the same data (key order aside): applying the same variation again changes nothing. */
export function sameDocument(a: Content, b: Content): boolean {
  return a === b || sortedJson(a) === sortedJson(b);
}

/** How many fresh seeds «Άλλη παραλλαγή» tries before it takes one that looks like the current site. */
const REROLL_TRIES = 20;

/**
 * «Άλλη παραλλαγή»: a fresh seed whose variation of `base` does not look like `current` (the same look kit when the colours
 * vary, else the very same document), after up to `REROLL_TRIES` draws. The seed itself is still the whole recipe:
 * typing it later gives the same site.
 */
export function rerollSeed(
  base: Content,
  current: Content,
  choices: SiteVariationChoices,
  kits: readonly ThemeKit[],
  specFor: (type: string) => SectionSpec | undefined,
  rng: Rng = Math.random,
): number {
  const currentKit = kitOf(current.theme, kits);
  let seed = randomSeed(rng);
  for (let attempt = 1; attempt < REROLL_TRIES; attempt += 1) {
    const result = randomizeSite(base, seed, choices, kits, specFor);
    const sameLook = choices.theme && currentKit !== undefined ? kitOf(result.theme, kits) === currentKit : sameDocument(result, current);
    if (!sameLook) return seed;
    seed = randomSeed(rng);
  }
  return seed;
}

/** What the live region says after a section's «Τυχαία εμφάνιση ενότητας». */
export function sectionVariationAnnouncement(sectionLabel: string): string {
  return ui("Η ενότητα «{name}» πήρε μια τυχαία παραλλαγή.", { name: sectionLabel });
}

/** What the live region says after «Τυχαίο στυλ» in the Στυλ tab. */
export function themeVariationAnnouncement(kitName: string): string {
  return ui("Εφαρμόστηκε η εμφάνιση «{name}».", { name: ui(kitName) });
}

/** What the live region says after a site variation. */
export function siteVariationAnnouncement(seed: number): string {
  return ui("Εφαρμόστηκε η «{name}» στον ιστότοπο.", { name: seedLabel(seed) });
}
