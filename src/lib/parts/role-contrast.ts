import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { compositeOver, contrastRatio, parseColorMix, resolvePalette, stopsShortfall, textNeeds } from "@/lib/contrast";
import { isPresetTone, type PresetTone } from "@/lib/tone";
import { toneStops } from "@/lib/tone-colors";
import type { Part } from "./schema";
import type { Background, TextColor } from "./tokens";
import { childrenOf } from "./tree-edit";

/*
 * Which colour-role choices the «Σύνθεση» editor offers (plan 42 phase 2, §2.5 "Contrast", D3): only a pair of
 * theme roles that reaches 4.5:1 (3:1 for large text and icons) in BOTH the light and the dark theme of the site.
 * Pure: it reads the site's `theme.tokens` over the base palette (`resolvePalette`, the style editor's own check),
 * and returns why a choice fails, so the editor shows it disabled with that reason.
 *
 * A stored choice may stop reading well later — a palette change, «Τυχαία παραλλαγή», a library component put into a
 * site with other colours (sale audit D5) — so `treeContrastProblems` checks a whole tree again: the editor marks
 * such a part «Σφάλμα», and the publish check refuses it.
 */

type ThemeTokens = Record<string, { light: string; dark: string }>;

/** A background that paints one theme colour role (the presets built from the site's colours paint a mix). */
type RoleBackground = Exclude<Background, "none" | PresetTone>;

/** The palette variable each background role paints (`style-classes.ts` `BACKGROUND`); `none` keeps what is behind. */
const BACKGROUND_TOKEN: Record<RoleBackground, string> = {
  page: "background",
  surface: "surface",
  subtle: "muted",
  accent: "gold",
};

/** The text colour each background picks for itself (`BACKGROUND`: the on-surface or on-accent colour). */
const TEXT_ON_BACKGROUND: Record<Exclude<Background, "none">, string> = {
  page: "foreground",
  surface: "foreground",
  subtle: "foreground",
  accent: "primary-foreground",
  tint: "foreground",
  fade: "foreground",
  glow: "foreground",
};

/** The palette variable of a chosen text colour (`TEXT_COLOR`). */
const TEXT_COLOR_TOKEN: Record<Exclude<TextColor, "auto">, string> = {
  muted: "muted-foreground",
  accent: "gold",
};

/** WCAG AA: normal text, and large text or an icon. */
const NORMAL_TEXT_RATIO = 4.5;
const LARGE_TEXT_RATIO = 3;

/** Why a colour choice is not offered: the theme where it fails, its ratio and the ratio it needs. */
export interface ContrastShortfall {
  mode: "light" | "dark";
  ratio: number;
  needed: number;
}

/** A role's colour as a hex in `mode`, composited over the page when it is a `color-mix`; null if unreadable. */
function roleHex(palette: Map<string, string>, token: string): string | null {
  const value = palette.get(token)?.trim() ?? "";
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(value)) return value;
  const mix = parseColorMix(value);
  const page = palette.get("background")?.trim() ?? "";
  if (mix && /^#[0-9a-f]{6}$/i.test(page)) return compositeOver(mix.color, mix.percent, page);
  return null;
}

/**
 * The first theme where colour `text` on `behind` stays under `needed`, or null when both themes reach it. A colour
 * the check cannot read (a hand-edited token) is not refused here: the style editor's own check reports it.
 */
function pairShortfall(tokens: ThemeTokens, text: string, behind: string, needed: number): ContrastShortfall | null {
  for (const mode of ["light", "dark"] as const) {
    const palette = resolvePalette(BASE_CSS_TEXT, tokens, mode);
    const textHex = roleHex(palette, text);
    const behindHex = roleHex(palette, behind);
    if (!textHex || !behindHex) continue;
    const ratio = contrastRatio(textHex, behindHex);
    if (ratio < needed) return { mode, ratio, needed };
  }
  return null;
}

