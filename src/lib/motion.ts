/**
 * The motion of a site (DRK1112): `theme.motion.level`, as keyword list, resolver and one stylesheet.
 *
 * Three levels: `off` (nothing moves), `calm` (clearly seen but unhurried, once: the set the Doctor's site gets) and
 * `lively` (bigger and slower than calm). Both of them fade photos and the page in. A missing level is none of them: it
 * means the engine's values from before levels existed, untouched, so `motionStyleSheet` returns `""` and no attribute is written.
 *
 * The level reaches the page two ways, both written once from here:
 * - `data-motion="<level>"` on `<html>` (`motionAttribute`), for CSS that selects on the level;
 * - CSS variables on `:root` (`motionStyleSheet`), which `.reveal-in`, the hover rules and the hero's welcome read.
 *   The values are in `MOTION_VALUES`; a variable is a distance, a duration or a stagger step, never a colour.
 * The rules that read them are `globals.css` (the entrance, the lift of cards and buttons, the top section's welcome, the
 * phone menu, the menu bar's shadow, the photo fade and the page fade) and `reveal.tsx` (the gap between
 * neighbours' entrances); the markdown for the Owner is `docs/owner/MOTION-AUDIT/`. This file moves nothing itself.
 * Reduced motion is a CSS media query over those rules, not a level: a visitor who asks for less motion gets none
 * whatever the level says. «Off» (the level, or one section's `motion`) switches the movement off inside it.
 *
 * One section can opt out: `InlineSection.motion: "off"` (`sectionMotionOff`). The file holds no Greek text and no
 * import but a type, because `schema.ts` imports its keyword list.
 */
import type { ComponentAnimations } from "@/lib/animation/schema";

export const MOTION_LEVELS = ["off", "calm", "lively"] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];

/** `theme.motion` as the document stores it: the level, and the site defaults per component kind (RS-ANIM-02). */
export interface ThemeMotion {
  level?: MotionLevel;
  /** Milliseconds added to every entrance that sets no duration of its own (RS-SITE-LOOK-01): 0 to `ENTER_EXTRA_MAX` in steps of `ENTER_EXTRA_STEP`. */
  enterExtra?: number;
  components?: ComponentAnimations;
}

export const ENTER_EXTRA_MAX = 1000;
export const ENTER_EXTRA_STEP = 50;
/** The entrance's length before levels existed (`globals.css`, `css-enter.ts` fall back to it), the base a site with no level adds `enterExtra` to. */
const ENGINE_REVEAL_DURATION_MS = 700;

/** Whether `value` is a valid `enterExtra`: a whole multiple of the step from 0 to the maximum. */
export function isEnterExtra(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= ENTER_EXTRA_MAX && value % ENTER_EXTRA_STEP === 0;
}

/** What a theme reads here; the whole `theme` fits. */
export interface MotionTheme {
  motion?: ThemeMotion;
}

/** The attribute on `<html>` that carries the level. */
export const MOTION_ATTRIBUTE = "data-motion";

/** The CSS variables of a level, in the order they are written. */
export const MOTION_VARIABLE_NAMES = [
  /** How far a block rises while it fades in on scroll (`.reveal-in`), and how long that takes. */
  "--motion-reveal-distance",
  "--motion-reveal-duration",
  /** The gap between neighbouring cards' entrances (the delay step; the count is capped by `reveal.tsx`). */
  "--motion-stagger",
  /** How far a card or button lifts under the pointer or the keyboard, and how long that takes. */
  "--motion-lift-distance",
  "--motion-lift-duration",
  /** The top section's soft welcome: how far the specialty and buttons rise while they fade in, and how long. */
  "--motion-welcome-distance",
  "--motion-welcome-duration",
  /** A photo's fade as it scrolls into view (calm and lively; it follows the scroll position, so the CSS is gated on the level and does not read the number), and the page's fade when it is drawn. 0ms = none. */
  "--motion-image-fade",
  "--motion-page-fade",
] as const;
type MotionVariableName = (typeof MOTION_VARIABLE_NAMES)[number];

/**
 * The values per level. The entrance before levels existed was 32 px over 0.7 s (`globals.css`, the fallbacks of
 * `.reveal-pending` and `.reveal-in`, kept for a site that sets no level). The first calm set (12 px over 450 ms) was
 * smaller than that and nobody saw a difference (DRK1113), so now: `calm` is 28 px over 750 ms, cards 90 ms apart, a 4 px
 * lift over 220 ms, a welcome of 18 px over 700 ms, a 500 ms photo fade and a 250 ms page fade: clearly seen, still unhurried
 * and professional; `lively` is clearly more again (48 px over 900 ms, 120 ms apart, a 6 px lift over 240 ms, a welcome
 * of 28 px over 850 ms, a 650 ms photo fade, a 320 ms page fade); `off` is zero everywhere.
 */
