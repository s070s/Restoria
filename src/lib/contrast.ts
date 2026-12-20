/**
 * WCAG 2.1 relative-luminance contrast, and the sRGB compositing needed to
 * evaluate this palette's translucent tokens.
 *
 * Originally build-time-only (`contrast.test.ts`, checking the shipped
 * palette against real numbers instead of anyone's eye). `validateThemeContrast`
 * below is the plan 15 task 11 exception: `/admin`'s style editor imports it
 * to re-run the same named checks live, against the *draft* `theme.tokens`,
 * on every edit — see that function's own docblock.
 */
import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { hexToHsl, hslToHex, type Hsl } from "@/lib/color";
import { DEFAULT_TINT_STRENGTH, TINT_BRAND_VARIABLE, TINT_COLOR, tintAmountPercent, type TintAmount, type TintTextColors } from "@/lib/section-look";
import { formatDecimal, formatRatio } from "@/lib/number-format";
import { ui, uiLanguage } from "@/lib/ui-text";

type Rgb = [number, number, number];

export function parseHex(hex: string): Rgb {
  const h = hex.trim().replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export function relativeLuminance(rgb: Rgb): number {
  return 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
}

/** WCAG contrast ratio, 1 (identical) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [relativeLuminance(parseHex(a)), relativeLuminance(parseHex(b))].sort(
    (x, y) => y - x,
  );
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * What `color-mix(in srgb, <color> <pct>%, transparent)` actually looks like
 * once the browser has composited it over `background`.
 *
 * Several palette tokens are declared that way, so their contrast cannot be
 * read off the declaration — it depends on what is behind them, which for
 * this design is either `--background` or a `--surface` card.
 */
export function compositeOver(color: string, percent: number, background: string): string {
  const fg = parseHex(color);
  const bg = parseHex(background);
  const alpha = percent / 100;
  return (
    "#" +
    fg
      .map((c, i) => Math.round(c * alpha + bg[i] * (1 - alpha)).toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * The *effective* palette a client's site actually renders in one
 * `prefers-color-scheme` mode: every `--name: value;` custom property
 * declared in `cssText`'s `:root` block (plan 14 — `globals.css`), with
 * `overrides` (a client's `theme.tokens`, `src/lib/schema.ts` — every entry a
 * `{light, dark}` pair since p14-06) layered on top — exactly what the
 * doubled `:root:root` selector (plus its `@media (prefers-color-scheme:
 * dark)` twin) does in the browser (`src/lib/theme.ts`).
 *
 * Exists so `contrast.test.ts` can check the palette a client actually
 * ships, not just the template's own defaults — a rebrand through
 * `theme.tokens` was invisible to the contrast test before this: it
 * reported green on an illegible palette because it only ever
 * regex-parsed `globals.css`. Callers should check **both** `"light"` and
 * `"dark"` — a token pair can be legible in one mode and not the other.
 *
 * Keys are bare custom-property names, without the leading `--` (matching
 * `contrast.test.ts`'s existing `hexToken("background")`-style calls) —
 * `overrides`' own `--`-prefixed keys (`theme.tokens`' validated shape) are
 * stripped on the way in.
 */
export function resolvePalette(
  cssText: string,
  overrides: Record<string, { light: string; dark: string }> = {},
  mode: "light" | "dark" = "light",
): Map<string, string> {
  const palette = new Map<string, string>();
  const declaration = /--([a-zA-Z0-9-]+):\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(cssText))) {
    palette.set(match[1], match[2].trim());
  }
  for (const [name, pair] of Object.entries(overrides)) {
    palette.set(name.replace(/^--/, ""), pair[mode].trim());
  }
  return palette;
}

/** Parses a `color-mix(in srgb, #hex N%, transparent)` token value, or
 * `null` if `value` isn't that shape (a plain hex, or something an operator
 * override made unparseable — either way, nothing to composite). */
export function parseColorMix(value: string): { color: string; percent: number } | null {
  const found = /^color-mix\(in srgb,\s*(#[0-9a-fA-F]{3,8})\s+(\d+)%,\s*transparent\)$/.exec(
    value.trim(),
  );
  if (!found) return null;
  return { color: found[1], percent: Number(found[2]) };
}

/** The tone the Owner may apply to make one colour readable (UXF-06): the same hue, lighter or darker. Never applied by itself. */
export interface ContrastFix {
  /** The token to change, `--gold`. */
  token: string;
  mode: "light" | "dark";
  direction: "darker" | "lighter";
  /** The new colour: a six-digit hex, or for a translucent field outline its `color-mix(in srgb, #hex N%, transparent)`. */
  value: string;
}

/** The pair that fails, as the style editor says it in words: a text colour (or outline) on a background, and the ratio it needs. */
interface ContrastPair {
  /** The colour that is hard to read, `--gold`. */
  token: string;
  mode: "light" | "dark";
  /** What it sits on, `--background`, `--surface` or a section band colour. */
  behind: string;
  ratio: number;
  minimum: number;
}

/** One WCAG-AA failure the live style editor should block on. */
export interface ContrastFailure {
  message: string;
  /** Set for a ratio failure: what the style editor words as «Αντίθεση 3,1:1, χρειάζεται 4,5:1». */
  pair?: ContrastPair;
  /** Set when one tone of the same hue passes: offered as a button, applied only by a click. */
  fix?: ContrastFix;
}

const MODE_LABEL_EL: Record<"light" | "dark", string> = { light: "Φωτεινό θέμα", dark: "Σκούρο θέμα" };

/** Every `#…` colour written inside a token value. */
const HEX_IN_VALUE = /#[0-9a-zA-Z]*/g;
const VALID_HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * One failure per token value that writes a `#…` colour CSS cannot read (`#NaNNaNNaN`, `#12`): the browser drops
 * such a declaration and the element takes another colour, so the check must not pass it (audit 38 THEME-03).
 * `schema.ts` keeps accepting the value (content valid today stays valid); this blocks its publish instead.
 */
function invalidColorFailures(tokens: Record<string, { light: string; dark: string }>): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  for (const [name, pair] of Object.entries(tokens)) {
    for (const mode of ["light", "dark"] as const) {
      const value = pair[mode];
      const bad = (value.match(HEX_IN_VALUE) ?? []).some((hex) => !VALID_HEX.test(hex));
      if (!bad) continue;
      const message = ui("{mode}: το χρώμα {name} («{value}») δεν είναι έγκυρο χρώμα — διαλέξτε το ξανά.", {
        mode: ui(MODE_LABEL_EL[mode]),
        name,
        value: value.trim(),
      });
      failures.push({ message });
    }
  }
  return failures;
}

/** Whether `ratio` reaches `minimum`. A ratio that is not a number (an unreadable colour) never does. */
function reaches(ratio: number, minimum: number): boolean {
  return Number.isFinite(ratio) && ratio >= minimum;
}

/** A text colour a tone can be searched for: three or six hex digits (a colour with an alpha part is not one). */
const PLAIN_TEXT_HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
/** How many halvings the lightness search makes: far finer than one step of an 8-bit colour. */
const TONE_SEARCH_STEPS = 24;

interface ToneSuggestion {
  value: string;
  direction: "darker" | "lighter";
}

/** The lightness (percent) of `start` moved `share` (0..1) of the way to `extreme`, as hex, with the hue and saturation of `start`. */
function toneToward(start: Hsl, extreme: 0 | 100, share: number): string {
  return hslToHex({ h: start.h, s: start.s, l: start.l + (extreme - start.l) * share });
}

/** The nearest tone toward `extreme` that reaches `minimum` on every background, with how far it moved; `null` when even the extreme does not. */
function nearestTone(start: Hsl, extreme: 0 | 100, behinds: readonly string[], minimum: number): { value: string; travel: number } | null {
  const passes = (value: string) => behinds.every((behind) => reaches(contrastRatio(value, behind), minimum));
  if (!passes(toneToward(start, extreme, 1))) return null;
  let failing = 0;
  let passing = 1;
  for (let step = 0; step < TONE_SEARCH_STEPS; step += 1) {
    const middle = (failing + passing) / 2;
    if (passes(toneToward(start, extreme, middle))) passing = middle;
    else failing = middle;
  }
  return { value: toneToward(start, extreme, passing), travel: Math.abs(extreme - start.l) * passing };
}

/**
 * The nearest tone of `color` (same hue and saturation, only lighter or darker) that reaches `minimum` against every background of
 * `behind`; `null` when `color` is no plain hex, already reaches it, or no tone of that hue can. Offered to the Owner as a fix he
 * applies with a click (UXF-06): a site's colours are never changed by this alone.
 */
export function suggestPassingTone(color: string, behind: string | readonly string[], minimum: number): ToneSuggestion | null {
  const behinds = typeof behind === "string" ? [behind] : behind;
  if (!PLAIN_TEXT_HEX.test(color.trim()) || !behinds.every((value) => VALID_HEX.test(value.trim()))) return null;
  if (behinds.every((value) => reaches(contrastRatio(color, value), minimum))) return null;
  const start = hexToHsl(color);
  const darker = nearestTone(start, 0, behinds, minimum);
  const lighter = nearestTone(start, 100, behinds, minimum);
  if (darker && (!lighter || darker.travel <= lighter.travel)) return { value: darker.value, direction: "darker" };
  return lighter ? { value: lighter.value, direction: "lighter" } : null;
}

type TokenPairs = Record<string, { light: string; dark: string }>;

/** What the site shows for `token` in each mode when the theme does not hold it: the base palette's value, or the other mode's own. */
function resolvedTokenPair(tokens: TokenPairs, token: string): { light: string; dark: string } {
  const name = token.replace(/^--/, "");
  return {
    light: resolvePalette(BASE_CSS_TEXT, tokens, "light").get(name) ?? "",
    dark: resolvePalette(BASE_CSS_TEXT, tokens, "dark").get(name) ?? "",
  };
}

/**
 * The theme's tokens with `fix` applied, as a new object (the given one is never edited). A colour the site only inherits from the base
 * palette (not in `tokens`) becomes a token of its own: the fixed tone in `fix.mode`, what the site shows today in the other mode.
 */
export function withContrastFix(tokens: TokenPairs, fix: ContrastFix): TokenPairs {
  const pair = tokens[fix.token] ?? resolvedTokenPair(tokens, fix.token);
  return { ...tokens, [fix.token]: { ...pair, [fix.mode]: fix.value } };
}

/** The fix for one failing colour of `mode`, judged on every background at once so one click clears all its rows. */
function toneFix(token: string, mode: "light" | "dark", value: string, behinds: readonly string[], minimum: number): ContrastFix | undefined {
  const tone = suggestPassingTone(value, behinds, minimum);
  return tone ? { token: `--${token}`, mode, ...tone } : undefined;
}

function textColorFix(token: string, mode: "light" | "dark", value: string, behinds: readonly string[]): ContrastFix | undefined {
  return toneFix(token, mode, value, behinds, NORMAL_TEXT_MINIMUM);
}

/**
 * The fix for the body or secondary text: a tone that reads on the page, the card AND the site's section bands, so one click clears
 * every row of that colour; failing that, one that reads on the page and the card alone (the band rows then stay without a fix: the
 * style editor tells the Owner where to change the band instead).
 */
function bandAwareTextFix(token: string, mode: "light" | "dark", value: string, behinds: readonly string[], bandBehinds: readonly string[]): ContrastFix | undefined {
  return textColorFix(token, mode, value, [...behinds, ...bandBehinds]) ?? textColorFix(token, mode, value, behinds);
}

/** How often the brand colour's tone is re-judged against the tint it makes (the tint moves with it, so one step may not be enough). */
const TINT_FIX_ROUNDS = 8;

/**
 * The fix for the brand colour on a tint band that is not shaded by the page: a tone that reads on the page, the card AND the tint
 * that tone itself makes (the tint is mixed from the brand colour, so a darker brand darkens the tint). `undefined` when no tone of
 * the hue converges: the style editor then says where to change it instead.
 */
function brandFixAgainstTint(palette: Map<string, string>, mode: "light" | "dark", value: string, behinds: readonly string[], tintStrength: TintAmount): ContrastFix | undefined {
  if (!PLAIN_TEXT_HEX.test(value.trim())) return undefined;
  let candidate = value;
  for (let round = 0; round <= TINT_FIX_ROUNDS; round += 1) {
    const tint = bandColorValue(new Map(palette).set(TINT_BRAND_VARIABLE, candidate), TINT_COLOR, tintStrength);
    if (!isPlainHex(tint)) return undefined;
    const allBehinds = [...behinds, tint];
    if (allBehinds.every((behind) => reaches(contrastRatio(candidate, behind), NORMAL_TEXT_MINIMUM))) {
      if (candidate === value) return undefined;
      const darker = relativeLuminance(parseHex(candidate)) < relativeLuminance(parseHex(value));
      return { token: `--${TINT_BRAND_VARIABLE}`, mode, direction: darker ? "darker" : "lighter", value: candidate };
    }
    const next = suggestPassingTone(candidate, allBehinds, NORMAL_TEXT_MINIMUM);
    if (!next) return undefined;
    candidate = next.value;
  }
  return undefined;
}

/** Whether the brand colour's fix must be judged against the tint: the site shows a tint band the page does not shade (the default strength). */
function brandFixNeedsTint(bandColors: readonly string[], tintStrength: TintAmount): boolean {
  return bandColors.includes(TINT_COLOR) && tintStrength === DEFAULT_TINT_STRENGTH;
}

/** The fix for `gold`: judged against the tint too where the site shows one; any other colour (the page and the card only). */
function brandOrTextFix(name: string, palette: Map<string, string>, mode: "light" | "dark", value: string, behinds: readonly string[], bandColors: readonly string[], tintStrength: TintAmount): ContrastFix | undefined {
  if (name === TINT_BRAND_VARIABLE && brandFixNeedsTint(bandColors, tintStrength)) return brandFixAgainstTint(palette, mode, value, behinds, tintStrength);
  return textColorFix(name, mode, value, behinds);
}

/**
 * The fix for a failing field outline (`--input`) that the Owner can apply with one click. A translucent `color-mix` outline keeps its
 * colour and gets the smallest strength that reads on every background; where even full strength does not (the base palette's pale
 * colour), a plain tone of the same hue. Judged on the page and the card at once.
 */
function outlineFix(mode: "light" | "dark", value: string, mix: { color: string; percent: number } | null, behinds: readonly string[]): ContrastFix | undefined {
  if (!mix) return toneFix("input", mode, value, behinds, BOUNDARY_MINIMUM);
  if (!PLAIN_TEXT_HEX.test(mix.color)) return undefined;
  const readsAt = (percent: number) => behinds.every((behind) => reaches(contrastRatio(compositeOver(mix.color, percent, behind), behind), BOUNDARY_MINIMUM));
  for (let percent = mix.percent + 1; percent <= 100; percent += 1) {
    if (!readsAt(percent)) continue;
    const drawn = relativeLuminance(parseHex(compositeOver(mix.color, percent, behinds[0])));
    const direction = drawn < relativeLuminance(parseHex(behinds[0])) ? "darker" : "lighter";
    return { token: "--input", mode, direction, value: `color-mix(in srgb, ${mix.color} ${percent}%, transparent)` };
  }
  return toneFix("input", mode, mix.color, behinds, BOUNDARY_MINIMUM);
}

/** sRGB 0..255 → linear light 0..1 and back. */
const toLinear = (value: number) => channel(value);
const fromLinear = (value: number) => {
  const encoded = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(Math.max(encoded, 0), 1) * 255);
};

function toOklab(hex: string): [number, number, number] {
  const [red, green, blue] = parseHex(hex).map(toLinear);
  const long = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const medium = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const short = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * long + 0.793617785 * medium - 0.0040720468 * short,
    1.9779984951 * long - 2.428592205 * medium + 0.4505937099 * short,
    0.0259040371 * long + 0.7827717662 * medium - 0.808675766 * short,
  ];
}

