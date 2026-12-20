/**
 * What is wrong or wasted in one animation, given who owns it (5.1: zod does not know the owner). The shape rules that
 * hold anywhere are in `schema.ts`; these need the owner, the section it sits in or the site default it was merged with.
 * Plain data in, a list of problems out: the server merge reports the groups it dropped (4.3 step 3), and the editor and
 * the publish check (RS-ANIM-06) read the same list. Every problem is a warning: a document with one still loads and renders.
 */
import { AUTOMATIC_PLAY_LIMIT, CLIPPING_FILL_VARIANTS, ENGINE_DEFAULTS, FLASH_MIN_CYCLE, LOAD_ENTRANCE_LIMIT, PLAY_DURATIONS, type GroupName } from "./vocabulary";

/** Who holds the animation: the owner decides whether `items` and `stagger` make sense. */
export type AnimationOwner = "section" | "freeform" | "box" | "list" | "part" | "component" | "video-embed" | "map" | "list-display";

/** The owners whose element is a facade or a client island, not a plain element: a stored animation is not drawn on them (`draw-part.tsx`). A video file is a plain `<video>` and is `part`. */
const NOT_DRAWN_OWNERS: readonly AnimationOwner[] = ["video-embed", "map", "list-display"];

export interface AnimationProblem {
  /** snake_case, like the publish check ids. */
  id: string;
  /** The group the problem is about. */
  group: GroupName;
  /** Plain English; the editor and publish say it in Greek. */
  message: string;
}

/** The slice of an animation the checks read; a full `Animation` fits. */
interface CheckedAnimation {
  enter?: { effect: string; trigger?: string; duration?: number; delay?: number; items?: boolean; stagger?: number };
  hover?: { effect: string; shadow?: boolean; target?: string };
  play?: { effect: string; trigger: string; duration?: number; repeat?: number | "infinite" };
  follow?: { effect: string };
}

/** Two groups that drive the same property: the one that came from the site gives way (4.3 step 3). */
export interface Conflict {
  pair: readonly [GroupName, GroupName];
  reason: string;
}

/** The pairs of 4.3 step 3: they share `opacity` or `translate`, so they cannot share one element. */
export function conflictsOf(animation: CheckedAnimation): Conflict[] {
  const conflicts: Conflict[] = [];
  const follow = animation.follow?.effect;
  if (animation.enter && animation.enter.effect !== "none" && follow === "fade") {
    conflicts.push({ pair: ["enter", "follow"], reason: "the entrance already fades the element in" });
  }
  if (animation.hover?.effect === "lift" && follow === "parallax") {
    conflicts.push({ pair: ["hover", "follow"], reason: "a lift and a parallax both drive the element's translate" });
  }
  if (animation.play?.effect === "flash" && follow === "fade") {
    conflicts.push({ pair: ["play", "follow"], reason: "a flash and a scroll fade both drive the element's opacity" });
  }
  return conflicts;
}

/**
 * The zoom that spills over the neighbours of a picture with no clipping frame (IMAGE-FRAME-DESIGN section 8); the publish check reads the
 * same names. An image part and an image kind are the picture itself and take no target (`schema.ts`), so for them the zoom has none; a
 * card or a box moves the picture inside it with `target: "image"`.
 */
export const FREE_IMAGE_ZOOM_EFFECT = "scaleUp";
export const FREE_IMAGE_ZOOM_TARGET = "image";

/** The site's part in the animation being checked. */
export interface ProblemOptions {
  /** The groups of this animation that were copied from a site kind: a conflict drops these, never an own group. */
  fromSite?: ReadonlySet<GroupName>;
  /** The element sits inside a section with `motion: "off"`: nothing is written, so nothing plays. */
  insideOffSection?: boolean;
  /**
   * The picture this animation moves is set to «Ελεύθερη» (no frame), so a zoom of it has no clip to stay inside: the element itself when
   * it is an image part or a freeform image (a `scaleUp` with no target), or the picture inside a box (`target: "image"`).
   * A zoom of the icon (`target: "icon"`) is not about the picture.
   */
  freeImage?: boolean;
  /** The site's extra entrance time in ms (`theme.motion.enterExtra`): added to the engine's default length of an entrance with no duration of its own. */
  enterExtra?: number;
}

/**
 * The warnings for one animation: `items` and `stagger` only on a box, a list or a section (and `stagger` only with `items`, and not with a
 * load entrance, which has no stagger),
 * a load entrance that keeps the first screen waiting, a flash under 500 ms a cycle, an automatic play over 5 s, a pair that
 * fights over one property (dropped when it came from the site), and an animation inside a section that is off, and a zoom of a picture with no frame (`freeImage`).
 */
