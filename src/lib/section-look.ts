/**
 * The look of a site's sections (RS-SITE-LOOK-01): `theme.sections`, as keyword lists, resolvers and one stylesheet.
 *
 * Two independent site-wide choices:
 * - `background` — a band behind each content section so the page reads in separate parts: `pattern` `alternate` (the
 *   sections cycle through `colors`; `edge` `hard` is a solid band, `soft` blends across every boundary, see below) or `flow`
 *   (each section is a gradient from its colour to the next one's, so the page is one long gentle gradient). `colors` are 1 to
 *   3 names of the theme's own colour variables (`SECTION_BAND_COLORS`), so the dark theme follows the tokens. `tint` is the
 *   one computed colour: `TINT_PERCENTS[strength]`% (`background.tint`: soft 8, medium 18, strong 30; unset = soft) of the site's
 *   brand colour (`--gold`, the colour of its headings, links and buttons) mixed into `--background`, defined once as
 *   `--section-tint`; a browser without `color-mix` gets `--surface`. Where the brand colour would be under 4.5:1 on that tint
 *   (medium or strong; soft and unset change nothing), the small texts in a tint band, and in the band that ends in the full tint,
 *   take a slightly darker brand colour (`TintTextColors`, from `tintTextColors` in contrast.ts); the buttons and every other
 *   band are untouched.
 *   «Blend across edge» (`soft`): the boundary of two bands is one smoothstep from the upper colour to the lower one, spread over
 *   the last `BLEND_REACH` of the upper band and the first `BLEND_REACH` of the lower (nine colour stops mixed in oklab for each
 *   half; the halves meet at the 50/50 mix with the same slope), so the boundary has no line and neither end of the blend has a
 *   corner. `BLEND_REACH` is `min(BLEND_HEIGHT, 45%, 24svh)`: on a short section the fade never takes more than 45% of it, nor more
 *   than 24% of the window's height (a phone held sideways), at each end. The page's first band has no top fade; the last band's
 *   bottom blends into the footer's colour (`FOOTER_COLOR`). A section that paints a background of its own over the band (a photo,
 *   a tone) fades that background's top and bottom edges with the same reach (a mask on the background layer only, never on
 *   text or images); at its bottom it fades along the same curve straight into the NEXT band's colour (no lighter plateau of its
 *   own band's colour in between), and the next band then starts flat.
 * - `focus` — `fade` (or the stored `fadeBlur`, which draws exactly like `fade`; the blur was dropped): a soft spotlight graded
 *   by position. It fades the CONTENT of the sections only (texts, images, cards, buttons), never a background: the band's colour, the
 *   blend layers and the sections' own backgrounds stay at full strength, so no band boundary shows a step, and neither does the footer
 *   (`focusBlocks`). Every BLOCK fades by its own place, not the section as a whole: each heading, paragraph, image, button row,
 *   card or list item, carousel, map and form of a section (`FOCUS_BLOCK_SELECTOR`; a grid's or a list's items one by one, a card
 *   with everything in it). The visible area is the window below the header (`--site-header-height`: the fixed menu, the
 *   floating pill with its gap, the announcement bar); the block covering its middle is at full strength and the others fade
 *   smoothly toward `FOCUS_MIN_OPACITY` the further their visible part is from the middle (the area's top edge, under the menu, or its
 *   bottom edge = the minimum, so the top fades as the bottom does). A tall block crossing the middle is 1. The distance scales with
 *   the area's height. Where the browser has scroll-driven animations (`animation-timeline: view()`) the stylesheet alone does it (each
 *   block runs two animations of `--focus-in` / `--focus-out` over its own view range, the scrollport inset by the header); elsewhere
 *   (iOS Safari before 26) a small script sets the opacity per block (`section-focus.tsx`, the pure maths in `section-focus.ts`).
 *   Never under reduced motion, never in print. The first band is sharp at the top of the page and fades like the rest once the
 *   visitor scrolls (`FOCUS_LOAD_GUARD_SHARE`).
 *   `focusStrength` (`soft`, the default, or `strong`): the strong focus fades the content to `FOCUS_STRONG_MIN_OPACITY`
 *   (0.2) and reaches it a third of the visible area from the middle (`FOCUS_STRONG_REACH_SHARE`), flat beyond; the same rules with other
 *   keyframes and ranges. A band of a strong focus carries `data-focus-section="strong"` (the script reads it).
 *
 * Four optional numbers refine the presets, one value for every screen size (integers in the ranges of `*_RANGE`; absent = exactly the
 * preset, byte for byte; a stored value out of range or of another type is ignored like an unknown keyword):
 * - `focusFloor` (0-90, percent): the lowest visibility of a faded block; the preset's is 40 (strong 20).
 * - `focusReach` (10-50, percent of the visible area's height from its middle): where that lowest visibility is reached, flat beyond;
 *   the preset's is 50 (the edge; strong 33.333). Both are baked into the stylesheet (keyframes, animation ranges); a band also
 *   carries them as `data-focus-floor` / `data-focus-reach`, only when the site stores them, for the fallback script.
 * - `background.tintPercent` (0-40): how much brand colour the `tint` holds, instead of the keyword's `TINT_PERCENTS`; the text
 *   contrast adjustment (`tintTextColors`) follows it.
 * - `background.blendLength` (20-300, px): replaces `BLEND_HEIGHT` (180 px) in the reach of every soft blend, the masks of the
 *   sections' own backgrounds, the hero backdrop's foot and the booking band's extra space; the 45% and 24svh caps stay.
 *
 * The band is a `<div class="section-band">` the page's renderer puts around a section's own markup (`SectionRenderer`,
 * and the editor's preview): the header and the footer are never inside one. The wrapper carries
 * `data-band="<slot>"` (the colour's place in `colors`), `data-band-first` on the page's first drawn section (nothing to fade
 * from), `data-band-under-header` on it when it is the doctor hero opening the page, `data-band-last` on its last (the footer
 * follows) and, for the focus, `data-focus-section`. A missing `sections`,
 * `background` or `focus` writes no wrapper, no attribute and no
 * CSS: `sectionLookStyleSheet` returns `""` and `sectionLookAttributes` returns `null`, so a site that sets nothing is byte for byte what it was.
 *
 * It holds no Greek text (the editor's words are in `src/app/admin/section-look-editor.tsx`) and imports only the entrance's
 * animation strings (`animation/css-enter.ts`) and the engine's shared selector strings (`animation/css-selectors.ts`), which
 * import nothing, because `schema.ts` imports its keyword lists.
 */
import { SITE_HEADER_HEIGHT_VARIABLE } from "@/lib/site-header-height";
import { ENTER_IN, ENTER_LOAD, ENTER_OUT, FOLLOW_ITEM, FOLLOW_RANGE, FOLLOW_TIMELINE, LOAD_TARGETS, state } from "@/lib/animation/css-enter";
import { DEVICE_QUERIES, FOCUS_JOIN_NAMES, stillTargets, type Device } from "@/lib/animation/css-selectors";

export const SECTION_BAND_PATTERNS = ["alternate", "flow"] as const;
export const SECTION_BAND_EDGES = ["soft", "hard", "sheet"] as const;
export const TINT_STRENGTHS = ["soft", "medium", "strong"] as const;
/**
 * The theme colours a band may take: the page and the surfaces the site's text is designed to sit on. `section-look.test.ts`
 * holds foreground and muted-foreground to WCAG AA (4.5:1) on each of them in every look kit, light and dark.
 */
export const SECTION_BAND_COLORS = ["background", "surface", "secondary", "muted", "tint"] as const;
/** The computed band colour: a soft tint of the brand colour in the page's background (not a theme token of its own). */
export const TINT_COLOR = "tint";
/** The theme variable the tint takes from: the brand colour (`text-gold` headings, links, buttons; `--primary` holds the same value). */
export const TINT_BRAND_VARIABLE = "gold";
/** How much of the brand colour goes into the page's background, per strength (`theme.sections.background.tint`; unset = soft). */
export const TINT_PERCENTS = { soft: 8, medium: 18, strong: 30 } as const;
export const DEFAULT_TINT_STRENGTH: TintStrength = "soft";
/** The variable that holds the tint (`tintRules`), and what it is without `color-mix`. */
const TINT_VARIABLE = "section-tint";
const TINT_FALLBACK = "surface";
export const SECTION_BAND_MAX_COLORS = 3;
/** The attribute of the split hero's backdrop box (`hero-backdrop.ts` styles it, `parts/presets/doctor-hero.ts` writes it); a band holding one ends in the next band's full colour. */
export const HERO_BACKDROP_ATTRIBUTE = "data-hero-backdrop";
export const SECTION_FOCUS_MODES = ["fade", "fadeBlur"] as const;
export const FOCUS_STRENGTHS = ["soft", "strong"] as const;
const DEFAULT_FOCUS_STRENGTH: FocusStrength = "soft";

/** The ranges of the four optional numbers (`theme.sections`): whole numbers, both ends included. */
export interface NumberRange {
  min: number;
  max: number;
}
export const FOCUS_FLOOR_RANGE: Readonly<NumberRange> = { min: 0, max: 90 };
export const FOCUS_REACH_RANGE: Readonly<NumberRange> = { min: 10, max: 50 };
export const TINT_PERCENT_RANGE: Readonly<NumberRange> = { min: 0, max: 40 };
export const BLEND_LENGTH_RANGE: Readonly<NumberRange> = { min: 20, max: 300 };

