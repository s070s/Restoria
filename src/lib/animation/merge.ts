/**
 * The merge of an element's own animation with its site kind and its section (design 4.3), as pure data in and data out. The server
 * (`resolve.ts`, which re-exports these) writes the result onto the element; the editor's panel (`edit.ts`) asks it which site groups reach
 * an element and why one does not, so what the panel shows is what the server draws. No zod and no React: the editor's bundle imports it.
 */
import { conflictsOf, layerRefusal, type AnimationProblem } from "./checks";
import type { SiteMotion } from "./components";
import type { Animation } from "./schema";
import type { ComponentKind, GroupName } from "./vocabulary";

/** A merged animation, the groups that came from the site's kind, and what the merge warned about. */
interface MergedAnimation {
  animation: Animation;
  fromSite: ReadonlySet<GroupName>;
  problems: AnimationProblem[];
}

/** What one drawing point knows about the element it draws. */
export interface ElementMotionInput {
  /** The element's own animation, if it stores one. */
  own?: Animation;
  /** The site kind the drawing point decided this element is of. */
  kind?: ComponentKind;
  /** The site: its kind defaults and the section's context. */
  site: SiteMotion;
  /** An image or icon of a kind: it sits inside a pressable host (4.3 step 2); without one it gets no kind hover or play. */
  hosted?: boolean;
  /** The host's own or kind hover or play moves the images or icons inside it, so they get no kind hover or play of their own. */
  hostMoves?: boolean;
  /** An image of the kind that is lazy; only a lazy image takes the kind's `follow`, as the level's photo fade does. Default true. */
  lazy?: boolean;
  /** The class string of the element, so a layer effect the element cannot carry is dropped (6.2). */
  className?: string;
  /** A button or a link sits inside the element: a fill that must clip (`round`) is refused, whoever set it (6.2). */
  pressableChild?: boolean;
}

export const HOST_KINDS: readonly ComponentKind[] = ["image", "icon"];

/**
 * Why the merge drops a site group, as a key the editor says in Greek (`DROP_REASONS`): a pair of groups that fight is `first-second`
 * (`conflictsOf`), a layer the element cannot carry is the text of `LAYER_REFUSALS` (or `PICTURE_LAYER`), and these.
 */
export const DROP_KEYS = {
  noHost: "no-host",
  hostMoves: "host-moves",
  hostTrigger: "host-trigger",
  /** Editor only: an icon part with an animation of its own is drawn with no site icon kind (`siteGroupsFor`); the merge never returns it. */
  ownIcon: "own-icon",
} as const;

/** A picture or an icon draws no `::before`, so an effect that is only a layer has nothing to show on one. */
export const PICTURE_LAYER = "a picture or an icon cannot draw a layer";

/** The merge and, per site group, the key of the reason the merge did not draw it (a group that is drawn, or the element's own, has none). */
interface MergeDetail {
  merged: MergedAnimation | null;
  dropped: ReadonlyMap<GroupName, string>;
}

/**
 * The merge of 4.3, with what it dropped: the element's own group replaces the kind's group of the same name (an own `effect: "none"`
 * included), a group of the site that would clash with another group is dropped with a warning, and `stillOn` / `reducedMotion` are
 * the element's own, else the kind's when every group came from the kind, else the section's. `merged` is `null` when nothing is left
 * to write, and inside a section that is off (nothing is written there, 4.2 rule 1).
 */
