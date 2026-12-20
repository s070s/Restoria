import { resolveKeyword } from "./keyword";

/**
 * A section's background tone (plan 34, DESIGN §5.1): `plain` (the page background) or `surface` (the tinted
 * band some sections draw today with a hard-coded `bg-surface`). Each section picks its own default — the one
 * that renders today's markup — so the class strings stay literal for Tailwind.
 *
 * Plan 62 adds three presets built from the site's own colours (`PRESET_TONES`): «Απαλό χρώμα» (a wash of the
 * accent over the page), «Ήπια διαβάθμιση» (the page fading into the surface) and «Χρωματική διαβάθμιση» (the
 * page fading into a wash of the accent). Their colours are CSS variables the theme stylesheet defines for a site
 * that uses them (`tone-colors.ts`), at the strongest strength that keeps every text readable in the light and the
 * dark theme; without that stylesheet each falls back to the surface colour.
 */
export const SECTION_TONES = ["plain", "surface", "tint", "fade", "glow"] as const;

export type SectionTone = (typeof SECTION_TONES)[number];

/** The tones built from the site's colours (plan 62), each drawn with a CSS variable of `tone-colors.ts`. */
export const PRESET_TONES = ["tint", "fade", "glow"] as const satisfies readonly SectionTone[];

export type PresetTone = (typeof PRESET_TONES)[number];

/** The section prop of the fabric grain (RS-UI-GRAIN, `section-grain.ts`). */
export const GRAIN_PROP = "grain";
/** The flat colour backgrounds that can carry the grain; the gradients and «Χωρίς φόντο» cannot. */
export const GRAIN_TONES = ["surface", "tint"] as const satisfies readonly SectionTone[];

/** The CSS variable each preset reads (`tone-colors.ts` writes it into the theme stylesheet). */
export const TONE_VARIABLE: Record<PresetTone, string> = {
  tint: "--tone-tint",
  fade: "--tone-fade",
  glow: "--tone-glow",
};

/*
 * Literal class strings, so Tailwind finds each one by scanning this file. A gradient runs between two colours of the
 * same family, so every colour it passes through lies between them; `tone-colors.ts` checks the text on both stops
 * and on colours between them.
 */
const TONE_CLASS: Record<SectionTone, string> = {
  plain: "",
  surface: "bg-surface",
  tint: "bg-[color:var(--tone-tint,var(--surface))]",
  fade: "bg-[image:linear-gradient(to_bottom,var(--background),var(--tone-fade,var(--surface)))]",
  glow: "bg-[image:linear-gradient(to_bottom_right,var(--background),var(--tone-glow,var(--surface)))]",
};

/** The class a tone adds to the section's wrapper (`""` for plain). */
export function toneClass(tone: SectionTone): string {
  return TONE_CLASS[tone];
}

/** Whether a value names one of the presets built from the site's colours. */
export function isPresetTone(value: unknown): value is PresetTone {
  return (PRESET_TONES as readonly unknown[]).includes(value);
}

/** A stored `tone` prop, or the section's own default for anything else. */
export function resolveTone(value: unknown, fallback: SectionTone): SectionTone {
  return resolveKeyword(value, SECTION_TONES, fallback);
}