function fromOklab([lightness, a, b]: [number, number, number]): string {
  const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
  return "#" + linear.map((value) => fromLinear(value).toString(16).padStart(2, "0")).join("");
}

/** What `color-mix(in oklab, <top> <percent>%, <base>)` gives for two plain hex colours (the section band's tint). */
export function mixInOklab(top: string, percent: number, base: string): string {
  const share = percent / 100;
  const first = toOklab(top);
  const second = toOklab(base);
  return fromOklab([0, 1, 2].map((index) => first[index] * share + second[index] * (1 - share)) as [number, number, number]);
}

/** A colour written as six hex digits: the only shape the band maths can mix. */
function isPlainHex(value: string): boolean {
  return VALID_HEX.test(value) && value.length === 7;
}

/**
 * A band colour as the plain hex the page shows it in: the palette's own value, or for `tint` (`section-look.ts`) the brand colour
 * mixed into the page's background at the tint's strength; `""` when a colour it needs is not a plain hex.
 */
export function bandColorValue(palette: Map<string, string>, name: string, strength: TintAmount = DEFAULT_TINT_STRENGTH): string {
  if (name !== TINT_COLOR) return palette.get(name) ?? "";
  const brand = palette.get(TINT_BRAND_VARIABLE) ?? "";
  const background = palette.get("background") ?? "";
  if (!isPlainHex(brand) || !isPlainHex(background)) return "";
  return mixInOklab(brand, tintAmountPercent(strength), background);
}

