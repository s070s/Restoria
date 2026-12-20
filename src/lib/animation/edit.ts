/**
 * What the editor's animation panel decides (RS-ANIM-05, design 10), as plain data in and data out: which groups an owner takes,
 * which controls an effect shows, what every change writes, what a paste keeps, the 1500 ms rule of a load entrance and the keys
 * of the curve editor. No Greek text and no React: the panel (`admin/animation-panel.tsx`) draws what this says, and the tests
 * (`src/lib/animation-edit.test.ts`) pin it without a browser. It imports no zod (`schema.ts` only as a type), so the editor's
 * bundle stays free of it (`admin-imports.test.ts`).
 *
 * Nothing here writes to a document by itself: every function returns the next value, and the caller stores it only when the
 * Owner changed something (so opening the panel on an old preset rewrites nothing).
 */
import { isRecord } from "@/lib/is-record";
import { MOTION_VALUES, type MotionLevel, type MotionTheme } from "@/lib/motion";
import type { Part } from "@/lib/parts/schema";
import { treeRows } from "@/lib/parts/tree-edit";
import { safeHref } from "@/lib/safe-urls";
import type { SiteActions } from "@/lib/site-actions";
import { conflictsOf, type AnimationOwner } from "./checks";
import { fromLegacy, type FreeformLegacy, type PartLegacy } from "./legacy";
import { DROP_KEYS, mergeComponentDefaults, movesInside } from "./merge";
import type { Animation, ComponentAnimation } from "./schema";
import {
  COMPONENT_KINDS,
  DEVICES,
  ENGINE_DEFAULTS,
  EASING_CSS,
  EASING_PRESETS,
  GROUP_EFFECTS,
  LOAD_ENTRANCE_LIMIT,
  PLAY_DURATIONS,
  effectOptions,
  type ComponentKind,
  type EasingPreset,
  type GroupName,
} from "./vocabulary";

export const GROUP_ORDER: readonly GroupName[] = ["enter", "hover", "play", "follow"];

/** The `data-field-path` of a section's animation control: the outline command asks the inspector to focus it by this name. */
export const ANIMATION_FIELD = "animation";

/** One group's stored value, read loosely: the panel edits keys by name. */
type Draft = Record<string, unknown>;

/** Who the panel edits for: the owner (as `animationProblems` knows it), the site's kind when it edits a component default, and the site's level. */
export interface PanelContext {
  owner: AnimationOwner;
  /** Set when `owner` is `"component"`: the kind whose site default is edited. */
  kind?: ComponentKind;
  /** The site's motion level, for the defaults a field shows while it is absent; null: the engine's constants. */
  level: MotionLevel | null;
  /** The site's extra entrance time in ms (`theme.motion.enterExtra`), added to the default length of an entrance; unset = none. */
  enterExtra?: number;
  /** The first section of its page: a load entrance would hold the first screen, so only `scroll` is offered (4.2 rule 4). */
  firstSection?: boolean;
  /** The groups the field takes when it is narrower than its owner (the doctor hero's portrait takes `enter` only, RS-ANIM-08); unset = all the owner takes. */
  only?: readonly GroupName[];
}

/** The groups an owner takes (design 4.1): a section only its entrance, a site kind no entrance (and `follow` only on the image kind), the rest all four. */
export function groupsFor(owner: AnimationOwner, kind?: ComponentKind): readonly GroupName[] {
  if (owner === "section") return ["enter"];
  if (owner === "component") return kind === "image" ? ["hover", "play", "follow"] : ["hover", "play"];
  return GROUP_ORDER;
}

/** The groups a panel offers: its owner's, cut to `context.only` when the field is narrower. */
export function groupsOf(context: PanelContext): readonly GroupName[] {
  const groups = groupsFor(context.owner, context.kind);
  return context.only === undefined ? groups : groups.filter((group) => context.only?.includes(group));
}

/** Whether the owner holds children that can enter one by one (`items` and `stagger`). */
export function holdsChildren(owner: AnimationOwner): boolean {
  return owner === "section" || owner === "box" || owner === "list";
}

function enterTriggersFor(context: PanelContext): readonly ("scroll" | "load")[] {
  return context.owner === "section" && context.firstSection === true ? ["scroll"] : ["scroll", "load"];
}

function playTriggersFor(context: PanelContext): readonly ("scroll" | "load" | "hover" | "click")[] {
  return context.owner === "component" ? ["hover", "click"] : ["scroll", "load", "hover", "click"];
}

/** The trigger a freshly chosen play effect starts with: when the visitor reaches it, or a click on a site default (which takes only hover and click). */
function defaultPlayTrigger(context: PanelContext): "scroll" | "click" {
  return context.owner === "component" ? "click" : "scroll";
}

/* ---- numbers -------------------------------------------------------------------------------------------------------------- */

export interface NumberRange {
  min: number;
  max: number;
  unit: "ms" | "px" | "%" | "times";
}

