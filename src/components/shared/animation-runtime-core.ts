import { MOTION_OFF_SELECTOR, startsBelowFold, unwatchInView, watchInView } from "@/components/shared/reveal";
import {
  DEFAULT_STAGGER_MS,
  departure,
  entranceLine,
  hasReachedLine,
  isFullyOutside,
  isPageEnd,
  isStillNow,
  staggerWait,
  type EntranceAnchor,
  type ReplayMode,
} from "@/lib/animation/runtime-rules";

/**
 * The page's entrance script (design 6.3): a small island drawn once, only on a page that holds an element with a scroll
 * entrance (`sections/index.tsx`). It registers each such element with the page's one observer (`watchInView`, `reveal.tsx`) and
 * writes the element's `data-ra-state`, the only thing the generated stylesheet (`src/lib/animation/css.ts`) waits for:
 *
 *   (none) → pending (hidden, below the fold only) → in (plays) → done      replay `once`
 *   done → pending when the block is wholly off the screen again            replay `everyTime`
 *   done → out (the entrance backwards) → pending                           replay `mirror`
 *
 * The server HTML never holds a state, so nothing is hidden before this runs, without JavaScript, in print or for a crawler.
 * A block that is on screen when the page opens is never hidden; a visitor who asked for less motion, a device the block is
 * `stillOn`, and everything inside `data-motion="off"` are never hidden either. At most one passive scroll listener exists, and
 * only while a block waits for its `visible` share to pass the line (or for a replaying block to leave the screen).
 *
 * What a carrier says is read from its marks: `data-ra-replay`, `data-ra-anchor`, `data-ra-items`, `data-ra-still`, `data-ra-rm`
 * and the inline `--ra-visible` / `--ra-stagger`. The targets are the carrier itself, the element children of a section's
 * `display: contents` wrapper (`data-ra-scope`), or, with `items`, the items below it.
 */

const STATE = "data-ra-state";
const SCOPE_ATTRIBUTE = "data-ra-scope";
const ITEMS_ATTRIBUTE = "data-ra-items";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
/** A scroll entrance: it has the entrance mark and does not run at load (a load entrance is plain CSS). */
const SCROLL_CARRIERS = "[data-ra-enter]:not([data-ra-enter-on])";
const LOAD_CARRIERS = '[data-ra-enter][data-ra-enter-on="load"]';
const NOT_AN_ITEM = new Set(["STYLE", "SCRIPT", "TEMPLATE", "LINK"]);

/** The carrier each armed target belongs to. */
const carriers = new WeakMap<HTMLElement, HTMLElement>();
/** Every armed target, so one that leaves the page (a client navigation, the editor's redraw) is let go of. */
const armed = new Set<HTMLElement>();
/** Targets that have entered the observed area but wait for the line (`wait`), or that left it while still on screen (`leave`). */
const near = new Map<HTMLElement, "wait" | "leave">();
/** Replaying targets on screen when the page opened, until they first enter: their exit waits until they are off screen. */
const shownAtLoad = new WeakSet<HTMLElement>();
let scrollListening = false;
let scrollFrame = 0;

const setState = (target: HTMLElement, state: string) => target.setAttribute(STATE, state);
const matches = (query: string) => window.matchMedia(query).matches;

/** `data-ra-replay` is written only as `everyTime` or `mirror` (absent: `once`). */
const replayOf = (carrier: HTMLElement) => (carrier.getAttribute("data-ra-replay") ?? "once") as ReplayMode;

/** `data-ra-anchor` is written only as `center` (absent: the bottom line). */
const lineOf = (carrier: HTMLElement) => entranceLine(window.innerHeight, carrier.getAttribute("data-ra-anchor") as EntranceAnchor | null);

/** The element's own number of a `--ra-*` property written inline by the server, or NaN. */
const inlineNumber = (carrier: HTMLElement, name: string) => parseFloat(carrier.style.getPropertyValue(name));

/** Whether the target has passed the carrier's line far enough (`visible`, `anchor`), or the page can scroll no further (a block near its end would wait for ever). */
function reachedCarrierLine(target: HTMLElement, carrier: HTMLElement): boolean {
  const rect = target.getBoundingClientRect();
  const pageEnd = isPageEnd(window.scrollY, window.innerHeight, document.documentElement.scrollHeight);
  return hasReachedLine(rect.top, rect.height, rect.bottom, lineOf(carrier), inlineNumber(carrier, "--ra-visible") || 0, pageEnd);
}