/** WCAG AA for normal text, and the ratio the darkened brand colour is searched for: a hair above, so the browser's own rounding of the tint never leaves it under 4.5:1. */
const TINT_TEXT_AA = 4.5;
const TINT_TEXT_TARGET = TINT_TEXT_AA + 0.05;
/**
 * The variables that are text inside a tint band and may take a darker shade there: the brand colour (headings, kickers, links,
 * stars), the shade links turn to on hover, and the secondary text (a strong tint leaves most kits' own secondary text a little
 * under 4.5:1, as it does the brand colour). The body text (`--foreground`) is what they darken toward, so it is never one of them.
 */
const TINT_TEXT_VARIABLES = [TINT_BRAND_VARIABLE, "gold-soft", "muted-foreground"];

/**
 * `color` itself where it reaches `target` on `behind`, else `color` moved toward `body` (the body text colour, in oklab) by the
 * smallest whole percent that does (a binary search over 1% steps: the contrast only grows toward the darker text); `null` when
 * even `body` does not reach it (then no shade can help, and the body text itself is what must change).
 */
export function darkenedText(color: string, body: string, behind: string, target: number): string | null {
  if (contrastRatio(color, behind) >= target) return color;
  if (contrastRatio(body, behind) < target) return null;
  let failing = 0;
  let passing = 100;
  while (passing - failing > 1) {
    const middle = Math.floor((failing + passing) / 2);
    if (contrastRatio(mixInOklab(body, middle, color), behind) >= target) passing = middle;
    else failing = middle;
  }
  return mixInOklab(body, passing, color);
}