const MS = (min: number, max: number): NumberRange => ({ min, max, unit: "ms" });
const PERCENT: NumberRange = { min: 0, max: 100, unit: "%" };

/** The ranges of design 3, per group and field: the sliders and number inputs clamp to them, the schema checks the same ones. */
export const NUMBER_RANGES: Readonly<Record<GroupName, Readonly<Record<string, NumberRange>>>> = {
  enter: { duration: MS(100, 3000), delay: MS(0, 3000), distance: { min: 0, max: 200, unit: "px" }, intensity: PERCENT, visible: PERCENT, stagger: MS(0, 300) },
  hover: { duration: MS(100, 1000), distance: { min: 0, max: 40, unit: "px" }, intensity: PERCENT },
  play: { duration: MS(300, 3000), delay: MS(0, 3000), intensity: PERCENT, repeat: { min: 1, max: 10, unit: "times" } },
  follow: { intensity: PERCENT },
};

/** The entrances that start away from their place along a direction (`distance` moves them); `fade` and `jackInTheBox` do not travel. */
const TRAVELLING_ENTRANCES: readonly string[] = ["slide", "zoomIn", "zoomOut", "rotateIn", "lightSpeed"];

function levelNumber(level: MotionLevel | null, name: "--motion-reveal-distance" | "--motion-reveal-duration" | "--motion-stagger" | "--motion-lift-distance" | "--motion-lift-duration", fallback: number): number {
  if (level === null || level === "off") return fallback;
  return parseFloat(MOTION_VALUES[level][name]);
}

/** What a number field means while it is absent, and whether the site's level decides it (the panel then says «από το επίπεδο»). */
export function numberDefault(group: GroupName, field: string, effect: string, level: MotionLevel | null, enterExtra = 0): { value: number; fromLevel: boolean } {
  // The site's extra entrance time (`theme.motion.enterExtra`) is part of the length an entrance without a duration of its own has.
  if (group === "enter" && field === "duration") return { value: levelNumber(level, "--motion-reveal-duration", ENGINE_DEFAULTS.enterDuration) + (level === "off" ? 0 : enterExtra), fromLevel: true };
  if (group === "enter" && field === "distance") return { value: levelNumber(level, "--motion-reveal-distance", ENGINE_DEFAULTS.enterDistance), fromLevel: true };
  if (group === "enter" && field === "stagger") return { value: levelNumber(level, "--motion-stagger", ENGINE_DEFAULTS.stagger), fromLevel: true };
  if (group === "hover" && field === "duration") return { value: levelNumber(level, "--motion-lift-duration", ENGINE_DEFAULTS.hoverDuration), fromLevel: true };
  if (group === "hover" && field === "distance") return { value: levelNumber(level, "--motion-lift-distance", ENGINE_DEFAULTS.hoverDistance), fromLevel: true };
  if (group === "play" && field === "duration") return { value: PLAY_DURATIONS[effect] ?? 1000, fromLevel: false };
  if (field === "intensity") return { value: 50, fromLevel: false };
  if (field === "repeat") return { value: 1, fromLevel: false };
  return { value: NUMBER_RANGES[group][field]?.min ?? 0, fromLevel: false };
}