export type SectionBandPattern = (typeof SECTION_BAND_PATTERNS)[number];
export type SectionBandEdge = (typeof SECTION_BAND_EDGES)[number];
export type SectionBandColor = (typeof SECTION_BAND_COLORS)[number];
export type SectionFocusMode = (typeof SECTION_FOCUS_MODES)[number];
export type FocusStrength = (typeof FOCUS_STRENGTHS)[number];
export type TintStrength = (typeof TINT_STRENGTHS)[number];
/** How much brand colour the tint holds: a keyword (`TINT_PERCENTS`) or a custom percent (`tintPercent`). */
export type TintAmount = TintStrength | number;

/**
 * `theme.sections.background` as the document stores it. `tint` is the strength of the `tint` colour; absent = soft. `tintPercent`
 * (0-40) replaces the keyword's percent, `blendLength` (20-300 px) the 180 px of a soft blend; absent = the preset.
 */
export interface SectionBackground {
  pattern: SectionBandPattern;
  colors: SectionBandColor[];
  edge: SectionBandEdge;
  tint?: TintStrength;
  tintPercent?: number;
  blendLength?: number;
}

/** `theme.sections` as the document stores it: every key optional, nothing stored for «none». */
export interface ThemeSections {
  background?: SectionBackground;
  focus?: SectionFocusMode;
  /** How hard the focus fades (`FOCUS_STRONG_*`); absent = soft, today's fade. Only read while `focus` is set. */
  focusStrength?: FocusStrength;
  /** The lowest visibility of a faded block, percent (`FOCUS_FLOOR_RANGE`); absent = the strength's (40, strong 20). Only read while `focus` is set. */
  focusFloor?: number;
  /** Where the lowest visibility is reached, percent of the visible area's height from its middle (`FOCUS_REACH_RANGE`); absent = the strength's (50, strong 33.333). Only read while `focus` is set. */
  focusReach?: number;
}

/** What a theme reads here; the whole `theme` fits. */
export interface SectionLookTheme {
  sections?: ThemeSections;
}

/** The class of the band's wrapper, and the attributes the stylesheet and the script select on. */
export const SECTION_BAND_CLASS = "section-band";
const BAND_SLOT_ATTRIBUTE = "data-band";
export const BAND_FIRST_ATTRIBUTE = "data-band-first";
export const BAND_LAST_ATTRIBUTE = "data-band-last";
/** The first band of a page that opens with the doctor hero under the fixed header: nothing above its background to fade from. */
const BAND_UNDER_HEADER_ATTRIBUTE = "data-band-under-header";
export const FOCUS_SECTION_ATTRIBUTE = "data-focus-section";
/** The band's custom fade numbers for the fallback script, written only when the site stores them (`focusFloor`, `focusReach`; whole percents). */
export const FOCUS_FLOOR_ATTRIBUTE = "data-focus-floor";
export const FOCUS_REACH_ATTRIBUTE = "data-focus-reach";
/** The frame a route puts inside each band (`withSectionBand`'s `frameClass`): the focus looks through it for the section's content. */
export const BAND_FRAME_ATTRIBUTE = "data-band-frame";

/**
 * How far a soft blend reaches into each band at a boundary (180 px: long enough that the ends of the gradient, where the eye
 * sees a band, are spread too thin to notice), the most of a band's own height it may take at either end (two ends leave a tenth
 * of a short band untouched), the most of the window's height (a phone held sideways, 375 px tall, does not blend over a quarter
 * of what it shows at each end), and so the reach itself.
 */
export const DEFAULT_BLEND_LENGTH = 180;
export const BLEND_HEIGHT = `${DEFAULT_BLEND_LENGTH}px`;
const BLEND_MAX_SHARE = "45%";
/** The «sheet» edge (RS-UI-V06): how far a band lies over the one above it, and how round its top corners are. */
export const SHEET_OVERLAP = "2rem";
export const SHEET_RADIUS = "clamp(1.5rem,4vw,3rem)";
const BLEND_MAX_WINDOW_SHARE = "24svh";
export const BLEND_REACH = `min(${BLEND_HEIGHT},${BLEND_MAX_SHARE},${BLEND_MAX_WINDOW_SHARE})`;
/** The reach for a site's own `blendLength` (px) in place of `BLEND_HEIGHT`, the caps kept; `undefined` = `BLEND_REACH`, byte for byte. */
export function blendReach(blendLength?: number): string {
  return blendLength === undefined ? BLEND_REACH : `min(${blendLength}px,${BLEND_MAX_SHARE},${BLEND_MAX_WINDOW_SHARE})`;
}
/**
 * The booking card's own band on a service page (`BOOK_BAND_CLASS`, on the column inside the band): a short band would be nearly
 * all blend, so its padding top and bottom grows by the most a blend can reach (`BLEND_BOOK_SPACE`: with this space the 45% share
 * never binds, so the reach drawn is exactly this), and both blends end in that space, the card on solid band colour.
 * Written, and the class set (`bookBandClass`), only for `alternate` + `soft` with two or more colours.
 */
export const BOOK_BAND_CLASS = "book-band-space";
export const BLEND_BOOK_SPACE = `min(${BLEND_HEIGHT},${BLEND_MAX_WINDOW_SHARE})`;
/** The column's normal bottom padding (`pb-10`, `md:pb-14` of service-detail.tsx) that stays under the extra space. */
const BOOK_BAND_GAPS = { base: "2.5rem", medium: "3.5rem" };
const MEDIUM_SCREEN = "(min-width:48rem)";

/** The class of the booking card's column on a service page, or `""` where the band draws no blend there (hard edge, flow, one colour, no look). */
export function bookBandClass(theme: SectionLookTheme): string {
  const background = resolveSectionBackground(theme);
  return background && background.pattern === "alternate" && background.edge === "soft" && background.colors.length > 1 ? BOOK_BAND_CLASS : "";
}

function bookBandRules(blendLength?: number): string {
  const space = blendLength === undefined ? BLEND_BOOK_SPACE : `min(${blendLength}px,${BLEND_MAX_WINDOW_SHARE})`;
  const rule = (gap: string) => `${BAND} .${BOOK_BAND_CLASS}{padding-top:${space};padding-bottom:calc(${space} + ${gap})}`;
  return `${rule(BOOK_BAND_GAPS.base)}@media ${MEDIUM_SCREEN}{${rule(BOOK_BAND_GAPS.medium)}}`;
}

/** The theme colour the footer paints (`FOOTER_CLASS`, `bg-surface`): the last band blends into it. */
export const FOOTER_COLOR = "surface";
/** The focus effect's own values: the opacity farthest from the middle, and the script's per-section smoothing. */
export const FOCUS_MIN_OPACITY = 0.4;
export const FOCUS_TRANSITION_MS = 250;
/**
 * The strong focus (`focusStrength: "strong"`): the content fades to `FOCUS_STRONG_MIN_OPACITY` and gets there already at
 * `FOCUS_STRONG_REACH_SHARE` of the window's height from the middle (a third; the soft focus needs half a window, the edge).
 */
export const FOCUS_STRONG_MIN_OPACITY = 0.2;
export const FOCUS_STRONG_REACH_SHARE = 1 / 3;
/** The value of `data-focus-section` on a band of a strong focus (the soft one keeps the empty value). */
export const FOCUS_STRONG_ATTRIBUTE_VALUE = "strong";
/** The presets' own floor and reach as percents (the defaults the editor's sliders show; `focusFloor` / `focusReach` replace them). */
export const FOCUS_SOFT_FLOOR_PERCENT = FOCUS_MIN_OPACITY * 100;
export const FOCUS_STRONG_FLOOR_PERCENT = FOCUS_STRONG_MIN_OPACITY * 100;
const FOCUS_SOFT_REACH_PERCENT = 50;
const FOCUS_STRONG_REACH_PERCENT = FOCUS_STRONG_REACH_SHARE * 100;

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (list as readonly string[]).includes(value);
}

/** `value` when it is a whole number inside `range`, else `undefined` (a stored number that skipped validation is as good as none). */
export function wholeNumberInRange(value: unknown, range: Readonly<NumberRange>): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= range.min && value <= range.max ? value : undefined;
}

