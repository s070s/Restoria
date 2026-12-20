/**
 * Where an open menu sits horizontally (pure, so a test can pin it). The editor's menus hang from their button's
 * right edge (`right: 0`): on a phone the button is near the middle, so the menu's natural box can start left of
 * the window, and its first letters could not be tapped.
 */

/**
 * How far (px) to shift a menu so it stays `margin` px inside `bounds` (a viewport `bounds` px wide, or the box the
 * menu can be seen in). `rect` is the menu's box at its natural position. Negative = left, positive = right.
 *
 * - Past the right edge: left, just enough, but never so far that the left edge passes `margin` inside the box.
 * - Past the left edge, and the menu fits between the margins: right, just enough to reach the left margin.
 * - A menu wider than the box keeps its left edge where it is (the stylesheet caps widths so this is rare).
 */
export function menuShift(rect: { left: number; right: number }, bounds: number | { left: number; right: number }, margin = 8): number {
  const { left, right } = typeof bounds === "number" ? { left: 0, right: bounds } : bounds;
  const minLeft = left + margin;
  const maxRight = right - margin;
  const overflowRight = rect.right - maxRight;
  if (overflowRight > 0) {
    const shift = Math.min(overflowRight, Math.max(0, rect.left - minLeft));
    return shift > 0 ? -shift : 0;
  }
  const overflowLeft = minLeft - rect.left;
  const fits = rect.right - rect.left <= maxRight - minLeft;
  return overflowLeft > 0 && fits ? overflowLeft : 0;
}
