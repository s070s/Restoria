import { unwatchInView, watchInView } from "@/components/shared/reveal";

/**
 * The plays the page's script starts (design 6.3, RS-ANIM-04), in a chunk of their own that a page fetches only when it holds one
 * (`animation-runtime-core.ts` imports it): a click play, a scroll play, and a load play that waits for its element's own entrance.
 * Every other play is plain CSS (a load play, a hover play), and the element's play starts when the stylesheet sees
 * `data-ra-state="play"`, written here:
 *
 *   scroll   (none) → play when scrolled to, or, after the element's entrance, when that entrance has ended
 *   load     the entrance ends → play (an element with no entrance, or a load one, needs none of this)
 *   click    (none | done) → play on a click; a click while it plays restarts it from the first frame (Web Animations)
 *   play → done when the play ends, which drops its `will-change`
 *
 * One passive `click` listener on `document`, which never calls `preventDefault`: a link still navigates and a button still acts
 * (keyboard activation fires `click` too). A click never cuts short an entrance that is waiting or running.
 */

const STATE = "data-ra-state";
const AUTOMATIC_PLAYS = '[data-ra-play-on="load"],[data-ra-play-on="scroll"]';
const CLICK_PLAYS = '[data-ra-play-on="click"]';

/** The elements whose play has begun: a replaying entrance never starts a second one. */
const started = new WeakSet<Element>();
/** The scroll plays waiting to be scrolled to. */
const watched = new Set<Element>();
let listening = false;

function start(element: Element) {
  if (started.has(element)) return;
  started.add(element);
  element.setAttribute(STATE, "play");
}

/** A click: the first one sets the state, later ones (while it plays) restart the running animation. */
export function clicked(event: Event) {
  const element = (event.target as Element | null)?.closest?.(CLICK_PLAYS);
  if (!element) return;
  const state = element.getAttribute(STATE);
  if (state === "pending" || state === "in" || state === "out") return;
  // Only the element's own play, and the one of the icon or picture it moves: a nested element's own play (a hover loop) is none of this click's.
  const moved = element.hasAttribute("data-ra-play-target");
  const isOwn = (animation: Animation) => {
    const target = (animation.effect as KeyframeEffect | null)?.target;
    return target === element || (moved && target?.matches("svg,img") === true);
  };
  const running = element.getAnimations({ subtree: true }).filter((animation) => (animation as CSSAnimation).animationName?.startsWith("ra-play") && isOwn(animation));
  if (running.length === 0) {
    element.setAttribute(STATE, "play");
    return;
  }
  for (const animation of running) {
    animation.cancel();
    animation.play();
  }
}

/** Heard before the entrance script's own listener (capture): an entrance that ended hands over to its element's play, a play that ended is done. */
export function playEnded(event: AnimationEvent) {
  const target = event.target as Element;
  if (event.animationName.startsWith("ra-play")) {
    // The element whose play it is: a nested element's own play (a hover loop) ending leaves an ancestor's click play running.
    const owner = target.closest?.("[data-ra-play-on]");
    if (owner?.getAttribute(STATE) === "play") owner.setAttribute(STATE, "done");
  } else if (event.animationName.startsWith("ra-enter") && target.getAttribute?.(STATE) === "in" && target.matches(AUTOMATIC_PLAYS)) {
    start(target);
  }
}

/** Takes the scroll and load plays at or below `root` under the script, and starts the page's two listeners (once). */
export function scanPlays(root: Element) {
  if (!listening) {
    listening = true;
    document.addEventListener("click", clicked, { passive: true });
    document.addEventListener("animationend", playEnded, true);
  }
  // The scroll plays of elements that have left the page (a client navigation, the editor's redraw) are let go of.
  for (const element of watched) {
    if (element.isConnected) continue;
    unwatchInView(element);
    watched.delete(element);
  }
  for (const element of root.querySelectorAll(AUTOMATIC_PLAYS)) {
    if (started.has(element) || watched.has(element)) continue;
    const state = element.getAttribute(STATE);
    if (state === "done") {
      start(element);
    } else if (state === null && element.getAttribute("data-ra-play-on") === "scroll") {
      watched.add(element);
      watchInView(element, () => {
        watched.delete(element);
        const now = element.getAttribute(STATE);
        // An entrance armed since then hands over to the play when it ends.
        if (now !== "pending" && now !== "in") start(element);
      });
    }
  }
}

/** Lets go of the listeners and the waiting scroll plays (the script is leaving the page). */
export function releasePlays() {
  listening = false;
  document.removeEventListener("click", clicked);
  document.removeEventListener("animationend", playEnded, true);
  for (const element of watched) unwatchInView(element);
  watched.clear();
}