/** `value` forced to a whole number inside `range` (what the editor stores when a slider moves or a number is typed). */
export function clampToRange(value: number, range: Readonly<NumberRange>): number {
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

/** The band a theme names, or `null` when it names none or a value that is not valid (a document that skipped validation). */
export function resolveSectionBackground(theme: SectionLookTheme): SectionBackground | null {
  const background: unknown = theme.sections?.background;
  if (typeof background !== "object" || background === null) return null;
  const { pattern, colors, edge, tint, tintPercent, blendLength } = background as Record<string, unknown>;
  if (!isOneOf(SECTION_BAND_PATTERNS, pattern) || !isOneOf(SECTION_BAND_EDGES, edge)) return null;
  if (!Array.isArray(colors) || colors.length < 1 || colors.length > SECTION_BAND_MAX_COLORS) return null;
  if (!colors.every((color) => isOneOf(SECTION_BAND_COLORS, color))) return null;
  const resolved: SectionBackground = { pattern, colors: [...(colors as SectionBandColor[])], edge };
  // A strength that is not valid is as good as none (soft), like any other stored value that skipped validation.
  if (isOneOf(TINT_STRENGTHS, tint)) resolved.tint = tint;
  const customPercent = wholeNumberInRange(tintPercent, TINT_PERCENT_RANGE);
  if (customPercent !== undefined) resolved.tintPercent = customPercent;
  const customLength = wholeNumberInRange(blendLength, BLEND_LENGTH_RANGE);
  if (customLength !== undefined) resolved.blendLength = customLength;
  return resolved;
}

/** The strength of a band's tint colour: what it stores, else soft. */
export function resolveTintStrength(background: Pick<SectionBackground, "tint"> | null | undefined): TintStrength {
  return background?.tint ?? DEFAULT_TINT_STRENGTH;
}

/** How much brand colour a band's tint holds: its own `tintPercent` when it stores one, else the keyword (`resolveTintStrength`). */
export function resolveTintAmount(background: Pick<SectionBackground, "tint" | "tintPercent"> | null | undefined): TintAmount {
  return background?.tintPercent ?? resolveTintStrength(background);
}

/** A tint amount as its percent of the brand colour. */
export function tintAmountPercent(amount: TintAmount): number {
  return typeof amount === "number" ? amount : TINT_PERCENTS[amount];
}

/** The blend length (px) a theme stores for its soft alternate bands, or `undefined` (the default 180 px; also where no soft blend is drawn). */
export function resolveBlendLength(theme: SectionLookTheme): number | undefined {
  const background = resolveSectionBackground(theme);
  return background && background.pattern === "alternate" && background.edge === "soft" ? background.blendLength : undefined;
}

/** The focus mode a theme names, or `null`. */
export function resolveSectionFocus(theme: SectionLookTheme): SectionFocusMode | null {
  const focus: unknown = theme.sections?.focus;
  return isOneOf(SECTION_FOCUS_MODES, focus) ? focus : null;
}

/** The focus strength a theme names: `strong` only when it says so, else `soft`. */
export function resolveFocusStrength(theme: SectionLookTheme): FocusStrength {
  const strength: unknown = theme.sections?.focusStrength;
  return isOneOf(FOCUS_STRENGTHS, strength) ? strength : DEFAULT_FOCUS_STRENGTH;
}

/** The custom floor (percent) a theme stores, or `undefined`: the strength's own applies. */
export function resolveFocusFloor(theme: SectionLookTheme): number | undefined {
  return wholeNumberInRange(theme.sections?.focusFloor, FOCUS_FLOOR_RANGE);
}

/** The custom reach (percent of the visible area's height) a theme stores, or `undefined`: the strength's own applies. */
export function resolveFocusReach(theme: SectionLookTheme): number | undefined {
  return wholeNumberInRange(theme.sections?.focusReach, FOCUS_REACH_RANGE);
}

/** The floor in force, percent: the stored one, else the strength's (what an editor slider shows). */
export function effectiveFocusFloor(theme: SectionLookTheme): number {
  return resolveFocusFloor(theme) ?? (resolveFocusStrength(theme) === "strong" ? FOCUS_STRONG_FLOOR_PERCENT : FOCUS_SOFT_FLOOR_PERCENT);
}

/** The reach in force, percent of the visible area's height from its middle: the stored one, else the strength's. */
export function effectiveFocusReach(theme: SectionLookTheme): number {
  return resolveFocusReach(theme) ?? (resolveFocusStrength(theme) === "strong" ? FOCUS_STRONG_REACH_PERCENT : FOCUS_SOFT_REACH_PERCENT);
}

/** Whether a theme sets a band or a focus: the pages with a layout of their own (a service's page, the blog's list) band their blocks only then. */
export function hasSectionLook(theme: SectionLookTheme): boolean {
  return resolveSectionBackground(theme) !== null || resolveSectionFocus(theme) !== null;
}

/** The attributes of one section's wrapper. */
interface SectionLookAttributes {
  [BAND_SLOT_ATTRIBUTE]?: string;
  [BAND_FIRST_ATTRIBUTE]?: "";
  [BAND_LAST_ATTRIBUTE]?: "";
  [BAND_UNDER_HEADER_ATTRIBUTE]?: "";
  /** Empty for the soft focus (what it always was); `strong` for the strong one, which the fallback script reads. */
  [FOCUS_SECTION_ATTRIBUTE]?: "" | typeof FOCUS_STRONG_ATTRIBUTE_VALUE;
  /** The custom fade numbers (whole percents), present only when the site stores them. */
  [FOCUS_FLOOR_ATTRIBUTE]?: string;
  [FOCUS_REACH_ATTRIBUTE]?: string;
}

/**
 * What the wrapper of one section carries, or `null` (no wrapper at all). `withFocus` is false in the editor's preview, where
 * the sections are being edited and none is ever dimmed. `last` marks the page's last band (the footer follows it).
 */
export function sectionLookAttributes(theme: SectionLookTheme, position: number, withFocus = true, last = false, underHeader = false): SectionLookAttributes | null {
  const background = resolveSectionBackground(theme);
  const focus = withFocus && resolveSectionFocus(theme) !== null;
  if (!background && !focus) return null;
  const attributes: SectionLookAttributes = {};
  if (background) attributes[BAND_SLOT_ATTRIBUTE] = String(position % background.colors.length);
  // The page's first section: nothing above it to fade from, and in focus at load (the focus reads it too).
  if (position === 0) attributes[BAND_FIRST_ATTRIBUTE] = "";
  if (background) {
    if (last) attributes[BAND_LAST_ATTRIBUTE] = "";
    if (underHeader) attributes[BAND_UNDER_HEADER_ATTRIBUTE] = "";
  }
  if (focus) {
    attributes[FOCUS_SECTION_ATTRIBUTE] = resolveFocusStrength(theme) === "strong" ? FOCUS_STRONG_ATTRIBUTE_VALUE : "";
    // Only a site that stores them: the script has the presets built in, so every other band is written exactly as it always was.
    const floor = resolveFocusFloor(theme);
    const reach = resolveFocusReach(theme);
    if (floor !== undefined) attributes[FOCUS_FLOOR_ATTRIBUTE] = String(floor);
    if (reach !== undefined) attributes[FOCUS_REACH_ATTRIBUTE] = String(reach);
  }
  return attributes;
}

const BAND = `:root:root .${SECTION_BAND_CLASS}`;

/* ---- eased blends ---- */

/** Where along a blend (0 = its outer end, 1 = its inner end) the colour stops sit: eight equal steps (nine colour stops), so no gradient starts or ends with a visible corner. */
export const BLEND_FRACTIONS: readonly number[] = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];

/** Smoothstep: 0 to 1 with no slope at either end, so a gradient built on it starts and ends without a corner. */
export function smoothstep(position: number): number {
  return position * position * (3 - 2 * position);
}

/** A number as short CSS text: at most `digits` decimals, no trailing zeros. */
export function shortNumber(value: number, digits: number): string {
  const scale = 10 ** digits;
  return String(Math.round(value * scale) / scale);
}

/** `base` mixed `share` (0 to 1) of the way toward `toward`, in oklab (the colour of one stop of an eased blend). */
function easedColor(base: string, toward: string, share: number): string {
  const percent = Math.round(share * 1000) / 10;
  if (percent <= 0) return base;
  if (percent >= 100) return toward;
  return `color-mix(in oklab,${toward} ${percent}%,${base})`;
}

/** One top-to-bottom gradient with a stop at every `BLEND_FRACTIONS`: the colour and the position come from the fraction. */
function easedGradient(colorAt: (fraction: number) => string, positionAt: (fraction: number) => string): string {
  const stops = BLEND_FRACTIONS.map((fraction) => `${colorAt(fraction)} ${positionAt(fraction)}`);
  return `linear-gradient(to bottom,${stops.join(",")})`;
}

/** A length that is `fraction` of the reach. */
function reachLength(fraction: number, reach = BLEND_REACH): string {
  if (fraction === 0) return "0";
  if (fraction === 1) return reach;
  return `calc(${reach}*${shortNumber(fraction, 3)})`;
}

/** A position inside a gradient layer that is exactly one reach tall. */
function layerPercent(fraction: number): string {
  return `${shortNumber(fraction * 100, 2)}%`;
}

/** The variables a band's blend reads (set per band by `bandRule`): its own colour, the colour above it and the colour below it. */
const BLEND_OWN = "var(--blend-own)";
const BLEND_ABOVE = "var(--blend-top)";
const BLEND_BELOW = "var(--blend-bottom)";
/** The colour the last band's footer starts from (set on `body` for the band that ends the page). */
const BLEND_LAST = "var(--blend-last)";

/*
 * One boundary between two bands is ONE smoothstep over both reaches, centred on the boundary: from the upper band's colour to the
 * lower band's. The upper band draws its half (the first half of the curve, shares 0 to 0.5: slope zero at the start, steepest at
 * the boundary) and the lower band the second half (0.5 to 1), so the colour and the slope are continuous across the boundary and
 * neither end of the blend has a corner. Each half is drawn as nine colour stops mixed in oklab.
 */
