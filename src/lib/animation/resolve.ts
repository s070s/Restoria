/**
 * The server side of the animation setting (design 4.2, 4.3 and 6.1): an element's own animation merged with its site
 * component default and its section's context, and written as `data-ra-*` attributes and `--ra-*` custom properties.
 * Pure data in and out (no React): the drawers spread the result onto the element they draw anyway, so an element that
 * sets nothing gets nothing and the HTML is today's.
 *
 * Only the site level is left to CSS fallbacks (`var(--motion-reveal-distance, 32px)`); everything else is resolved here.
 * The generated CSS (RS-ANIM-03/04) reads exactly these names.
 */
import { resolveHeroLayout } from "@/lib/doctor-hero";
import { isRecord } from "@/lib/is-record";
import { parsedPartTree } from "@/lib/parts/checks";
import type { Part } from "@/lib/parts/schema";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import type { AnimationProblem } from "./checks";
import type { SectionMotion, SiteMotion } from "./components";
import { HOST_KINDS, withComponentDefaults, type ElementMotionInput } from "./merge";
import { drawnPortraitAnimation, type Animation } from "./schema";
import {
  AUTOMATIC_PLAY_LIMIT,
  DEVICES,
  EASING_CSS,
  PLAY_DURATIONS,
  feature,
  type ComponentKind,
  type Direction,
  type GroupName,
} from "./vocabulary";

/** The attributes and the inline style (custom properties only) one element is drawn with. */
export interface MotionOutput {
  attributes: Record<string, string>;
  style: Record<string, string>;
}

// The merge of 4.3 is pure and zod-free, in `merge.ts`, so the editor's panel asks the same code which site groups reach an element.
export { withComponentDefaults, movesInside, type ElementMotionInput } from "./merge";

const HOOK_KINDS: readonly ComponentKind[] = ["button", "card"];

/** `stillOn` of a section or kind, as the attribute value: the devices in their fixed order. */
function stillValue(still: NonNullable<Animation["stillOn"]>): string {
  return DEVICES.filter((device) => still[device] === true).join(" ");
}

/** Where an entrance starts, relative to its place: the opposite of the direction it travels towards (`up` rises into place from below). */
const ENTER_START: Readonly<Record<Direction, { x?: 1 | -1; y?: 1 | -1 }>> = {
  up: { y: 1 },
  down: { y: -1 },
  left: { x: 1 },
  right: { x: -1 },
  upLeft: { x: 1, y: 1 },
  upRight: { x: -1, y: 1 },
  downLeft: { x: 1, y: -1 },
  downRight: { x: -1, y: -1 },
};

/** Where a hover moves the element: the direction itself. */
const HOVER_MOVE: Readonly<Record<"up" | "down" | "left" | "right", { x?: 1 | -1; y?: 1 | -1 }>> = {
  up: { y: -1 },
  down: { y: 1 },
  left: { x: -1 },
  right: { x: 1 },
};

/** The enter effects that start away from their place along a direction. */
const TRAVELLING_ENTRANCES = ["slide", "zoomIn", "zoomOut", "rotateIn", "lightSpeed"];

/** One offset, in px when the document gave the distance, else as the site level's variable (with the engine constant behind it). */
function offset(sign: 1 | -1, distance: number | undefined, levelVariable: string, constant: number): string {
  if (distance !== undefined) return `${sign * distance || 0}px`;
  const base = `var(${levelVariable}, ${constant}px)`;
  return sign === 1 ? base : `calc(${base} * -1)`;
}

function easingCss(easing: NonNullable<NonNullable<Animation["enter"]>["easing"]>): string {
  return typeof easing === "string" ? EASING_CSS[easing] : `cubic-bezier(${easing.x1},${easing.y1},${easing.x2},${easing.y2})`;
}

/** A 0..100 value as the 0..1 factor the generated formulas multiply by. */
function fraction(percent: number): string {
  return String(Math.round(percent) / 100);
}

type Writer = (name: string, value: string) => void;