/** The shade of one text variable inside the tint of `palette` (at `strength`), or `null` when the palette cannot give one (a colour that is not a plain hex, or a text colour too weak to darken toward). */
function tintTextShade(palette: Map<string, string>, name: string, strength: TintAmount): string | null {
  const value = palette.get(name) ?? "";
  const text = palette.get("foreground") ?? "";
  const tint = bandColorValue(palette, TINT_COLOR, strength);
  if (!isPlainHex(value) || !isPlainHex(text) || !isPlainHex(tint)) return null;
  return darkenedText(value, text, tint, TINT_TEXT_TARGET);
}

/**
 * What changes in a tint band's text colours (`TintTextColors`, section-look.ts) for a site's `tokens`: per mode, each of
 * `TINT_TEXT_VARIABLES` that the tint would leave under 4.5:1, as its darkened shade. Nothing for a palette that is readable on
 * its tint, and nothing at all at the default strength (soft or unset: a site that never chose a strength is exactly what it was).
 * A custom percent (`tintPercent`, a number) is judged like medium and strong: it always runs the same search, whatever its value.
 * The dark rule beats the light one, so where only the light mode changes a colour the dark mode restates its own token as written.
 */
export function tintTextColors(tokens: Record<string, { light: string; dark: string }>, strength: TintAmount): TintTextColors {
  const result: TintTextColors = { light: {}, dark: {} };
  if (strength === DEFAULT_TINT_STRENGTH) return result;
  const palettes = { light: resolvePalette(BASE_CSS_TEXT, tokens, "light"), dark: resolvePalette(BASE_CSS_TEXT, tokens, "dark") };
  for (const mode of ["light", "dark"] as const) {
    for (const name of TINT_TEXT_VARIABLES) {
      const shade = tintTextShade(palettes[mode], name, strength);
      if (shade !== null && shade !== palettes[mode].get(name)) result[mode][name] = shade;
    }
  }
  for (const name of Object.keys(result.light)) {
    // The dark value as written (a `var()` or a `color-mix()` too), not only a plain hex: a light shade must never leak into dark mode.
    const own = palettes.dark.get(name);
    if (!(name in result.dark) && own !== undefined) result.dark[name] = own;
  }
  return result;
}

