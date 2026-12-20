/**
 * The focus «spotlight» of the blocks (`theme.sections.focus`): the pure maths of the script
 * `src/components/shared/section-focus.tsx` (the fallback for browsers without scroll-driven animations), kept apart so it is
 * tested without a browser. The stylesheet (`focusRules`, section-look.ts) draws the same curve with `animation-timeline: view()`;
 * the script reads the distance of a block from the middle of the area in steps (`zoneDistance`; the exact geometry
 * it approximates is `focusDistance` in `section-look.test.ts`, the reference the tests hold the browser to). Every block is measured in the VISIBLE AREA: the window below the header, so the
 * area starts at the header's bottom edge (`topInset`) and `areaHeight` is the window's height minus it.
 */
import {
  FOCUS_FLOOR_RANGE,
  FOCUS_MIN_OPACITY,
  FOCUS_REACH_RANGE,
  FOCUS_SOFT_FLOOR_PERCENT,
  FOCUS_STRONG_FLOOR_PERCENT,
  FOCUS_STRONG_MIN_OPACITY,
  FOCUS_STRONG_REACH_SHARE,
  wholeNumberInRange,
  type FocusStrength,
} from "@/lib/section-look";

/** A site's own fade numbers (`theme.sections.focusFloor` / `focusReach`, whole percents); a missing one is the strength's. */
export interface FocusNumbers {
  floor?: number;
  reach?: number;
}

/**
 * The custom numbers a band carries as `data-focus-floor` / `data-focus-reach` (the attribute text, or `null` when the band has none): a
 * value that is not a whole number in its range is ignored, as the stylesheet's resolvers do.
 */
export function readFocusNumbers(floorText: string | null, reachText: string | null): FocusNumbers {
  const numbers: FocusNumbers = {};
  const floor = floorText === null || floorText.trim() === "" ? undefined : wholeNumberInRange(Number(floorText), FOCUS_FLOOR_RANGE);
  const reach = reachText === null || reachText.trim() === "" ? undefined : wholeNumberInRange(Number(reachText), FOCUS_REACH_RANGE);
  if (floor !== undefined) numbers.floor = floor;
  if (reach !== undefined) numbers.reach = reach;
  return numbers;
}





/** How many nested strips around the area's middle the fallback script watches (the last one is the whole area): its distance steps, half the area / this. */
export const FOCUS_ZONES = 10;

/**
 * The distance from the middle the script reads off the strips a block touches: `nearestZone` is the narrowest strip (1 to
 * `FOCUS_ZONES`, counted from the middle) any part of it is in, `null` when it is in none (off screen: the farthest, half the area).
 * A block in the narrowest strip is at the middle (0), so one crossing the middle is always at full strength.
 */
export function zoneDistance(nearestZone: number | null, areaHeight: number): number {
  if (nearestZone === null || nearestZone > FOCUS_ZONES) return areaHeight / 2;
  return ((Math.max(nearestZone, 1) - 1) * (areaHeight / 2)) / FOCUS_ZONES;
}

/**
 * The opacity at `distance` from the middle of the visible area: 1 at the middle, falling in a straight line to `FOCUS_MIN_OPACITY` at half the
 * area's height (its top or bottom edge) and staying there beyond. The fade length is the area's half height, so a short window (a
 * phone held sideways) fades over proportionally less scrolling. An area with no height gives 1.
 * The `strong` strength falls to `FOCUS_STRONG_MIN_OPACITY` already at `FOCUS_STRONG_REACH_SHARE` of the area's height (a third).
 * A site's own `custom.floor` (percent) replaces the strength's lowest opacity and `custom.reach` (percent of the area's height) the
 * distance where it is reached: the same numbers the stylesheet bakes into its keyframes and ranges.
 */
export function focusOpacity(distance: number, areaHeight: number, strength: FocusStrength = "soft", custom: FocusNumbers = {}): number {
  if (areaHeight <= 0) return 1;
  const strong = strength === "strong";
  const presetReach = strong ? areaHeight * FOCUS_STRONG_REACH_SHARE : areaHeight / 2;
  const reach = custom.reach === undefined ? presetReach : (areaHeight * custom.reach) / 100;
  const share = Math.min(Math.max(distance / reach, 0), 1);
  const presetFloor = strong ? FOCUS_STRONG_MIN_OPACITY : FOCUS_MIN_OPACITY;
  const minOpacity = custom.floor === undefined ? presetFloor : custom.floor / 100;
  return 1 - (1 - minOpacity) * share;
}

/** What decides one block's opacity in the fallback script. */
interface BlockOpacityInput {
  /** The block's distance from the middle of the visible area, pixels (`zoneDistance`). */
  distance: number;
  areaHeight: number;
  strong: boolean;
  numbers: FocusNumbers;
  /** A `#hash` jump landed on, in or around the block. */
  isJumpTarget: boolean;
  /** Held sharp: the block of a keyboard focus, or a block of the first band that starts above the middle while the page is at its top. */
  focused: boolean;
}

/** The opacity the fallback script draws one block with: sharp when focused or a jump target, else the normal curve (one floor for every kind of block, as the stylesheet). */
export function blockOpacity(input: BlockOpacityInput): number {
  if (input.focused || input.isJumpTarget) return 1;
  const presetFloor = input.strong ? FOCUS_STRONG_FLOOR_PERCENT : FOCUS_SOFT_FLOOR_PERCENT;
  const curve = focusOpacity(input.distance, input.areaHeight, input.strong ? "strong" : "soft", { ...input.numbers, floor: input.numbers.floor ?? presetFloor });
  return curve;
}
