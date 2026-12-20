/**
 * The vocabulary of the per-component animation setting (RS-ANIM-01 design, sections 2.1 and 3): the keyword lists the
 * schema and the tests import, what each effect takes (`EFFECT_OPTIONS`), its tone, its defaults and the easing curves.
 *
 * No Greek text and no import but the motion levels (the Greek names live in the editor), so the schema, the server
 * resolution and the tests all read one source. The words here are effect ids and CSS fragments: this folder is
 * excluded from Tailwind's scan (`@source not` in `globals.css`), and tests outside it import these lists instead of
 * spelling the words (a test file is scanned like any source, DEVELOPER-GUIDE «Animation»).
 */
import { MOTION_VALUES, type MotionLevel } from "@/lib/motion";

export const ENTER_EFFECTS = ["none", "fade", "slide", "zoomIn", "zoomOut", "flip", "rotateIn", "lightSpeed", "jackInTheBox"] as const;
export const HOVER_EFFECTS = ["none", "lift", "scaleUp", "scaleDown", "rotateTo", "skewTo", "glow", "fill", "lineIn", "frameIn"] as const;
export const PLAY_EFFECTS = ["none", "pulse", "heartBeat", "bounce", "shake", "swing", "wobble", "jello", "rubberBand", "tada", "pop", "bob", "flash"] as const;
export const FOLLOW_EFFECTS = ["none", "fade", "parallax"] as const;
export const DIRECTIONS = ["up", "down", "left", "right", "upLeft", "upRight", "downLeft", "downRight"] as const;
export const STRAIGHT_DIRECTIONS = ["up", "down", "left", "right"] as const;
export const VERTICAL_DIRECTIONS = ["up", "down"] as const;
/** The non-plain variants only: an absent variant is the plain form, so each look has one spelling. */
export const VARIANTS = [
  "grow", "spin", "backward", "shrink", "in", "y", "rotate",
  "sweepRight", "sweepLeft", "sweepUp", "sweepDown", "center", "centerX", "centerY", "round",
  "underCenter", "underRight", "overLeft", "overCenter", "overRight",
  "inset",
] as const;
export const EASING_PRESETS = ["linear", "ease", "easeIn", "easeOut", "easeInOut", "easeOutCubic", "easeOutQuint", "easeOutExpo", "easeOutBack", "easeInOutBack", "spring", "soft"] as const;
export const TONES = ["accent", "primary", "foreground"] as const;
export const DEVICES = ["phone", "tablet", "desktop"] as const;
export const TARGETS = ["self", "icon", "image"] as const;
/** The fills that grow larger than their element: it must clip them (`overflow: hidden`, design 6.2), so a host with a button or link inside refuses them. The ones from the middle never leave the box (they scale up to 1, with the element's radius). */
export const CLIPPING_FILL_VARIANTS: readonly string[] = ["round"];
export const COMPONENT_KINDS = ["button", "card", "image", "icon"] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type Variant = (typeof VARIANTS)[number];
export type Target = (typeof TARGETS)[number];
export type EasingPreset = (typeof EASING_PRESETS)[number];
export type ComponentKind = (typeof COMPONENT_KINDS)[number];
export type GroupName = "enter" | "hover" | "play" | "follow";

export const GROUP_EFFECTS = { enter: ENTER_EFFECTS, hover: HOVER_EFFECTS, play: PLAY_EFFECTS, follow: FOLLOW_EFFECTS } as const;

export type AnimationTone = "calm" | "playful" | "flashing";

/** What one effect takes: the directions, variants and targets its group allows, and its base tone (the "calm when" ranges are in `animationTone`). */
interface EffectOptions {
  tone: AnimationTone;
  directions?: readonly Direction[];
  variants?: readonly Variant[];
  targets?: readonly Target[];
  /** Hover `lift` and `scaleUp` may draw a shadow layer. */
  shadow?: boolean;
  /** Glow, fill, line and frame effects take a theme colour (`tone`). */
  takesTone?: boolean;
}

const SELF_ICON: readonly Target[] = ["self", "icon"];
const ANY_TARGET: readonly Target[] = ["self", "icon", "image"];