function writeEnter(enter: NonNullable<Animation["enter"]>, attribute: Writer, variable: Writer): void {
  if (enter.effect === "none") return;
  attribute("data-ra-enter", enter.effect);
  if (enter.trigger === "load") attribute("data-ra-enter-on", "load");
  if (enter.replay === "everyTime" || enter.replay === "mirror") attribute("data-ra-replay", enter.replay);
  if (enter.anchor === "center") attribute("data-ra-anchor", "center");
  if (enter.items === true) attribute("data-ra-items", "");
  // A flip's axis and a light speed's lean follow the direction (the stylesheet reads it, `ENTER_DIRECTIONS`).
  if ((enter.effect === "flip" || enter.effect === "lightSpeed") && enter.direction !== undefined) attribute("data-ra-enter-dir", enter.direction);
  if (enter.duration !== undefined) variable("--ra-enter-dur", `${enter.duration}ms`);
  if (enter.delay !== undefined) variable("--ra-enter-delay", `${enter.delay}ms`);
  if (enter.easing !== undefined) variable("--ra-enter-ease", easingCss(enter.easing));
  if (TRAVELLING_ENTRANCES.includes(enter.effect)) writeEnterOffset(enter, variable);
  if (enter.fade !== undefined) variable("--ra-enter-o", enter.fade ? "0" : "1");
  if (enter.intensity !== undefined) variable("--ra-enter-i", fraction(enter.intensity));
  if (enter.visible !== undefined) variable("--ra-visible", fraction(enter.visible));
  if (enter.stagger !== undefined) variable("--ra-stagger", `${enter.stagger}ms`);
}

/** `--ra-enter-x` / `--ra-enter-y`: a slide's default (up, the level's distance) writes nothing; the other effects travel only with a direction. */
function writeEnterOffset(enter: NonNullable<Animation["enter"]>, variable: Writer): void {
  const isSlide = enter.effect === "slide";
  const direction = enter.direction ?? (isSlide ? "up" : undefined);
  if (direction === undefined) return;
  if (isSlide && direction === "up" && enter.distance === undefined) return;
  const start = ENTER_START[direction];
  if (start.x !== undefined) variable("--ra-enter-x", offset(start.x, enter.distance, "--motion-reveal-distance", 32));
  if (start.y !== undefined) variable("--ra-enter-y", offset(start.y, enter.distance, "--motion-reveal-distance", 32));
  // A slide's start falls back to a rise by the level's distance, so a purely sideways slide must say it does not rise.
  if (isSlide && start.y === undefined) variable("--ra-enter-y", "0px");
}

function writeHover(hover: NonNullable<Animation["hover"]>, hostTriggered: boolean, attribute: Writer, variable: Writer): void {
  attribute("data-ra-hover", hover.effect);
  if (hover.effect === "none") return;
  if (hover.target === "icon" || hover.target === "image") attribute("data-ra-hover-target", hover.target);
  if (hover.variant !== undefined) attribute("data-ra-hover-variant", hover.variant);
  if (hover.shadow !== undefined) attribute("data-ra-hover-shadow", hover.shadow ? "on" : "off");
  if (hover.tone === "primary" || hover.tone === "foreground") attribute("data-ra-tone", hover.tone);
  if (hostTriggered) attribute("data-ra-trigger", "host");
  if (hover.duration !== undefined) variable("--ra-hover-dur", `${hover.duration}ms`);
  if (hover.easing !== undefined) variable("--ra-hover-ease", easingCss(hover.easing));
  if (hover.intensity !== undefined) variable("--ra-hover-i", fraction(hover.intensity));
  if (hover.effect === "lift" && (hover.direction !== undefined || hover.distance !== undefined)) {
    const move = HOVER_MOVE[hover.direction ?? "up"];
    if (move.x !== undefined) variable("--ra-hover-x", offset(move.x, hover.distance, "--motion-lift-distance", 4));
    if (move.y !== undefined) variable("--ra-hover-y", offset(move.y, hover.distance, "--motion-lift-distance", 4));
    // A lift's default rises by the level's distance, so a purely sideways lift must say it does not rise (as a sideways slide does).
    if (move.y === undefined) variable("--ra-hover-y", "0px");
  }
}

/** How many times an automatic play runs: the document's repeat, cut so `count x duration` stays within 5 s (WCAG 2.2.2), at least once. */
function playCount(play: NonNullable<Animation["play"]>): string | undefined {
  if (play.repeat === undefined) return undefined;
  if (play.repeat === "infinite") return "infinite";
  if (play.trigger === "load" || play.trigger === "scroll") {
    const duration = play.duration ?? PLAY_DURATIONS[play.effect] ?? AUTOMATIC_PLAY_LIMIT;
    return String(Math.max(1, Math.min(play.repeat, Math.floor(AUTOMATIC_PLAY_LIMIT / duration))));
  }
  return String(play.repeat);
}