/** The colours a section sits on when the site sets no band: the page and its card surface. */
const DEFAULT_BEHIND = ["background", "surface"];
/** The text colours a section band must keep readable. */
const BAND_TEXT_TOKENS = ["foreground", "muted-foreground"];

/**
 * The section bands (other than the page and its card) a text colour must read on, as plain hex: what a fix of that colour is judged
 * against. A band the page darkens the text for itself (a medium or strong tint) is left out.
 */
function bandBehindValues(palette: Map<string, string>, name: string, bandColors: readonly string[], tintStrength: TintAmount): string[] {
  const values: string[] = [];
  for (const behindName of new Set(bandColors)) {
    if (behindName === "background" || behindName === "surface") continue;
    const shaded = behindName === TINT_COLOR && tintStrength !== DEFAULT_TINT_STRENGTH && TINT_TEXT_VARIABLES.includes(name);
    const value = bandColorValue(palette, behindName, tintStrength);
    if (!shaded && isPlainHex(value)) values.push(value);
  }
  return values;
}

/**
 * The checks of the section look (RS-SITE-LOOK-01), for one mode: the text on each band colour the page may show (`background`
 * and `surface` are already judged by the main loop). The focus's dimming is not judged: a section is dimmed only while it is away
 * from the middle of the window, and the text being read there is always at full strength. The brand colour is judged as the page
 * shows it on the tint: the darkened shade (`tintTextColors`) where the plain colour would fall short.
 */