const TOP_LAYER = /*#__PURE__*/ easedGradient((fraction) => easedColor(BLEND_ABOVE, BLEND_OWN, smoothstep(0.5 + fraction / 2)), layerPercent);
const BOTTOM_LAYER = /*#__PURE__*/ easedGradient((fraction) => easedColor(BLEND_OWN, BLEND_BELOW, smoothstep(fraction / 2)), layerPercent);
/**
 * The bottom layer drawn over the WHOLE curve (own colour into the colour below, nothing left for the band below to add): what a
 * band whose own background ends before the text puts in `--blend-bottom-layer` (`hero-backdrop.ts`).
 */
export const BLEND_BOTTOM_WHOLE_LAYER = /*#__PURE__*/ easedGradient((fraction) => easedColor(BLEND_OWN, BLEND_BELOW, smoothstep(fraction)), layerPercent);
function blendLayers(reach: string): string {
  return (
    `--blend-bottom-layer:${BOTTOM_LAYER};background-image:${TOP_LAYER},var(--blend-bottom-layer);` +
    `background-size:100% ${reach},100% ${reach};background-position:top,bottom;background-repeat:no-repeat`
  );
}

/** The footer's top: the second half of the same curve, from the last band's colour (`--blend-last`) into the footer's own. */
function footerGradient(reach: string): string {
  return easedGradient((fraction) => easedColor(BLEND_LAST, `var(--${FOOTER_COLOR})`, smoothstep(0.5 + fraction / 2)), (fraction) => reachLength(fraction, reach));
}

/** The veil opacity the photo's mask is balanced for (see `blendMask`). */
export const HERO_VEIL_ASSUMED = 0.62;

/**
 * The mask of a section's own background (its photo, veil or colour layer): the layer is opaque between the two reaches and eases
 * out at both ends, along the same curve as the blend under it. At the top it rises from `--blend-top-alpha` (0, or 1 for the hero
 * opening the page under the header) over the second half of the curve, so it meets the boundary's colour; at the bottom it fades
 * along the whole curve straight into the colour of the next band (`ownBackgroundRules` makes that colour what shows through).
 */
export function blendMask(bottomAlpha: ((fraction: number) => number) | null = (fraction) => 1 - smoothstep(fraction), forPhoto = false, reach = BLEND_REACH): string {
  // A photo under a veil, each faded by its own mask, is not one fade: the veil's white fades as the photo does and the pixel dips
  // (veil 55%, photo and next band's colour as in a typical page: a dip of about half the whole step). With the veil masked by `t`
  // the photo is masked by t(1-v)/(1-vt), which makes the pair fade exactly as one layer would (the veiled photo into the colour
  // below); `HERO_VEIL_ASSUMED` is the veil's opacity the balance is made for (the default 70%, a typical 55%: close enough for either).
  const balanced = (alpha: number) => (alpha * (1 - HERO_VEIL_ASSUMED)) / (1 - HERO_VEIL_ASSUMED * alpha);
  const top = BLEND_FRACTIONS.map((fraction) => {
    const rise = 2 * smoothstep(0.5 + fraction / 2) - 1;
    if (rise >= 1) return `rgba(0,0,0,1) ${reachLength(fraction, reach)}`;
    const veilAlpha = rise <= 0 ? "var(--blend-top-alpha)" : `(var(--blend-top-alpha) + (1 - var(--blend-top-alpha)) * ${shortNumber(rise, 3)})`;
    const own = rise <= 0 ? veilAlpha : `calc${veilAlpha}`;
    const alpha = forPhoto ? `calc(${veilAlpha} * ${shortNumber(1 - HERO_VEIL_ASSUMED, 3)} / (1 - ${HERO_VEIL_ASSUMED} * ${veilAlpha}))` : own;
    return `rgba(0,0,0,${alpha}) ${reachLength(fraction, reach)}`;
  });
  const bottom = bottomAlpha
    ? BLEND_FRACTIONS.map((fraction) => {
        const position = fraction === 1 ? "100%" : `calc(100% - ${reach}${fraction === 0 ? "" : `*${shortNumber(1 - fraction, 3)}`})`;
        const alpha = bottomAlpha(fraction);
        return `rgba(0,0,0,${shortNumber(forPhoto ? balanced(alpha) : alpha, 3)}) ${position}`;
      })
    : [];
  return `linear-gradient(to bottom,${[...top, ...bottom].join(",")})`;
}
function maskDeclarations(mask: string): string {
  return `-webkit-mask-image:${mask};mask-image:${mask}`;
}
const MASK_DECLARATIONS = "-webkit-mask-image:var(--blend-mask);mask-image:var(--blend-mask)";

/** A band colour as CSS: a theme variable, or the computed tint's own variable. */
function colorRef(name: string): string {
  return name === TINT_COLOR ? `var(--${TINT_VARIABLE})` : `var(--${name})`;
}

/**
 * The tint, defined once on the root: the surface where `color-mix` is missing (so a band is never transparent), the brand colour
 * mixed into the page's background (in oklab, like the blends) where it is there. Both read the theme's variables, so the dark
 * theme mixes against the dark background. `amount` is how much of the brand colour (a keyword of `TINT_PERCENTS`, or a custom percent).
 */
function tintRules(amount: TintAmount): string {
  const mix = `color-mix(in oklab,var(--${TINT_BRAND_VARIABLE}) ${tintAmountPercent(amount)}%,var(--background))`;
  return `:root:root{--${TINT_VARIABLE}:var(--${TINT_FALLBACK})}@supports (color:color-mix(in oklab,red,red)){:root:root{--${TINT_VARIABLE}:${mix}}}`;
}

/**
 * The text colours that change inside a tint band, per mode (variable name without `--` to colour): the brand colour (with its hover
 * shade) and the secondary text a little darker, toward the body text, where the tint would leave them under 4.5:1
 * (`tintTextColors`, contrast.ts, computes them from the palette). Only text reads them: the buttons are `--primary`, the tint
 * itself is defined on the root and keeps its own value.
 */
export interface TintTextColors {
  light: Record<string, string>;
  dark: Record<string, string>;
}

/** The brand colour as the page has it (set on the root, so it is never a band's darker shade): what a `bg-gold` accent keeps inside a band that darkens `--gold`. */
const BRAND_PLAIN_VARIABLE = "tint-brand-plain";

function textDeclarations(values: Record<string, string>): string {
  return Object.entries(values).map(([name, value]) => `--${name}:${value}`).join(";");
}

/**
 * The rules that put `tintText` where text sits on the full tint colour: every tint band, and the band before a tint band, whose
 * end is the pure tint (flow: always; alternate with a soft edge: only where the band holds a background of its own, which eases the
 * whole way into the next band's colour, `ownBackgroundRules`; a plain soft band only reaches the half-way mix). `""` when no band
 * shows the tint or no colour changes. A `bg-gold` accent in those bands keeps the page's brand colour (`BRAND_PLAIN_VARIABLE`).
 */
function tintTextRules(background: SectionBackground, tintText: TintTextColors | undefined): string {
  if (!tintText) return "";
  const { colors, pattern, edge } = background;
  const light = textDeclarations(tintText.light);
  const dark = textDeclarations(tintText.dark);
  const tintSlots = colors.flatMap((color, slot) => (color === TINT_COLOR ? [slot] : []));
  if (tintSlots.length === 0 || (light === "" && dark === "")) return "";
  const slotSelector = (slot: number) => `${BAND}[${BAND_SLOT_ATTRIBUTE}="${slot}"]`;
  const before = [...new Set(tintSlots.map((slot) => (slot + colors.length - 1) % colors.length))].filter((slot) => colors[slot] !== TINT_COLOR);
  const groups = [tintSlots.map(slotSelector)];
  if (pattern === "flow") groups[0].push(...before.map(slotSelector));
  else if (edge === "soft") groups.push(before.map((slot) => `${slotSelector(slot)}:has(${[...ownBackgroundSelectors(true), `[${HERO_BACKDROP_ATTRIBUTE}]`].join(",")})`));
  const keepsBrandAccent = "gold" in tintText.light || "gold" in tintText.dark;
  let css = keepsBrandAccent ? `:root:root{--${BRAND_PLAIN_VARIABLE}:var(--${TINT_BRAND_VARIABLE})}` : "";
  for (const selectors of groups.filter((group) => group.length > 0)) {
    const list = selectors.join(",");
    if (light !== "") css += `${list}{${light}}`;
    if (dark !== "" && dark !== light) css += `@media (prefers-color-scheme: dark){${list}{${dark}}}`;
    // Soft alternate: a section's own accent root has moved its colour to the masked `::before` (`ownBackgroundRules`), so only
    // that layer and the accents inside take the brand colour; a solid colour on the root would hide its eased edges.
    const softOwn = pattern === "alternate" && edge === "soft";
    const accents = (selector: string) => (softOwn ? [`${selector} :not(section).bg-gold`, `${selector} section.bg-gold::before`] : [`${selector} .bg-gold`]);
    if (keepsBrandAccent) css += `${selectors.flatMap(accents).join(",")}{background-color:var(--${BRAND_PLAIN_VARIABLE})}`;
  }
  return css;
}

/**
 * The CSS rule(s) of the band at `slot`: a solid colour, a gradient to the next colour (flow), or (soft) a solid colour whose
 * ends ease into the neighbours' (`BLEND_LAYERS`, written once by `sectionLookStyleSheet`). The band only says what the layers
 * read: its own colour, the colour above it and the colour below it, so the first band (nothing above: its own colour) and the
 * last (the footer's colour below) only change a variable.
 */