function writePlay(play: NonNullable<Animation["play"]>, hostTriggered: boolean, attribute: Writer, variable: Writer): void {
  if (play.effect === "none") return;
  attribute("data-ra-play", play.effect);
  attribute("data-ra-play-on", play.trigger);
  if (play.target === "icon" || play.target === "image") attribute("data-ra-play-target", play.target);
  if (play.variant !== undefined) attribute("data-ra-play-variant", play.variant);
  if (hostTriggered && play.trigger === "hover") attribute("data-ra-trigger", "host");
  if (play.duration !== undefined) variable("--ra-play-dur", `${play.duration}ms`);
  if (play.delay !== undefined) variable("--ra-play-delay", `${play.delay}ms`);
  if (play.easing !== undefined) variable("--ra-play-ease", easingCss(play.easing));
  // A downward `bob` is a negative factor: the generated formula multiplies its travel by it.
  const signed = play.effect === "bob" && play.direction === "down";
  if (play.intensity !== undefined || signed) variable("--ra-play-i", `${signed ? "-" : ""}${fraction(play.intensity ?? 50)}`);
  const count = playCount(play);
  if (count !== undefined) variable("--ra-play-n", count);
}

function writeFollow(follow: NonNullable<Animation["follow"]>, attribute: Writer, variable: Writer): void {
  if (follow.effect === "none") return;
  attribute("data-ra-follow", follow.effect);
  // A downward parallax is a negative factor, as for `bob`.
  const signed = follow.effect === "parallax" && follow.direction === "down";
  if (follow.intensity !== undefined || signed) variable("--ra-follow-i", `${signed ? "-" : ""}${fraction(follow.intensity ?? 50)}`);
}

/**
 * A merged animation as attributes and custom properties (6.1). Only the set values are written. `hoverHost` / `playHost`: the hover
 * and the hover play come from the site's image or icon kind, so a host moves them (`data-ra-trigger="host"`).
 * An own `hover: none` is written (`data-ra-hover="none"`) only when `keepNone`: it then leaves the level's lift or a site hover.
 */
export function writeAnimation(animation: Animation, options: { hoverHost?: boolean; playHost?: boolean; keepNone?: boolean } = {}): MotionOutput {
  const attributes: Record<string, string> = {};
  const style: Record<string, string> = {};
  const attribute: Writer = (name, value) => {
    attributes[name] = value;
  };
  const variable: Writer = (name, value) => {
    style[name] = value;
  };
  if (animation.enter) writeEnter(animation.enter, attribute, variable);
  if (animation.hover && (animation.hover.effect !== "none" || options.keepNone)) writeHover(animation.hover, options.hoverHost === true, attribute, variable);
  if (animation.play) writePlay(animation.play, options.playHost === true, attribute, variable);
  if (animation.follow) writeFollow(animation.follow, attribute, variable);
  if (Object.keys(attributes).length === 0) return { attributes, style };
  if (animation.stillOn !== undefined) {
    const still = stillValue(animation.stillOn);
    if (still !== "") attribute("data-ra-still", still);
  }
  if (animation.reducedMotion === "fade") attribute("data-ra-rm", "fade");
  return { attributes, style };
}

/**
 * Everything a drawing point needs for one element: the merge (4.3), then the attributes and variables. `null` when the
 * element gets nothing. `problems` lists the site groups the merge dropped.
 */
export function elementMotion(input: ElementMotionInput): (MotionOutput & { problems: AnimationProblem[]; animation: Animation }) | null {
  const merged = withComponentDefaults(input);
  if (!merged) return null;
  const kindHosted = input.kind !== undefined && HOST_KINDS.includes(input.kind);
  const hoverHost = kindHosted && merged.fromSite.has("hover");
  const playHost = kindHosted && merged.fromSite.has("play");
  const replacesKindHover = input.own?.hover !== undefined && input.kind !== undefined && input.site.components?.[input.kind]?.hover !== undefined;
  const keepNone = replacesKindHover || (input.kind !== undefined && HOOK_KINDS.includes(input.kind));
  const written = writeAnimation(merged.animation, { hoverHost, playHost, keepNone });
  if (Object.keys(written.attributes).length === 0) return null;
  return { ...written, problems: merged.problems, animation: merged.animation };
}