function bandContrastFailures(palette: Map<string, string>, mode: "light" | "dark", modeLabel: string, bandColors: readonly string[], tintStrength: TintAmount): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  const behindNames = bandColors.length > 0 ? [...new Set(bandColors)] : DEFAULT_BEHIND;
  // The brand colour (headings, links, buttons) is text on the tint too; the other bands' sites are judged as before.
  for (const name of [...BAND_TEXT_TOKENS, TINT_BRAND_VARIABLE]) {
    const plain = palette.get(name) ?? "";
    if (!VALID_HEX.test(plain)) continue;
    for (const behindName of behindNames) {
      if (name === TINT_BRAND_VARIABLE && behindName !== TINT_COLOR) continue;
      const failure = bandPairFailure(palette, mode, modeLabel, name, plain, behindName, bandColors, tintStrength);
      if (failure) failures.push(failure);
    }
  }
  return failures;
}

/** The failure of one text token (`name`, plain colour `plain`) on one band colour, or `undefined` when it reads or the band is the page or its card. */
function bandPairFailure(
  palette: Map<string, string>,
  mode: "light" | "dark",
  modeLabel: string,
  name: string,
  plain: string,
  behindName: string,
  bandColors: readonly string[],
  tintStrength: TintAmount,
): ContrastFailure | undefined {
  const behind = bandColorValue(palette, behindName, tintStrength);
  if (!VALID_HEX.test(behind)) return undefined;
  // On a medium or strong tint the page shows the darker shade (`tintTextColors`) of every text variable that has one.
  const shaded = behindName === TINT_COLOR && tintStrength !== DEFAULT_TINT_STRENGTH && TINT_TEXT_VARIABLES.includes(name);
  const text = shaded ? (tintTextShade(palette, name, tintStrength) ?? plain) : plain;
  const behindLabel = `--${behindName}`;
  if (behindName === "background" || behindName === "surface") return undefined;
  const ratio = contrastRatio(text, behind);
  if (reaches(ratio, 4.5)) return undefined;
  const message = ui("{mode}: --{name} έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.", {
    mode: modeLabel,
    name,
    ratio: formatRatio(ratio, uiLanguage()),
    needed: formatDecimal(4.5, uiLanguage()),
    behind: behindLabel,
  });
  const pageBehinds = [palette.get("background") ?? "", palette.get("surface") ?? ""];
  // The brand colour is judged against the tint its own tone makes (`brandFixAgainstTint`); a shaded tint has no fix for it.
  const fix = name === TINT_BRAND_VARIABLE
    ? (brandFixNeedsTint(bandColors, tintStrength) ? brandFixAgainstTint(palette, mode, plain, pageBehinds, tintStrength) : undefined)
    : bandAwareTextFix(name, mode, plain, pageBehinds, bandBehindValues(palette, name, bandColors, tintStrength));
  return { message, pair: { token: `--${name}`, mode, behind: behindLabel, ratio, minimum: 4.5 }, fix };
}

/** The field outline (`--input`) against the page and its card: a failure for each of the two it does not reach 3:1 on. */
function inputFailures(palette: Map<string, string>, mode: "light" | "dark", modeLabel: string, background: string, surface: string): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  const inputValue = palette.get("input") ?? "";
  const inputMix = parseColorMix(inputValue);
  const inputIsPlainHex = !inputMix && VALID_HEX.test(inputValue);
  if (!inputMix && !inputIsPlainHex) return failures;
  for (const behind of [background, surface]) {
    const composited = inputMix ? compositeOver(inputMix.color, inputMix.percent, behind) : inputValue;
    const ratio = contrastRatio(composited, behind);
    if (reaches(ratio, 3)) continue;
    const behindName = behind === background ? "--background" : "--surface";
    const message = ui("{mode}: το περίγραμμα πεδίων (--input) έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.", {
      mode: modeLabel,
      ratio: formatRatio(ratio, uiLanguage()),
      needed: formatDecimal(3, uiLanguage()),
      behind: behindName,
    });
    const fix = outlineFix(mode, inputValue, inputMix, [background, surface]);
    failures.push({ message, pair: { token: "--input", mode, behind: behindName, ratio, minimum: 3 }, fix });
  }
  return failures;
}