export function mergeComponentDefaults(input: ElementMotionInput): MergeDetail {
  const { own, kind, site } = input;
  const dropped = new Map<GroupName, string>();
  if (site.section?.off) return { merged: null, dropped };
  const kindAnimation = kind === undefined ? undefined : site.components?.[kind];
  const merged: Animation = {};
  const fromSite = new Set<GroupName>();
  if (own?.enter) merged.enter = own.enter;
  for (const group of ["hover", "play", "follow"] as const) {
    const ownGroup = own?.[group];
    if (ownGroup !== undefined) {
      Object.assign(merged, { [group]: ownGroup });
    } else if (kindAnimation?.[group] !== undefined) {
      Object.assign(merged, { [group]: kindAnimation[group] });
      fromSite.add(group);
    }
  }
  const problems: AnimationProblem[] = [];
  const remove = (group: GroupName, key: string) => {
    delete merged[group];
    fromSite.delete(group);
    dropped.set(group, key);
  };
  const drop = (group: GroupName, reason: string, key: string) => {
    remove(group, key);
    problems.push({ id: "site_group_dropped", group, message: `${group} from the site is not drawn here: ${reason}.` });
  };
  // An image or icon of a kind is moved by its host; with none, or when the host already moves it, it gets no hover or play.
  if (kind !== undefined && HOST_KINDS.includes(kind) && (input.hosted !== true || input.hostMoves === true)) {
    const key = input.hosted === true ? DROP_KEYS.hostMoves : DROP_KEYS.noHost;
    if (fromSite.has("hover")) remove("hover", key);
    if (fromSite.has("play")) remove("play", key);
  }
  if (fromSite.has("follow") && input.lazy === false) remove("follow", "not-lazy");
  if (fromSite.has("hover") && merged.hover) {
    // A picture or an icon draws no `::before`, so an effect that is only a layer has nothing to show on one (a lift or a grow still moves it, without its shadow).
    const onlyLayer = ["glow", "fill", "lineIn", "frameIn"].includes(merged.hover.effect);
    const refusal = kind !== undefined && HOST_KINDS.includes(kind) && onlyLayer ? PICTURE_LAYER : layerRefusal(input.className, merged.hover, input.pressableChild);
    if (refusal) drop("hover", refusal, refusal);
  } else if (merged.hover && input.pressableChild === true) {
    // The element's own hover: only the refusal that needs the tree (the clip of a fill over a button or link) applies to it.
    const refusal = layerRefusal(undefined, merged.hover, true);
    if (refusal) {
      delete merged.hover;
      problems.push({ id: "layer_refused", group: "hover", message: `hover is not drawn here: ${refusal}.` });
    }
  }
  for (const conflict of conflictsOf(merged)) {
    const droppedGroup = conflict.pair.find((group) => fromSite.has(group));
    if (droppedGroup) drop(droppedGroup, conflict.reason, `${conflict.pair[0]}-${conflict.pair[1]}`);
  }
  // One `data-ra-trigger` serves the hover and a hover play: when the site's group is host-triggered and the other is the element's own (or the reverse), the site's group is dropped.
  if (kind !== undefined && HOST_KINDS.includes(kind) && merged.hover && merged.hover.effect !== "none" && merged.play?.trigger === "hover" && fromSite.has("hover") !== fromSite.has("play")) {
    drop(fromSite.has("play") ? "play" : "hover", "its hover and its hover play would need different triggers", DROP_KEYS.hostTrigger);
  }
  const groupsDrawn = (["enter", "hover", "play", "follow"] as const).filter((group) => merged[group] !== undefined);
  if (groupsDrawn.length === 0) return { merged: null, dropped };
  const allFromKind = groupsDrawn.every((group) => fromSite.has(group));
  const stillOn = own?.stillOn ?? (allFromKind ? kindAnimation?.stillOn : undefined) ?? site.section?.stillOn;
  const reducedMotion = own?.reducedMotion ?? (allFromKind ? kindAnimation?.reducedMotion : undefined) ?? site.section?.reducedMotion;
  if (stillOn !== undefined) merged.stillOn = stillOn;
  if (reducedMotion !== undefined) merged.reducedMotion = reducedMotion;
  return { merged: { animation: merged, fromSite, problems }, dropped };
}

/** The merge of 4.3 (`mergeComponentDefaults`) without the reasons. */
export function withComponentDefaults(input: ElementMotionInput): MergedAnimation | null {
  return mergeComponentDefaults(input).merged;
}

/** Whether a merged animation moves the images or icons inside its element (a host that does leaves them no hover of their own). */
export function movesInside(animation: Animation | undefined): boolean {
  const targets = [animation?.hover?.target, animation?.play?.target];
  return targets.some((target) => target === "icon" || target === "image");
}