export function bandRule(slot: number, background: SectionBackground): string {
  const { colors, pattern, edge } = background;
  const count = colors.length;
  const own = colorRef(colors[slot]);
  const next = colorRef(colors[(slot + 1) % count]);
  const select = `${BAND}[${BAND_SLOT_ATTRIBUTE}="${slot}"]`;
  if (pattern === "flow") return `${select}{background-color:${own};background-image:linear-gradient(to bottom,${own},${next})}`;
  const solid = `${select}{background-color:${own}}`;
  // A hard edge and the sheet meet in a solid colour: only the soft edge blends.
  if (edge !== "soft") return solid;
  const footer = `var(--${FOOTER_COLOR})`;
  const last = `${select}[${BAND_LAST_ATTRIBUTE}]`;
  // One colour: every boundary is between equal colours, so the band is solid; only the last band's bottom still blends into the footer.
  if (count === 1) return `${solid}${last}{--blend-own:${own};--blend-top:${own};--blend-bottom:${footer}}`;
  const above = colorRef(colors[(slot + count - 1) % count]);
  return (
    `${select}{background-color:${own};--blend-own:${own};--blend-top:${above};--blend-bottom:${next}}` +
    `${select}[${BAND_FIRST_ATTRIBUTE}]{--blend-top:${own}}` +
    `${last}{--blend-bottom:${footer}}`
  );
}

/**
 * The backgrounds a section paints of its own over its band: the sections' tone (`tone.ts`: `bg-surface` and the three presets) and
 * the doctor hero's (its own colour, its photo, its veil and its gradient). A tone's or the hero's colour moves from the section to
 * a `::before` layer behind the content, which carries the mask; the hero's photo and veil layers carry it themselves. Text,
 * images and every other child are never masked. Each entry: where the colour is, and what it paints; `inset` marks the roots a
 * custom section may draw inside its own margins (a card, not a band's full width), which keep the eased layers under them.
 */
const OWN_BACKGROUNDS: ReadonlyArray<{ selector: string; paint: string; inset?: boolean }> = [
  // The «surface» tone writes exactly `class="bg-surface"` (`tone.ts`) and spans the band; a custom root with the same colour
  // always carries more classes (`text-foreground`, its spacing), so the exact class tells the two apart.
  { selector: 'section[class="bg-surface"]', paint: "background-color:var(--surface)" },
  { selector: "section.bg-surface", paint: "background-color:var(--surface)", inset: true },
  // A custom section's root background («Φόντο»: page, subtle, accent; `BACKGROUND`, parts/style-classes.ts).
  { selector: "section.bg-background", paint: "background-color:var(--background)", inset: true },
  { selector: "section.bg-muted", paint: "background-color:var(--muted)", inset: true },
  { selector: "section.bg-gold", paint: "background-color:var(--gold)", inset: true },
  { selector: 'section[class*="--tone-tint"]', paint: "background-color:var(--tone-tint,var(--surface))" },
  { selector: 'section[class*="--tone-fade"]', paint: "background-image:linear-gradient(to bottom,var(--background),var(--tone-fade,var(--surface)))" },
  { selector: 'section[class*="--tone-glow"]', paint: "background-image:linear-gradient(to bottom right,var(--background),var(--tone-glow,var(--surface)))" },
  { selector: 'section[data-hero-layout="centered"]', paint: "background-color:var(--background)" },
  { selector: 'section[data-hero-layout="full-bleed"]', paint: "background-color:var(--color-neutral-900)" },
];
/**
 * The hero's absolutely placed photo and its full-size veil or gradient layers: direct children of the hero, masked as they are.
 * The photo is found by `absolute` alone: the server writes `position:absolute`, React in the browser `position: absolute;`.
 */
const HERO_PHOTO_LAYERS = ['section>picture>img[style*="absolute"]', 'section>img[style*="absolute"]'];
const HERO_OVERLAY_LAYERS = ['section>div[aria-hidden="true"][class*="inset-0"]'];
const HERO_LAYERS = [...HERO_PHOTO_LAYERS, ...HERO_OVERLAY_LAYERS];
/** Every selector that marks a section painting a background of its own, as written inside a band; `fullWidthOnly` leaves out the inset roots (`OWN_BACKGROUNDS`). */
function ownBackgroundSelectors(fullWidthOnly = false): string[] {
  return [...OWN_BACKGROUNDS.filter(({ inset }) => !(fullWidthOnly && inset)).map(({ selector }) => selector), ...HERO_LAYERS];
}

/** `within` followed by each own-background selector: the arguments of a `:has()` that asks whether a section with a background of its own is inside (`:has()` cannot nest, so the prefix is spelt out). */
function inside(within: string): string {
  return ownBackgroundSelectors().map((selector) => `${within} ${selector}`).join(",");
}

/**
 * The soft edge's fade of the backgrounds sections paint themselves, and of the footer, in the same reach. Only for `alternate` + `soft`.
 * A band with a background of its own (the hero's photo) fades that background straight into the colour of the NEXT band over the
 * whole curve: what shows through the faded layer is that colour, flat (not the band's own colour first, which would be a lighter
 * plateau between the photo and the next band), and the next band starts flat in its own colour. At the top the background rises
 * out of the mix of the colour above and its own band colour, the colour the boundary has on the band above's side.
 */
function ownBackgroundRules(background: SectionBackground, layerScope: string): string {
  // A background of its own fades in at its top too, from the band's colour, unless the page opens with the hero under the header.
  const reach = blendReach(background.blendLength);
  let css = `${BAND}{--blend-top-alpha:0;--blend-mask:${blendMask(undefined, false, reach)};--blend-mask-photo:${blendMask(undefined, true, reach)}}${BAND}[${BAND_UNDER_HEADER_ATTRIBUTE}]{--blend-top-alpha:1}`;
  // The photo takes the mask balanced against its veil (`blendMask`), the veil and the other layers the plain one.
  css += `${HERO_PHOTO_LAYERS.map((layer) => `${BAND} ${layer}`).join(",")}{${maskDeclarations("var(--blend-mask-photo)")}}`;
  css += `${HERO_OVERLAY_LAYERS.map((layer) => `${BAND} ${layer}`).join(",")}{${MASK_DECLARATIONS}}`;
  const topMix = `color-mix(in oklab,${BLEND_ABOVE} 50%,${BLEND_OWN})`;
  // Only the full-width backgrounds: an inset root (a custom section's card) leaves the band's eased layers under it.
  const fullWidth = ownBackgroundSelectors(true).join(",");
  css += `${layerScope}:has(${fullWidth}){background-image:linear-gradient(to bottom,${topMix},${topMix}),linear-gradient(to bottom,${BLEND_BELOW},${BLEND_BELOW})}`;
  // The band after it starts flat in its own colour: the background above has already arrived there.
  if (background.colors.length > 1) css += `${layerScope}:has(${fullWidth})+.${SECTION_BAND_CLASS}{--blend-top:${BLEND_OWN}}`;
  const owners = OWN_BACKGROUNDS.map(({ selector }) => `${BAND} ${selector}`);
  css += `${owners.join(",")}{background:none;position:relative;isolation:isolate}`;
  // Under the section's content and under the hero's own negative-z layers (`-z-10`): the first thing painted over the band.
  const behind = `content:"";position:absolute;inset:0;z-index:-100;pointer-events:none;border-radius:inherit;${MASK_DECLARATIONS}`;
  OWN_BACKGROUNDS.forEach(({ selector, paint }) => {
    css += `${BAND} ${selector}::before{${behind};${paint}}`;
  });
  // The page frame's own padding (the clearance under the header above the first band, the few pixels under the last) would show
  // as a strip of page colour: the top takes the first band's colour, the bottom goes, so the last band meets the footer.
  css += `:root:root main:has(.${SECTION_BAND_CLASS}[${BAND_LAST_ATTRIBUTE}]){padding-bottom:0}`;
  background.colors.forEach((name, slot) => {
    css += `:root:root main:has(.${SECTION_BAND_CLASS}[${BAND_FIRST_ATTRIBUTE}][${BAND_SLOT_ATTRIBUTE}="${slot}"]){background-color:${colorRef(name)}}`;
  });
  // The footer: its top eases in from the last band's colour (the second half of the curve the last band's bottom began), unless
  // the last band's own background has already faded straight into the footer's colour.
  const lastBand = `.${SECTION_BAND_CLASS}[${BAND_LAST_ATTRIBUTE}]`;
  background.colors.forEach((name, slot) => {
    css += `body:has(.${SECTION_BAND_CLASS}[${BAND_SLOT_ATTRIBUTE}="${slot}"][${BAND_LAST_ATTRIBUTE}]){--blend-last:${colorRef(name)}}`;
  });
  const footer = `body:has(${lastBand}) footer.bg-surface`;
  css += `${footer}{background:none;position:relative;isolation:isolate;border-top-width:0}`;
  css += `${footer}::before{content:"";position:absolute;inset:-1px 0 0;z-index:-1;pointer-events:none;background-color:var(--${FOOTER_COLOR});background-image:${footerGradient(reach)}}`;
  css += `body:has(${inside(lastBand)}) footer.bg-surface::before{background-image:none}`;
  return css;
}