/** The error colour (`--destructive`) against the page and its card: a failure for each of the two it does not reach 4.5:1 on. */
function destructiveFailures(palette: Map<string, string>, mode: "light" | "dark", modeLabel: string, background: string, surface: string): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  const destructive = palette.get("destructive") ?? "";
  if (!VALID_HEX.test(destructive)) return failures;
  const fix = textColorFix("destructive", mode, destructive, [background, surface]);
  for (const behind of [background, surface]) {
    const ratio = contrastRatio(destructive, behind);
    if (reaches(ratio, 4.5)) continue;
    const behindName = behind === background ? "--background" : "--surface";
    const message = ui("{mode}: το χρώμα σφάλματος (--destructive) έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.", {
      mode: modeLabel,
      ratio: formatRatio(ratio, uiLanguage()),
      needed: formatDecimal(4.5, uiLanguage()),
      behind: behindName,
    });
    failures.push({ message, pair: { token: "--destructive", mode, behind: behindName, ratio, minimum: 4.5 }, fix });
  }
  return failures;
}

/** One text token (`name`, colour `value`) against the page and its card: a failure for each of the two it does not reach 4.5:1 on. */
function pageTextFailures(
  name: string,
  value: string,
  mode: "light" | "dark",
  modeLabel: string,
  background: string,
  surface: string,
  fix: ContrastFailure["fix"],
): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  for (const behind of [background, surface]) {
    const ratio = contrastRatio(value, behind);
    if (reaches(ratio, 4.5)) continue;
    const behindName = behind === background ? "--background" : "--surface";
    const message = ui("{mode}: --{name} έχει αντίθεση {ratio}:1 πάνω σε {behind} — χρειάζεται τουλάχιστον {needed}:1.", {
      mode: modeLabel,
      name,
      ratio: formatRatio(ratio, uiLanguage()),
      needed: formatDecimal(4.5, uiLanguage()),
      behind: behindName,
    });
    failures.push({ message, pair: { token: `--${name}`, mode, behind: behindName, ratio, minimum: 4.5 }, fix });
  }
  return failures;
}

/**
 * The live, in-browser counterpart to `contrast.test.ts`'s three named
 * checks (input-boundary 3:1, destructive-text 4.5:1, body-text 4.5:1) —
 * same thresholds, same token roles, but run against a *draft*
 * `theme.tokens` on every edit (plan 15 task 11), not just this site's
 * committed `content.json` at test time. `contrast.test.ts` still owns the
 * build-time guard against instance #1's actual palette; this does not
 * replace it, it gives an operator the same feedback before they ever
 * commit anything.
 *
 * Silently skips a check whose relevant base token an operator's override
 * turned into something unparseable (a non-hex `--background`, say) rather
 * than throwing — the schema's own `TOKEN_VALUE` regex is what rejects a
 * genuinely dangerous value; this only ever *adds* warnings, it never
 * replaces that validation. A `#…` colour CSS cannot read is reported once,
 * on its own (`invalidColorFailures`), and the pairs it is part of are skipped.
 *
 * `bandColors` (`resolveSectionBackground(theme)?.colors`) and `tintStrength` (`resolveTintAmount`: a keyword or a custom percent) add the section look's checks (`bandContrastFailures`); without
 * it the result is exactly what it was.
 */
export function validateThemeContrast(
  tokens: Record<string, { light: string; dark: string }>,
  bandColors: readonly string[] = [],
  tintStrength: TintAmount = DEFAULT_TINT_STRENGTH,
): ContrastFailure[] {
  const failures: ContrastFailure[] = invalidColorFailures(tokens);

  for (const mode of ["light", "dark"] as const) {
    const palette = resolvePalette(BASE_CSS_TEXT, tokens, mode);
    const modeLabel = ui(MODE_LABEL_EL[mode]);
    const background = palette.get("background") ?? "";
    const surface = palette.get("surface") ?? "";
    if (!VALID_HEX.test(background) || !VALID_HEX.test(surface)) continue;

    failures.push(...inputFailures(palette, mode, modeLabel, background, surface));
    failures.push(...destructiveFailures(palette, mode, modeLabel, background, surface));

    for (const name of ["foreground", "muted-foreground", "gold"]) {
      const value = palette.get(name) ?? "";
      if (!VALID_HEX.test(value)) continue;
      const fix = BAND_TEXT_TOKENS.includes(name)
        ? bandAwareTextFix(name, mode, value, [background, surface], bandBehindValues(palette, name, bandColors, tintStrength))
        : brandOrTextFix(name, palette, mode, value, [background, surface], bandColors, tintStrength);
      failures.push(...pageTextFailures(name, value, mode, modeLabel, background, surface, fix));
    }

    if (bandColors.length > 0) failures.push(...bandContrastFailures(palette, mode, modeLabel, bandColors, tintStrength));
  }

  return failures;
}

