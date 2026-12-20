"use client";

import { useEffect } from "react";
import { blockOpacity, FOCUS_ZONES, readFocusNumbers, zoneDistance, type FocusNumbers } from "@/lib/section-focus";
import {
  BAND_FIRST_ATTRIBUTE,
  FOCUS_BLOCK_SELECTOR,
  FOCUS_FLOOR_ATTRIBUTE,
  FOCUS_REACH_ATTRIBUTE,
  FOCUS_SECTION_ATTRIBUTE,
  FOCUS_STRONG_ATTRIBUTE_VALUE,
  FOCUS_JUMP_TARGET_ELEMENT_SELECTOR,
  FOCUS_TRANSITION_MS,
} from "@/lib/section-look";

/** A turned phone or the phone browser's toolbars fire several resizes in a row: measure once they stop. */
const RESIZE_SETTLE_MS = 150;
/** A change of opacity smaller than this is not drawn. */
const MIN_VISIBLE_CHANGE = 0.01;

/** What the script keeps of one block: the strips it touches, how it is drawn now, the tween on its way there. */
interface BlockState {
  zones: Set<number>;
  strong: boolean;
  /** The band's own floor and reach (`data-focus-floor` / `data-focus-reach`), empty for the presets. */
  numbers: FocusNumbers;
  firstBand: boolean;
  /** The block's top edge in the window as the observers last reported it (`boundingClientRect`, no layout read of its own). */
  top: number;
  shown: number;
  tween: Animation | null;
}

/**
 * The root margin that leaves of the visible area (the window below the header, `top` to the window's bottom) a strip around its
 * middle reaching `zone` / `FOCUS_ZONES` of the way to its edges (zone `FOCUS_ZONES` = the whole area), in pixels: the area's height is
 * known when the observers are made, and made again when it changes.
 */
function zoneMargin(zone: number, top: number, areaHeight: number): string {
  const inset = Math.round((areaHeight / 2) * (1 - zone / FOCUS_ZONES));
  return `-${top + inset}px 0px -${inset}px 0px`;
}

/** The bottom edge of the fixed header: where the visible area starts. */
function headerBottom(): number {
  const header = document.querySelector("header");
  return header ? Math.max(Math.round(header.getBoundingClientRect().bottom), 0) : 0;
}

/** Everything one run of the script shares: the blocks it watches, the visible area's size, the observers and the pending re-measure. */
interface FocusRun {
  states: Map<HTMLElement, BlockState>;
  /** Safari before 15.4 throws on `:focus-visible`: there, no focus counts as a keyboard focus. */
  supportsFocusVisible: boolean;
  areaHeight: number;
  /** The visible area's top edge (the header's bottom), measured with the area's height. */
  areaTop: number;
  /** Between the print dialog opening and closing no block is drawn dimmed (a tween's fill would reach the paper). */
  printing: boolean;
  observers: IntersectionObserver[];
  settle: number | undefined;
}

/** Eases a block's opacity to `opacity` with a short Web Animation, replacing the tween on its way. */
function drawBlock(block: HTMLElement, state: BlockState, opacity: number) {
  if (Math.abs(opacity - state.shown) < MIN_VISIBLE_CHANGE) return;
  const current = /opacity\(([\d.]+)\)/.exec(getComputedStyle(block).filter);
  const from = state.tween && current ? Number(current[1]) : state.shown;
  const tween = block.animate([{ filter: `opacity(${from})` }, { filter: `opacity(${opacity})` }], { duration: FOCUS_TRANSITION_MS, easing: "ease", fill: "forwards" });
  state.tween?.cancel();
  state.tween = tween;
  state.shown = opacity;
}

