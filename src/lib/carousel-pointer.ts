/**
 * The pure rules behind the shared carousel's desktop pointer behaviour (`src/components/shared/carousel-pointer.ts`,
 * a chunk the carousel loads after hydration on devices with a fine pointer only): when a mouse press becomes a
 * drag, which way a wheel turn moves the gallery's slideshow, and when a wheel turn starts a new gesture.
 * DOM-free on purpose, so `src/lib/carousel-pointer.test.ts` pins every rule without a browser.
 *
 * Touch needs none of this: a finger swipes the scroll-snap track natively.
 */

/** A mouse press that moves less than this many CSS pixels is a click (a review's source link stays a link). */
export const DRAG_THRESHOLD_PX = 6;

/** Whether a mouse press that has moved this far from where it went down is a drag (its click is then swallowed). */
export function isDrag(distanceX: number, distanceY: number): boolean {
  return Math.hypot(distanceX, distanceY) >= DRAG_THRESHOLD_PX;
}

/** A wheel event this many milliseconds after the previous one starts a new gesture: one slide per gesture. */
export const WHEEL_GESTURE_GAP_MS = 200;

/** Whether a wheel event at `now` starts a new gesture (`previous` = the last wheel event the slideshow took). */
export function startsWheelGesture(now: number, previous: number): boolean {
  return now - previous > WHEEL_GESTURE_GAP_MS;
}

/** What the slideshow's wheel rule reads (CSS pixels; the deltas as the `wheel` event gives them). */
export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** A pinch-zoom on a trackpad, or Ctrl + wheel: the browser's zoom, never a slide. */
  ctrlKey: boolean;
  /** The track's `scrollLeft`. */
  scrollLeft: number;
  /** The track's `scrollWidth - clientWidth`. */
  maxScroll: number;
}

/**
 * Which way a wheel turn over the slideshow moves it: 1 (next), -1 (previous), or 0 = not the slideshow's, the page
 * scrolls on. Only a mostly vertical turn is translated (a sideways trackpad swipe is the track's own native
 * scroll), never a zoom, and only while the track can still move that way: at its first or last slide the page
 * scrolls, so the slideshow never traps the wheel. One pixel at either end is rounding, not room to move.
 */
export function wheelDirection(input: WheelInput): -1 | 0 | 1 {
  if (input.ctrlKey || !(Math.abs(input.deltaY) > Math.abs(input.deltaX))) return 0;
  if (input.deltaY > 0) return input.scrollLeft < input.maxScroll - 1 ? 1 : 0;
  return input.scrollLeft > 1 ? -1 : 0;
}
