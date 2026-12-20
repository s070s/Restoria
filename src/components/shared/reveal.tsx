"use client";

import { useEffect, useRef, type ReactNode, type RefObject } from "react";

interface RevealProps {
  children: ReactNode;
  /** Extra delay in seconds, for stagger effects. */
  delay?: number;
  className?: string;
  /** A freeform element's id, as the `data-el` its grid placement is styled by (`freeformElementCss`). */
  dataEl?: string;
  /** The element drawn: a `div` (default), or an `li` when the block is one entry of a list, which may hold
   * only `li`s (a screen reader then counts the entries right). */
  as?: "div" | "li";
}

/** The classes `globals.css` animates: hidden below the fold, then the fade-and-rise (`@keyframes reveal-rise`). */
export const REVEAL_PENDING_CLASS = "reveal-pending";
export const REVEAL_IN_CLASS = "reveal-in";
/** A block rises once it is 80 px inside the bottom of the screen, not the moment its top edge appears. */
const IN_VIEW_MARGIN = "0px 0px -80px 0px";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
/**
 * The mark of «no motion» (DRK1112): `<html data-motion="off">` when the site's level is off, or the wrapper of one
 * section that opted out (`InlineSection.motion`, `MotionOffScope`). A block inside either never moves. Spelled as
 * `MOTION_ATTRIBUTE` and `"off"` in `src/lib/motion.ts` (a test pins both); not imported, so that file's tables stay out of the page.
 */
export const MOTION_OFF_SELECTOR = '[data-motion="off"]';
/**
 * The marks of the per-element animation setting (design 6.1) a `Reveal` reads: an element or section wrapper with its own
 * entrance (`data-ra-enter`), whether it staggers its items (`data-ra-items`), whether that entrance runs at load
 * (`data-ra-enter-on`, then it needs no script), and the mark a block leaves for the entrance script (`data-ra-item`).
 * A test pins the names against `src/lib/animation/resolve.ts`.
 */
export const ENTRANCE_SELECTOR = "[data-ra-enter]";
export const ITEMS_ATTRIBUTE = "data-ra-items";
export const ENTRANCE_ON_ATTRIBUTE = "data-ra-enter-on";
export const ITEM_ATTRIBUTE = "data-ra-item";
/** The CSS variable of the level's gap between neighbouring entrances (`--motion-stagger`, `motion.ts`). */
const STAGGER_VARIABLE = "--motion-stagger";
/** At most this many neighbours are staggered: the fifth block of a batch enters with the fourth. */
const MAX_STAGGERED = 4;

/**
 * What a `Reveal` is to the entrance around it (design 4.2 rules 4 and 6): inside an element or section with its own entrance it never
 * hides itself (`nested`, so nothing moves twice), and inside an `items` one that is not a load entrance it is one of the items
 * (`item`: the entrance script plays it); otherwise it is its own, the old fade-and-rise (`own`).
 */
export function revealRole(element: Element): "own" | "nested" | "item" {
  const entrance = element.closest(ENTRANCE_SELECTOR);
  if (!entrance) return "own";
  return entrance.hasAttribute(ITEMS_ATTRIBUTE) && !entrance.hasAttribute(ENTRANCE_ON_ATTRIBUTE) ? "item" : "nested";
}

/** Whether a block whose top edge sits `top` px below the top of the screen starts out of sight (below the fold). */
export function startsBelowFold(top: number, viewportHeight: number): boolean {
  return top >= viewportHeight;
}

/**
 * Whether a block fades in on scroll at all: not for a visitor who asked for less motion, not inside «no motion»
 * (`MOTION_OFF_SELECTOR`: the site's level off, or a section that opted out), and only a block that starts below the fold.
 */
export function revealsOnScroll(reducedMotion: boolean, motionOff: boolean, top: number, viewportHeight: number): boolean {
  return !reducedMotion && !motionOff && startsBelowFold(top, viewportHeight);
}

/**
 * The delay in seconds of a block entering as the `rank`-th (0-based) of the blocks that scrolled into view together.
 * With a level that names a stagger (`stepMilliseconds` > 0: calm 90 ms, lively 120 ms) the neighbours enter one step
 * apart, at most four of them; with none (a site that sets no level) the block keeps the delay its caller gave it.
 */