/** Works out every block's opacity from the strips it touches, the keyboard focus and the #hash jump, and draws it. */
function applyFocus(run: FocusRun) {
  if (run.printing) return;
  const { areaHeight, areaTop, supportsFocusVisible } = run;
  const active = document.activeElement;
  const keyboard = supportsFocusVisible && active && active.matches(":focus-visible") ? active : null;
  const atTop = window.scrollY < 1;
  // The element in or on a band a #hash jump (a contents link) landed on (the skip link's target wraps every band and does not count): it and what is inside or around it is the part being read.
  const jumpTarget = document.querySelector(FOCUS_JUMP_TARGET_ELEMENT_SELECTOR);
  run.states.forEach((state, block) => {
    // At the top of the page only the first band's blocks above the middle are held sharp: the lower ones fade as everywhere (Owner 2026-11-22).
    const heldAtTop = atTop && state.firstBand && state.top < areaTop + areaHeight / 2;
    const focused = heldAtTop || (keyboard !== null && block.contains(keyboard));
    const nearest = state.zones.size > 0 ? Math.min(...state.zones) : null;
    const isJumpTarget = jumpTarget !== null && (jumpTarget.contains(block) || block.contains(jumpTarget));
    const opacity = blockOpacity({ distance: zoneDistance(nearest, areaHeight), areaHeight, strong: state.strong, numbers: state.numbers, isJumpTarget, focused });
    drawBlock(block, state, opacity);
  });
}

/** Forgets the blocks that left the page and starts watching the new ones (a known block only loses the strips it touched). */
function collectBlocks(run: FocusRun) {
  // A block that left the page is forgotten.
  run.states.forEach((state, block) => {
    if (block.isConnected) return;
    state.tween?.cancel();
    run.states.delete(block);
  });
  document.querySelectorAll<HTMLElement>(FOCUS_BLOCK_SELECTOR).forEach((block) => {
    const band = block.closest(`[${FOCUS_SECTION_ATTRIBUTE}]`);
    const known = run.states.get(block);
    if (known) {
      known.zones.clear();
      return;
    }
    run.states.set(block, {
      zones: new Set(),
      strong: band?.getAttribute(FOCUS_SECTION_ATTRIBUTE) === FOCUS_STRONG_ATTRIBUTE_VALUE,
      numbers: readFocusNumbers(band?.getAttribute(FOCUS_FLOOR_ATTRIBUTE) ?? null, band?.getAttribute(FOCUS_REACH_ATTRIBUTE) ?? null),
      firstBand: band?.hasAttribute(BAND_FIRST_ATTRIBUTE) === true,
      top: 0,
      shown: 1,
      tween: null,
    });
  });
}

/** One `IntersectionObserver` per zone, each reporting which strips a block touches, then the opacities are applied again. */
function makeZoneObservers(run: FocusRun, top: number): IntersectionObserver[] {
  const { areaHeight } = run;
  return Array.from({ length: FOCUS_ZONES }, (_unused, index) => {
    const zone = index + 1;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const state = run.states.get(entry.target as HTMLElement);
          if (!state) return;
          state.top = entry.boundingClientRect.top;
          if (entry.isIntersecting) state.zones.add(zone);
          else state.zones.delete(zone);
        });
        applyFocus(run);
      },
      { rootMargin: zoneMargin(zone, top, areaHeight), threshold: 0 },
    );
    run.states.forEach((_state, block) => observer.observe(block));
    return observer;
  });
}

/** Measures the visible area, finds the blocks and starts the observers (every block is reported afresh). */
function observeBlocks(run: FocusRun) {
  const top = headerBottom();
  run.areaTop = top;
  run.areaHeight = window.innerHeight - top;
  collectBlocks(run);
  run.observers = makeZoneObservers(run, top);
}

function stopObservers(run: FocusRun) {
  const { observers } = run;
  observers.forEach((observer) => observer.disconnect());
  run.observers = [];
}

/** The page is printed: every block is drawn sharp (a tween's fill would reach the paper) until it is over. */
function sharpenForPrint(run: FocusRun) {
  run.printing = true;
  run.states.forEach((state) => {
    state.tween?.cancel();
    state.tween = null;
    state.shown = 1;
  });
}

