import { isDrag, startsWheelGesture, wheelDirection } from "@/lib/carousel-pointer";

/** What the carousel hands its pointer behaviour. */
interface CarouselPointerOptions {
  /** Whether the track scrolls right now: a track that fits keeps plain clicks, text selection and the page's wheel. */
  enabled: () => boolean;
  /** Scroll to the page the carousel is on (or heading for), `direction` pages further: 0 after a drag, ±1 for a wheel turn. */
  settle: (direction: number) => void;
  /** Holds autoplay while a drag lasts (the pointer may leave the carousel while the button is still down). */
  hold: (on: boolean) => void;
  /** Also turn a vertical wheel over the track into slides (the gallery's slideshow only). */
  wheel: boolean;
}

/** How long a release waits for its snap scroll to end before scroll snapping comes back anyway (no `scrollend` event). */
const SNAP_RESTORE_FALLBACK_MS = 1000;

/**
 * Mouse drag-to-scroll (and, for the slideshow, the wheel) on a carousel track — loaded by `carousel.tsx` after
 * hydration, only where the device has a fine pointer, so a phone never downloads it and no page's first load
 * carries it. Returns the function that removes every listener.
 *
 * - Drag: a mouse press on a track that scrolls becomes a drag once it has moved `DRAG_THRESHOLD_PX`; the track
 *   follows the mouse with snapping off, and on release it snaps to the nearest page (smoothly unless the visitor
 *   prefers reduced motion — `settle` uses the carousel's own scroll). A shorter press is a click: a review's
 *   source link stays clickable. A real drag swallows the one click that ends it.
 * - While the mouse is down on a scrolling track, no text is selected and no image is dragged out (the press's
 *   default is prevented); the track still takes the keyboard focus unless a link or button was pressed.
 * - Wheel (slideshow): a mostly vertical turn moves one slide per gesture while the track can still move that way;
 *   at either end the page scrolls on (`wheelDirection`).
 */
export function attachCarouselPointer(track: HTMLElement, options: CarouselPointerOptions): () => void {
  const detachDrag = attachDrag(track, options);
  const detachWheel = options.wheel ? attachWheel(track, options) : null;

  return () => {
    detachDrag();
    detachWheel?.();
    track.style.cursor = "";
  };
}

/** Drag-to-scroll with the mouse (plus its click, focus and cursor rules); returns the function that removes its listeners. */
function attachDrag(track: HTMLElement, options: CarouselPointerOptions): () => void {
  let start: { x: number; y: number; left: number } | null = null;
  let dragging = false;
  let swallowClick = false;
  let restoreTimer = 0;

  const restoreSnap = () => {
    window.clearTimeout(restoreTimer);
    track.style.scrollSnapType = "";
  };
  const stopListening = () => {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
  };

  function onPointerMove(event: PointerEvent) {
    if (!start) return;
    const distance = event.clientX - start.x;
    if (!dragging) {
      if (!isDrag(distance, event.clientY - start.y)) return;
      dragging = true;
      options.hold(true);
      // Snapping would pull the track back to a slide on every move; it comes back after the release.
      track.style.scrollSnapType = "none";
      track.style.cursor = "grabbing";
    }
    track.scrollLeft = start.left - distance;
  }

  function onPointerUp() {
    stopListening();
    start = null;
    if (!dragging) return;
    dragging = false;
    options.hold(false);
    track.style.cursor = "grab";
    // The click that ends this press is not a visit to a link; a click a moment later (or from the keyboard) is.
    swallowClick = true;
    window.setTimeout(() => {
      swallowClick = false;
    });
    options.settle(0);
    track.addEventListener("scrollend", restoreSnap, { once: true });
    restoreTimer = window.setTimeout(restoreSnap, SNAP_RESTORE_FALLBACK_MS);
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || event.button !== 0 || !options.enabled()) return;
    start = { x: event.clientX, y: event.clientY, left: track.scrollLeft };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  };

  const onMouseDown = createMouseDownHandler(track, options);

  const onClick = (event: MouseEvent) => {
    if (!swallowClick) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const onPointerEnter = createPointerEnterHandler(track, options);

  track.addEventListener("pointerdown", onPointerDown);
  track.addEventListener("mousedown", onMouseDown);
  track.addEventListener("click", onClick, true);
  track.addEventListener("pointerenter", onPointerEnter);

  return () => {
    stopListening();
    restoreSnap();
    track.removeEventListener("pointerdown", onPointerDown);
    track.removeEventListener("mousedown", onMouseDown);
    track.removeEventListener("click", onClick, true);
    track.removeEventListener("pointerenter", onPointerEnter);
  };
}

/** The mouse press on a scrolling track: no text selection or image drag, and the track takes the focus unless a link or button was pressed. */
function createMouseDownHandler(track: HTMLElement, options: CarouselPointerOptions) {
  return (event: MouseEvent) => {
    if (event.button !== 0 || !options.enabled()) return;
    event.preventDefault();
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest("a, button")) track.focus({ preventScroll: true });
  };
}

/** The mouse entering the track: the grab cursor while the track scrolls. */
function createPointerEnterHandler(track: HTMLElement, options: CarouselPointerOptions) {
  return () => {
    track.style.cursor = options.enabled() ? "grab" : "";
  };
}

/** Turns a vertical wheel over the track into slides; returns the function that removes its listener. */
function attachWheel(track: HTMLElement, options: CarouselPointerOptions): () => void {
  let lastWheel = Number.NEGATIVE_INFINITY;

  const onWheel = (event: WheelEvent) => {
    if (!options.enabled()) return;
    const direction = wheelDirection({
      deltaX: event.deltaX,
      deltaY: event.deltaY,
      ctrlKey: event.ctrlKey,
      scrollLeft: track.scrollLeft,
      maxScroll: track.scrollWidth - track.clientWidth,
    });
    if (direction === 0) return;
    // Taken: the page does not scroll, and the carousel's "a visitor's own scroll" rule sees `defaultPrevented`.
    event.preventDefault();
    if (startsWheelGesture(event.timeStamp, lastWheel)) options.settle(direction);
    lastWheel = event.timeStamp;
  };

  // Capture: on the track itself a capturing listener runs before the carousel's own (bubbling) wheel listener.
  track.addEventListener("wheel", onWheel, { capture: true, passive: false });

  return () => {
    track.removeEventListener("wheel", onWheel, { capture: true });
  };
}