export function animationProblems(animation: CheckedAnimation, owner: AnimationOwner, options: ProblemOptions = {}): AnimationProblem[] {
  const problems: AnimationProblem[] = [];
  const add = (id: string, group: GroupName, message: string) => problems.push({ id, group, message });
  // The warning sits on the first stored group, so the editor shows it where the value is.
  const storedGroups: GroupName[] = ["enter", "hover", "play", "follow"];
  const firstStored = storedGroups.find((name) => {
    const group = animation[name];
    return group !== undefined && group.effect !== "none";
  });
  if (firstStored !== undefined && NOT_DRAWN_OWNERS.includes(owner)) {
    add("not_drawn", firstStored,"a video embed, a map and a list shown as a carousel, accordion, gallery or tabs draw their own facade: an animation stored on them is not drawn.");
  }
  const enter = animation.enter;
  if (enter) {
    const holdsChildren = owner === "section" || owner === "box" || owner === "list";
    if ((enter.items !== undefined || enter.stagger !== undefined) && !holdsChildren) {
      add("items_owner", "enter", "items and stagger belong to a section, a box or a list: this element has no children to enter one by one.");
    }
    if (enter.stagger !== undefined && !enter.items) add("stagger_without_items", "enter", "stagger has no effect without items.");
    // A load entrance is plain CSS with no script to wait between items, so `items` (and its stagger) have no effect there: the children enter together.
    if (enter.items && enter.trigger === "load" && enter.effect !== "none" && holdsChildren) {
      add("items_load_no_stagger", "enter", "a load entrance has no stagger: with items the children enter together, not one by one (use the scroll trigger for that).");
    }
    const loadCost = (enter.delay ?? 0) + (enter.duration ?? ENGINE_DEFAULTS.enterDuration + (options.enterExtra ?? 0));
    if (enter.trigger === "load" && enter.effect !== "none" && loadCost > LOAD_ENTRANCE_LIMIT) {
      add("load_too_slow", "enter", `a load entrance should settle within ${LOAD_ENTRANCE_LIMIT} ms, delay and duration included.`);
    }
  }
  const play = animation.play;
  if (play && play.effect === "flash" && (play.duration ?? PLAY_DURATIONS.flash) < FLASH_MIN_CYCLE) {
    add("flash_too_fast", "play", `a flash cycle is at least ${FLASH_MIN_CYCLE} ms (two flashes a second at most); the site clamps it.`);
  }
  if (play && play.effect !== "none" && (play.trigger === "load" || play.trigger === "scroll")) {
    const cycles = typeof play.repeat === "number" ? play.repeat : 1;
    if (cycles * (play.duration ?? PLAY_DURATIONS[play.effect] ?? 0) > AUTOMATIC_PLAY_LIMIT) {
      add("play_too_long", "play", `an automatic play stops within ${AUTOMATIC_PLAY_LIMIT} ms; the site cuts it.`);
    }
  }
  for (const conflict of conflictsOf(animation)) {
    const dropped = conflict.pair.find((group) => options.fromSite?.has(group));
    if (dropped) add("site_group_dropped", dropped, `${dropped} from the site is not drawn here: ${conflict.reason}.`);
    else add("groups_conflict", conflict.pair[1], `${conflict.pair[0]} and ${conflict.pair[1]} cannot share one element: ${conflict.reason}.`);
  }
  if (options.insideOffSection) add("inside_off_section", "enter", "this section has its motion off: the animations stored inside do not play.");
  if (options.freeImage && animation.hover?.effect === FREE_IMAGE_ZOOM_EFFECT && animation.hover.target !== "icon") {
    add("free_image_zoom", "hover", "the image has no frame: its zoom spills over the neighbouring elements.");
  }
  return problems;
}

const CLASS_BEFORE = /(^|\s)[a-z:-]*before:/;
const CLASS_POSITIONED = /(^|\s)(absolute|fixed|sticky)(\s|$)/;
const CLASS_CLIPS = /(^|\s)overflow-(hidden|clip)(\s|$)/;

/** The reasons `layerRefusal` gives, as plain English; the editor says each in Greek (`DROP_REASONS`), so the text is also its key. */
export const LAYER_REFUSALS = {
  clipsFocusRing: "the element must clip this fill, which would cut off the focus ring of a button or link inside it",
  collides: "the element draws a ::before or is positioned itself",
  clipsOutside: "the element clips what is outside it",
} as const;

/** The slice of a hover the layer rules read; a full `Animation["hover"]` fits. */
interface LayerHover {
  effect: string;
  shadow?: boolean;
  variant?: string;
  target?: string;
}

/** The hover effects that draw a `::before` layer (6.2), and whether the layer reaches outside the element (a shadow or a glow). */
export function hoverLayer(hover: LayerHover): { layer: boolean; outside: boolean } {
  if (hover.effect === "glow") return { layer: true, outside: true };
  if (hover.effect === "fill" || hover.effect === "lineIn" || hover.effect === "frameIn") return { layer: true, outside: false };
  // The shadow of a lift or a grow belongs to the element itself: when the icon or picture inside moves instead, there is none.
  const itself = hover.target === undefined || hover.target === "self";
  if (hover.effect === "lift") return { layer: itself && hover.shadow !== false, outside: itself && hover.shadow !== false };
  if (hover.effect === "scaleUp") return { layer: itself && hover.shadow === true, outside: itself && hover.shadow === true };
  return { layer: false, outside: false };
}

/**
 * Why a layer effect cannot be drawn on an element with these classes, or null (6.2): it has its own `::before` or is
 * positioned (the layer would collide with it), or, for an outside layer, it clips (the shadow would be cut off); a fill that
 * grows larger than its element (`round`) needs the element to clip (the generated rule gives it `overflow: hidden`), so it is
 * refused where a button or a link sits inside (`pressableChild`: its focus ring would be cut off).
 */
export function layerRefusal(className: string | undefined, hover: LayerHover, pressableChild = false): string | null {
  const { layer, outside } = hoverLayer(hover);
  if (!layer) return null;
  if (pressableChild && hover.effect === "fill" && hover.variant !== undefined && CLIPPING_FILL_VARIANTS.includes(hover.variant)) return LAYER_REFUSALS.clipsFocusRing;
  if (!className) return null;
  if (CLASS_BEFORE.test(className) || CLASS_POSITIONED.test(className)) return LAYER_REFUSALS.collides;
  if (outside && CLASS_CLIPS.test(className)) return LAYER_REFUSALS.clipsOutside;
  return null;
}
