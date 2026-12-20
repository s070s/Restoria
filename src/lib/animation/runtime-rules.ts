/**
 * The decisions of the page's entrance script (`src/components/shared/animation-runtime.tsx`, design 6.3) as pure functions, so
 * the tests can pin them without a browser. Client-safe on purpose: no import at all (not even `vocabulary.ts`, whose level
 * tables would ride along into the page's chunk), and the numbers it shares with the server side are pinned by a test
 * (`src/lib/reveal.test.ts`).
 */

/** The editor's preview announces each draw of the page (and asks for a replay) with this event on `window`; the script listens for it. */
export const ANIMATION_EVENT = "restoria:animations";

/** The shared observer's bottom margin (`reveal.tsx` `IN_VIEW_MARGIN`): a block enters 80 px inside the bottom of the screen. */
export const LINE_MARGIN_PX = 80;
/** The longest a staggered item waits for its turn, in ms: the n-th item waits min(n x stagger, this). */
export const STAGGER_CAP_MS = 1500;
/** The gap between items when neither the section nor the level names one (`ENGINE_DEFAULTS.stagger`). */
export const DEFAULT_STAGGER_MS = 80;

export type EntranceAnchor = "bottom" | "center";
export type ReplayMode = "once" | "everyTime" | "mirror";

/** The screen line a block must reach: 80 px above the bottom edge (`bottom`, today's rule) or the middle of the screen. */
export function entranceLine(viewportHeight: number, anchor: EntranceAnchor | null): number {
  return anchor === "center" ? viewportHeight / 2 : viewportHeight - LINE_MARGIN_PX;
}

/**
 * Whether a block whose top edge sits `top` px below the top of the screen has passed the line far enough: `visible` (0..1) of
 * its height, or of the way up to the line when it is taller than that. `visible` 0 is "the top edge reached the line".
 */
export function reachedLine(top: number, height: number, line: number, visible: number): boolean {
  return line - top >= visible * Math.min(height, line);
}

/**
 * Whether a block has reached its line: it has passed it far enough (`reachedLine`), or lies wholly above it, or the page cannot
 * scroll any further (`pageEnd`). The last two keep a block near the end of the page, which can never be scrolled up to a centre
 * line or past a high `visible` share, from waiting hidden for ever.
 */
export function hasReachedLine(top: number, height: number, bottom: number, line: number, visible: number, pageEnd: boolean): boolean {
  return pageEnd || bottom <= line || reachedLine(top, height, line, visible);
}

/** Whether the page is scrolled to its end: the bottom of the screen is at (or within a pixel of) the bottom of the document. */
export function isPageEnd(scrollY: number, viewportHeight: number, documentHeight: number): boolean {
  return Math.ceil(scrollY + viewportHeight) >= documentHeight - 1;
}

/** The delay of the `rank`-th (0-based) item of a batch that scrolled into view together: min(rank x stagger, 1500 ms). */
export function staggerWait(rank: number, staggerMilliseconds: number): number {
  return Math.min(rank * staggerMilliseconds, STAGGER_CAP_MS);
}

/** Whether a block is wholly off the screen: below its bottom edge or above its top edge. */
export function isFullyOutside(top: number, bottom: number, viewportHeight: number): boolean {
  return top >= viewportHeight || bottom <= 0;
}

/** What a block that entered does when it leaves the observed area again. */
type Departure = "pending" | "out" | "wait";

/**
 * `everyTime` and `mirror` blocks (`once` ones are never watched again): wholly off the screen, they wait hidden again
 * (`pending`) at once; still partly on screen, a `mirror` block that fell back below the line plays out (`out`: the entrance
 * backwards), anything else waits (`wait`) until a scroll takes it off the screen, so it is never hidden while visible.
 */
export function departure(replay: ReplayMode, top: number, bottom: number, viewportHeight: number, line: number): Departure {
  if (isFullyOutside(top, bottom, viewportHeight)) return "pending";
  return replay === "mirror" && top >= line ? "out" : "wait";
}

/** The three device queries of `stillOn` (design 3): phone < 640 px, tablet 640..1023 px, desktop from 1024 px; `css.ts` writes the same ranges. */
export const STILL_QUERIES: Readonly<Record<string, string>> = {
  phone: "(max-width:639.98px)",
  tablet: "(min-width:640px) and (max-width:1023.98px)",
  desktop: "(min-width:1024px)",
};

/** Whether the device now shown is one a block is still on: `stillOn` is the attribute's space list (`data-ra-still`). */
export function isStillNow(stillOn: string | null | undefined, matches: (query: string) => boolean): boolean {
  if (!stillOn) return false;
  // A device the table lacks asks the browser for a query it cannot match: the server writes only the three.
  return stillOn.split(" ").some((device) => matches(STILL_QUERIES[device]));
}