/** The header's live height (`SITE_HEADER_HEIGHT_VARIABLE`, which the navbar writes on `<html>`); until that runs, the classic row's 4rem (the fallback of `scroll-padding-top`, globals.css). */
const HEADER_HEIGHT = `var(${SITE_HEADER_HEIGHT_VARIABLE},4rem)`;
/** The visible area: the window below the header's bottom edge. Its middle is the clear middle, every distance is a share of its height. */
const VISIBLE_AREA = `(100dvh - ${HEADER_HEIGHT})`;
/** Where scroll-driven animations exist. */
const VIEW_TIMELINE = "animation-timeline:view()";
/** A block's own view timeline, its scrollport starting under the header (`var()` is accepted there). */
const VIEW = `view(block ${HEADER_HEIGHT} 0px)`;
const PAGE_SCROLL = "scroll(root block)";
/** A first-band block's opacity: the guard lifts only the upper fade, so the lower fade shows from the first paint. */
const FIRST_BAND_FADE = "min(var(--focus-in),max(var(--focus-out),var(--focus-guard)))";
/**
 * The first band's blocks are not dimmed at the TOP edge while the page is at its top (the title under the menu): a guard value
 * (`--focus-guard`, 1 at the top) falls to 0 over this share of the visible area's height of scrolling and lifts only the upper fade
 * (`--focus-out`). The lower fade (`--focus-in`) runs from the first paint, so the first screen's lower blocks fade like every other
 * block's (Owner 2026-11-22: the about page's lower text did not fade at all).
 */
export const FOCUS_LOAD_GUARD_SHARE = 0.25;

/*
 * The blocks the focus fades, as a selector. A block is found from the band down: through every PLAIN wrapper (a `section`, the
 * route's frame, a `display:contents` scope, a `div` / `ul` / `ol` / `picture` / `header` with no box of its own) to the first element
 * that is not one, or that is a wrapper with nothing inside. So a heading, a paragraph, an image, a button, a card, a list item, a
 * carousel, a map and a form are one block each, and a grid or list is only the place its items sit in. A box (a border, a
 * background, rounded corners, a shadow, a ring, any overflow rule: a scrolling box too, whose view timeline would otherwise follow
 * the box and not the page) is one block with everything in it, so a card never keeps a frame while its text fades. The band's
 * decorative layers (an `aria-hidden` element positioned out of flow: `absolute` or `fixed`; the hero's backdrop; the hero's photo) and what
 * draws nothing (`FOCUS_NOT_DRAWN`) are no blocks. An `aria-hidden` element that sits in the flow (the review stars, a separator, a card's
 * arrow) is content the eye sees, so it fades like any other block;
 * what is outside a band (the header, the footer) is never one. A block with an entrance of its own (`data-ra-*`) is one: its
 * animation list holds the entrance first (one `animation` per element), as for the engine's `.reveal-in`.
 */
const FOCUS_BAND = `[${FOCUS_SECTION_ATTRIBUTE}]`;
const FOCUS_BOX_MARKS = ['[class*="border"]', '[class*="bg-"]', '[class*="rounded"]', '[class*="shadow"]', '[class*="ring-"]', '[class*="overflow-"]', '[style*="overflow"]', "[aria-roledescription]"];
const FOCUS_DECORATIVE = [`[aria-hidden="true"]:is([class*="absolute"],[class*="fixed"],[style*="absolute"],[style*="fixed"])`, `[${HERO_BACKDROP_ATTRIBUTE}]`, `img[style*="absolute"]`, `picture:has(>img[style*="absolute"])`];
const FOCUS_NOT_DRAWN = ["source", "script", "style", "template", "noscript", "link", "br", "dialog"];
const FOCUS_PLAIN = `:is(section,[${BAND_FRAME_ATTRIBUTE}],.contents,[style*="display:contents"],[style*="display: contents"],:is(div,picture,header,ul,ol):not(${FOCUS_BOX_MARKS.join(",")})):not(${FOCUS_DECORATIVE.join(",")})`;
const FOCUS_NOT_A_BLOCK = `:not(${[`${FOCUS_PLAIN}:has(*)`, ...FOCUS_DECORATIVE, ...FOCUS_NOT_DRAWN].join(",")})`;

/** The blocks inside `band` (a selector for one or more bands). */
function focusBlocks(band: string): string {
  return `${band} ${FOCUS_NOT_A_BLOCK}:not(${FOCUS_BAND} :not(${FOCUS_PLAIN}) *)`;
}

/** Every block of every band: what the fallback script observes and the no-JavaScript style keeps sharp. */
export const FOCUS_BLOCK_SELECTOR = focusBlocks(FOCUS_BAND);

/* One floor for every kind of block: the site's stored floor (or the strength's own) is what text, headings, photos and buttons all fade
 * to. The separate text floor (UXF-08: 70, then 55, then 35) is gone (Owner 2026-11-22: «one percentage for any kind of fade»). */
/**
 * The block a `#hash` jump (a contents link) lands on, the blocks inside it and the block holding it: drawn at 100 %. Only a target in or on a band
 * counts: the skip link's target (`#main-content`) wraps every band, and must not switch the effect off for the whole page.
 */
const FOCUS_IN_TARGET = `${FOCUS_BAND}:target *,${FOCUS_BAND} :target *`;
export const FOCUS_JUMP_TARGET_SELECTOR = `:is(:target,${FOCUS_IN_TARGET},:has(:target))`;
/** The element a `#hash` jump landed on, when it is in or on a band (what the script reads with `document.querySelector`). */
export const FOCUS_JUMP_TARGET_ELEMENT_SELECTOR = `${FOCUS_BAND}:target,${FOCUS_BAND} :target`;

/**
 * For a visitor without JavaScript (drawn in a `<noscript>`): every block stays sharp, whatever the stylesheet's focus rules say.
 */
export const FOCUS_NOSCRIPT_CSS = `${FOCUS_BLOCK_SELECTOR}{filter:none!important}`;

/** An animation a block may already run (the engine's `.reveal-in`, the hero's welcome, a lazy photo's fade): one `animation` per element, so the focus's two join its list. */
interface OwnAnimation {
  animation: string;
  timeline: string;
  range: string;
}
const REVEAL_ANIMATION: OwnAnimation = { animation: "reveal-rise var(--motion-reveal-duration,0.7s) cubic-bezier(0.21,0.47,0.32,0.98) var(--reveal-delay,0s) both", timeline: "auto", range: "normal" };
const WELCOME_ANIMATION: OwnAnimation = { animation: "hero-welcome var(--motion-welcome-duration) ease-out backwards", timeline: "auto", range: "normal" };
const PHOTO_FADE_ANIMATION: OwnAnimation = { animation: "soft-fade linear both", timeline: "view()", range: "entry 0% entry 60%" };
/** What the engine's welcome and photo fade only run under (`globals.css`): the site's calm or lively level. */
const MOTION_LEVEL_GATE = ':is([data-motion="calm"],[data-motion="lively"])';
const WELCOME_TARGETS = ":is(h1 + p.font-display,.m-button):is(section:has(h1 + p.font-display) *)";
const PHOTO_TARGETS = 'img[loading="lazy"]';
/** The animation engine's entrance (`animation/css-enter.ts`): its play in each state, the scroll-linked follow, and the two in one list (the entrance first, as the engine writes it). */
const ENTER_IN_ANIMATION: OwnAnimation = { animation: ENTER_IN, timeline: "auto", range: "normal" };
const ENTER_OUT_ANIMATION: OwnAnimation = { animation: ENTER_OUT, timeline: "auto", range: "normal" };
const ENTER_LOAD_ANIMATION: OwnAnimation = { animation: ENTER_LOAD, timeline: "auto", range: "normal" };
const FOLLOW_ANIMATION: OwnAnimation = { animation: FOLLOW_ITEM, timeline: FOLLOW_TIMELINE, range: FOLLOW_RANGE };
const withFollow = (enter: OwnAnimation): OwnAnimation => ({
  animation: `${enter.animation},${FOLLOW_ANIMATION.animation}`,
  timeline: `${enter.timeline},${FOLLOW_ANIMATION.timeline}`,
  range: `${enter.range},${FOLLOW_ANIMATION.range}`,
});
const FOLLOW_TARGETS = "[data-ra-follow]";
/** A block with a play of its own keeps the engine's lists: this sheet's load entrance, follow, welcome and photo rules leave it (the engine's lists end with the focus, `FOCUS_JOIN`). */
const NOT_PLAYING = ":not([data-ra-play])";
/**
 * A welcome element with a play of its own keeps its welcome and the fade at rest, as it does without the focus, at
 * (0,6,0): above the block's base rule (0,5,0) and `globals.css`, below every play rule of the engine, so the play still takes over.
 * A play button (the engine's rest rule, also (0,6,0)) and a play with a load entrance (the engine's load list) are left to the engine.
 * A photo with a play needs none: without the focus the engine stops its photo fade at rest (`IMAGE_FADE_CANCEL`), with it the base rule fades it.
 */
const WELCOME_PLAY_AT_REST = `:where(${WELCOME_TARGETS}):where([data-ra-play]):not(:where(.m-button[data-ra-play],[data-ra-play]${LOAD_TARGETS}))`;
/** A play element with no entrance running (no scroll entrance state, no load entrance of its own or of its section); `:where()` adds nothing to the rank. */
const PLAY_AT_REST =
  '[data-ra-play]:where(:not([data-ra-state=in],[data-ra-state=out],[data-ra-enter-on="load"]:not([data-ra-enter] *),[data-ra-scope="section"][data-ra-enter-on="load"] > *))';