function onScroll() {
  scrollFrame = 0;
  for (const [target, kind] of near) {
    const carrier = carriers.get(target);
    if (!carrier) continue;
    const rect = target.getBoundingClientRect();
    if (kind === "wait" && reachedCarrierLine(target, carrier)) play(target, 0, NaN);
    if (kind === "leave" && isFullyOutside(rect.top, rect.bottom, window.innerHeight)) {
      near.delete(target);
      setState(target, "pending");
    }
  }
  if (near.size === 0) stopScrolling();
}

const scheduleScroll = () => {
  scrollFrame ||= requestAnimationFrame(onScroll);
};

function startScrolling() {
  if (scrollListening) return;
  scrollListening = true;
  window.addEventListener("scroll", scheduleScroll, { passive: true });
}

function stopScrolling() {
  scrollListening = false;
  cancelAnimationFrame(scrollFrame);
  scrollFrame = 0;
  window.removeEventListener("scroll", scheduleScroll);
}

/** Plays the entrance: `rank` is the target's place among the items that entered together (the stagger), `step` the level's gap. */
function play(target: HTMLElement, rank: number, step: number) {
  near.delete(target);
  if (near.size === 0) stopScrolling();
  const carrier = carriers.get(target);
  if (!carrier) return;
  if (carrier.hasAttribute(ITEMS_ATTRIBUTE)) {
    const own = inlineNumber(carrier, "--ra-stagger");
    const gap = Number.isNaN(own) ? (step > 0 ? step : DEFAULT_STAGGER_MS) : own;
    target.style.setProperty("--ra-wait", `${staggerWait(rank, gap)}ms`);
  }
  setState(target, "in");
  // `once`: nothing more to watch. The others stay watched, to hear when they leave.
  if (replayOf(carrier) === "once") unwatchInView(target);
}

function entered(target: HTMLElement, rank: number, step: number) {
  const carrier = carriers.get(target);
  const state = target.getAttribute(STATE);
  if (!carrier) return;
  shownAtLoad.delete(target);
  if (state === "in" || state === "done") {
    // Back before it was ever hidden again: it simply stays.
    near.delete(target);
    return;
  }
  if (reachedCarrierLine(target, carrier)) {
    play(target, rank, step);
    return;
  }
  near.set(target, "wait");
  startScrolling();
}

function left(target: HTMLElement) {
  const carrier = carriers.get(target);
  const state = target.getAttribute(STATE);
  if (state === "pending") near.delete(target);
  if (!carrier || (state !== "in" && state !== "done")) return;
  const rect = target.getBoundingClientRect();
  let next = departure(replayOf(carrier), rect.top, rect.bottom, window.innerHeight, lineOf(carrier));
  // A block shown at load whose top sits in the band under the line is outside the observed area from the start: never play its exit while it is seen.
  if (next === "out" && shownAtLoad.has(target)) next = "wait";
  if (next === "wait") {
    near.set(target, "leave");
    startScrolling();
    return;
  }
  setState(target, next);
}

/** An entrance's last frame: `in` is done (plain, no `will-change`), a backwards exit waits hidden for the next time. */
export function ended(event: AnimationEvent) {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !event.animationName.startsWith("ra-enter")) return;
  const state = target.getAttribute(STATE);
  if (state === "in") {
    setState(target, "done");
    target.style.removeProperty("--ra-wait");
  } else if (state === "out") {
    setState(target, "pending");
  }
}

/** Whether a target never hides: a visitor who asked for less motion (unless the block fades), a device it is still on, or `motion: off`. */
function staysPlain(target: HTMLElement, carrier: HTMLElement): boolean {
  const reduced = matches(REDUCED_MOTION_QUERY) && carrier.getAttribute("data-ra-rm") !== "fade";
  const still = isStillNow(carrier.getAttribute("data-ra-still"), matches) || target.closest(MOTION_OFF_SELECTOR) !== null;
  return reduced || still;
}

/** Takes a target under the script: its carrier is remembered and it starts in `state`. */
function register(target: HTMLElement, carrier: HTMLElement, state: string) {
  carriers.set(target, carrier);
  armed.add(target);
  setState(target, state);
}

function watchTarget(target: HTMLElement) {
  watchInView(
    target,
    (rank, step) => entered(target, rank, step),
    () => left(target),
  );
}