/** Effect id → what it takes, per group (2.1 and the variant table of 3). An effect not listed takes no direction, variant or target. */
export const EFFECT_OPTIONS: { readonly [group in GroupName]: Readonly<Record<string, EffectOptions>> } = {
  enter: {
    fade: { tone: "calm" },
    slide: { tone: "calm", directions: DIRECTIONS },
    zoomIn: { tone: "calm", directions: DIRECTIONS },
    zoomOut: { tone: "calm", directions: DIRECTIONS },
    flip: { tone: "playful", directions: STRAIGHT_DIRECTIONS },
    rotateIn: { tone: "playful", directions: DIRECTIONS },
    lightSpeed: { tone: "playful", directions: ["left", "right"] },
    jackInTheBox: { tone: "playful" },
  },
  hover: {
    lift: { tone: "calm", directions: STRAIGHT_DIRECTIONS, targets: SELF_ICON, shadow: true },
    scaleUp: { tone: "calm", targets: ANY_TARGET, shadow: true },
    scaleDown: { tone: "calm", targets: ANY_TARGET },
    rotateTo: { tone: "playful", variants: ["grow", "spin"], targets: SELF_ICON },
    skewTo: { tone: "playful", variants: ["backward"], targets: ["self"] },
    glow: { tone: "calm", takesTone: true },
    fill: { tone: "calm", variants: ["sweepRight", "sweepLeft", "sweepUp", "sweepDown", "center", "centerX", "centerY", "round"], takesTone: true },
    lineIn: { tone: "calm", variants: ["underCenter", "underRight", "overLeft", "overCenter", "overRight"], takesTone: true },
    frameIn: { tone: "calm", variants: ["grow", "shrink", "inset"], takesTone: true },
  },
  play: {
    pulse: { tone: "calm", variants: ["shrink"], targets: ANY_TARGET },
    heartBeat: { tone: "playful", targets: ANY_TARGET },
    bounce: { tone: "playful", targets: SELF_ICON },
    shake: { tone: "playful", variants: ["y", "rotate"], targets: SELF_ICON },
    swing: { tone: "playful", targets: SELF_ICON },
    wobble: { tone: "playful", variants: ["y"], targets: SELF_ICON },
    jello: { tone: "playful", targets: SELF_ICON },
    rubberBand: { tone: "playful", targets: ANY_TARGET },
    tada: { tone: "playful", targets: SELF_ICON },
    pop: { tone: "calm", variants: ["in"], targets: ANY_TARGET },
    bob: { tone: "playful", directions: VERTICAL_DIRECTIONS, targets: SELF_ICON },
    flash: { tone: "flashing", targets: ["self"] },
  },
  follow: {
    fade: { tone: "calm" },
    parallax: { tone: "playful", directions: VERTICAL_DIRECTIONS },
  },
};

/** The options of an effect, or an empty set for `none` and an unknown id. */
export function effectOptions(group: GroupName, effect: string): EffectOptions | undefined {
  return Object.hasOwn(EFFECT_OPTIONS[group], effect) ? EFFECT_OPTIONS[group][effect] : undefined;
}

/** The play effects' own length in ms, when the document sets none (3, `duration` of `play`). */
export const PLAY_DURATIONS: Readonly<Record<string, number>> = {
  pulse: 1000,
  heartBeat: 1300,
  bounce: 1000,
  shake: 800,
  swing: 1000,
  wobble: 1000,
  jello: 900,
  rubberBand: 1000,
  tada: 1000,
  pop: 450,
  bob: 1500,
  flash: 1000,
};

/**
 * The optional parts of the vocabulary a document uses, as the strings `usedFeatures` (`resolve.ts`) collects and the generated
 * sheet reads (`css-hover.ts`, `css-play.ts`): a rule for a variant, a target, a trigger or a host that no element uses is not written.
 */
export const feature = {
  variant: (effect: string, variant: string) => `variant:${effect}:${variant}`,
  target: (group: "hover" | "play", target: string) => `${group}-target:${target}`,
  trigger: (trigger: string) => `play-on:${trigger}`,
  /** A site's image or icon kind has a hover or a hover play: a pressable host moves it (design 4.3 step 2). */
  host: "host",
  /** Some element or section holds a `stillOn` for the device: only then is the device's block written. */
  still: (device: string) => `still:${device}`,
  /** Some element or section chose `reducedMotion: "fade"`: only then are the fade rules of reduced motion written. */
  reducedFade: "reduced-fade",
} as const;

/** The engine constants a site with no motion level falls back to (4.2 rule 7); the level's variables take over when it has one. */
export const ENGINE_DEFAULTS = { enterDistance: 32, enterDuration: 700, stagger: 80, hoverDistance: 4, hoverDuration: 200 } as const;

/** The most an automatic play may run, in ms (WCAG 2.2.2): `--ra-play-n` is cut to fit. */
export const AUTOMATIC_PLAY_LIMIT = 5000;
/** The shortest cycle of a `flash` (at most two flashes a second), and the longest a load entrance may take with its delay. */
export const FLASH_MIN_CYCLE = 500;
export const LOAD_ENTRANCE_LIMIT = 1500;

