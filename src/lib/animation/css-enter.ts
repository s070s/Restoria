/**
 * The entrance and scroll-linked groups of the generated stylesheet (RS-ANIM-03, design 2.1, 4.2 and 6.2): their keyframes, the
 * `from` look of every entrance and the rules of its states. Split out of `css.ts` so the editor's live tiles can write the very
 * same keyframes without the server resolution (`resolve.ts` reaches zod, which the editor's bundle never carries): this file
 * imports selectors only. `css.ts` re-exports `ENTER_FROM`, so what it writes is unchanged.
 */
import { FOCUS_JOIN, HOOK_ROOT, IMAGE_ROOT, ROOT } from "./css-selectors";

/*
 * The elements an entrance acts on, in the three forms of design 4.2 (every one carries its own `data-ra-state`, written by
 * the script): the element that holds `data-ra-enter` itself, the element children of a section's `display: contents`
 * wrapper, and the items below an `items` carrier. `effect` narrows the carrier to one effect (absent: any).
 */
export function enterTargets(effect?: string): string {
  const carrier = effect === undefined ? "[data-ra-enter]" : `[data-ra-enter="${effect}"]`;
  return `:is(${carrier},[data-ra-scope="section"]${carrier}:not([data-ra-items]) > *,${carrier}[data-ra-items] *)`;
}

/** A load entrance (no script): the element itself (not one inside another entrance, which never plays, design 4.2 rule 6), or the children of a section wrapper. `items` does not apply to a load. */
export const LOAD_TARGETS = ':is([data-ra-enter][data-ra-enter-on="load"]:not([data-ra-scope]):not([data-ra-enter] *),[data-ra-scope="section"][data-ra-enter][data-ra-enter-on="load"] > *)';

export const state = (name: string) => `[data-ra-state="${name}"]`;

export const DURATION = "var(--ra-enter-dur,var(--motion-reveal-duration,700ms))";
/** The engine's entrance curve (`soft`, the same numbers as the level's `.reveal-in`). */
export const EASING = "var(--ra-enter-ease,cubic-bezier(0.21,0.47,0.32,0.98))";
/** An entrance's own delay plus the script's stagger wait (`--ra-wait`, set inline on an item that waits for its turn). */
export const DELAY = "calc(var(--ra-enter-delay,0ms) + var(--ra-wait,0ms))";
export const LOAD_DELAY = "var(--ra-enter-delay,0ms)";
/** The forward play of an entrance: its keyframes (`--ra-n`, set on its carrier), duration and curve. */
const FORWARD = `var(--ra-n) ${DURATION} ${EASING}`;
/** The play of a scroll entrance in the `in` state, and of its exit (`replay: mirror`, the entrance backwards held at its start), each as one item of an element's animation list. */
export const ENTER_IN = `${FORWARD} ${DELAY} backwards`;
export const ENTER_OUT = `${FORWARD} 0ms reverse forwards`;
/** A load entrance as one item of an element's animation list (an element with a load play runs the play after it), and the follow's item with its timeline and range. */
export const ENTER_LOAD = `${FORWARD} ${LOAD_DELAY} backwards`;
export const FOLLOW_ITEM = "var(--ra-fn) linear both";
export const FOLLOW_TIMELINE = "view()";
export const FOLLOW_RANGE = "var(--ra-fr)";
const INTENSITY = "var(--ra-enter-i,0.5)";
const MOVE = "translate(var(--ra-enter-x,0px),var(--ra-enter-y,0px))";
const FADE_FROM = "opacity:var(--ra-enter-o,0)";

export const FADE_FRAMES = "from{opacity:0}";

/**
 * Where each entrance starts: the one string both the `pending` rule (the hidden look while it waits) and its keyframe
 * `from` use, so the two can never disagree (a test asserts they match). A position is written by the server as `--ra-enter-x` /
 * `--ra-enter-y` (the way it travels from, resolved against the level's distance), `--ra-enter-i` is the intensity 0..1 and
 * `--ra-enter-o` is 0, or 1 with `fade: false`.
 */
