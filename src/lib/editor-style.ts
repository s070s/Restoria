/**
 * Pure helpers behind the Στυλ tab (`src/app/admin/style-editor.tsx`): which colour «+ Προσθήκη χρώματος» adds,
 * what a typed weight or size may write, what removing a colour does to the text styles that use it, and which
 * style combinations saved in the browser are safe to apply. They live here so `node:test` can pin them (the
 * panel itself is a `"use client"` React module). Content-free and zod-free: safe in the `/admin` bundle.
 */
import { BASE_PALETTE } from "@/lib/base-palette";
import { isEnterExtra, MOTION_LEVELS, type ThemeMotion } from "@/lib/motion";
import type { Content } from "@/lib/schema";
import {
  BLEND_LENGTH_RANGE,
  FOCUS_FLOOR_RANGE,
  FOCUS_REACH_RANGE,
  FOCUS_STRENGTHS,
  SECTION_BAND_COLORS,
  SECTION_BAND_EDGES,
  SECTION_BAND_MAX_COLORS,
  SECTION_BAND_PATTERNS,
  SECTION_FOCUS_MODES,
  TINT_PERCENT_RANGE,
  TINT_STRENGTHS,
  wholeNumberInRange,
  type ThemeSections,
} from "@/lib/section-look";
import { READING_STYLES, type ReadingStyle } from "@/lib/reading-style";
import { LETTER_CASE_GROUPS, TOKEN_NAME, TOKEN_VALUE, type LetterCaseGroup } from "@/lib/theme";
import { SHAPE_CHOICES, type ShapeKey, type ThemeShape } from "@/lib/theme-shape";
import { quoted, ui } from "@/lib/ui-text";
import { isRecord } from "@/lib/is-record";

type Theme = Content["theme"];
type TokenPair = Theme["tokens"][string];
type FontRef = Theme["fonts"][string];
type TextStyle = Theme["textStyles"][string];
type SizeRem = NonNullable<TextStyle["sizeRem"]>;
type LetterCase = NonNullable<Theme["letterCase"]>;
type LetterCaseValue = NonNullable<LetterCase[LetterCaseGroup]>;
export type SizeBreakpoint = keyof SizeRem;

/** A text style's weight: a whole number from 100 to 900, the weights fonts are made in (THEME-12). */
export const FONT_WEIGHT_BOUNDS = { min: 100, max: 900, step: 1 } as const;

/** A text size in rem a page can use: below 0.5 is unreadable, above 10 fills the screen (THEME-12). */
export const SIZE_BOUNDS = { min: 0.5, max: 10 } as const;

/** A line height that keeps lines apart without leaving them far apart (THEME-12). */
export const LINE_HEIGHT_BOUNDS = { min: 0.8, max: 3 } as const;

/**
 * A size that is not set: the schema wants all three sizes together, and `theme.ts` reads a size that is not
 * positive as «not set at that width» — a tablet or phone size then follows the larger screen.
 */
export const UNSET_SIZE = 0;

/** A style combination the operator saved in this browser («Αποθήκευση στυλ»). */
export interface StyleKit {
  name: string;
  theme: Theme;
}

/**
 * The colour «+ Προσθήκη χρώματος» adds: the one chosen in the list while it is still free, else the first free
 * one. After an add the chosen name is taken, and the list (which can only show free names) shows the first
 * free one — so that is the one the next click must add, not the taken one again (it would reset that colour).
 */
export function colorToAdd(available: readonly string[], chosen: string): string {
  if (available.includes(chosen)) return chosen;
  return available[0] ?? "";
}

/** A font or text-style name the site reads, with the plain words the add list shows next to it. */
interface KnownName {
  key: string;
  hint: string;
}

/** The only fonts the site loads (`fonts-codegen.ts`'s roles): any other name would do nothing (THEME-10). */
export const FONT_NAMES: readonly KnownName[] = [
  { key: "heading", hint: "Τίτλοι" },
  { key: "body", hint: "Κείμενο" },
];