/** The engine's rules reach (0,7,0) (a follow with a state) and this sheet's own welcome rule (0,8,5): four more `:root` put an entrance's list above all of them, whatever the order of the sheets. */
const OUTRANK_ENTRANCE = ":root:root:root:root";
/** `globals.css` turns every animation off under `data-motion="off"` (`:is(...)` of `.reveal-in`, `.m-button`, lazy photos, `animate-*`); a block under it keeps the focus fade, no other animation. */
const MOTION_OFF_SCOPE = ':is([data-motion="off"] *)';

/**
 * The focus effect (`fade` and the stored `fadeBlur` alike), graded by position, never under reduced motion and never in print.
 * Each BLOCK (`focusBlocks`) runs the animations itself, by its own place: its view timeline's scrollport starts under the header, so
 * the visible area is the window below it. `--focus-in` rises from the minimum to 1 while the block's top travels from the area's
 * bottom edge to its middle (soft: the whole half area; strong: the last third of the area's height before the middle), `--focus-out` falls
 * while its bottom travels from the middle to the area's top edge, mirrored; the opacity is the smaller of the two, so a block that covers the
 * middle (a tall one) is 1. The first band's blocks also run `--focus-guard` over the page's own scroll: at the top of the page their
 * upper fade is held off (the title under the menu stays sharp), their lower fade runs as everywhere; free after a short scroll. The fade is `filter:opacity()` (the entrances own `opacity`); the blocks that already run an animation list it first.
 * A block that is the keyboard focus or holds it is left out of every rule; a page whose only band is the first has no rule at all. Without
 * scroll-driven animations the script (`section-focus.tsx`) draws the same curve; with no JavaScript a `<noscript>` style
 * (`FOCUS_NOSCRIPT_CSS`) keeps every block sharp. The rules apply from the first paint.
 */
function focusRules(strength: FocusStrength, customFloor?: number, customReach?: number): string {
  const strong = strength === "strong";
  // A stored floor or reach replaces the strength's own; the numbers are written into the keyframes and ranges below.
  const minOpacity = customFloor === undefined ? (strong ? FOCUS_STRONG_MIN_OPACITY : FOCUS_MIN_OPACITY) : shortNumber(customFloor / 100, 2);
  const middle = `${VISIBLE_AREA} / 2`;
  // The distance from the middle where the floor is reached, or `null` for the area's edge (the soft preset, and a stored 50).
  let reach: string | null;
  if (customReach !== undefined) reach = customReach >= FOCUS_SOFT_REACH_PERCENT ? null : `${VISIBLE_AREA} * ${shortNumber(customReach / 100, 4)}`;
  else reach = strong ? `${VISIBLE_AREA} / ${1 / FOCUS_STRONG_REACH_SHARE}` : null;
  const rise = `cover ${reach === null ? "0%" : `calc(${middle} - ${reach})`} cover calc(${middle})`;
  const fall = `cover calc(100% - ${middle}) cover ${reach === null ? "100%" : `calc(100% - ${middle} + ${reach})`}`;
  const guard = `0px calc(${VISIBLE_AREA} * ${FOCUS_LOAD_GUARD_SHARE})`;
  const registered =
    `@property --focus-in{syntax:"<number>";inherits:false;initial-value:1}@property --focus-out{syntax:"<number>";inherits:false;initial-value:1}` +
    `@property --focus-guard{syntax:"<number>";inherits:false;initial-value:0}` +
    // The properties the engine's play lists end with (`FOCUS_JOIN`): not inherited, so a play element inside a block never takes the block's.
    Object.values(FOCUS_JOIN_NAMES)
      .map((name) => `@property ${name}{syntax:"*";inherits:false}`)
      .join("");
  const keyframes =
    `@keyframes focus-in{from{--focus-in:${minOpacity}}to{--focus-in:1}}` +
    `@keyframes focus-out{from{--focus-out:1}to{--focus-out:${minOpacity}}}` +
    `@keyframes focus-guard{from{--focus-guard:1}to{--focus-guard:0}}`;
  /** A block's focus animations: the fade in, the fade out and, in the first band, the guard. */
  const focusItems = (first: boolean) => ({
    animations: ["focus-in linear both", "focus-out linear both", ...(first ? ["focus-guard linear both"] : [])],
    timelines: [VIEW, VIEW, ...(first ? [PAGE_SCROLL] : [])],
    ranges: [rise, fall, ...(first ? [guard] : [])],
  });
  /**
   * The same items for the lists the engine writes (a play, a hover play): its rules end with these properties (`FOCUS_JOIN`) while
   * the site has the focus on, so a block that plays keeps the fade. Each value starts with its comma.
   */
  const joinVariables = (first: boolean): string => {
    const items = focusItems(first);
    const joined = (values: string[]) => `,${values.join(",")}`;
    return [
      `${FOCUS_JOIN_NAMES.animation}:${joined(items.animations)}`,
      `${FOCUS_JOIN_NAMES.timeline}:${joined(items.timelines)}`,
      `${FOCUS_JOIN_NAMES.range}:${joined(items.ranges)}`,
      `${FOCUS_JOIN_NAMES.state}:${joined(items.animations.map(() => "running"))}`,
    ].join(";");
  };
  const declarations = (first: boolean, own?: OwnAnimation, important = false): string => {
    const items = focusItems(first);
    const animations = [...(own ? [own.animation] : []), ...items.animations];
    const timelines = [...(own ? [own.timeline] : []), ...items.timelines];
    const ranges = [...(own ? [own.range] : []), ...items.ranges];
    const ownFade = "min(var(--focus-in),var(--focus-out))";
    const opacity = first ? FIRST_BAND_FADE : ownFade;
    const flag = important ? "!important" : "";
    return `animation:${animations.join(",")}${flag};animation-timeline:${timelines.join(",")}${flag};animation-range:${ranges.join(",")}${flag};filter:opacity(${opacity})`;
  };
  const gate = `:root:root:has(${FOCUS_BAND}:not([${BAND_FIRST_ATTRIBUTE}]))`;
  const sharp = ":not(:focus-visible,:has(:focus-visible))";
  const rule = (prefix: string, blocks: string, extra: string, body: string) => `${prefix} :where(${blocks})${extra}${sharp}{${body}}`;
  const later = focusBlocks(`${FOCUS_BAND}:not([${BAND_FIRST_ATTRIBUTE}])`);
  const first = focusBlocks(`${FOCUS_BAND}[${BAND_FIRST_ATTRIBUTE}]`);
  const levelGate = `${gate}${MOTION_LEVEL_GATE}`;
  // The engine's entrances (`css-enter.ts`), each state with and without a follow: the more specific list (the entrance and the follow) wins.
  // The engine never runs a play during a scroll entrance (`in`, `out`), so those rules reach a play block too; a load entrance can meet a play.
  const entrances: ReadonlyArray<[string, OwnAnimation, string]> = [
    [state("in"), ENTER_IN_ANIMATION, ""],
    [state("out"), ENTER_OUT_ANIMATION, ""],
    [LOAD_TARGETS, ENTER_LOAD_ANIMATION, NOT_PLAYING],
  ];
  const entranceGate = `${OUTRANK_ENTRANCE}${gate}`;
  const entranceRules = (blocks: string, isFirst: boolean) => [
    ...entrances.map(([extra, own, playing]) => rule(entranceGate, blocks, `${extra}${playing}`, declarations(isFirst, own))),
    rule(entranceGate, blocks, `${FOLLOW_TARGETS}${NOT_PLAYING}`, declarations(isFirst, FOLLOW_ANIMATION)),
    ...entrances.map(([extra, own, playing]) => rule(entranceGate, blocks, `${extra}${FOLLOW_TARGETS}${playing}`, declarations(isFirst, withFollow(own)))),
    // A block with a follow and a play, at rest (no entrance running): the engine leaves it its follow rule (up to (0,6,0)) and writes the follow
    // into its running play lists (from (0,8,0)). This (0,7,0) rule sits between: at rest the block keeps the follow and the fade.
    rule(gate, blocks, `${FOLLOW_TARGETS}${PLAY_AT_REST}`, declarations(isFirst, FOLLOW_ANIMATION)),
  ];
  const rules = [
    // A scrolling or hiding box would own the timeline of what is inside it: the hero's `overflow-hidden` clips without scrolling.
    `${gate} ${FOCUS_BAND} section[class*="overflow-"]{overflow:clip}`,
    rule(gate, later, "", `${declarations(false)};${joinVariables(false)}`),
    rule(gate, later, ":is(.reveal-in)", declarations(false, REVEAL_ANIMATION)),
    rule(levelGate, later, `:is(${PHOTO_TARGETS})${NOT_PLAYING}`, declarations(false, PHOTO_FADE_ANIMATION)),
    rule(gate, first, "", `${declarations(true)};${joinVariables(true)}`),
    rule(gate, first, ":is(.reveal-in)", declarations(true, REVEAL_ANIMATION)),
    rule(levelGate, first, `${WELCOME_TARGETS}${NOT_PLAYING}`, declarations(true, WELCOME_ANIMATION)),
    rule(levelGate, first, WELCOME_PLAY_AT_REST, declarations(true, WELCOME_ANIMATION)),
    rule(levelGate, first, `:is(${PHOTO_TARGETS})${NOT_PLAYING}`, declarations(true, PHOTO_FADE_ANIMATION)),
    ...entranceRules(later, false),
    ...entranceRules(first, true),
    // The block a contents link jumped to is the one being read: sharp, whatever its place.
    `${gate} :where(${FOCUS_BLOCK_SELECTOR})${FOCUS_JUMP_TARGET_SELECTOR}{filter:none!important}`,
    // Under «Χωρίς κίνηση» only the focus animations run again, outranking `globals.css`'s and the engine's `animation: none !important`.
    rule(gate, later, MOTION_OFF_SCOPE, declarations(false, undefined, true)),
    rule(gate, first, MOTION_OFF_SCOPE, declarations(true, undefined, true)),
    // A block that stands still on a device (`stillOn`) is stopped by the engine's `animation: none !important`; the focus is no movement of its own.
    ...(Object.keys(DEVICE_QUERIES) as Device[]).map(
      (device) =>
        `@media ${DEVICE_QUERIES[device]}{${rule(gate, later, stillTargets(device), declarations(false, undefined, true))}${rule(gate, first, stillTargets(device), declarations(true, undefined, true))}}`,
    ),
  ];
  // A visitor who asked for more contrast (or uses forced colours) gets no fade at all, as with reduced motion.
  const highContrast = `@media (prefers-contrast:more),(forced-colors:active){:root:root ${FOCUS_BLOCK_SELECTOR}{filter:none!important}}`;
  return `${registered}${keyframes}@media screen and (prefers-reduced-motion:no-preference){@supports (${VIEW_TIMELINE}){${rules.join("")}}}${highContrast}`;
}