export const ENTER_FROM: Readonly<Record<string, string>> = {
  fade: "opacity:0",
  slide: `${FADE_FROM};transform:translate(var(--ra-enter-x,0px),var(--ra-enter-y,var(--motion-reveal-distance,32px)))`,
  zoomIn: `${FADE_FROM};transform:${MOVE} scale(calc(1 - 0.3 * ${INTENSITY}))`,
  zoomOut: `${FADE_FROM};transform:${MOVE} scale(calc(1 + 0.3 * ${INTENSITY}))`,
  flip: `${FADE_FROM};transform:perspective(800px) rotateX(var(--ra-flip-x,calc(30deg + 60deg * ${INTENSITY}))) rotateY(var(--ra-flip-y,0deg))`,
  rotateIn: `${FADE_FROM};transform:${MOVE} rotate(calc(-30deg * ${INTENSITY}))`,
  lightSpeed: `${FADE_FROM};transform:translateX(var(--ra-enter-x,var(--motion-reveal-distance,32px))) skewX(calc(var(--ra-skew,-1) * 30deg * ${INTENSITY}))`,
  jackInTheBox: `${FADE_FROM};transform:scale(0.1) rotate(calc(30deg * ${INTENSITY}))`,
};

/** The frames after `from` of the effects that have more than a start and an end. */
export const ENTER_MIDDLE: Readonly<Record<string, string>> = {
  jackInTheBox: `60%{opacity:1;transform:scale(1.03) rotate(calc(-10deg * ${INTENSITY}))}`,
};

/**
 * What `data-ra-enter-dir` changes, per effect: a flip turns about X for up and down and about Y for left and right (the variables
 * `ENTER_FROM.flip` reads); a light speed skews against the side it comes from, so a block coming from the left leans the other way
 * (the default, from the right, is `--ra-skew: -1`). The default direction of each needs no rule.
 */
export const ENTER_DIRECTIONS: Readonly<Record<string, readonly (readonly [string, string])[]>> = {
  flip: [
    ["down", `--ra-flip-x:calc(-30deg - 60deg * ${INTENSITY})`],
    ["left", `--ra-flip-x:0deg;--ra-flip-y:calc(30deg + 60deg * ${INTENSITY})`],
    ["right", `--ra-flip-x:0deg;--ra-flip-y:calc(-30deg - 60deg * ${INTENSITY})`],
  ],
  lightSpeed: [["right", "--ra-skew:1"]],
};

/** The follow effects: their keyframes, and the range of the view timeline each runs over (design 2.1). */
export const FOLLOW_KEYFRAMES: Readonly<Record<string, { frames: string; range: string }>> = {
  fade: { frames: "from{opacity:0}", range: "entry 0% entry 60%" },
  // The whole travel is 80 px at full intensity: 40 px each side of the element's place, signed by `--ra-follow-i` (a downward parallax is negative).
  parallax: { frames: "from{translate:0 calc(var(--ra-follow-i,0.5) * 40px)}to{translate:0 calc(var(--ra-follow-i,0.5) * -40px)}", range: "cover 0% cover 100%" },
};

/** What a scroll entrance shows while it waits: written once for the effect and once as the `from` of its keyframe. */
export function enterEffectRules(effect: string): string[] {
  const from = ENTER_FROM[effect];
  const frames = `from{${from}}${ENTER_MIDDLE[effect] ?? ""}`;
  const rules = [
    `@keyframes ra-enter-${effect}{${frames}}`,
    `${ROOT} [data-ra-enter="${effect}"]{--ra-n:ra-enter-${effect}}`,
    `${ROOT} ${enterTargets(effect)}${state("pending")}{${from}}`,
  ];
  for (const [direction, variables] of ENTER_DIRECTIONS[effect] ?? []) rules.push(`${ROOT} [data-ra-enter="${effect}"][data-ra-enter-dir="${direction}"]{${variables}}`);
  return rules;
}

