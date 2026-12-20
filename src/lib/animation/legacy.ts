/**
 * The old presets as the new model, and back (5.3). `fromLegacy(owner, old)` gives the value the editor shows for an
 * element that still stores an old preset; `toLegacy(owner, animation)` returns the old preset when the value equals that
 * mapped value field for field, and `null` for anything else. The renderer calls `toLegacy` first and, on a match, draws the
 * old class or `Reveal`, so the old CSS rule (unchanged `globals.css` / `style-classes.ts`) draws the same bytes.
 *
 * Owners: a freeform element (`layout.animations`: hover, entrance, scroll), a parts box (`style.hover`, `style.reveal`)
 * and a parts image (`style.hover`; its `reveal` is stored and offered but never drawn today, so mapped and unmapped alike).
 * The mapped values are the old CSS written as settings: every number below is read from the old rule it names.
 */
import type { Animation } from "./schema";

/** A freeform element's three old choices (`ElementAnimations`). */
export interface FreeformLegacy {
  hover: "none" | "lift" | "glow";
  entrance: "none" | "fade" | "slide-up";
  scroll: "none" | "fade-in";
}

/** A parts box's or image's old choices (`style.hover`, `style.reveal`); a key left out is "none". */
export interface PartLegacy {
  hover?: "none" | "lift" | "glow";
  reveal?: "none" | "fade-in";
}

type LegacyOwner = "freeform" | "box" | "image";

type Hover = NonNullable<Animation["hover"]>;
type Enter = NonNullable<Animation["enter"]>;

/** `ff-hover-lift` (`globals.css`): 4 px up and a shadow, `.2s ease`. */
const FREEFORM_LIFT: Hover = { effect: "lift", direction: "up", distance: 4, duration: 200, easing: "ease", shadow: true };
/** `ff-hover-glow`: two gold rings, `.2s ease`. */
const FREEFORM_GLOW: Hover = { effect: "glow", duration: 200, easing: "ease", tone: "accent" };
/** `ff-enter-fade`: `.6s ease-out` from nothing, when the page loads. */
const FREEFORM_FADE: Enter = { effect: "fade", trigger: "load", duration: 600, easing: "easeOut" };
/** `ff-enter-slide-up`: 24 px up and fading, `.6s ease-out`, when the page loads. */
const FREEFORM_SLIDE_UP: Enter = { effect: "slide", trigger: "load", direction: "up", distance: 24, duration: 600, easing: "easeOut" };
/** The scroll fade-in (`Reveal`): the level's own timing, so every field but the effect and its direction is absent. */
const REVEAL: Enter = { effect: "slide", direction: "up" };
/** `HOVER.lift` (`style-classes.ts`): `-translate-y-1`, `duration-300`, Tailwind's `ease-out` `cubic-bezier(0,0,0.2,1)`, a shadow. */
const PART_LIFT: Hover = { effect: "lift", direction: "up", distance: 4, duration: 300, easing: { x1: 0, y1: 0, x2: 0.2, y2: 1 }, shadow: true };
/** `HOVER.glow`: `ring-2 ring-gold/45`, `duration-300`, Tailwind's default timing `cubic-bezier(0.4,0,0.2,1)`. */
const PART_GLOW: Hover = { effect: "glow", duration: 300, easing: { x1: 0.4, y1: 0, x2: 0.2, y2: 1 }, tone: "accent" };

/** Deep equality that ignores key order (`{y2, x2, y1, x1}` is the same curve as `{x1, y1, x2, y2}`). Plain code, not `node:util`: the editor's preview bundles this file. */
function sameValue(first: unknown, second: unknown): boolean {
  if (typeof first !== "object" || typeof second !== "object" || first === null || second === null) return first === second;
  const firstEntries = Object.entries(first).filter(([, field]) => field !== undefined);
  const secondRecord = second as Record<string, unknown>;
  if (firstEntries.length !== Object.values(second).filter((field) => field !== undefined).length) return false;
  return firstEntries.every(([key, field]) => sameValue(field, secondRecord[key]));
}