/** `value` rounded to a whole number inside the field's range; `null` for something that is not a number. */
function clampNumber(group: GroupName, field: string, value: number): number | null {
  const range = NUMBER_RANGES[group][field];
  if (range === undefined || !Number.isFinite(value)) return null;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

/* ---- the controls an effect shows ----------------------------------------------------------------------------------------- */

export type Control =
  | { type: "number"; field: string }
  | { type: "choice"; field: "trigger" | "direction" | "variant" | "target" | "tone" | "replay" | "anchor"; options: readonly string[]; /** What an absent value means (a choice of its own), or null when an absent value is the first option. */ plain: string | null }
  | { type: "toggle"; field: "fade" | "shadow" | "items"; defaultOn: boolean }
  | { type: "repeat"; infinite: boolean }
  | { type: "easing" };

/** The direction an effect travels towards when none is stored. */
export const DEFAULT_DIRECTION: Readonly<Record<string, string>> = { slide: "up", flip: "up", lightSpeed: "left", lift: "up", bob: "up", parallax: "up" };

/**
 * The controls of one group's effect, in the order the panel draws them. Nothing for `none` (it has no settings). A control only
 * appears where the effect takes it: a direction, variant or target from `EFFECT_OPTIONS`, `distance` for a lift and the
 * travelling entrances, `intensity` where the formula reads it.
 */
export function controlsFor(group: GroupName, value: Draft, context: PanelContext): Control[] {
  const effect = String(value.effect);
  if (effect === "none") return [];
  const options = effectOptions(group, effect);
  const controls: Control[] = [];
  const choice = (field: Extract<Control, { type: "choice" }>["field"], list: readonly string[] | undefined, plain: string | null) => {
    if (list !== undefined && list.length > 0) controls.push({ type: "choice", field, options: list, plain });
  };
  if (group === "enter") {
    const triggers = enterTriggersFor(context);
    if (triggers.length > 1) choice("trigger", triggers, null);
    choice("direction", options?.directions, DEFAULT_DIRECTION[effect] === undefined ? "none" : null);
    if (effect !== "fade") controls.push({ type: "toggle", field: "fade", defaultOn: true });
    controls.push({ type: "number", field: "duration" }, { type: "number", field: "delay" });
    if (TRAVELLING_ENTRANCES.includes(effect)) controls.push({ type: "number", field: "distance" });
    if (effect !== "fade" && effect !== "slide") controls.push({ type: "number", field: "intensity" });
    controls.push({ type: "easing" });
    choice("replay", ["once", "everyTime", "mirror"], null);
    choice("anchor", ["bottom", "center"], null);
    controls.push({ type: "number", field: "visible" });
    if (holdsChildren(context.owner)) {
      controls.push({ type: "toggle", field: "items", defaultOn: false });
      if (value.items === true) controls.push({ type: "number", field: "stagger" });
    }
  } else if (group === "hover") {
    choice("direction", options?.directions, null);
    choice("variant", options?.variants, "plain");
    if (options?.takesTone) choice("tone", ["accent", "primary", "foreground"], null);
    if (context.kind !== "image" && context.kind !== "icon") choice("target", options?.targets, null);
    if (options?.shadow) controls.push({ type: "toggle", field: "shadow", defaultOn: effect === "lift" });
    controls.push({ type: "number", field: "duration" });
    if (effect === "lift") controls.push({ type: "number", field: "distance" });
    if (effect !== "lift" && effect !== "frameIn") controls.push({ type: "number", field: "intensity" });
    controls.push({ type: "easing" });
  } else if (group === "play") {
    choice("trigger", playTriggersFor(context), null);
    choice("direction", options?.directions, null);
    choice("variant", options?.variants, "plain");
    if (context.kind !== "image" && context.kind !== "icon") choice("target", options?.targets, null);
    controls.push({ type: "number", field: "duration" }, { type: "number", field: "delay" }, { type: "number", field: "intensity" });
    controls.push({ type: "repeat", infinite: value.trigger === "hover" }, { type: "easing" });
  } else {
    choice("direction", options?.directions, null);
    if (effect === "parallax") controls.push({ type: "number", field: "intensity" });
  }
  return controls;
}

/* ---- changes -------------------------------------------------------------------------------------------------------------- */

export type Change =
  /** Choose the effect of a group (`none` included): the group keeps the settings the new effect also takes. */
  | { type: "effect"; group: GroupName; effect: string }
  /** Set one field of a group; `undefined` deletes it («Επαναφορά»: the field follows the level or the effect again). */
  | { type: "set"; group: GroupName; field: string; value: unknown }
  /** Let a group inherit again (the site's, or none). */
  | { type: "clear"; group: GroupName }
  | { type: "still"; device: (typeof DEVICES)[number]; on: boolean }
  | { type: "reducedMotion"; value: "none" | "fade" | undefined }
  | { type: "paste"; animation: Animation };

/** What the panel says after a change (the Greek text is in `admin/animation-labels.ts`). */
export interface Notice {
  id: "load-clamped" | "group-dropped" | "infinite-removed" | "still-limit" | "pasted-dropped";
  values?: Readonly<Record<string, string | number>>;
}

export interface Applied {
  /** The next value, or null when nothing is left to store (the key is deleted). */
  animation: Animation | null;
  notices: Notice[];
}

const SHARED_KEYS: Readonly<Record<GroupName, readonly string[]>> = {
  enter: ["trigger", "duration", "delay", "easing", "intensity", "distance", "fade", "replay", "anchor", "visible", "items", "stagger"],
  hover: ["duration", "easing", "distance", "intensity"],
  play: ["trigger", "duration", "delay", "easing", "intensity", "repeat"],
  follow: ["intensity"],
};

/** The options an effect takes of a group, as the keys of its stored value. */
function keepsOption(group: GroupName, effect: string, key: "direction" | "variant" | "target" | "tone" | "shadow", value: unknown): boolean {
  const options = effectOptions(group, effect);
  if (key === "direction") return (options?.directions as readonly unknown[] | undefined)?.includes(value) === true;
  if (key === "variant") return (options?.variants as readonly unknown[] | undefined)?.includes(value) === true;
  if (key === "target") return (options?.targets as readonly unknown[] | undefined)?.includes(value) === true;
  if (key === "tone") return options?.takesTone === true;
  return options?.shadow === true;
}

/** `value` inside the range of `group.field`, or dropped when the new group does not take it (a play's duration under 300 becomes 300). */
function fitted(group: GroupName, field: string, value: unknown): unknown {
  if (typeof value !== "number") return value;
  return clampNumber(group, field, value) ?? undefined;
}

function chooseEffect(group: GroupName, previous: Draft | undefined, effect: string, context: PanelContext): Draft {
  const next: Draft = { effect };
  if (group === "play") next.trigger = previous?.trigger ?? defaultPlayTrigger(context);
  if (effect === "none") return next;
  for (const key of SHARED_KEYS[group]) {
    const kept = fitted(group, key, previous?.[key]);
    if (kept !== undefined && !(key in next)) next[key] = kept;
  }
  for (const key of ["direction", "variant", "target", "tone", "shadow"] as const) {
    if (previous?.[key] !== undefined && keepsOption(group, effect, key, previous[key])) next[key] = previous[key];
  }
  // The distance of a hover only means something for a lift, and an entrance's only for the travelling ones.
  if (group === "hover" && effect !== "lift") delete next.distance;
  if (group === "enter" && !TRAVELLING_ENTRANCES.includes(effect)) delete next.distance;
  if (group === "enter" && effect === "fade") delete next.fade;
  return next;
}

/** The load rule (FR-006): delay and duration together stay within 1500 ms; the duration is cut first, then the delay. `null` when nothing needs changing. */
export function clampLoadTiming(enter: Draft, level: MotionLevel | null, enterExtra = 0): { duration?: number; delay?: number } | null {
  const delay = typeof enter.delay === "number" ? enter.delay : 0;
  const duration = typeof enter.duration === "number" ? enter.duration : numberDefault("enter", "duration", String(enter.effect), level, enterExtra).value;
  if (delay + duration <= LOAD_ENTRANCE_LIMIT) return null;
  const nextDuration = Math.min(duration, LOAD_ENTRANCE_LIMIT);
  const nextDelay = Math.min(delay, LOAD_ENTRANCE_LIMIT - nextDuration);
  return {
    ...(nextDuration !== duration ? { duration: nextDuration } : {}),
    ...(nextDelay !== delay ? { delay: nextDelay } : {}),
  };
}

/** Whether the animation holds anything to store: a group, a device or a reduced-motion choice. */
function finish(draft: Record<string, unknown>): Animation | null {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(draft)) {
    if (value === undefined) continue;
    if (key === "stillOn" && (typeof value !== "object" || value === null || Object.keys(value).length === 0)) continue;
    cleaned[key] = value;
  }
  return Object.keys(cleaned).length === 0 ? null : (cleaned as Animation);
}