/**
 * A load entrance's list with the sections' focus on: the block's focus animations follow it (`FOCUS_JOIN`), so a load block with a
 * play of its own (which the focus sheet leaves to the engine) keeps the fade at rest. `follow`: the follow item between the two.
 */
const focusedLoadList = (follow: boolean) => {
  const animations = follow ? `${ENTER_LOAD},${FOLLOW_ITEM}` : ENTER_LOAD;
  const timelines = follow ? `auto,${FOLLOW_TIMELINE}` : "auto";
  const ranges = follow ? `normal,${FOLLOW_RANGE}` : "normal";
  return `animation:${animations}${FOCUS_JOIN.animation};animation-timeline:${timelines}${FOCUS_JOIN.timeline};animation-range:${ranges}${FOCUS_JOIN.range}`;
};

/** The states of a scroll entrance and the load entrance, for any effect: the name of the effect's keyframes is `--ra-n` (set on its carrier). */
export function enterPlayRules(focus = false): string[] {
  return [
    // `backwards`: the element is plain when the animation ends, so hover and play work after it. `will-change` only while it runs.
    `${ROOT} ${enterTargets()}${state("in")}{animation:${ENTER_IN};will-change:transform,opacity}`,
    // The exit of `replay: mirror`: the entrance played backwards, held at its start (`forwards`) until the script turns it pending.
    `${ROOT} ${enterTargets()}${state("out")}{animation:${ENTER_OUT};will-change:transform,opacity}`,
    `${ROOT} ${LOAD_TARGETS}{${focus ? focusedLoadList(false) : `animation:${ENTER_LOAD}`}}`,
  ];
}

/** A scroll entrance that is also scroll-linked: one list, the entrance first and the follow last (design 6.2, one `animation` per element). */
function enterWithFollowRules(focus: boolean): string[] {
  const timelines = `animation-timeline:auto,${FOLLOW_TIMELINE};animation-range:normal,${FOLLOW_RANGE}`;
  return [
    `${ROOT} ${enterTargets()}[data-ra-follow]${state("in")}{animation:${ENTER_IN},${FOLLOW_ITEM};${timelines}}`,
    `${ROOT} ${enterTargets()}[data-ra-follow]${state("out")}{animation:${ENTER_OUT},${FOLLOW_ITEM};${timelines}}`,
    `${ROOT} ${LOAD_TARGETS}[data-ra-follow]{${focus ? focusedLoadList(true) : `animation:${ENTER_LOAD},${FOLLOW_ITEM};${timelines}`}}`,
  ];
}

export function followRules(followEffects: readonly string[], withEntrances: boolean, focus = false): string[] {
  const rules: string[] = [];
  for (const effect of followEffects) {
    const { frames, range } = FOLLOW_KEYFRAMES[effect];
    rules.push(`@keyframes ra-follow-${effect}{${frames}}`, `${ROOT} [data-ra-follow="${effect}"]{--ra-fn:ra-follow-${effect};--ra-fr:${range}}`);
  }
  // Only where the browser has view timelines; the others show the element still. The image form outranks the level's photo fade.
  // The button form outranks the top section's welcome animation of a `.m-button` (`globals.css`, (0,4,5)).
  const inside = [`${ROOT} [data-ra-follow],${IMAGE_ROOT} img[data-ra-follow],${HOOK_ROOT} .m-button[data-ra-follow]{animation:${FOLLOW_ITEM};animation-timeline:${FOLLOW_TIMELINE};animation-range:${FOLLOW_RANGE}}`];
  if (withEntrances) inside.push(...enterWithFollowRules(focus));
  rules.push(`@supports (animation-timeline:view()){${inside.join("")}}`);
  return rules;
}