function sortedKeys(value: object): string {
  return Object.entries(value)
    .filter(([, field]) => field !== undefined)
    .map(([key]) => key)
    .sort()
    .join(",");
}

/** Whether `value` is the mapped `expected`, field for field (the key order of a stored value does not matter). */
function equalsMapped(value: unknown, expected: object): boolean {
  if (typeof value !== "object" || value === null) return false;
  if (sortedKeys(value) !== sortedKeys(expected)) return false;
  const record = value as Record<string, unknown>;
  return Object.entries(expected).every(([key, wanted]) => sameValue(record[key], wanted));
}

/** The animation a mapped group set makes, or undefined when every group is absent. */
function animationOf(groups: { hover?: Hover; enter?: Enter }): Animation | undefined {
  return groups.hover || groups.enter ? { ...(groups.enter ? { enter: groups.enter } : {}), ...(groups.hover ? { hover: groups.hover } : {}) } : undefined;
}

/** The old freeform choices as the model. Entrance and scroll together map to the scroll one (what a visitor below the fold sees). */
export function fromLegacy(owner: "freeform", old: FreeformLegacy): Animation | undefined;
export function fromLegacy(owner: "box" | "image", old: PartLegacy): Animation | undefined;
export function fromLegacy(owner: LegacyOwner, old: FreeformLegacy | PartLegacy): Animation | undefined {
  if (owner === "freeform") {
    const choices = old as FreeformLegacy;
    const hover = choices.hover === "lift" ? FREEFORM_LIFT : choices.hover === "glow" ? FREEFORM_GLOW : undefined;
    const enter = choices.scroll === "fade-in" ? REVEAL : choices.entrance === "fade" ? FREEFORM_FADE : choices.entrance === "slide-up" ? FREEFORM_SLIDE_UP : undefined;
    return animationOf({ hover, enter });
  }
  const choices = old as PartLegacy;
  const hover = choices.hover === "lift" ? PART_LIFT : choices.hover === "glow" ? PART_GLOW : undefined;
  return animationOf({ hover, enter: choices.reveal === "fade-in" ? REVEAL : undefined });
}

/**
 * The old choices an animation equals, or `null` when it is anything else: another value, a field changed (a duration of
 * 201), another group, `stillOn` or `reducedMotion`. Freeform gives all three choices; a part gives only the ones that are set.
 */
export function toLegacy(owner: "freeform", animation: Animation | undefined): FreeformLegacy | null;
export function toLegacy(owner: "box" | "image", animation: Animation | undefined): PartLegacy | null;
export function toLegacy(owner: LegacyOwner, animation: Animation | undefined): FreeformLegacy | PartLegacy | null {
  if (!animation) return null;
  const { enter, hover, ...rest } = animation;
  if (Object.values(rest).some((value) => value !== undefined)) return null;
  if (owner === "freeform") {
    const found: FreeformLegacy = { hover: "none", entrance: "none", scroll: "none" };
    if (hover) {
      if (equalsMapped(hover, FREEFORM_LIFT)) found.hover = "lift";
      else if (equalsMapped(hover, FREEFORM_GLOW)) found.hover = "glow";
      else return null;
    }
    if (enter) {
      if (equalsMapped(enter, REVEAL)) found.scroll = "fade-in";
      else if (equalsMapped(enter, FREEFORM_FADE)) found.entrance = "fade";
      else if (equalsMapped(enter, FREEFORM_SLIDE_UP)) found.entrance = "slide-up";
      else return null;
    }
    return found;
  }
  const found: PartLegacy = {};
  if (hover) {
    if (equalsMapped(hover, PART_LIFT)) found.hover = "lift";
    else if (equalsMapped(hover, PART_GLOW)) found.hover = "glow";
    else return null;
  }
  if (enter) {
    if (!equalsMapped(enter, REVEAL)) return null;
    found.reveal = "fade-in";
  }
  return found;
}