/** The only text styles the site reads (`theme.ts`'s element styles and the kicker). */
export const TEXT_STYLE_NAMES: readonly KnownName[] = [
  { key: "body", hint: "Κείμενο" },
  { key: "heading1", hint: "Τίτλος 1" },
  { key: "heading2", hint: "Τίτλος 2" },
  { key: "heading3", hint: "Τίτλος 3" },
  { key: "kicker", hint: "Υπέρτιτλος" },
  { key: "menu", hint: "Μενού" },
  { key: "buttons", hint: "Κουμπιά" },
  { key: "cardText", hint: "Κείμενο καρτών" },
];

/** The known names the theme does not hold yet — what «+ Προσθήκη» may add; a used or empty name cannot be picked. */
export function unusedNames(names: readonly KnownName[], held: Record<string, unknown>): KnownName[] {
  return names.filter((name) => !Object.hasOwn(held, name.key));
}

/** One ready «Εναλλακτική γραμματοσειρά»: a CSS stack every browser has, with the words the list shows. */
interface FallbackStack {
  value: string;
  label: string;
}

/** The safe stacks «Εναλλακτική γραμματοσειρά» offers before «Άλλη…» (live test plan 41: it was typed freely). */
export const FALLBACK_STACKS: readonly FallbackStack[] = [
  { value: "sans-serif", label: "Χωρίς πατούρες (sans-serif)" },
  { value: "serif", label: "Με πατούρες (serif)" },
  { value: "system-ui, sans-serif", label: "Του συστήματος (system-ui)" },
];

/** Whether `fallback` is one of the ready stacks (else the list shows «Άλλη…» and the typed text). */
export function isFallbackStack(fallback: string): boolean {
  return FALLBACK_STACKS.some((stack) => stack.value === fallback.trim());
}

/**
 * The plain name a font or text style shows in the editor («Τίτλοι» for `heading`, «Τίτλος 1» for `heading1`);
 * a name the site does not read shows as stored, so the Owner can still tell the row apart.
 */
export function knownNameLabel(names: readonly KnownName[], key: string): string {
  const known = names.find((name) => name.key === key);
  return known ? ui(known.hint) : key;
}

/** Whether the site reads `key` (a row under another name is kept, but does nothing). */
export function isUsedName(names: readonly KnownName[], key: string): boolean {
  return names.some((name) => name.key === key);
}

/** The colour a token without a base value starts from. */
const NEW_COLOR_FALLBACK = "#ffffff";

/**
 * The value «+ Προσθήκη χρώματος» gives colour `name` (bare, no `--`): the one the site already shows for it — the
 * base palette's, which is the same in light and dark mode (`globals.css` has one `:root` block) — so adding a
 * colour changes nothing until it is edited (audit 38 THEME-05). White only for a name the palette lacks.
 */
export function newColorPair(name: string): TokenPair {
  const base = Object.hasOwn(BASE_PALETTE, name) ? BASE_PALETTE[name] : NEW_COLOR_FALLBACK;
  return { light: base, dark: base };
}

/** The smaller screens that follow a breakpoint's size. */
const SMALLER_SCREENS: Record<SizeBreakpoint, readonly SizeBreakpoint[]> = {
  desktop: ["tablet", "mobile"],
  tablet: ["mobile"],
  mobile: [],
};

/**
 * The sizes after `size` (or `UNSET_SIZE` for an emptied box) is set at one breakpoint, or `undefined` when none is
 * left. A smaller screen that showed the same size as this one keeps following it; an unset one follows anyway, so
 * typing «1.3» into the desktop box of a style with no sizes gives 1.3 on every screen (THEME-07).
 */
export function sizeWithBreakpoint(current: SizeRem | undefined, breakpoint: SizeBreakpoint, size: number): SizeRem | undefined {
  const base = current ?? { desktop: UNSET_SIZE, tablet: UNSET_SIZE, mobile: UNSET_SIZE };
  const previous = base[breakpoint];
  const next: SizeRem = { ...base, [breakpoint]: size };
  for (const smaller of SMALLER_SCREENS[breakpoint]) {
    if (previous > UNSET_SIZE && base[smaller] === previous) next[smaller] = size;
  }
  const anySet = next.desktop > UNSET_SIZE || next.tablet > UNSET_SIZE || next.mobile > UNSET_SIZE;
  return anySet ? next : undefined;
}