function withoutKey(group: Draft, key: string): Draft {
  const next = { ...group };
  delete next[key];
  return next;
}

/** After a change to `changed`, the other group of every pair that drives the same property goes (the Owner's latest choice stays); said in a notice. */
function resolveConflicts(draft: Record<string, unknown>, changed: GroupName, notices: Notice[]): void {
  for (const conflict of conflictsOf(draft as Animation)) {
    const [first, second] = conflict.pair;
    const dropped = first === changed ? second : first;
    delete draft[dropped];
    notices.push({ id: "group-dropped", values: { group: dropped, other: changed } });
  }
}

/** The groups and settings a paste keeps for `context`, and the names of what it dropped (`group` or `group.field`). */
export function pasteInto(copied: Animation, context: PanelContext): { animation: Animation | null; dropped: string[] } {
  const allowed = groupsOf(context);
  const draft: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const group of GROUP_ORDER) {
    const value = copied[group] as Draft | undefined;
    if (value === undefined) continue;
    if (!allowed.includes(group)) {
      dropped.push(group);
      continue;
    }
    let next: Draft = { ...value };
    if (group === "play" && context.owner === "component" && value.trigger !== "hover" && value.trigger !== "click") {
      dropped.push("play");
      continue;
    }
    if (group === "enter" && next.trigger === "load" && context.owner === "section" && context.firstSection === true) {
      next = withoutKey(next, "trigger");
      dropped.push("enter.trigger");
    }
    for (const key of ["items", "stagger"]) {
      if (key in next && !holdsChildren(context.owner)) {
        next = withoutKey(next, key);
        dropped.push(`${group}.${key}`);
      }
    }
    if ("target" in next && (context.kind === "image" || context.kind === "icon")) {
      next = withoutKey(next, "target");
      dropped.push(`${group}.target`);
    }
    draft[group] = next;
  }
  if (context.owner === "component" && context.kind !== "image" && copied.follow !== undefined && !dropped.includes("follow")) dropped.push("follow");
  if (copied.stillOn !== undefined) draft.stillOn = copied.stillOn;
  if (copied.reducedMotion !== undefined) draft.reducedMotion = copied.reducedMotion;
  return { animation: finish(draft), dropped };
}

/**
 * The value after one change. `current` is what the panel shows (the stored animation, or the old preset as its mapped value).
 * A change always returns a full value (never a partial one), or null when the key should go.
 */
