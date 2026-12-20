import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { compositeOver, contrastRatio, drawnColor, resolvePalette, stopsShortfall, textNeeds, type TextNeed } from "@/lib/contrast";
import { HERO_COLOR_FILL_PROP } from "@/lib/doctor-hero";
import type { Content } from "@/lib/schema";
import { isPresetTone, PRESET_TONES, TONE_VARIABLE, type PresetTone } from "@/lib/tone";

/*
 * The background presets built from each site's own colours (plan 62 item 10): «Απαλό χρώμα», «Ήπια διαβάθμιση»
 * and «Χρωματική διαβάθμιση», for a section («Φόντο ενότητας», `tone.ts`) and a «Σύνθεση» box («Φόντο»). Each is a
 * mix of two of the site's colour roles; how strong the mix is, is worked out for the site: the strongest strength,
 * up to the preset's own, at which every text role still reads on every colour of the background (`contrast.ts`
 * `stopsShortfall`: 4.5:1, 7:1 for light body text, 3:1 for a field's outline), in the light and the dark theme
 * apart. The theme stylesheet then carries one CSS variable per preset the site uses (`toneStyleSheet`), as a
 * `color-mix()` of the site's own variables, so a later palette change needs only a rebuild. A site that uses no
 * preset gets no variable at all: its pages stay byte for byte what they were.
 */

type Theme = Pick<Content["theme"], "tokens" | "textStyles">;
type ThemeTokens = Content["theme"]["tokens"];
type Mode = "light" | "dark";

const MODES: readonly Mode[] = ["light", "dark"];

/** How a preset is mixed: `base` (where the strength 0 leaves it) with `color` at up to `maxPercent`. */
interface ToneRecipe {
  /** The role the mix starts from, and the first stop of a gradient. */
  base: string;
  /** The role mixed into the base. */
  color: string;
  /** The strength the preset is designed with: a light wash, never a block of colour. */
  maxPercent: number;
  /** A gradient from the base to the mix (true), or the mix alone (false). */
  gradient: boolean;
}

export const TONE_RECIPES: Readonly<Record<PresetTone, ToneRecipe>> = {
  tint: { base: "background", color: "gold", maxPercent: 8, gradient: false },
  fade: { base: "background", color: "surface", maxPercent: 100, gradient: true },
  glow: { base: "background", color: "gold", maxPercent: 14, gradient: true },
};

/** The site's palette in one theme: the base palette with its `theme.tokens` over it. */
function paletteOf(tokens: ThemeTokens, mode: Mode): Map<string, string> {
  return resolvePalette(BASE_CSS_TEXT, tokens, mode);
}

/** The colour of a role as a hex over the page, or null when the check cannot read it. */
function roleColor(palette: Map<string, string>, token: string): string | null {
  const page = drawnColor(palette, "background", "#ffffff");
  if (!page) return null;
  return drawnColor(palette, token, page);
}

/** The background's colours at `percent`: its one colour, or the two stops of its gradient. */
function stopsAt(recipe: ToneRecipe, base: string, color: string, percent: number): string[] {
  const mixed = compositeOver(color, percent, base);
  return recipe.gradient ? [base, mixed] : [mixed];
}

/**
 * The needs as this background is held to them: a role that already misses its ratio on the base colour (a site
 * whose own page is under it — the style editor reports that) is held to what the base gives, so a preset never
 * makes a text harder to read than the plain page or surface it starts from.
 */
function needsOnBase(palette: Map<string, string>, base: string, needs: readonly TextNeed[]): TextNeed[] {
  return needs.map((need) => {
    const color = drawnColor(palette, need.token, base);
    if (!color) return need;
    return { token: need.token, minimum: Math.min(need.minimum, contrastRatio(color, base)) };
  });
}

/**
 * The strongest strength (0 to the preset's own) at which every role of `needs` reads on every colour of the preset
 * in `mode`; 0 (the base colour alone) when the site's colours cannot be read.
 */