/** What an empty size box shows as its placeholder: the size of the larger screen it follows, or nothing. */
export function inheritedSizeText(current: SizeRem | undefined, breakpoint: SizeBreakpoint): string | undefined {
  if (!current || breakpoint === "desktop") return undefined;
  const larger: SizeBreakpoint[] = breakpoint === "mobile" ? ["tablet", "desktop"] : ["desktop"];
  const followed = larger.map((name) => current[name]).find((size) => size > UNSET_SIZE);
  return followed === undefined ? undefined : String(followed);
}

/**
 * The theme without colour `name`. A text style that used it loses its colour (it then keeps the colour of
 * where it is shown), since a style naming a colour that no longer exists is refused on save.
 */
export function removeColorToken(theme: Theme, name: string): { theme: Theme; uncoloredStyles: string[] } {
  const tokens = { ...theme.tokens };
  delete tokens[name];
  const textStyles: Theme["textStyles"] = {};
  const uncoloredStyles: string[] = [];
  for (const [key, style] of Object.entries(theme.textStyles)) {
    if (style.colorToken !== name) {
      textStyles[key] = style;
      continue;
    }
    const withoutColor = { ...style };
    delete withoutColor.colorToken;
    textStyles[key] = withoutColor;
    uncoloredStyles.push(key);
  }
  return { theme: { ...theme, tokens, textStyles }, uncoloredStyles };
}

/** What the notice line says after a colour is removed. */
export function colorRemovedText(name: string, uncoloredStyles: readonly string[]): string {
  const removed = ui("Το χρώμα «{name}» αφαιρέθηκε.", { name });
  if (uncoloredStyles.length === 0) return removed;
  if (uncoloredStyles.length === 1) {
    return `${removed} ${ui("Το στυλ κειμένου «{style}» δεν έχει πια δικό του χρώμα.", { style: knownNameLabel(TEXT_STYLE_NAMES, uncoloredStyles[0]) })}`;
  }
  return `${removed} ${ui("Τα στυλ κειμένου {styles} δεν έχουν πια δικό τους χρώμα.", { styles: quotedNames(uncoloredStyles) })}`;
}

/** The style names as «a», «b», in plain words where the site knows them — one value for the notice's placeholder. */
function quotedNames(names: readonly string[]): string {
  return names.map((key) => quoted(knownNameLabel(TEXT_STYLE_NAMES, key))).join(", ");
}

/**
 * The theme without font `key`. A text style that used it loses its font (it then keeps the font of where it is
 * shown), so the font box and the data agree (audit 38 THEME-06).
 */
export function removeFontKey(theme: Theme, key: string): { theme: Theme; unfontedStyles: string[] } {
  const fonts = { ...theme.fonts };
  delete fonts[key];
  const textStyles: Theme["textStyles"] = {};
  const unfontedStyles: string[] = [];
  for (const [styleKey, style] of Object.entries(theme.textStyles)) {
    if (style.fontRef !== key) {
      textStyles[styleKey] = style;
      continue;
    }
    textStyles[styleKey] = { ...style, fontRef: "" };
    unfontedStyles.push(styleKey);
  }
  return { theme: { ...theme, fonts, textStyles }, unfontedStyles };
}

/** What the notice line says after a font is removed. */
export function fontRemovedText(key: string, unfontedStyles: readonly string[]): string {
  const removed = ui("Η γραμματοσειρά «{name}» αφαιρέθηκε.", { name: knownNameLabel(FONT_NAMES, key) });
  if (unfontedStyles.length === 0) return removed;
  if (unfontedStyles.length === 1) {
    return `${removed} ${ui("Το στυλ κειμένου «{style}» δεν έχει πια δική του γραμματοσειρά.", { style: knownNameLabel(TEXT_STYLE_NAMES, unfontedStyles[0]) })}`;
  }
  return `${removed} ${ui("Τα στυλ κειμένου {styles} δεν έχουν πια δική τους γραμματοσειρά.", { styles: quotedNames(unfontedStyles) })}`;
}