export function applyChange(current: Animation | undefined, change: Change, context: PanelContext): Applied {
  const draft: Record<string, unknown> = { ...(current ?? {}) };
  const notices: Notice[] = [];
  const groupOf = (group: GroupName) => draft[group] as Draft | undefined;
  switch (change.type) {
    case "effect": {
      draft[change.group] = chooseEffect(change.group, groupOf(change.group), change.effect, context);
      if (change.group === "enter" && draft.enter && (draft.enter as Draft).trigger === "load") applyLoadClamp(draft, context, notices);
      resolveConflicts(draft, change.group, notices);
      break;
    }
    case "clear":
      delete draft[change.group];
      break;
    case "set": {
      const group = groupOf(change.group);
      if (group === undefined) return { animation: finish(draft), notices };
      if (change.value === undefined) {
        draft[change.group] = withoutKey(group, change.field);
        if (change.group === "enter" && change.field === "items") draft[change.group] = withoutKey(draft[change.group] as Draft, "stagger");
        break;
      }
      let value = change.value;
      if (typeof value === "number") {
        const clamped = clampNumber(change.group, change.field, value);
        if (clamped === null) return { animation: finish(draft), notices };
        value = clamped;
      }
      const next: Draft = { ...group, [change.field]: value };
      if (change.group === "enter" && change.field === "trigger" && value === "load") {
        draft.enter = next;
        applyLoadClamp(draft, context, notices);
      } else if (change.group === "play" && change.field === "trigger" && value !== "hover" && next.repeat === "infinite") {
        delete next.repeat;
        notices.push({ id: "infinite-removed" });
        draft.play = next;
      } else {
        draft[change.group] = next;
      }
      // Items off: the stagger has nothing to space.
      if (change.group === "enter" && change.field === "items" && value === false) draft.enter = withoutKey(draft.enter as Draft, "stagger");
      resolveConflicts(draft, change.group, notices);
      break;
    }
    case "still": {
      const still = { ...((draft.stillOn as Record<string, true> | undefined) ?? {}) };
      if (change.on) {
        if (Object.keys(still).length >= DEVICES.length - 1 && !still[change.device]) {
          notices.push({ id: "still-limit" });
          return { animation: finish(draft), notices };
        }
        still[change.device] = true;
      } else {
        delete still[change.device];
      }
      draft.stillOn = still;
      break;
    }
    case "reducedMotion":
      draft.reducedMotion = change.value;
      break;
    case "paste": {
      const pasted = pasteInto(change.animation, context);
      if (pasted.dropped.length > 0) notices.push({ id: "pasted-dropped", values: { names: pasted.dropped.join(",") } });
      return { animation: pasted.animation, notices };
    }
  }
  return { animation: finish(draft), notices };
}

/** A load entrance holds the first screen: delay and duration are cut to 1500 ms together, and the panel says so (FR-006). */
function applyLoadClamp(draft: Record<string, unknown>, context: PanelContext, notices: Notice[]): void {
  const enter = draft.enter as Draft;
  const cut = clampLoadTiming(enter, context.level, context.enterExtra);
  if (cut === null) return;
  draft.enter = { ...enter, ...cut };
  notices.push({ id: "load-clamped", values: { limit: LOAD_ENTRANCE_LIMIT } });
}

/* ---- where a value is shown from and written to --------------------------------------------------------------------------- */

const FREEFORM_HOVERS: readonly unknown[] = ["none", "lift", "glow"];
const FREEFORM_ENTRANCES: readonly unknown[] = ["none", "fade", "slide-up"];
const FREEFORM_SCROLLS: readonly unknown[] = ["none", "fade-in"];

/** A freeform element's old `layout.animations`, read defensively: a value outside the old lists is "none". */
export function freeformLegacy(raw: unknown): FreeformLegacy {
  const old = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    hover: FREEFORM_HOVERS.includes(old.hover) ? (old.hover as FreeformLegacy["hover"]) : "none",
    entrance: FREEFORM_ENTRANCES.includes(old.entrance) ? (old.entrance as FreeformLegacy["entrance"]) : "none",
    scroll: FREEFORM_SCROLLS.includes(old.scroll) ? (old.scroll as FreeformLegacy["scroll"]) : "none",
  };
}

/** The value the panel shows for a freeform element: its `animation`, else its old presets as the mapped value (5.3). Nothing is written by showing it. */
export function shownFreeformAnimation(layout: { animation?: Animation; animations?: unknown }): Animation | undefined {
  return layout.animation ?? fromLegacy("freeform", freeformLegacy(layout.animations));
}

/** A freeform layout with the new animation, and the old `animations` gone (it is ignored once `animation` exists, 4.2). `null` deletes both. */
export function withFreeformAnimation<L extends { animation?: Animation; animations?: unknown }>(layout: L, next: Animation | null): Omit<L, "animation" | "animations"> & { animation?: Animation } {
  const { animation: _animation, animations: _animations, ...rest } = layout;
  void _animation;
  void _animations;
  return next === null ? rest : { ...rest, animation: next };
}

/** The old `style.hover` / `style.reveal` of a box or an image, read defensively. */
function partLegacy(style: Record<string, unknown>): PartLegacy {
  const legacy: PartLegacy = {};
  if (style.hover === "lift" || style.hover === "glow" || style.hover === "none") legacy.hover = style.hover;
  if (style.reveal === "fade-in" || style.reveal === "none") legacy.reveal = style.reveal;
  return legacy;
}