/**
 * The «sheet» edge: every band after the first lies a fixed amount over the one above, its wide round top corners showing that
 * band's colour. `overflow:clip` keeps a section's own photo or tone from poking past them. Every band that has one after it
 * gets that much more room at its foot, so what lies over it never covers its content.
 */
function sheetRules(): string {
  return (
    `${BAND}:not([${BAND_FIRST_ATTRIBUTE}]){position:relative;margin-top:-${SHEET_OVERLAP};border-top-left-radius:${SHEET_RADIUS};border-top-right-radius:${SHEET_RADIUS};overflow:clip}` +
    `${BAND}:not([${BAND_LAST_ATTRIBUTE}]){padding-bottom:${SHEET_OVERLAP}}`
  );
}

/**
 * The look of the sections as CSS, or `""` when the theme sets neither, so a site that sets nothing emits nothing.
 * `readers.getThemeStyleSheet()` appends it (through `lookStyleSheet`, theme.ts), in the same `<style>`. The wrapper is
 * `display:flow-root` so a section's own outer margins stay inside the band (no strip of page between two bands).
 */
export function sectionLookStyleSheet(theme: SectionLookTheme, tintText?: TintTextColors): string {
  const background = resolveSectionBackground(theme);
  const focus = resolveSectionFocus(theme);
  let css = "";
  if (background) {
    if (background.colors.includes(TINT_COLOR)) css += tintRules(resolveTintAmount(background));
    css += `${BAND}{display:flow-root}`;
    if (background.pattern === "alternate" && background.edge === "sheet") css += sheetRules();
    const softAlternate = background.pattern === "alternate" && background.edge === "soft";
    // Soft edges meet at one colour; a band sitting on a fractional pixel would show a hairline of the page behind it, so each band after the first overlaps the one above by a pixel.
    if (softAlternate) css += `${BAND}:not([${BAND_FIRST_ATTRIBUTE}]){margin-top:-1px}`;
    // With one colour every boundary is between equal colours: only the last band (into the footer) draws a blend.
    const layerScope = background.colors.length === 1 ? `${BAND}[${BAND_LAST_ATTRIBUTE}]` : BAND;
    if (softAlternate) css += `${layerScope}{${blendLayers(blendReach(background.blendLength))}}`;
    background.colors.forEach((_color, slot) => {
      css += bandRule(slot, background);
    });
    if (softAlternate) css += ownBackgroundRules(background, layerScope);
    if (bookBandClass(theme) !== "") css += bookBandRules(background.blendLength);
    css += tintTextRules(background, tintText);
  }
  if (focus) css += focusRules(resolveFocusStrength(theme), resolveFocusFloor(theme), resolveFocusReach(theme));
  return css;
}

/**
 * `theme` with the band set; `null` removes it, and the last key removed removes `sections` itself, so a site left as it
 * was stores nothing (the rule of `withShape`). Pure: a copy comes back.
 */
export function withSectionBackground<T extends SectionLookTheme>(theme: T, background: SectionBackground | null): T {
  const sections: ThemeSections = { ...theme.sections };
  if (background === null) delete sections.background;
  else sections.background = background;
  return withSections(theme, sections);
}

/** The band the editor starts from when «Χωρίς» is left for a pattern: the page's colour and a medium tint of the brand colour, a soft edge (what a new doctor site gets). */
export const DEFAULT_SECTION_BACKGROUND: Readonly<SectionBackground> = { pattern: "alternate", colors: ["background", TINT_COLOR], edge: "soft", tint: "medium" };

/**
 * `background` with the colour at `slot` set; `null` removes it and every colour after it (the list stays contiguous, at least
 * one colour). A slot past the end of the list appends only when it is the next free one. Pure: a copy comes back.
 */
export function withBandColor(background: SectionBackground, slot: number, color: SectionBandColor | null): SectionBackground {
  const colors = [...background.colors];
  if (color === null) return { ...background, colors: colors.slice(0, Math.max(slot, 1)) };
  if (slot > colors.length || slot >= SECTION_BAND_MAX_COLORS) return background;
  colors[slot] = color;
  return { ...background, colors };
}

/**
 * `theme` with the focus strength set; `null` (or soft, the default) removes it, so a site left soft stores nothing. Picking a preset
 * also removes the custom floor and reach: the preset's own numbers apply again.
 */
export function withFocusStrength<T extends SectionLookTheme>(theme: T, strength: FocusStrength | null): T {
  const sections: ThemeSections = { ...theme.sections };
  if (strength === null || strength === DEFAULT_FOCUS_STRENGTH) delete sections.focusStrength;
  else sections.focusStrength = strength;
  delete sections.focusFloor;
  delete sections.focusReach;
  return withSections(theme, sections);
}

/** `theme` with the focus mode set; `null` removes it, and its strength, floor and reach with it (see `withSectionBackground`). */
export function withSectionFocus<T extends SectionLookTheme>(theme: T, focus: SectionFocusMode | null): T {
  const sections: ThemeSections = { ...theme.sections };
  if (focus === null) {
    delete sections.focus;
    delete sections.focusStrength;
    delete sections.focusFloor;
    delete sections.focusReach;
  } else sections.focus = focus;
  return withSections(theme, sections);
}

/** `theme` with the focus floor (percent) stored, clamped to `FOCUS_FLOOR_RANGE`; `null` removes it (the strength's own applies). */
export function withFocusFloor<T extends SectionLookTheme>(theme: T, floor: number | null): T {
  const sections: ThemeSections = { ...theme.sections };
  if (floor === null) delete sections.focusFloor;
  else sections.focusFloor = clampToRange(floor, FOCUS_FLOOR_RANGE);
  return withSections(theme, sections);
}

/** `theme` with the focus reach (percent of the visible area's height) stored, clamped to `FOCUS_REACH_RANGE`; `null` removes it. */
export function withFocusReach<T extends SectionLookTheme>(theme: T, reach: number | null): T {
  const sections: ThemeSections = { ...theme.sections };
  if (reach === null) delete sections.focusReach;
  else sections.focusReach = clampToRange(reach, FOCUS_REACH_RANGE);
  return withSections(theme, sections);
}

/** `background` with the tint strength set; picking a keyword removes the custom percent (the keyword's own applies). */
export function withTintStrength(background: SectionBackground, strength: TintStrength): SectionBackground {
  const next: SectionBackground = { ...background, colors: [...background.colors], tint: strength };
  delete next.tintPercent;
  return next;
}

/** `background` with the tint percent stored, clamped to `TINT_PERCENT_RANGE`; `null` removes it. */
export function withTintPercent(background: SectionBackground, percent: number | null): SectionBackground {
  const next: SectionBackground = { ...background, colors: [...background.colors] };
  delete next.tintPercent;
  if (percent !== null) next.tintPercent = clampToRange(percent, TINT_PERCENT_RANGE);
  return next;
}

/** `background` with the blend length (px) stored, clamped to `BLEND_LENGTH_RANGE`; `null` removes it (180 px). */
export function withBlendLength(background: SectionBackground, length: number | null): SectionBackground {
  const next: SectionBackground = { ...background, colors: [...background.colors] };
  delete next.blendLength;
  if (length !== null) next.blendLength = clampToRange(length, BLEND_LENGTH_RANGE);
  return next;
}

function withSections<T extends SectionLookTheme>(theme: T, sections: ThemeSections): T {
  const next: T = { ...theme };
  if (Object.keys(sections).length === 0) delete next.sections;
  else next.sections = sections;
  return next;
}