/* ---- Text on a background built from the theme (plan 62: the section and box background presets) ---- */

/** WCAG AA for normal text. */
export const NORMAL_TEXT_MINIMUM = 4.5;
/** A field's outline against what is behind it (WCAG 1.4.11). */
export const BOUNDARY_MINIMUM = 3;
/** The body weight up to which the text counts as light (Manrope Light, 300, on dr-deigmatias). */
const LIGHT_TEXT_WEIGHT_MAX = 300;
/** What light body text is held to on this engine's sites: thin strokes need more contrast than AA's 4.5:1. */
export const LIGHT_TEXT_MINIMUM = 7;

/** A colour role that must stay readable on a background, and the ratio it needs. */
export interface TextNeed {
  token: string;
  minimum: number;
}

/**
 * The roles a section's content is drawn in, with the ratio each needs: the body text and the secondary text (7:1
 * when the body weight is light, else 4.5:1), the accent of kickers and links and the error text (4.5:1), and a form
 * field's outline (3:1). Headings are drawn in the body text colour, so their 3:1 is met whenever the body's is.
 */
export function textNeeds(bodyWeight: number | undefined): TextNeed[] {
  const isLight = bodyWeight !== undefined && bodyWeight <= LIGHT_TEXT_WEIGHT_MAX;
  const body = isLight ? LIGHT_TEXT_MINIMUM : NORMAL_TEXT_MINIMUM;
  return [
    { token: "foreground", minimum: body },
    { token: "muted-foreground", minimum: body },
    { token: "gold", minimum: NORMAL_TEXT_MINIMUM },
    { token: "destructive", minimum: NORMAL_TEXT_MINIMUM },
    { token: "input", minimum: BOUNDARY_MINIMUM },
  ];
}

/** One role that does not reach its ratio on one background colour. */
interface StopShortfall {
  token: string;
  stop: string;
  ratio: number;
  minimum: number;
}

/**
 * A role's colour as drawn over `behind`: a plain hex as it is, a `color-mix(… transparent)` composited over it;
 * null when the value is neither (a hand-edited token the check cannot read).
 */
export function drawnColor(palette: Map<string, string>, token: string, behind: string): string | null {
  const value = palette.get(token)?.trim() ?? "";
  if (VALID_HEX.test(value) && value.length !== 5 && value.length !== 9) return value;
  const mix = parseColorMix(value);
  return mix ? compositeOver(mix.color, mix.percent, behind) : null;
}

/** How many colours between two stops of a gradient are checked as well (the browser blends them in sRGB). */
const GRADIENT_SAMPLES_BETWEEN = 3;

/**
 * Every colour a background passes through, as checked: each stop, and evenly spaced colours between two stops
 * (a flat background is one stop). Stops are 6-digit hex colours.
 */
export function gradientColors(stops: readonly string[]): string[] {
  const colors: string[] = [];
  stops.forEach((stop, index) => {
    if (index > 0) {
      const previous = stops[index - 1];
      for (let step = 1; step <= GRADIENT_SAMPLES_BETWEEN; step += 1) {
        const percent = (100 * step) / (GRADIENT_SAMPLES_BETWEEN + 1);
        colors.push(compositeOver(stop, percent, previous));
      }
    }
    colors.push(stop);
  });
  return colors;
}

/**
 * The first role of `needs` that misses its ratio on some colour of the background `stops` (each stop of a
 * gradient and the colours between them, `gradientColors`), or null when every one reads. A role the check
 * cannot read is skipped, as `validateThemeContrast` does.
 */
export function stopsShortfall(palette: Map<string, string>, stops: readonly string[], needs: readonly TextNeed[]): StopShortfall | null {
  for (const stop of gradientColors(stops)) {
    for (const need of needs) {
      const color = drawnColor(palette, need.token, stop);
      if (!color) continue;
      const ratio = contrastRatio(color, stop);
      if (!reaches(ratio, need.minimum)) return { token: need.token, stop, ratio, minimum: need.minimum };
    }
  }
  return null;
}