/** The value the panel shows for a part: its `style.animation`, else (a box or an image) its old hover and reveal as the mapped value. */
export function shownPartAnimation(part: Part): Animation | undefined {
  const style = (part.style ?? {}) as Record<string, unknown>;
  if (style.animation !== undefined) return style.animation as Animation;
  if (part.kind !== "box" && part.kind !== "image") return undefined;
  return fromLegacy(part.kind, partLegacy(style));
}

const PORTRAIT_KEYS: readonly string[] = ["enter", "stillOn", "reducedMotion"];

/** The value the panel shows for a doctor hero's stored `portraitAnimation`: itself when it holds the entrance, `stillOn` and `reducedMotion` keys only (the site draws nothing else), else nothing. */
export function shownPortraitAnimation(stored: unknown): Animation | undefined {
  if (!isRecord(stored)) return undefined;
  const keys = Object.keys(stored);
  return keys.length > 0 && keys.every((key) => PORTRAIT_KEYS.includes(key)) ? (stored as Animation) : undefined;
}

/** The part with the new animation, and its old `hover` and `reveal` gone (ignored once `animation` exists). `null` deletes all three, and an emptied `style`. */
export function withPartAnimation(part: Part, next: Animation | null): Part {
  const { hover: _hover, reveal: _reveal, animation: _animation, ...rest } = (part.style ?? {}) as Record<string, unknown>;
  void _hover;
  void _reveal;
  void _animation;
  const style = next === null ? rest : { ...rest, animation: next };
  const { style: _style, ...withoutStyle } = part as Part & { style?: unknown };
  void _style;
  return (Object.keys(style).length === 0 ? withoutStyle : { ...withoutStyle, style }) as Part;
}

/** Whether the part draws no hover effect of its own: no old `style.hover` (other than «none») and no `animation.hover` (other than «none»). */
export function partHoverIsOff(part: Part): boolean {
  const style = (part.style ?? {}) as Record<string, unknown>;
  const animation = style.animation as Animation | undefined;
  return (style.hover === undefined || style.hover === "none") && (animation?.hover === undefined || animation.hover.effect === "none");
}

/** The part with no hover effect of its own: the old `style.hover` and the animation's hover group go; the rest of the animation (and `reveal`) stays. */
export function withoutPartHover(part: Part): Part {
  const style = { ...((part.style ?? {}) as Record<string, unknown>) };
  delete style.hover;
  const animation = style.animation as Animation | undefined;
  if (animation?.hover !== undefined) {
    const rest = { ...animation };
    delete rest.hover;
    if (Object.keys(rest).length === 0) delete style.animation;
    else style.animation = rest;
  }
  const { style: _style, ...withoutStyle } = part as Part & { style?: unknown };
  void _style;
  return (Object.keys(style).length === 0 ? withoutStyle : { ...withoutStyle, style }) as Part;
}

const LIST_DISPLAYS_WITH_OWN_ISLAND: readonly unknown[] = ["carousel", "accordion", "gallery", "tabs"];

/** The owner a part is, for the checks (a video embed, a map and a list shown as an island are not drawn with an animation). */
export function partOwner(part: Part): AnimationOwner {
  if (part.kind === "box") return "box";
  if (part.kind === "map") return "map";
  if (part.kind === "video") return /^https?:/i.test(String((part.props as { url?: unknown } | undefined)?.url ?? "")) ? "video-embed" : "part";
  if (part.kind === "list") return LIST_DISPLAYS_WITH_OWN_ISLAND.includes((part.props as { display?: unknown } | undefined)?.display) ? "list-display" : "list";
  return "part";
}

/** The site kind a part is of (4.3): a button, an image or an icon. A box is a card only where the engine's recipes draw one, which no user box does. */
export function partKind(part: Part): ComponentKind | undefined {
  return part.kind === "button" ? "button" : part.kind === "image" ? "image" : part.kind === "icon" ? "icon" : undefined;
}

/**
 * The site kind a freeform element is of: an image, or none. Its button and link are drawn with the freeform recipes (`FREEFORM_BUTTON_CLASS`,
 * `FREEFORM_LINK_CLASS`), which are not button-like (`isButtonLike` in `preset-anchors.tsx`), so the server gives them no kind.
 */
export function freeformKind(type: string): ComponentKind | undefined {
  return type === "image" ? "image" : undefined;
}

/** `theme` with the kind's default set, or removed with `null`; an emptied `components` and an emptied `motion` go too, so a site left as it was stores nothing. */
export function withKindAnimation<T extends MotionTheme>(theme: T, kind: ComponentKind, next: ComponentAnimation | null): T {
  const components = { ...theme.motion?.components };
  if (next === null) delete components[kind];
  else components[kind] = next;
  const motion = { ...theme.motion };
  if (Object.keys(components).length === 0) delete motion.components;
  else motion.components = components;
  const result: T = { ...theme };
  if (Object.keys(motion).length === 0) delete result.motion;
  else result.motion = motion;
  return result;
}