export function toneStrength(tokens: ThemeTokens, tone: PresetTone, mode: Mode, needs: readonly TextNeed[]): number {
  const recipe = TONE_RECIPES[tone];
  const palette = paletteOf(tokens, mode);
  const base = roleColor(palette, recipe.base);
  const color = roleColor(palette, recipe.color);
  if (!base || !color) return 0;
  const heldTo = needsOnBase(palette, base, needs);
  for (let percent = recipe.maxPercent; percent > 0; percent -= 1) {
    if (!stopsShortfall(palette, stopsAt(recipe, base, color, percent), heldTo)) return percent;
  }
  return 0;
}

/** The colours a preset draws in `mode` at its strength for the site (hex), or null when they cannot be read. */
export function toneStops(tokens: ThemeTokens, tone: PresetTone, mode: Mode, needs: readonly TextNeed[]): string[] | null {
  const recipe = TONE_RECIPES[tone];
  const palette = paletteOf(tokens, mode);
  const base = roleColor(palette, recipe.base);
  const color = roleColor(palette, recipe.color);
  if (!base || !color) return null;
  return stopsAt(recipe, base, color, toneStrength(tokens, tone, mode, needs));
}

/** The roles a site's text is held to: the light-text ratio when its body text style is light. */
export function siteTextNeeds(theme: Pick<Content["theme"], "textStyles">): TextNeed[] {
  return textNeeds(theme.textStyles.body?.weight);
}

/** The CSS value of a preset's variable at `percent`: a mix of the site's own variables. */
function toneValue(tone: PresetTone, percent: number): string {
  const recipe = TONE_RECIPES[tone];
  return `color-mix(in srgb, var(--${recipe.color}) ${percent}%, var(--${recipe.base}))`;
}

/** One theme's declarations, one per preset, in `PRESET_TONES` order. */
function declarations(theme: Theme, tones: readonly PresetTone[], mode: Mode): string[] {
  const needs = siteTextNeeds(theme);
  return tones.map((tone) => `${TONE_VARIABLE[tone]}:${toneValue(tone, toneStrength(theme.tokens, tone, mode, needs))}`);
}

/**
 * The theme stylesheet's part for the presets `used` (in any order, repeats allowed): their variables at the site's
 * strengths, the dark theme's in a `prefers-color-scheme` block when they differ — or "" when none is used.
 * The same `:root:root` selector as `themeStyleSheet` (`theme.ts`), so it wins over `globals.css` likewise.
 */
export function toneStyleSheet(theme: Theme, used: Iterable<PresetTone>): string {
  const wanted = new Set(used);
  const tones = PRESET_TONES.filter((tone) => wanted.has(tone));
  if (tones.length === 0) return "";
  const [light, dark] = MODES.map((mode) => declarations(theme, tones, mode));
  let css = `:root:root{${light.join(";")}}`;
  if (dark.join(";") !== light.join(";")) css += `@media (prefers-color-scheme: dark){:root:root{${dark.join(";")}}}`;
  return css;
}

/**
 * The keys a preset is stored under: a section's `tone`, a «Σύνθεση» box's `background`, and the first screen's
 * «Απαλό χρώμα» (`colorFill`, RS-UI-S24), which is drawn with the same `--tone-tint`, so its variable is written the same
 * way. Its other value, `strong`, is no preset tone, so `isPresetTone` skips it.
 */
const PRESET_KEYS = new Set(["tone", "background", HERO_COLOR_FILL_PROP]);

/** Adds every preset stored under `tone` or `background` anywhere inside `value` to `found`. */
function collectPresets(value: unknown, found: Set<PresetTone>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectPresets(item, found);
    return;
  }
  if (value === null || typeof value !== "object") return;
  for (const [key, inner] of Object.entries(value)) {
    if (PRESET_KEYS.has(key) && isPresetTone(inner)) found.add(inner);
    else collectPresets(inner, found);
  }
}

/**
 * The presets the site's pages and shared blocks (the «Σύνθεση» components among them) use. Read from the stored
 * values, whatever the section, so a new section with a «Φόντο ενότητας» needs nothing here. A stored value that
 * nothing draws (a hidden section) only adds an unused variable.
 */
export function usedPresetTones(content: Pick<Content, "pages" | "blocks">): Set<PresetTone> {
  const found = new Set<PresetTone>();
  collectPresets(content.pages, found);
  collectPresets(content.blocks, found);
  return found;
}