// ---- style combinations saved in the browser ----

function isWholeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readTokenPair(raw: unknown): TokenPair | null {
  if (!isRecord(raw)) return null;
  const { light, dark } = raw;
  if (typeof light !== "string" || typeof dark !== "string") return null;
  if (!TOKEN_VALUE.test(light) || !TOKEN_VALUE.test(dark)) return null;
  return { light, dark };
}

const FONT_SOURCES: readonly FontRef["source"][] = ["google", "custom", "system"];

function readFont(raw: unknown): FontRef | null {
  if (!isRecord(raw)) return null;
  const { family, source, fallback } = raw;
  const url = raw.url ?? null;
  const weights = raw.weights ?? [];
  if (typeof family !== "string" || typeof fallback !== "string") return null;
  if (!FONT_SOURCES.includes(source as FontRef["source"])) return null;
  if (url !== null && typeof url !== "string") return null;
  if (!Array.isArray(weights) || !weights.every(isWholeNumber)) return null;
  return { family, source: source as FontRef["source"], url, fallback, weights };
}

function readSizes(raw: unknown): SizeRem | undefined | null {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) return null;
  const { desktop, tablet, mobile } = raw;
  if (!isFiniteNumber(desktop) || !isFiniteNumber(tablet) || !isFiniteNumber(mobile)) return null;
  return { desktop, tablet, mobile };
}

function readTextStyle(raw: unknown, tokens: Theme["tokens"]): TextStyle | null {
  if (!isRecord(raw)) return null;
  const { fontRef, weight, lineHeight, colorToken } = raw;
  const letterSpacing = raw.letterSpacing ?? 0;
  const sizeRem = readSizes(raw.sizeRem);
  if (typeof fontRef !== "string" || !isWholeNumber(weight) || !isFiniteNumber(letterSpacing)) return null;
  if (sizeRem === null) return null;
  if (lineHeight !== undefined && !isFiniteNumber(lineHeight)) return null;
  // The save refuses a style naming a colour the theme does not have.
  if (colorToken !== undefined && (typeof colorToken !== "string" || !(colorToken in tokens))) return null;
  const style: TextStyle = { fontRef, weight, letterSpacing };
  if (sizeRem) style.sizeRem = sizeRem;
  if (lineHeight !== undefined) style.lineHeight = lineHeight;
  if (colorToken !== undefined) style.colorToken = colorToken;
  return style;
}

/** The two letter cases a group can have, as the schema allows them. */
const LETTER_CASE_VALUES: readonly LetterCaseValue[] = ["upper", "normal"];

/** `theme.letterCase` read from storage: `undefined` when absent, `null` when the save would refuse it. */
function readLetterCase(raw: unknown): LetterCase | undefined | null {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) return null;
  const letterCase: LetterCase = {};
  for (const group of LETTER_CASE_GROUPS) {
    const value = raw[group];
    if (value === undefined) continue;
    if (!LETTER_CASE_VALUES.includes(value as LetterCaseValue)) return null;
    letterCase[group] = value as LetterCaseValue;
  }
  return letterCase;
}

/** `theme.reading` read from storage: `undefined` when absent, `null` when the save would refuse it. */
function readReading(raw: unknown): ReadingStyle | undefined | null {
  if (raw === undefined) return undefined;
  return READING_STYLES.find((style) => style === raw) ?? null;
}

/** `theme.shape` read from storage: `undefined` when absent, `null` when the save would refuse it (a keyword that is none of the lists). */
function readShape(raw: unknown): ThemeShape | undefined | null {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) return null;
  const shape: Record<string, unknown> = {};
  for (const key of Object.keys(SHAPE_CHOICES) as ShapeKey[]) {
    const value = raw[key];
    if (value === undefined) continue;
    if (!(SHAPE_CHOICES[key] as readonly unknown[]).includes(value)) return null;
    shape[key] = value;
  }
  return shape as ThemeShape;
}