export function entryDelay(rank: number, stepMilliseconds: number, ownDelay: number): number {
  if (!(stepMilliseconds > 0)) return ownDelay;
  return (Math.min(rank, MAX_STAGGERED - 1) * stepMilliseconds) / 1000;
}

/** What each watched block does when it scrolls into view. One observer serves every `Reveal` and every animated element on the page. */
const onEnter = new Map<Element, (rank: number, stepMilliseconds: number) => void>();
/** The blocks that also ask to hear when they leave (a replaying entrance): they stay watched until `unwatchInView`. */
const onLeave = new Map<Element, () => void>();
let sharedObserver: IntersectionObserver | null = null;

function observer(): IntersectionObserver {
  if (sharedObserver) return sharedObserver;
  sharedObserver = new IntersectionObserver(
    (entries) => {
      // One style read per batch: the level's stagger step, in ms (NaN when the site sets no level).
      const step = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(STAGGER_VARIABLE));
      let rank = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          onLeave.get(entry.target)?.();
          continue;
        }
        const reveal = onEnter.get(entry.target);
        if (!onLeave.has(entry.target)) unwatchInView(entry.target);
        reveal?.(rank++, step);
      }
    },
    { rootMargin: IN_VIEW_MARGIN },
  );
  return sharedObserver;
}

/**
 * The page's one observer (design 6.3): `reveal` runs when `element` is 80 px inside the bottom of the screen, with its rank among
 * the blocks that entered together and the level's stagger step. Without `leave` the block is watched once; with it, it stays
 * watched (and `leave` runs each time it falls out of that area) until `unwatchInView`. The entrance script
 * (`animation-runtime.tsx`) is its other user.
 */
export function watchInView(element: Element, reveal: (rank: number, stepMilliseconds: number) => void, leave?: () => void) {
  onEnter.set(element, reveal);
  if (leave) onLeave.set(element, leave);
  observer().observe(element);
}

export function unwatchInView(element: Element) {
  onEnter.delete(element);
  onLeave.delete(element);
  sharedObserver?.unobserve(element);
}

/**
 * Fade-and-rise on scroll — the single animation primitive of the site (plan 36 WP4 and PERF §5.2, audit I9).
 *
 * The server HTML is always the plain, visible block: no `opacity:0`, so the text shows before the scripts load,
 * without JavaScript and to every crawler. Only after hydration, and only for a block that starts below the fold,
 * is a class added that hides it at once (out of sight, so nobody sees it go); the first time it scrolls into view
 * a second class plays the CSS fade-and-rise. A block already on screen never moves, a visitor who asks for less
 * motion gets no animation at all (here, and again in `globals.css`), and neither does a block inside `data-motion="off"`:
 * the site's level «Καμία κίνηση», or a section that opted out (`MOTION_OFF_SELECTOR`). The distance, the duration and the
 * gap between neighbours come from the level's CSS variables (`motion.ts`); a site that sets no level keeps today's values.
 * Plain CSS and one shared `IntersectionObserver`: no animation library in the public pages.
 */
export function Reveal({ children, delay = 0, className, dataEl, as = "div" }: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Inside an element or a section with its own entrance (design 4.2 rules 4 and 6) a block never hides itself, so nothing moves
    // twice. When that entrance is `items`, the block is one of its items: it only says so, and the entrance script plays it.
    const role = revealRole(element);
    if (role === "item") element.setAttribute(ITEM_ATTRIBUTE, "");
    if (role !== "own") return;
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (!revealsOnScroll(reduced, element.closest(MOTION_OFF_SELECTOR) !== null, element.getBoundingClientRect().top, window.innerHeight)) return;

    element.classList.add(REVEAL_PENDING_CLASS);
    watchInView(element, (rank, step) => {
      element.style.setProperty("--reveal-delay", `${entryDelay(rank, step, delay)}s`);
      element.classList.replace(REVEAL_PENDING_CLASS, REVEAL_IN_CLASS);
    });
    return () => {
      unwatchInView(element);
      // Never leave a block hidden behind: an effect that re-runs shows it again.
      element.classList.remove(REVEAL_PENDING_CLASS);
    };
  }, [delay]);

  if (as === "li") {
    return (
      <li ref={ref as RefObject<HTMLLIElement>} className={className} data-el={dataEl}>
        {children}
      </li>
    );
  }
  return (
    <div ref={ref as RefObject<HTMLDivElement>} className={className} data-el={dataEl}>
      {children}
    </div>
  );
}