/**
 * The bare `data-ra-host` of a pressable element that holds a picture or icon of a site kind (4.3 step 2): written only when
 * the site's image or icon kind sets a hover or a hover play, and never inside an off section.
 */
export function hostAttributes(site: SiteMotion): Record<string, string> {
  if (site.section?.off) return {};
  const moves = (["image", "icon"] as const).some((kind) => {
    const animation = site.components?.[kind];
    return animation?.hover !== undefined || animation?.play?.trigger === "hover";
  });
  return moves ? { "data-ra-host": "" } : {};
}

/** Whether a section context writes anything onto the elements inside (`stillOn` or `reducedMotion` set, not off). */
export function sectionInherits(section: SectionMotion | undefined): boolean {
  return section !== undefined && !section.off && (section.stillOn !== undefined || section.reducedMotion !== undefined);
}

/**
 * The attributes of a section's own wrapper (`data-ra-scope="section"`, 6.1): its entrance and the devices and
 * reduced-motion choice its element children follow. Nothing (`null`) for a section with no entrance, or that is off.
 */
export function sectionWrapperMotion(section: { motion?: unknown; animation?: Animation }): MotionOutput | null {
  if (section.motion === "off" || !section.animation?.enter || section.animation.enter.effect === "none") return null;
  const written = writeAnimation({ enter: section.animation.enter, stillOn: section.animation.stillOn, reducedMotion: section.animation.reducedMotion });
  if (Object.keys(written.attributes).length === 0) return null;
  return { attributes: { ...written.attributes, "data-ra-scope": "section" }, style: written.style };
}

/** The effects a site uses, per group: the generated stylesheet (RS-ANIM-03/04) writes keyframes only for these. */
type UsedEffects = Record<GroupName, Set<string>>;

/** The slice of a document the walk reads; a full `Content` fits. */
export interface UsedContent {
  pages: readonly { sections: readonly unknown[] }[];
  blocks: Readonly<Record<string, unknown>>;
  theme: { motion?: { components?: unknown } };
}

/**
 * Calls `visit` with every stored `animation` value of a section or block: its own, its freeform elements' and its part tree's.
 * `placed` hears the id of every saved component a `use` part of its tree places. `visit` also hears the part an animation sits on
 * (none for a section's or a freeform element's), for a caller that needs the owner. A part `skipPart` names is left out with
 * everything inside it (the publish checks pass the parts the site does not draw).
 */
export function forEachSectionAnimation(
  section: unknown,
  visit: (animation: unknown, part?: Part) => void,
  placed?: (blockId: string) => void,
  skipPart?: (part: Part) => boolean,
): void {
  if (!isRecord(section)) return;
  visit(section.animation);
  const props = section.props;
  if (section.type === PARTS_SECTION_TYPE) {
    const root = parsedPartTree(props);
    if (root) visitPart(root, visit, placed, skipPart);
  }
  if (isRecord(props) && Array.isArray(props.elements)) {
    for (const element of props.elements) {
      if (isRecord(element) && isRecord(element.layout)) visit(element.layout.animation);
    }
  }
  // The split doctor hero draws its portrait's own entrance (RS-ANIM-08), only when it parses (as the render reads it); the other layouts ignore the key.
  if (section.type === "doctor-hero" && isRecord(props) && resolveHeroLayout(props.layout) === "split") visit(drawnPortraitAnimation(props.portraitAnimation));
}

function visitPart(part: Part, visit: (animation: unknown, part?: Part) => void, placed?: (blockId: string) => void, skipPart?: (part: Part) => boolean): void {
  if (skipPart?.(part)) return;
  visit(part.style && "animation" in part.style ? part.style.animation : undefined, part);
  if (part.kind === "use") placed?.(part.props.component);
  if (part.kind === "box" || part.kind === "list") for (const child of part.children ?? []) visitPart(child, visit, placed, skipPart);
}