/**
 * Hides a target that starts below the fold and waits for it. One that is on screen when the page opens is never hidden, but a
 * replaying one (`everyTime`, `mirror`) is watched as already shown, so it plays again after it has left and come back.
 * Idempotent: a target already armed is left as it is.
 */
function arm(target: HTMLElement, carrier: HTMLElement) {
  if (target.hasAttribute(STATE) || target.getClientRects().length === 0 || staysPlain(target, carrier)) return;
  const below = startsBelowFold(target.getBoundingClientRect().top, window.innerHeight);
  if (!below && replayOf(carrier) === "once") return;
  if (!below) shownAtLoad.add(target);
  register(target, carrier, below ? "pending" : "done");
  watchTarget(target);
}

const isUsable = (element: Element): element is HTMLElement => element instanceof HTMLElement && !NOT_AN_ITEM.has(element.tagName);

/** The items of an `items` carrier: the children of the carrier (of a section wrapper's children), and the blocks that said they are items. */
function itemsOf(carrier: HTMLElement): HTMLElement[] {
  const marked = [...carrier.querySelectorAll<HTMLElement>("[data-ra-item]")];
  const children = [...carrier.children];
  const direct = carrier.hasAttribute(SCOPE_ATTRIBUTE) ? children.flatMap((child) => [...child.children]) : children;
  // A container that holds marked blocks is not an item itself: its blocks are.
  return [...new Set([...direct.filter((child) => !child.querySelector("[data-ra-item]")).filter(isUsable), ...marked])];
}

/** What a carrier animates as a whole: its own element, or the element children of a section's wrapper. */
const wholeTargetsOf = (carrier: HTMLElement): HTMLElement[] => (carrier.hasAttribute(SCOPE_ATTRIBUTE) ? [...carrier.children].filter(isUsable) : [carrier]);

function targetsOf(carrier: HTMLElement): HTMLElement[] {
  return carrier.hasAttribute(ITEMS_ATTRIBUTE) ? itemsOf(carrier) : wholeTargetsOf(carrier);
}

/** The scroll entrances at or below `root` that act on their own: one inside another entrance does not play (design 4.2 rule 6). */
function carriersIn(root: Element, selector = SCROLL_CARRIERS): HTMLElement[] {
  const found = [...root.querySelectorAll<HTMLElement>(selector)];
  if (root instanceof HTMLElement && root.matches(selector)) found.unshift(root);
  return found.filter((carrier) => !carrier.parentElement?.closest("[data-ra-enter]"));
}

/** Lets go of the targets that are no longer on the page. */
function forgetDetached() {
  for (const target of armed) {
    if (target.isConnected) continue;
    unwatchInView(target);
    near.delete(target);
    armed.delete(target);
  }
  if (near.size === 0) stopScrolling();
}

/** Registers the scroll entrances at or below `root` (exported with `ended`, `replay` and `release` for the tests). */
export function scan(root: Element) {
  forgetDetached();
  for (const carrier of carriersIn(root)) for (const target of targetsOf(carrier)) arm(target, carrier);
}

/** A load entrance is plain CSS: it restarts when its animation name is taken off for one frame and given back. */
function restartLoad(target: HTMLElement) {
  target.style.animationName = "none";
  void target.offsetWidth;
  target.style.removeProperty("animation-name");
}

/** The editor's «replay»: every target at or below `root` plays again from its hidden start, hidden or not before; a load entrance restarts. */
export function replay(root: Element) {
  let rank = 0;
  for (const carrier of carriersIn(root, LOAD_CARRIERS)) {
    for (const target of wholeTargetsOf(carrier)) {
      if (!staysPlain(target, carrier) && target.getClientRects().length > 0) restartLoad(target);
    }
  }
  for (const carrier of carriersIn(root)) {
    for (const target of targetsOf(carrier)) {
      if (staysPlain(target, carrier) || target.getClientRects().length === 0) continue;
      unwatchInView(target);
      register(target, carrier, "pending");
      // Drawn once hidden, so `in` really starts from the hidden look.
      void target.offsetWidth;
      play(target, rank++, NaN);
      if (replayOf(carrier) !== "once") watchTarget(target);
    }
  }
}

/** Shows every target again and lets go of the observer (the island is leaving the page). */
export function release() {
  for (const target of document.querySelectorAll<HTMLElement>(`[${STATE}]`)) {
    unwatchInView(target);
    target.removeAttribute(STATE);
    target.style.removeProperty("--ra-wait");
  }
  near.clear();
  armed.clear();
  stopScrolling();
}