/** The kinds in the order the site editor lists them. */
export const SITE_KINDS: readonly ComponentKind[] = COMPONENT_KINDS;

/* ---- what the site gives an element --------------------------------------------------------------------------------------- */

/** One group of the element's site kind: reaching the element (it sets none of its own), or replaced by the element's own group of the same name. */
export interface SiteGroup {
  group: GroupName;
  effect: string;
  /** The element sets no group of this name itself, so the site's reaches it. */
  inherited: boolean;
  /** Why the server does not draw it for this element, as a key of the editor's reasons (`merge.ts`: `enter-follow`, `no-host`, ...), or null when it is drawn (or replaced). */
  droppedBecause: string | null;
}

/** The groups whose effect, unless it is `none`, makes an element's own animation write attributes (`writeAnimation` skips `none`). */
const OWN_WRITING_GROUPS = ["enter", "hover", "play", "follow"] as const;

/** What decides whether the server draws a site group on an element: its kind, and for an image or an icon its host (4.3 step 2). */
export interface SiteGroupElement {
  kind: ComponentKind;
  /** An image or an icon: it sits inside a pressable host (a button, or a box that is a link). Every freeform image is unhosted. */
  hosted?: boolean;
  /** The host's own hover or play moves the pictures and icons inside it. */
  hostMoves?: boolean;
  /** An icon part: with an animation of its own the server draws no site icon kind on it (`renderIcon` asks `partMotion` for no kind). */
  ownReplacesKind?: boolean;
  className?: string;
  pressableChild?: boolean;
}

/**
 * The groups of the element's site kind, each marked as reaching the element or replaced by its own group (an own group, `none` included,
 * replaces the site's group of the same name, 4.3 step 1). A group that reaches it but the server does not draw (it fights an own group
 * over one property, has no host, is moved by its host already, needs a layer the element cannot carry) is marked dropped, with the reason:
 * the answer is the server's own merge (`mergeComponentDefaults`).
 */
export function siteGroupsFor(own: Animation | undefined, kindDefault: ComponentAnimation | undefined, allowed: readonly GroupName[], element: SiteGroupElement): SiteGroup[] {
  if (kindDefault === undefined) return [];
  // An icon part's own animation replaces the site's icon kind only when it writes something (`renderIcon`: `motion.output === null`
  // draws the kind); one whose groups are all «Καμία» writes nothing, so the icon is drawn as if it had none.
  const ownWrites = own !== undefined && OWN_WRITING_GROUPS.some((group) => own[group] !== undefined && own[group]?.effect !== "none");
  const replacesKind = element.ownReplacesKind === true;
  const effectiveOwn = replacesKind && !ownWrites ? undefined : own;
  const { dropped } = mergeComponentDefaults({
    own: effectiveOwn,
    kind: element.kind,
    site: { components: { [element.kind]: kindDefault } },
    hosted: element.hosted,
    hostMoves: element.hostMoves,
    className: element.className,
    pressableChild: element.pressableChild,
  });
  const ownDropsAll = replacesKind && ownWrites;
  const groups: SiteGroup[] = [];
  for (const group of ["hover", "play", "follow"] as const) {
    const site = kindDefault[group];
    if (site === undefined || !allowed.includes(group)) continue;
    const inherited = effectiveOwn?.[group] === undefined;
    const reason = ownDropsAll ? DROP_KEYS.ownIcon : (dropped.get(group) ?? null);
    groups.push({ group, effect: site.effect, inherited, droppedBecause: inherited ? reason : null });
  }
  return groups;
}

/**
 * Whether the server draws a part as the image or icon inside a pressable host, and whether that host already moves it (4.3 step 2): the
 * outermost ancestor that is a button or a box with a link is the host (a link box inside it is no new one), and `hostMoves` is its own hover or
 * play aimed at the pictures or icons inside it. A part with no such ancestor is unhosted.
 */
export function partHost(root: Part, partId: string, actions: SiteActionsKnown = NO_ACTIONS): { hosted: boolean; hostMoves: boolean } {
  const rows = treeRows(root);
  let row = rows.find((candidate) => candidate.part.id === partId);
  let host: Part | undefined;
  // Walking up, the last host met is the outermost one.
  while (row !== undefined && row.parentId !== null) {
    const parentId: string = row.parentId;
    row = rows.find((candidate) => candidate.part.id === parentId);
    if (row !== undefined && isHostPart(row.part, actions)) host = row.part;
  }
  return host === undefined ? { hosted: false, hostMoves: false } : { hosted: true, hostMoves: movesInside(shownPartAnimation(host)) };
}

/** Which of the site's actions lead somewhere (`readers.getSiteActions`: a missing phone or booking link is null). */
type SiteActionsKnown = Pick<SiteActions, "call" | "book">;
const NO_ACTIONS: SiteActionsKnown = { call: null, book: null };