/** `theme.motion` read from storage: `undefined` when absent, `null` when the save would refuse it. */
function readMotion(raw: unknown): ThemeMotion | undefined | null {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) return null;
  const { level, enterExtra } = raw;
  const motion: ThemeMotion = {};
  if (level !== undefined) {
    if (!(MOTION_LEVELS as readonly unknown[]).includes(level)) return null;
    motion.level = level as ThemeMotion["level"];
  }
  if (enterExtra !== undefined) {
    if (!isEnterExtra(enterExtra)) return null;
    motion.enterExtra = enterExtra;
  }
  return motion;
}

/** `theme.sections` read from storage: `undefined` when absent, `null` when the save would refuse it. */
function readSections(raw: unknown): ThemeSections | undefined | null {
  if (raw === undefined) return undefined;
  if (!isRecord(raw)) return null;
  const sections: ThemeSections = {};
  const { background, focus, focusStrength, focusFloor, focusReach } = raw;
  if (focus !== undefined) {
    if (!(SECTION_FOCUS_MODES as readonly unknown[]).includes(focus)) return null;
    sections.focus = focus as ThemeSections["focus"];
  }
  if (focusStrength !== undefined) {
    if (!(FOCUS_STRENGTHS as readonly unknown[]).includes(focusStrength)) return null;
    sections.focusStrength = focusStrength as ThemeSections["focusStrength"];
  }
  if (focusFloor !== undefined) {
    const floor = wholeNumberInRange(focusFloor, FOCUS_FLOOR_RANGE);
    if (floor === undefined) return null;
    sections.focusFloor = floor;
  }
  if (focusReach !== undefined) {
    const reach = wholeNumberInRange(focusReach, FOCUS_REACH_RANGE);
    if (reach === undefined) return null;
    sections.focusReach = reach;
  }
  if (background !== undefined) {
    if (!isRecord(background)) return null;
    const { pattern, colors, edge, tint, tintPercent, blendLength } = background;
    if (!(SECTION_BAND_PATTERNS as readonly unknown[]).includes(pattern) || !(SECTION_BAND_EDGES as readonly unknown[]).includes(edge)) return null;
    if (!Array.isArray(colors) || colors.length < 1 || colors.length > SECTION_BAND_MAX_COLORS) return null;
    if (!colors.every((color) => (SECTION_BAND_COLORS as readonly unknown[]).includes(color))) return null;
    if (tint !== undefined && !(TINT_STRENGTHS as readonly unknown[]).includes(tint)) return null;
    const percent = tintPercent === undefined ? undefined : wholeNumberInRange(tintPercent, TINT_PERCENT_RANGE);
    const length = blendLength === undefined ? undefined : wholeNumberInRange(blendLength, BLEND_LENGTH_RANGE);
    if ((tintPercent !== undefined && percent === undefined) || (blendLength !== undefined && length === undefined)) return null;
    const stored = (tint === undefined ? { pattern, colors, edge } : { pattern, colors, edge, tint }) as NonNullable<ThemeSections["background"]>;
    if (percent !== undefined) stored.tintPercent = percent;
    if (length !== undefined) stored.blendLength = length;
    sections.background = stored;
  }
  return sections;
}

/** Reads every entry of a map with `readEntry`; `null` when the map or any entry is not usable. */
function readMap<T>(raw: unknown, readEntry: (key: string, value: unknown) => T | null): Record<string, T> | null {
  if (raw === undefined) return {};
  if (!isRecord(raw)) return null;
  const out: Record<string, T> = {};
  for (const [key, value] of Object.entries(raw)) {
    const entry = readEntry(key, value);
    if (entry === null) return null;
    out[key] = entry;
  }
  return out;
}

/**
 * A theme read from the browser's storage, checked the way the content schema checks `theme` (with its
 * defaults filled in, unknown keys left out), or `null` when the save would refuse it. The editor's bundle may
 * not load the schema itself (zod, `admin-imports.test.ts`), so this mirrors it; `editor-style.test.ts` holds
 * the two to the same verdicts.
 */