/**
 * Every stored `animation` of a document: its pages' sections, their freeform elements and part trees, its shared blocks, the
 * site's component defaults and `extraSections` (the sections of content the document does not hold: the blog posts' bodies,
 * read from disk at build time, design 6.2).
 */
function forEachAnimation(content: UsedContent, extraSections: readonly unknown[], visit: (animation: unknown) => void): void {
  for (const page of content.pages) for (const section of page.sections) forEachSectionAnimation(section, visit);
  for (const block of Object.values(content.blocks)) forEachSectionAnimation(block, visit);
  for (const section of extraSections) forEachSectionAnimation(section, visit);
  const components = content.theme.motion?.components;
  if (isRecord(components)) for (const kind of Object.values(components)) visit(kind);
}

/** Every effect a document uses (see `forEachAnimation`). Empty sets for a document that sets nothing. */
export function usedAnimationEffects(content: UsedContent, extraSections: readonly unknown[] = []): UsedEffects {
  const used: UsedEffects = { enter: new Set(), hover: new Set(), play: new Set(), follow: new Set() };
  forEachAnimation(content, extraSections, (animation) => {
    if (!isRecord(animation)) return;
    for (const group of ["enter", "hover", "play", "follow"] as const) {
      const value = animation[group];
      if (isRecord(value) && typeof value.effect === "string" && value.effect !== "none") used[group].add(value.effect);
    }
  });
  return used;
}

const SIDEWAYS_DIRECTIONS: readonly string[] = ["left", "right", "upLeft", "upRight", "downLeft", "downRight"];

/** Whether an entrance can wait to the side of its place: a travelling effect with a sideways direction, or a light speed (it travels sideways by default). */
function startsSideways(enter: Record<string, unknown>): boolean {
  if (enter.effect === "lightSpeed") return true;
  return TRAVELLING_ENTRANCES.includes(String(enter.effect)) && typeof enter.direction === "string" && SIDEWAYS_DIRECTIONS.includes(enter.direction);
}

/** Whether any entrance of the document waits to the side: the generated sheet then clips `<main>` sideways (6.2), so a phone page never widens. */
export function usesSidewaysEntrance(content: UsedContent, extraSections: readonly unknown[] = []): boolean {
  let sideways = false;
  forEachAnimation(content, extraSections, (animation) => {
    if (isRecord(animation) && isRecord(animation.enter) && startsSideways(animation.enter)) sideways = true;
  });
  return sideways;
}

/**
 * The variants, targets and play triggers a document uses, the devices of its `stillOn`, a `reducedMotion: "fade"`, and whether a site's
 * image or icon kind has a hover or a hover play (a host moves it): the generated sheet writes a rule only for what is used
 * (`feature` in `vocabulary.ts` spells each entry).
 */
export function usedFeatures(content: UsedContent, extraSections: readonly unknown[] = []): ReadonlySet<string> {
  const used = new Set<string>();
  forEachAnimation(content, extraSections, (animation) => {
    if (!isRecord(animation)) return;
    if (animation.reducedMotion === "fade") used.add(feature.reducedFade);
    if (isRecord(animation.stillOn)) for (const device of DEVICES) if (animation.stillOn[device] === true) used.add(feature.still(device));
    for (const group of ["hover", "play"] as const) {
      const value = animation[group];
      if (!isRecord(value) || typeof value.effect !== "string" || value.effect === "none") continue;
      if (typeof value.variant === "string") used.add(feature.variant(value.effect, value.variant));
      if (value.target === "icon" || value.target === "image") used.add(feature.target(group, value.target));
      if (group === "play" && typeof value.trigger === "string") used.add(feature.trigger(value.trigger));
    }
  });
  const kinds = content.theme.motion?.components;
  if (isRecord(kinds)) {
    for (const kind of ["image", "icon"]) {
      const animation = kinds[kind];
      if (isRecord(animation) && ((isRecord(animation.hover) && animation.hover.effect !== "none") || (isRecord(animation.play) && animation.play.trigger === "hover"))) used.add(feature.host);
    }
  }
  return used;
}

/**
 * Whether the document stores a hover `none` anywhere (an element's own, or a site kind's): such an element leaves the level lift of
 * a `.m-button` / `.m-card` and stays still, which the generated sheet writes even when no hover effect is used (design 4.3).
 */