/** The easing presets as CSS, written as numbers (never the keywords `ease-in` / `ease-out`, which are Tailwind utilities). `spring` is the `linear()` curve, written alone (no fallback curve): a browser without `linear()` (before Chrome 113, Firefox 112, Safari 17.2) plays no spring entrance or play, because the `animation` shorthand that holds it becomes invalid, and a spring hover uses `ease`. */
export const EASING_CSS: Readonly<Record<EasingPreset, string>> = {
  linear: "linear",
  ease: "cubic-bezier(0.25,0.1,0.25,1)",
  easeIn: "cubic-bezier(0.42,0,1,1)",
  easeOut: "cubic-bezier(0,0,0.58,1)",
  easeInOut: "cubic-bezier(0.42,0,0.58,1)",
  easeOutCubic: "cubic-bezier(0.33,1,0.68,1)",
  easeOutQuint: "cubic-bezier(0.22,1,0.36,1)",
  easeOutExpo: "cubic-bezier(0.16,1,0.3,1)",
  easeOutBack: "cubic-bezier(0.34,1.56,0.64,1)",
  easeInOutBack: "cubic-bezier(0.68,-0.6,0.32,1.6)",
  spring: "linear(0, 0.25 8%, 0.76 18%, 1.08 30%, 1.13 38%, 1.04 52%, 0.98 66%, 1.01 80%, 1)",
  soft: "cubic-bezier(0.21,0.47,0.32,0.98)",
};

/** Easings that overshoot their end value: no longer calm. */
const OVERSHOOT_EASINGS: readonly unknown[] = ["easeOutBack", "easeInOutBack", "spring"];

/** The slice of an animation the tone reads; a full `Animation` fits. */
interface ToneInput {
  enter?: { effect: string; distance?: number; intensity?: number; easing?: unknown } | undefined;
  hover?: { effect: string; distance?: number; intensity?: number; easing?: unknown } | undefined;
  play?: { effect: string; trigger?: string; intensity?: number; repeat?: number | "infinite"; easing?: unknown } | undefined;
  follow?: { effect: string } | undefined;
}

const TONE_ORDER: readonly AnimationTone[] = ["calm", "playful", "flashing"];
const DEFAULT_INTENSITY = 50;
const CALM_INTENSITY = 50;
const CALM_ENTER_DISTANCE = 48;
const CALM_HOVER_DISTANCE = 8;

function levelNumber(level: MotionLevel | null, name: "--motion-reveal-distance" | "--motion-lift-distance", fallback: number): number {
  return level === null ? fallback : parseFloat(MOTION_VALUES[level][name]);
}

/** The tone of one effect with its values: its base tone, turned playful when a calm effect leaves its calm range. */
function groupTone(group: GroupName, value: NonNullable<ToneInput[GroupName]>, level: MotionLevel | null): AnimationTone {
  if (value.effect === "none") return "calm";
  const base = effectOptions(group, value.effect)?.tone ?? "calm";
  if (base !== "calm") return base;
  const intensity = "intensity" in value ? (value.intensity ?? DEFAULT_INTENSITY) : DEFAULT_INTENSITY;
  const overshoots = "easing" in value && OVERSHOOT_EASINGS.includes(value.easing);
  const distance = "distance" in value ? value.distance : undefined;
  if (group === "enter" && value.effect === "slide") {
    return (distance ?? levelNumber(level, "--motion-reveal-distance", ENGINE_DEFAULTS.enterDistance)) <= CALM_ENTER_DISTANCE ? "calm" : "playful";
  }
  if (group === "enter" && (value.effect === "zoomIn" || value.effect === "zoomOut")) {
    const farMove = distance !== undefined && distance > CALM_ENTER_DISTANCE;
    return intensity <= CALM_INTENSITY && !overshoots && !farMove ? "calm" : "playful";
  }
  if (group === "hover" && value.effect === "lift") {
    return (distance ?? levelNumber(level, "--motion-lift-distance", ENGINE_DEFAULTS.hoverDistance)) <= CALM_HOVER_DISTANCE ? "calm" : "playful";
  }
  if (group === "hover" && (value.effect === "scaleUp" || value.effect === "scaleDown")) {
    return intensity <= CALM_INTENSITY && !overshoots ? "calm" : "playful";
  }
  if (group === "play") {
    const infinite = "repeat" in value && value.repeat === "infinite";
    if (value.effect === "pulse") return infinite ? "playful" : "calm";
    if (value.effect === "pop") return !infinite && intensity <= CALM_INTENSITY ? "calm" : "playful";
  }
  return "calm";
}

/**
 * The strongest tone among an animation's groups (section 8): calm, playful (labelled in the editor) or flashing. A calm
 * effect turns playful when its values leave the calm range. `level` is the site's motion level, which feeds the entrance
 * and lift distances that the value leaves out; `null` is a site with no level (the engine's constants).
 */
export function animationTone(animation: ToneInput, level: MotionLevel | null = null): AnimationTone {
  let strongest = 0;
  for (const group of ["enter", "hover", "play", "follow"] as const) {
    const value = animation[group];
    if (!value) continue;
    strongest = Math.max(strongest, TONE_ORDER.indexOf(groupTone(group, value, level)));
  }
  return TONE_ORDER[strongest];
}