/**
 * The first theme where colour `text` misses `needed` on some colour of a preset background (each stop of its
 * gradient and the colours between them), at the strength the preset takes for the site (`tone-colors.ts`).
 */
function presetShortfall(tokens: ThemeTokens, text: string, preset: PresetTone, needed: number): ContrastShortfall | null {
  for (const mode of ["light", "dark"] as const) {
    const stops = toneStops(tokens, preset, mode, textNeeds(undefined));
    if (!stops) continue;
    const shortfall = stopsShortfall(resolvePalette(BASE_CSS_TEXT, tokens, mode), stops, [{ token: text, minimum: needed }]);
    if (shortfall) return { mode, ratio: shortfall.ratio, needed };
  }
  return null;
}

/** Colour `text` on a background (a role or a preset): the first theme where it misses `needed`, or null. */
function onBackgroundShortfall(tokens: ThemeTokens, text: string, background: Exclude<Background, "none">, needed: number): ContrastShortfall | null {
  if (isPresetTone(background)) return presetShortfall(tokens, text, background, needed);
  return pairShortfall(tokens, text, BACKGROUND_TOKEN[background], needed);
}

/** Why a box's background role is not offered: the text colour it brings does not read on it. */
export function backgroundShortfall(tokens: ThemeTokens, background: Background): ContrastShortfall | null {
  if (background === "none") return null;
  return onBackgroundShortfall(tokens, TEXT_ON_BACKGROUND[background], background, NORMAL_TEXT_RATIO);
}

/**
 * Why a text or icon colour is not offered on the background it sits on (`behind`, the nearest box's own role, or
 * "page"). `large`: a title, a subtitle or an icon (3:1). On an accent box the text always takes the on-accent
 * colour, so only «auto» is offered there.
 */
export function textColorShortfall(tokens: ThemeTokens, color: TextColor, behind: Background, large: boolean): ContrastShortfall | "on-accent" | null {
  if (color === "auto") return null;
  if (behind === "accent") return "on-accent";
  const backgroundRole = behind === "none" ? "page" : behind;
  return onBackgroundShortfall(tokens, TEXT_COLOR_TOKEN[color], backgroundRole, large ? LARGE_TEXT_RATIO : NORMAL_TEXT_RATIO);
}

/** Whether a part's text counts as large (3:1): a title, a subtitle or an icon. */
export function isLargeText(part: Part): boolean {
  return part.kind === "icon" || (part.kind === "text" && (part.props.role === "title" || part.props.role === "subtitle"));
}

/** Why a stored colour choice of a part does not read: its box's background, or its text colour on what is behind. */
export interface PartContrastProblem {
  field: "background" | "text-color";
  shortfall: ContrastShortfall | "on-accent";
}

/** The contrast problem of one part's own colours, on the background `behind` it (the nearest box's, else the page). */
function partContrastProblem(tokens: ThemeTokens, part: Part, behind: Background): PartContrastProblem | null {
  if (part.kind === "box") {
    const background = part.style?.background;
    const shortfall = background ? backgroundShortfall(tokens, background) : null;
    return shortfall ? { field: "background", shortfall } : null;
  }
  if (part.kind !== "text" && part.kind !== "rich" && part.kind !== "icon") return null;
  const color = part.style?.textColor ?? "auto";
  const shortfall = textColorShortfall(tokens, color, behind, isLargeText(part));
  return shortfall ? { field: "text-color", shortfall } : null;
}

/** Every part of the tree whose stored colours do not read in the site's theme now, by id, in document order. */
export function treeContrastProblems(tokens: ThemeTokens, root: Part): Map<string, PartContrastProblem> {
  const problems = new Map<string, PartContrastProblem>();
  const walk = (part: Part, behind: Background) => {
    const problem = partContrastProblem(tokens, part, behind);
    if (problem) problems.set(part.id, problem);
    const own = part.kind === "box" ? part.style?.background : undefined;
    const inside = own && own !== "none" ? own : behind;
    for (const child of childrenOf(part)) walk(child, inside);
  };
  walk(root, "page");
  return problems;
}