/** Whether a link, pop-up or site action leads somewhere, as the server's `targetLink` decides (a box with no target, or one that leads nowhere, draws no link). */
function leadsSomewhere(link: { type?: unknown; href?: unknown; action?: unknown }, actions: SiteActionsKnown): boolean {
  if (link.type === "popup") return true;
  if (link.type === "action") return (link.action === "call" || link.action === "book") && actions[link.action] !== null;
  return link.type === "link" && safeHref(link.href) !== undefined;
}

function isHostPart(part: Part, actions: SiteActionsKnown): boolean {
  if (part.kind === "button") return true;
  if (part.kind !== "box") return false;
  const link = part.props?.link as { type?: unknown; href?: unknown; action?: unknown } | undefined;
  if (link === undefined || link === null || typeof link.type !== "string") return false;
  return leadsSomewhere(link, actions);
}

/* ---- the curve editor ----------------------------------------------------------------------------------------------------- */

export interface Curve {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const CURVE_X_RANGE = { min: 0, max: 1 } as const;
export const CURVE_Y_RANGE = { min: -1, max: 2 } as const;
/** One arrow key moves a handle by this, and Shift + arrow by `CURVE_BIG_STEP` (design 10). */
export const CURVE_STEP = 0.01;
export const CURVE_BIG_STEP = 0.1;

const CURVE_NUMBER = /-?\d*\.?\d+/g;

/** A preset as its four numbers, or null for the ones that are not one Bézier (`spring` is a `linear()` list). `linear` is the straight line. */
export function presetCurve(preset: EasingPreset): Curve | null {
  if (preset === "linear") return { x1: 0, y1: 0, x2: 1, y2: 1 };
  const numbers = EASING_CSS[preset].startsWith("cubic-bezier") ? (EASING_CSS[preset].match(CURVE_NUMBER) ?? []).map(Number) : [];
  return numbers.length === 4 ? { x1: numbers[0], y1: numbers[1], x2: numbers[2], y2: numbers[3] } : null;
}

function roundCurveValue(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clampCurveValue(name: keyof Curve, value: number): number {
  const range = name === "x1" || name === "x2" ? CURVE_X_RANGE : CURVE_Y_RANGE;
  return roundCurveValue(Math.min(range.max, Math.max(range.min, value)));
}

/** The stored easing as the curve the editor shows: a custom one as is, a preset as its numbers, nothing (absent) as `fallback`. */
export function curveOf(easing: unknown, fallback: EasingPreset): Curve {
  if (typeof easing === "object" && easing !== null) {
    const custom = easing as Curve;
    return { x1: custom.x1, y1: custom.y1, x2: custom.x2, y2: custom.y2 };
  }
  const preset = typeof easing === "string" && (EASING_PRESETS as readonly string[]).includes(easing) ? (easing as EasingPreset) : fallback;
  return presetCurve(preset) ?? presetCurve("easeOutBack") ?? { x1: 0, y1: 0, x2: 1, y2: 1 };
}

const ARROWS: Readonly<Record<string, { axis: "x" | "y"; sign: 1 | -1 }>> = {
  ArrowLeft: { axis: "x", sign: -1 },
  ArrowRight: { axis: "x", sign: 1 },
  ArrowUp: { axis: "y", sign: 1 },
  ArrowDown: { axis: "y", sign: -1 },
};

/** Whether `key` is one of the four arrows a handle answers to. */
export function isCurveKey(key: string): boolean {
  return Object.hasOwn(ARROWS, key);
}

/**
 * The curve after an arrow key on handle 1 or 2: 0.01 a step, 0.1 with Shift; left and right move x, up and down move y (up raises it).
 * The result stays inside the stored ranges and on two decimals, so it is always a value the schema accepts.
 */
export function nudgeCurve(curve: Curve, handle: 1 | 2, key: string, shift: boolean): Curve {
  const arrow = ARROWS[key];
  if (arrow === undefined) return curve;
  const field = `${arrow.axis}${handle}` as keyof Curve;
  const step = shift ? CURVE_BIG_STEP : CURVE_STEP;
  return { ...curve, [field]: clampCurveValue(field, curve[field] + arrow.sign * step) };
}

/** The curve as the CSS the sample uses (the same text the generated sheet writes for a custom easing). */
export function curveCss(curve: Curve): string {
  return `cubic-bezier(${curve.x1},${curve.y1},${curve.x2},${curve.y2})`;
}

/** The effects of a group in the order the picker lists them: «Καμία» first, the calm ones, then the labelled ones. */
export function effectsInPickerOrder(group: GroupName): string[] {
  const all = GROUP_EFFECTS[group].filter((effect) => effect !== "none");
  const tone = (effect: string) => effectOptions(group, effect)?.tone ?? "calm";
  return ["none", ...all.filter((effect) => tone(effect) === "calm"), ...all.filter((effect) => tone(effect) !== "calm")];
}