export function usesHoverNone(content: UsedContent, extraSections: readonly unknown[] = []): boolean {
  let none = false;
  forEachAnimation(content, extraSections, (animation) => {
    if (isRecord(animation) && isRecord(animation.hover) && animation.hover.effect === "none") none = true;
  });
  return none;
}

/** The plays the page's play script starts: one that begins when scrolled to, and one that begins on a click. */
const SCRIPTED_PLAY_TRIGGERS: readonly unknown[] = ["scroll", "click"];

/** Which of the page's two scripts it needs: the entrance script (a scroll entrance) and the play script (a play the script starts). */
interface ScriptNeeds {
  entrance: boolean;
  plays: boolean;
}

/**
 * What a page's scripts are needed for. `sections` are the sections the page draws (a blog post's body, and the pop-ups it opens,
 * included); `blocks` the document's shared blocks, of which only the saved components those sections place count (a `use` part, and
 * the components that component places in turn), not every block of the site; `theme` carries the site's kinds, which the server
 * merges into the elements, so any site kind with a click play counts, as the page may hold an element of it. A load entrance, a hover,
 * a hover play, a load play with no scroll entrance before it, and a follow need no script (design 6.3).
 */
function scriptNeeds(sections: readonly unknown[], blocks: Readonly<Record<string, unknown>>, theme?: { motion?: { components?: unknown } }): ScriptNeeds {
  const needs: ScriptNeeds = { entrance: false, plays: false };
  const check = (animation: unknown) => {
    if (!isRecord(animation)) return;
    const scrollEntrance = isRecord(animation.enter) && animation.enter.effect !== "none" && animation.enter.trigger !== "load";
    if (scrollEntrance) needs.entrance = true;
    if (!isRecord(animation.play) || animation.play.effect === "none") return;
    // A load play on an element with a scroll entrance starts when that entrance has ended: the play script hands it over.
    if (SCRIPTED_PLAY_TRIGGERS.includes(animation.play.trigger) || (animation.play.trigger === "load" && scrollEntrance)) needs.plays = true;
  };
  const isLoadPlay = (animation: unknown) => isRecord(animation) && isRecord(animation.play) && animation.play.effect !== "none" && animation.play.trigger === "load";
  let kindLoadPlay = false;
  let sectionScrollEntrance = false;
  const kinds = theme?.motion?.components;
  if (isRecord(kinds)) {
    for (const kind of Object.values(kinds)) {
      check(kind);
      if (isLoadPlay(kind)) kindLoadPlay = true;
    }
  }
  const seen = new Set<string>();
  const queue: unknown[] = [...sections];
  const place = (blockId: string) => {
    if (seen.has(blockId) || !Object.hasOwn(blocks, blockId)) return;
    seen.add(blockId);
    queue.push(blocks[blockId]);
  };
  for (let index = 0; index < queue.length && !(needs.entrance && needs.plays); index++) {
    const section = queue[index];
    // The elements of a section with a scroll entrance take their state from it: a load play among them starts when the entrance has ended.
    const sectionAnimation = isRecord(section) ? section.animation : undefined;
    const underScroll = isRecord(sectionAnimation) && isRecord(sectionAnimation.enter) && sectionAnimation.enter.effect !== "none" && sectionAnimation.enter.trigger !== "load";
    if (underScroll) sectionScrollEntrance = true;
    forEachSectionAnimation(section, (animation) => {
      check(animation);
      if (underScroll && isLoadPlay(animation)) needs.plays = true;
    }, place);
  }
  // A site kind's load play, on an element of a section with a scroll entrance.
  if (kindLoadPlay && sectionScrollEntrance) needs.plays = true;
  return needs;
}

/** Whether a page needs the entrance script: it holds a scroll entrance (a section's or an element's, `trigger` not `load`). */
export function needsAnimationRuntime(sections: readonly unknown[], blocks: Readonly<Record<string, unknown>> = {}): boolean {
  return scriptNeeds(sections, blocks).entrance;
}

/** Whether a page needs the play script: a scroll or click play (an element's own, or a site kind's), or a load play that waits for its element's scroll entrance. */
export function needsAnimationPlays(sections: readonly unknown[], blocks: Readonly<Record<string, unknown>> = {}, theme?: { motion?: { components?: unknown } }): boolean {
  return scriptNeeds(sections, blocks, theme).plays;
}
