/**
 * The animation setting (RS-ANIM-01 design, section 5.1): one optional `animation` object on a section, a freeform
 * element, a parts box and a site component kind (`theme.motion.components`), with four groups: `enter`, `hover`,
 * `play` and `follow`. Optional everywhere and never defaulted, so a document that sets nothing parses and saves
 * byte for byte as before, and `CURRENT_SCHEMA_VERSION` stays 2 (5.4).
 *
 * No Greek text and no import but zod and the vocabulary (the effect lists and what each effect takes live there so
 * the checks and the tests read one table). The Greek names live in the editor.
 */
import { z } from "zod";
import {
  COMPONENT_KINDS,
  DIRECTIONS,
  EASING_PRESETS,
  ENTER_EFFECTS,
  FOLLOW_EFFECTS,
  HOVER_EFFECTS,
  PLAY_EFFECTS,
  STRAIGHT_DIRECTIONS,
  TARGETS,
  TONES,
  VARIANTS,
  VERTICAL_DIRECTIONS,
  effectOptions,
  type GroupName,
} from "./vocabulary";

export { COMPONENT_KINDS, DIRECTIONS, EASING_PRESETS, ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS, TARGETS, TONES, VARIANTS };

const milliseconds = (min: number, max: number) => z.number().int().min(min).max(max);
const percent = z.number().int().min(0).max(100);
const curveX = z.number().min(0).max(1).multipleOf(0.01);
const curveY = z.number().min(-1).max(2).multipleOf(0.01);

const CustomEasing = z.object({ x1: curveX, y1: curveY, x2: curveX, y2: curveY }).strict();
export const Easing = z.union([z.enum(EASING_PRESETS), CustomEasing]);

const EnterAnimation = z
  .object({
    effect: z.enum(ENTER_EFFECTS),
    trigger: z.enum(["scroll", "load"]).optional(),
    duration: milliseconds(100, 3000).optional(),
    delay: milliseconds(0, 3000).optional(),
    easing: Easing.optional(),
    distance: z.number().int().min(0).max(200).optional(),
    intensity: percent.optional(),
    direction: z.enum(DIRECTIONS).optional(),
    fade: z.boolean().optional(),
    replay: z.enum(["once", "everyTime", "mirror"]).optional(),
    anchor: z.enum(["bottom", "center"]).optional(),
    visible: percent.optional(),
    items: z.boolean().optional(),
    stagger: milliseconds(0, 300).optional(),
  })
  .strict();

const HoverAnimation = z
  .object({
    effect: z.enum(HOVER_EFFECTS),
    duration: milliseconds(100, 1000).optional(),
    easing: Easing.optional(),
    distance: z.number().int().min(0).max(40).optional(),
    intensity: percent.optional(),
    direction: z.enum(STRAIGHT_DIRECTIONS).optional(),
    variant: z.enum(VARIANTS).optional(),
    tone: z.enum(TONES).optional(),
    target: z.enum(TARGETS).optional(),
    shadow: z.boolean().optional(),
  })
  .strict();

const PlayAnimation = z
  .object({
    effect: z.enum(PLAY_EFFECTS),
    trigger: z.enum(["load", "scroll", "hover", "click"]),
    duration: milliseconds(300, 3000).optional(),
    delay: milliseconds(0, 3000).optional(),
    easing: Easing.optional(),
    intensity: percent.optional(),
    direction: z.enum(VERTICAL_DIRECTIONS).optional(),
    variant: z.enum(VARIANTS).optional(),
    repeat: z.union([z.number().int().min(1).max(10), z.literal("infinite")]).optional(),
    target: z.enum(TARGETS).optional(),
  })
  .strict();

const FollowAnimation = z
  .object({ effect: z.enum(FOLLOW_EFFECTS), intensity: percent.optional(), direction: z.enum(VERTICAL_DIRECTIONS).optional() })
  .strict();

const groups = {
  stillOn: z.object({ phone: z.literal(true).optional(), tablet: z.literal(true).optional(), desktop: z.literal(true).optional() }).strict().optional(),
  reducedMotion: z.enum(["none", "fade"]).optional(),
};

/** What the shape rules read; every animation, a section's and a component kind's included, fits it. */
interface AnimationShape {
  enter?: z.infer<typeof EnterAnimation>;
  hover?: z.infer<typeof HoverAnimation>;
  play?: z.infer<typeof PlayAnimation>;
  follow?: z.infer<typeof FollowAnimation>;
  stillOn?: { phone?: true; tablet?: true; desktop?: true };
  reducedMotion?: "none" | "fade";
}

type Issue = (path: (string | number)[], message: string) => void;

/** A `direction`, `variant` or `target` the effect does not take (`EFFECT_OPTIONS`), reported at its own path. */
function checkOptions(group: GroupName, value: { effect: string; direction?: string; variant?: string; target?: string }, issue: Issue): void {
  if (value.effect === "none") return;
  const options = effectOptions(group, value.effect);
  if (value.direction !== undefined && !(options?.directions as readonly string[] | undefined)?.includes(value.direction)) {
    issue([group, "direction"], `${group}.${value.effect} takes no direction "${value.direction}".`);
  }
  if (value.variant !== undefined && !(options?.variants as readonly string[] | undefined)?.includes(value.variant)) {
    issue([group, "variant"], `${group}.${value.effect} takes no variant "${value.variant}".`);
  }
  if (value.target !== undefined && !(options?.targets as readonly string[] | undefined)?.includes(value.target)) {
    issue([group, "target"], `${group}.${value.effect} cannot move "${value.target}" inside it.`);
  }
}