export const MOTION_VALUES: Readonly<Record<MotionLevel, Readonly<Record<MotionVariableName, string>>>> = {
  off: {
    "--motion-reveal-distance": "0px",
    "--motion-reveal-duration": "0ms",
    "--motion-stagger": "0ms",
    "--motion-lift-distance": "0px",
    "--motion-lift-duration": "0ms",
    "--motion-welcome-distance": "0px",
    "--motion-welcome-duration": "0ms",
    "--motion-image-fade": "0ms",
    "--motion-page-fade": "0ms",
  },
  calm: {
    "--motion-reveal-distance": "28px",
    "--motion-reveal-duration": "750ms",
    "--motion-stagger": "90ms",
    "--motion-lift-distance": "4px",
    "--motion-lift-duration": "220ms",
    "--motion-welcome-distance": "18px",
    "--motion-welcome-duration": "700ms",
    "--motion-image-fade": "500ms",
    "--motion-page-fade": "250ms",
  },
  lively: {
    "--motion-reveal-distance": "48px",
    "--motion-reveal-duration": "900ms",
    "--motion-stagger": "120ms",
    "--motion-lift-distance": "6px",
    "--motion-lift-duration": "240ms",
    "--motion-welcome-distance": "28px",
    "--motion-welcome-duration": "850ms",
    "--motion-image-fade": "650ms",
    "--motion-page-fade": "320ms",
  },
};

/** The level a theme names, or `null` when it names none (no `motion`, no `level`, or a value that is not a level). */
export function resolveMotionLevel(theme: MotionTheme): MotionLevel | null {
  const level: unknown = theme.motion?.level;
  return typeof level === "string" && (MOTION_LEVELS as readonly string[]).includes(level) ? (level as MotionLevel) : null;
}

/** The `<html>` attributes of a theme: `{ "data-motion": level }`, or nothing, so a site that sets no level gets the markup it always had. */
export function motionAttribute(theme: MotionTheme): { [MOTION_ATTRIBUTE]?: MotionLevel } {
  const level = resolveMotionLevel(theme);
  return level === null ? {} : { [MOTION_ATTRIBUTE]: level };
}

/**
 * The motion as CSS, or `""` when the theme names no level, so a site that sets nothing emits nothing.
 * `readers.getThemeStyleSheet()` appends it (through `lookStyleSheet`, theme.ts), in the same `<style>`. One
 * `:root:root` rule (the doubled selector of `themeStyleSheet`) holding every variable of the level.
 */
export function motionStyleSheet(theme: MotionTheme): string {
  const level = resolveMotionLevel(theme);
  const extra = resolveEnterExtra(theme);
  if (level === null) return extra === 0 ? "" : `:root:root{--motion-reveal-duration:${ENGINE_REVEAL_DURATION_MS + extra}ms}`;
  const values: Record<MotionVariableName, string> = { ...MOTION_VALUES[level] };
  if (extra !== 0 && level !== "off") values["--motion-reveal-duration"] = `${parseFloat(values["--motion-reveal-duration"]) + extra}ms`;
  return `:root:root{${MOTION_VARIABLE_NAMES.map((name) => `${name}:${values[name]}`).join(";")}}`;
}

/**
 * The extra entrance time a theme names (0 when none or invalid). It is added in one place, the `--motion-reveal-duration`
 * `motionStyleSheet` writes, which every entrance without a duration of its own reads (`.reveal-in`, `css-enter.ts`'s `DURATION`); an entrance
 * that stores a `duration` writes `--ra-enter-dur` and never reads it. The `off` level stays at 0 ms: nothing moves.
 */
export function resolveEnterExtra(theme: MotionTheme): number {
  const extra: unknown = theme.motion?.enterExtra;
  return isEnterExtra(extra) ? extra : 0;
}

/**
 * `theme` with the level set; `null` removes only the level (the site follows today's values), and removing the only key
 * removes `motion` itself, so a site left as it was stores nothing (the rule of `withLetterCase`). The component
 * defaults (`motion.components`) stay: «Όπως πριν» must not wipe them. Pure: a copy comes back.
 */
export function withMotionLevel<T extends MotionTheme>(theme: T, level: MotionLevel | null): T {
  const next: T = { ...theme };
  if (level !== null) {
    next.motion = { ...theme.motion, level };
    return next;
  }
  const rest: ThemeMotion = { ...theme.motion };
  delete rest.level;
  if (Object.keys(rest).length === 0) delete next.motion;
  else next.motion = rest;
  return next;
}

/** `theme` with the extra entrance time set; 0 or `null` removes it, and the last key removed removes `motion` itself (see `withMotionLevel`). Pure: a copy comes back. */
export function withEnterExtra<T extends MotionTheme>(theme: T, milliseconds: number | null): T {
  const next: T = { ...theme };
  if (milliseconds !== null && milliseconds !== 0) {
    next.motion = { ...theme.motion, enterExtra: milliseconds };
    return next;
  }
  const rest: ThemeMotion = { ...theme.motion };
  delete rest.enterExtra;
  if (Object.keys(rest).length === 0) delete next.motion;
  else next.motion = rest;
  return next;
}

/** Whether one section opts out of motion (`InlineSection.motion`): a section that never set it follows the site. */
export function sectionMotionOff(section: { motion?: unknown }): boolean {
  return section.motion === "off";
}