export function readStoredTheme(raw: unknown): Theme | null {
  if (!isRecord(raw)) return null;
  const tokens = readMap(raw.tokens, (name, value) => (TOKEN_NAME.test(name) ? readTokenPair(value) : null));
  if (tokens === null) return null;
  const fonts = readMap(raw.fonts, (_key, value) => readFont(value));
  const textStyles = readMap(raw.textStyles, (_key, value) => readTextStyle(value, tokens));
  const baseFontSize = raw.baseFontSize ?? null;
  const letterCase = readLetterCase(raw.letterCase);
  const reading = readReading(raw.reading);
  const shape = readShape(raw.shape);
  const motion = readMotion(raw.motion);
  const sections = readSections(raw.sections);
  if (fonts === null || textStyles === null || letterCase === null || reading === null || shape === null || motion === null || sections === null) return null;
  if (baseFontSize !== null && !(isFiniteNumber(baseFontSize) && baseFontSize > 0)) return null;
  const theme: Theme = { tokens, fonts, textStyles, baseFontSize };
  // Optional in the schema: a combination saved before the switch existed stays without the key.
  if (letterCase) theme.letterCase = letterCase;
  if (reading) theme.reading = reading;
  if (shape) theme.shape = shape;
  if (motion) theme.motion = motion;
  if (sections) theme.sections = sections;
  return theme;
}

/**
 * The style combinations stored in the browser (`text`, as `localStorage` holds it): each one whose name is
 * text and whose theme passes `readStoredTheme`. A combination saved by an older editor or edited by hand is
 * left out, never applied; unreadable storage gives none.
 */
export function readStoredKits(text: string | null): StyleKit[] {
  if (!text) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const kits: StyleKit[] = [];
  for (const entry of parsed) {
    if (!isRecord(entry) || typeof entry.name !== "string" || entry.name === "") continue;
    const theme = readStoredTheme(entry.theme);
    if (theme) kits.push({ name: entry.name, theme });
  }
  return kits;
}

/** The rows of «Κεφαλαία» in the Στυλ tab: each group of capital-letter text with its visible name. */
export const LETTER_CASE_ROWS: readonly { group: LetterCaseGroup; label: string }[] = [
  { group: "titles", label: "Τίτλοι" },
  { group: "menu", label: "Μενού" },
  { group: "buttons", label: "Κουμπιά" },
  { group: "labels", label: "Μικρές ετικέτες" },
];

/** The two choices of a «Κεφαλαία» row, in the order the list shows them. */
export const LETTER_CASE_CHOICES: readonly { value: LetterCaseValue; label: string }[] = [
  { value: "upper", label: "Κεφαλαία" },
  { value: "normal", label: "Πεζά" },
];

/** A group's letter case as the row shows it: capitals unless the theme says otherwise. */
export function letterCaseOf(theme: Theme, group: LetterCaseGroup): LetterCaseValue {
  return theme.letterCase?.[group] ?? "upper";
}

/**
 * The theme with `group` set to `value`. Capitals are the default, so choosing them removes the group's key, and
 * the last key removed removes `letterCase` itself: a site that uses capitals everywhere stores nothing.
 */
export function withLetterCase(theme: Theme, group: LetterCaseGroup, value: LetterCaseValue): Theme {
  const letterCase: LetterCase = { ...theme.letterCase };
  if (value === "upper") delete letterCase[group];
  else letterCase[group] = value;
  const next: Theme = { ...theme, letterCase };
  if (Object.keys(letterCase).length === 0) delete next.letterCase;
  return next;
}

/** The two choices of the «Ανάγνωση κειμένου» select, in the order it shows them. */
export const READING_CHOICES: readonly { value: ReadingStyle | "default"; label: string }[] = [
  { value: "default", label: "Όπως είναι" },
  { value: "comfortable", label: "Άνετη ανάγνωση" },
];

/** The «Ανάγνωση κειμένου» choice as the select shows it: today's sizes unless the theme says otherwise. */
export function readingOf(theme: Theme): ReadingStyle | "default" {
  return theme.reading ?? "default";
}

/** The theme with the reading choice set; `"default"` removes the key, so a site that keeps today's sizes stores nothing. */
export function withReading(theme: Theme, value: ReadingStyle | "default"): Theme {
  const next: Theme = { ...theme };
  if (value === "default") delete next.reading;
  else next.reading = value;
  return next;
}