/** The shape rules of one animation (5.1 `checkAnimation`); plain-English messages that name the path. */
function checkAnimation(animation: AnimationShape, context: z.RefinementCtx): void {
  const issue: Issue = (path, message) => context.addIssue({ code: "custom", path, message });
  if (Object.keys(animation).length === 0) issue([], "An animation with nothing in it is stored as no key at all.");
  for (const group of ["enter", "hover", "play", "follow"] as const) {
    const value = animation[group];
    if (value) checkOptions(group, value, issue);
  }
  if (animation.play?.repeat === "infinite" && animation.play.trigger !== "hover") {
    issue(["play", "repeat"], 'An endless play ("infinite") is allowed only when it starts on hover.');
  }
  const still = animation.stillOn;
  if (still?.phone && still.tablet && still.desktop) issue(["stillOn"], 'stillOn names all three devices: use the effect "none" instead.');
  if (animation.hover?.effect === "lift" && animation.follow?.effect === "parallax") {
    issue(["follow"], "A lift on hover and a parallax both drive the element's translate: use one of them.");
  }
  if (animation.enter && animation.enter.effect !== "none" && animation.follow?.effect === "fade") {
    issue(["follow"], "An entrance already fades the element in: it cannot share the element with a scroll fade.");
  }
  if (animation.play?.effect === "flash" && animation.follow?.effect === "fade") {
    issue(["follow"], "A flash and a scroll fade both drive the element's opacity: use one of them.");
  }
}

/** An element's or part's animation. Optional everywhere and never defaulted: absent = today's output. */
export const Animation = z
  .object({ enter: EnterAnimation.optional(), hover: HoverAnimation.optional(), play: PlayAnimation.optional(), follow: FollowAnimation.optional(), ...groups })
  .strict()
  .superRefine(checkAnimation);

/** A section's: its entrance (whole or item by item) and what the elements inside inherit. */
export const SectionAnimation = z.object({ enter: EnterAnimation.optional(), ...groups }).strict().superRefine(checkAnimation);

/**
 * The doctor hero's `portraitAnimation` (RS-ANIM-08): the portrait's own entrance, devices and reduced-motion choice, the same pieces as a
 * section's; a `hover`, `play` or `follow` group is refused as an unrecognised key. It is written onto the portrait wrapper part's own `style.animation` (frame and photo).
 */
export const PortraitAnimation = SectionAnimation;

/** The stored `portraitAnimation` as the site draws it (it parses), else nothing: the one reading for the render and for the walks, so they agree. */
export function drawnPortraitAnimation(stored: unknown): PortraitAnimation | undefined {
  const parsed = PortraitAnimation.safeParse(stored);
  return parsed.success ? parsed.data : undefined;
}

/**
 * A site component kind's (`theme.motion.components.<kind>`): no entrance (the sections own entrances). Copied by the
 * server into each element of the kind (4.3), so its `stillOn` and `reducedMotion` are drawn like an element's own.
 */
export const ComponentAnimation = z
  .object({ hover: HoverAnimation.optional(), play: PlayAnimation.optional(), follow: FollowAnimation.optional(), ...groups })
  .strict()
  .superRefine(checkAnimation);

/** The extra rules of the kinds: `follow` only on the image kind, a play only on hover or click, and no `target` on the image and icon kinds (there the element is the picture or icon itself). */
function checkComponents(components: Partial<Record<(typeof COMPONENT_KINDS)[number], z.infer<typeof ComponentAnimation>>>, context: z.RefinementCtx): void {
  for (const kind of COMPONENT_KINDS) {
    const animation = components[kind];
    if (!animation) continue;
    const issue: Issue = (path, message) => context.addIssue({ code: "custom", path: [kind, ...path], message });
    if (animation.follow && kind !== "image") issue(["follow"], `The ${kind} kind takes no scroll-linked effect: only the image kind does.`);
    if (animation.play && animation.play.trigger !== "hover" && animation.play.trigger !== "click") {
      issue(["play", "trigger"], `A site default plays only on hover or click, not on ${animation.play.trigger}.`);
    }
    if (kind === "image" || kind === "icon") {
      if (animation.hover?.target !== undefined) issue(["hover", "target"], `The ${kind} kind is the ${kind} itself: it takes no target.`);
      if (animation.play?.target !== undefined) issue(["play", "target"], `The ${kind} kind is the ${kind} itself: it takes no target.`);
    }
  }
}

export const ComponentAnimations = z
  .object({ button: ComponentAnimation.optional(), card: ComponentAnimation.optional(), image: ComponentAnimation.optional(), icon: ComponentAnimation.optional() })
  .strict()
  .superRefine(checkComponents);

export type Animation = z.infer<typeof Animation>;
export type SectionAnimation = z.infer<typeof SectionAnimation>;
export type PortraitAnimation = z.infer<typeof PortraitAnimation>;
export type ComponentAnimation = z.infer<typeof ComponentAnimation>;
export type ComponentAnimations = z.infer<typeof ComponentAnimations>;
