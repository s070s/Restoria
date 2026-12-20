/**
 * Hex/HSL conversion and the "auto dark" heuristic the style editor offers
 * when an operator sets a light token value with no dark counterpart yet
 * (plan 15 task 11). Separate from `@/lib/contrast` on purpose: that module
 * is WCAG math with no opinion on what a *good* color is, whereas this is a
 * starting-point guess a human is expected to look at and, often, override —
 * `validateThemeContrast` (contrast.ts) is what actually decides whether a
 * pair is legible, not this heuristic.
 */
import { parseColorMix } from "@/lib/contrast";

/** A hex colour CSS reads: `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`. */
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Whether `value` is a hex colour CSS can read (`#NaNNaNNaN` is not). */
export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value.trim());
}

/** A valid hex colour in long, lower-case form: `#abc` → `#aabbcc`, `#abcd` → `#aabbccdd`. */
function longHex(hex: string): string {
  const digits = hex.trim().slice(1).toLowerCase();
  const long = digits.length <= 4 ? [...digits].map((digit) => digit + digit).join("") : digits;
  return `#${long}`;
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function hexToHsl(hex: string): Hsl {
  const full = longHex(hex).slice(1);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: Math.round(l * 100) };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;

  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sN = s / 100;
  const lN = l / 100;
  const c = (1 - Math.abs(2 * lN - 1)) * sN;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lN - c / 2;
  let [r, g, b] = [0, 0, 0];
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];

  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * A first-pass dark counterpart for a light color value: same hue and
 * saturation, inverted perceived lightness, clamped away from pure
 * black/white so the result stays a color rather than a degenerate grey.
 * Not a contrast guarantee — `validateThemeContrast` is what actually
 * checks that, on the value the operator ends up with after adjusting this.
 */
export function autoDarkVariant(lightHex: string): string {
  // Not a hex colour: nothing to invert, and guessing would write «#NaNNaNNaN» (audit 38 THEME-03).
  if (!isHexColor(lightHex)) return lightHex;
  const long = longHex(lightHex);
  const hsl = hexToHsl(long);
  const invertedL = Math.min(95, Math.max(5, 100 - hsl.l));
  // An alpha part (`#rrggbbaa`) is kept as it was.
  return hslToHex({ h: hsl.h, s: hsl.s, l: invertedL }) + long.slice(7);
}

/** `color-mix(in srgb, <color> <percent>%, transparent)`, the form the palette and the style kits write. */
export function colorMix(color: string, percent: number): string {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

/** What the Στυλ tab's colour pickers show of a token value. */
interface TokenColor {
  /** The colour as `#rrggbb`, the only form `<input type="color">` takes. */
  picker: string;
  /** For a `color-mix` value, its strength in percent (kept when another colour is picked); else `null`. */
  percent: number | null;
}

/**
 * The colour inside a token value — a hex colour, or the colour of a `color-mix(in srgb, #hex N%, transparent)` —
 * or `null` when the value is something a colour picker cannot show (a length, an invalid hex). Without this a
 * picker showed black for the kits' mixes and replaced the mix with a solid colour when touched (THEME-04).
 */
export function tokenColor(value: string): TokenColor | null {
  if (isHexColor(value)) return { picker: longHex(value).slice(0, 7), percent: null };
  const mix = parseColorMix(value);
  if (!mix || !isHexColor(mix.color)) return null;
  return { picker: longHex(mix.color).slice(0, 7), percent: mix.percent };
}

/** `value` with its colour replaced by `picked` (`#rrggbb`): a mix keeps its percent, a hex its alpha part. */
export function withPickedColor(value: string, picked: string): string {
  const mix = parseColorMix(value);
  if (mix) return colorMix(picked, mix.percent);
  if (!isHexColor(value)) return picked;
  return picked + longHex(value).slice(7);
}

/**
 * The «↻ αυτόματο σκοτεινό» guess for a light token value: `autoDarkVariant` of a hex colour, or of a mix's colour
 * with the mix's percent kept; `null` for a value that holds no colour to invert (the button is then hidden).
 */
export function autoDarkValue(lightValue: string): string | null {
  if (isHexColor(lightValue)) return autoDarkVariant(lightValue);
  const mix = parseColorMix(lightValue);
  if (!mix || !isHexColor(mix.color)) return null;
  return colorMix(autoDarkVariant(mix.color), mix.percent);
}