/** Starts the script on the page and returns what puts everything back, or `undefined` where there is nothing to do. */
function startSectionFocus(): (() => void) | undefined {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
  // More contrast asked for (or forced colours): no fade at all, as the stylesheet's own media query does.
  if (window.matchMedia("(prefers-contrast: more)").matches || window.matchMedia("(forced-colors: active)").matches) return undefined;
  if (typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: view()") === true) return undefined;
  const bands = document.querySelectorAll(`[${FOCUS_SECTION_ATTRIBUTE}]`);
  if (bands.length < 2) return undefined;
  const run: FocusRun = {
    states: new Map<HTMLElement, BlockState>(),
    supportsFocusVisible: typeof CSS !== "undefined" && CSS.supports?.("selector(:focus-visible)") === true,
    areaHeight: 0,
    areaTop: 0,
    printing: false,
    observers: [],
    settle: undefined,
  };
  const apply = () => applyFocus(run);
  const observe = () => observeBlocks(run);
  const stopObserving = () => stopObservers(run);
  const measureAgain = () => {
    window.clearTimeout(run.settle);
    run.settle = window.setTimeout(() => {
      stopObserving();
      observe();
    }, RESIZE_SETTLE_MS);
  };
  observe();
  // Blocks that come or go inside a band (a list that loads, a form that opens) are found again.
  const mutationObserver = new MutationObserver(measureAgain);
  bands.forEach((band) => mutationObserver.observe(band, { childList: true, subtree: true }));
  const header = document.querySelector("header");
  const headerObserver = header ? new ResizeObserver(measureAgain) : null;
  if (header) headerObserver?.observe(header);
  const beforePrint = () => sharpenForPrint(run);
  const afterPrint = () => {
    run.printing = false;
    apply();
  };
  document.addEventListener("focusin", apply);
  document.addEventListener("focusout", apply);
  window.addEventListener("hashchange", apply);
  window.addEventListener("resize", measureAgain, { passive: true });
  window.addEventListener("beforeprint", beforePrint);
  window.addEventListener("afterprint", afterPrint);
  return () => {
    window.clearTimeout(run.settle);
    stopObserving();
    headerObserver?.disconnect();
    mutationObserver.disconnect();
    document.removeEventListener("focusin", apply);
    document.removeEventListener("focusout", apply);
    window.removeEventListener("hashchange", apply);
    window.removeEventListener("resize", measureAgain);
    window.removeEventListener("beforeprint", beforePrint);
    window.removeEventListener("afterprint", afterPrint);
    run.states.forEach((state) => state.tween?.cancel());
    run.states.clear();
  };
}

/**
 * The block focus script (`theme.sections.focus`), the fallback for browsers without scroll-driven animations (iOS Safari
 * before 26; where `animation-timeline: view()` exists the stylesheet does everything and this does nothing). One
 * `IntersectionObserver` per zone, each looking at a strip around the middle of the visible area (`zoneMargin`: the window below
 * the header), tells which strips each block (`FOCUS_BLOCK_SELECTOR`, the stylesheet's own list) touches; the narrowest one it touches
 * is its distance from the middle (`zoneDistance`), and `focusOpacity` turns that into the opacity its `filter: opacity()` is eased to
 * (a short Web Animation, so the block's own transitions and animations are left alone). A block is reported whenever it enters or
 * leaves a strip, however much of it is on screen, so a block crossing the middle (a tall one included) is at full strength. It draws
 * nothing, runs only for a visitor who has not asked for less motion, has no scroll handler and reads no layout while scrolling, keeps
 * the block that holds a keyboard focus sharp, draws the block a #hash jump landed on sharp (`hashchange`), fades every kind of block to the same floor
 * (`blockOpacity`), does nothing under more contrast or forced colours, measures again when the window or the header changes (a turned phone: the observers are
 * started anew, which reports every block afresh), measures again when blocks come or go inside a band (a `MutationObserver`),
 * draws every block sharp while the page is printed (`beforeprint` / `afterprint`) and puts every block back when it leaves. The strength is the band's attribute value
 * (`strong` or empty); a site's own floor and reach are the band's `data-focus-floor` / `data-focus-reach`, read the same way. While the page is at its top, the first band's blocks that start above the middle are sharp (the stylesheet's load guard lifts only the upper fade); until the first report no block carries a value: the
 * page is fully sharp.
 */
export function SectionFocus() {
  useEffect(() => startSectionFocus(), []);
  return null;
}
