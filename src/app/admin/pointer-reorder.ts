"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type MouseEvent,
  type MutableRefObject,
  type PointerEvent,
  type RefObject,
  type SetStateAction,
} from "react";
import { ADMIN_COLORS } from "@/lib/admin-palette";
import { dragThreshold, insertionIndex, insertionLineY, isDrag, moveTarget, type RowBox } from "@/lib/outline-dnd";

/**
 * Drag to reorder with pointer events (plan 34, DESIGN §4.4): one code path for mouse, pen and touch, on a
 * handle (the outline row's ⋮⋮ menu button, a form field's grip). The handle captures the pointer, so the
 * drag keeps its rows even when the pointer leaves them; `touch-action: none` on the handle keeps a finger
 * from scrolling the page instead.
 *
 * - A press that moves less than `dragThreshold` (4 px for a mouse, 10 px for a finger or a pen, whose taps
 *   drift) is a click: the handle's own click (its menu) runs as usual. Past it, the press is a drag: the rows (`[data-reorder-row]` inside `listRef`, in order)
 *   are measured on every move, and the insertion line follows `insertionIndex`.
 * - Near the top or bottom edge of the rows' scroll container — or of the window, when the page itself
 *   scrolls — the list keeps scrolling frame by frame (`edgeScroller`) for as long as the pointer rests
 *   there, the line following it, since a held mouse or a still finger sends no moves.
 * - Release: `onMove(from, to)` when the drop changes the order (`moveTarget`) — one call, one undo step —
 *   and the click that follows the release is swallowed, so a drag never also opens the menu.
 * - Esc, `pointercancel` or a lost capture end the drag with nothing moved.
 * - The arithmetic is `outline-dnd.ts`'s, the state changes are the pure `reorder*` functions below; the
 *   hook only wires them to events.
 */

/** The attribute that marks each reorderable row inside the list. */
export const REORDER_ROW = "data-reorder-row";

/** How close (px) to the scroll container's top or bottom edge a dragging pointer scrolls it. */
const EDGE_SCROLL_ZONE_PX = 40;
/** How far (px) the list scrolls per frame while the pointer is inside that zone. */
export const EDGE_SCROLL_STEP_PX = 12;

/** A press on a handle, from `pointerdown` until it ends. */
interface ReorderPress {
  pointerId: number;
  from: number;
  startX: number;
  startY: number;
  /** Past `threshold` (px, `dragThreshold` of the pointer's type): a drag, not a click. */
  threshold: number;
  dragging: boolean;
  /** The gap the pointer is over (only while dragging). */
  insertion: number | null;
}

/** A press of pointer `pointerId` (of `pointerType`, `PointerEvent.pointerType`) on row `from`'s handle at (`x`, `y`). */
export function reorderStart(pointerId: number, from: number, x: number, y: number, pointerType = "mouse"): ReorderPress {
  return { pointerId, from, startX: x, startY: y, threshold: dragThreshold(pointerType), dragging: false, insertion: null };
}

/** The press after the pointer moved to (`x`, `y`) over `rows`. */
export function reorderMove(press: ReorderPress, x: number, y: number, rows: readonly RowBox[]): ReorderPress {
  const dragging = press.dragging || isDrag(x - press.startX, y - press.startY, press.threshold);
  if (!dragging) return press;
  return { ...press, dragging, insertion: insertionIndex(y, rows) };
}

/** What releasing the press does: `wasDrag` (swallow the click) and the move to make, if any. */
export function reorderEnd(press: ReorderPress): { wasDrag: boolean; move: { from: number; to: number } | null } {
  if (!press.dragging || press.insertion === null) return { wasDrag: press.dragging, move: null };
  const to = moveTarget(press.from, press.insertion);
  return { wasDrag: true, move: to === null ? null : { from: press.from, to } };
}

/**
 * Where to draw the insertion line, in px from the list's top edge (`listTop`, the same coordinates as
 * `rows`), or `null` when there is no drag or the drop would leave the row where it is.
 */
export function reorderLine(press: ReorderPress, rows: readonly RowBox[], listTop: number): number | null {
  if (!press.dragging || press.insertion === null || moveTarget(press.from, press.insertion) === null) return null;
  return insertionLineY(press.insertion, rows) - listTop;
}

/** How far to scroll a container spanning `top`…`bottom` for a pointer at `y`: −step near the top, +step near the bottom, else 0. */
export function edgeScrollDelta(y: number, top: number, bottom: number): number {
  if (bottom - top <= 2 * EDGE_SCROLL_ZONE_PX) return 0;
  if (y < top + EDGE_SCROLL_ZONE_PX) return -EDGE_SCROLL_STEP_PX;
  if (y > bottom - EDGE_SCROLL_ZONE_PX) return EDGE_SCROLL_STEP_PX;
  return 0;
}

/** The part of a container spanning `top`…`bottom` that is on screen (a window `viewportHeight` px tall): the edge zones sit there. */
export function visibleBand(top: number, bottom: number, viewportHeight: number): { top: number; bottom: number } {
  return { top: Math.max(top, 0), bottom: Math.min(bottom, viewportHeight) };
}

/** What a drag's edge scroll moves: the rows' scroll container, or the page. */
interface EdgeScrollTarget {
  /** The on-screen band (viewport px) whose edges scroll. */
  bounds(): { top: number; bottom: number };
  /** Scroll by `delta` px; whether the position changed (false once it can go no further). */
  scrollBy(delta: number): boolean;
}

/** Frame scheduling: `requestAnimationFrame` / `cancelAnimationFrame` in the browser, a stand-in in the tests. */
interface FrameClock {
  request(callback: () => void): number;
  cancel(handle: number): void;
}

/**
 * A drag's edge scroll. `nudge()` (on every pointer move) starts it when the pointer (`pointerY()`, `null` once
 * the drag is over) is in an edge zone of `target`; from then on it scrolls one `EDGE_SCROLL_STEP_PX` per frame
 * and calls `onScroll` (re-measure the rows, move the line) — without any further pointer move — until the
 * pointer leaves the zone, the target can scroll no further, the drag ends or `stop()` is called.
 */
export function edgeScroller(
  target: EdgeScrollTarget,
  pointerY: () => number | null,
  onScroll: () => void,
  clock: FrameClock,
): { nudge(): void; stop(): void } {
  let handle: number | null = null;
  const delta = (): number => {
    const y = pointerY();
    if (y === null) return 0;
    const { top, bottom } = target.bounds();
    return edgeScrollDelta(y, top, bottom);
  };
  const tick = () => {
    handle = null;
    const step = delta();
    if (step === 0 || !target.scrollBy(step)) return;
    onScroll();
    handle = clock.request(tick);
  };
  return {
    nudge() {
      if (handle === null && delta() !== 0) handle = clock.request(tick);
    },
    stop() {
      if (handle !== null) clock.cancel(handle);
      handle = null;
    },
  };
}

const HANDLE_STYLE: CSSProperties = { touchAction: "none", userSelect: "none", WebkitUserSelect: "none" };

/**
 * The look every reorderable list shares, so the outline and the form fields cannot drift apart: a grab cursor on
 * the handle (grabbing while a drag runs; none on a read-only list) and the insertion line in the focus colour.
 */
function handleStyle(disabled: boolean, dragging: boolean): CSSProperties {
  if (disabled) return HANDLE_STYLE;
  return { ...HANDLE_STYLE, cursor: dragging ? "grabbing" : "grab" };
}

function dropLineStyle(top: number): CSSProperties {
  return { position: "absolute", left: 0, right: 0, top, height: 3, marginTop: -1, borderRadius: 2, background: ADMIN_COLORS.accent, pointerEvents: "none" };
}

const ANIMATION_FRAMES: FrameClock = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (handle) => cancelAnimationFrame(handle),
};

/** The nearest ancestor of `element` that scrolls vertically, or `null` (the page itself). */
function scrollParent(element: Element | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

/**
 * What a drag over `list` scrolls: its nearest scrolling ancestor (the sidebar), else the page within the
 * window's height. `behavior: "instant"`, since the site's `scroll-smooth` would otherwise animate each step.
 */
function edgeScrollTarget(list: HTMLElement): EdgeScrollTarget {
  const inner = scrollParent(list);
  if (inner) {
    return {
      bounds: () => {
        const box = inner.getBoundingClientRect();
        return visibleBand(box.top, box.bottom, window.innerHeight);
      },
      scrollBy: (delta) => {
        const before = inner.scrollTop;
        inner.scrollBy({ top: delta, behavior: "instant" });
        return inner.scrollTop !== before;
      },
    };
  }
  return {
    bounds: () => ({ top: 0, bottom: window.innerHeight }),
    scrollBy: (delta) => {
      const before = window.scrollY;
      window.scrollBy({ top: delta, behavior: "instant" });
      return window.scrollY !== before;
    },
  };
}

function measure(list: HTMLElement): { rows: RowBox[]; listTop: number } {
  const rows = Array.from(list.querySelectorAll(`[${REORDER_ROW}]`), (row) => {
    const box = row.getBoundingClientRect();
    return { top: box.top, height: box.height };
  });
  return { rows, listTop: list.getBoundingClientRect().top };
}

export interface PointerReorder {
  /** The row being dragged, or `null`. */
  dragging: number | null;
  /** The insertion line's offset (px) from the list's top edge, or `null` (no drag, or a drop that moves nothing). */
  lineTop: number | null;
  /** The insertion line's style (position and look) for an `aria-hidden` element inside the list, or `null`. */
  lineStyle: CSSProperties | null;
  /** Props for row `index`'s handle (spread onto it, or pass as a `MenuButton`'s `triggerProps`). */
  handleProps(index: number): {
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void;
    onClickCapture: (event: MouseEvent<HTMLElement>) => void;
    style: CSSProperties;
  };
}

/** What `useReorderHandles` reads and writes: the drag state's refs and the callbacks `usePointerReorder` owns. */
interface ReorderHandlesInput {
  listRef: RefObject<HTMLElement | null>;
  onMove: (from: number, to: number) => void;
  disabled: boolean;
  dragging: boolean;
  press: MutableRefObject<ReorderPress | null>;
  pointer: MutableRefObject<{ x: number; y: number } | null>;
  edge: MutableRefObject<ReturnType<typeof edgeScroller> | null>;
  swallowClick: MutableRefObject<boolean>;
  setView: Dispatch<SetStateAction<{ from: number; lineTop: number | null } | null>>;
  stopEdgeScroll: () => void;
  cancel: () => void;
  track: () => void;
}

/** The per-handle pointer, lost-capture and click handlers of `usePointerReorder`: `handleProps(index)` for row `index`. */
function useReorderHandles({
  listRef,
  onMove,
  disabled,
  dragging,
  press,
  pointer,
  edge,
  swallowClick,
  setView,
  stopEdgeScroll,
  cancel,
  track,
}: ReorderHandlesInput): PointerReorder["handleProps"] {
  return (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      swallowClick.current = false;
      if (disabled || event.button !== 0 || !event.isPrimary) return;
      stopEdgeScroll();
      press.current = reorderStart(event.pointerId, index, event.clientX, event.clientY, event.pointerType);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const current = press.current;
      const list = listRef.current;
      if (!current || current.pointerId !== event.pointerId || !list) return;
      pointer.current = { x: event.clientX, y: event.clientY };
      track();
      if (!press.current?.dragging) return;
      edge.current ??= edgeScroller(
        edgeScrollTarget(list),
        () => (press.current?.dragging ? (pointer.current?.y ?? null) : null),
        track,
        ANIMATION_FRAMES,
      );
      edge.current.nudge();
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const current = press.current;
      if (current && current.pointerId === event.pointerId) {
        press.current = null;
        stopEdgeScroll();
        const end = reorderEnd(current);
        if (end.wasDrag) {
          swallowClick.current = true;
          setView(null);
        }
        if (end.move) onMove(end.move.from, end.move.to);
      }
      // The click (if any) is dispatched right after this pointerup, in the same task.
      if (swallowClick.current) setTimeout(() => (swallowClick.current = false), 0);
    },
    onPointerCancel: (event: PointerEvent<HTMLElement>) => {
      if (press.current?.pointerId === event.pointerId) cancel();
    },
    onLostPointerCapture: (event: PointerEvent<HTMLElement>) => {
      if (press.current?.pointerId === event.pointerId) cancel();
    },
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      if (!swallowClick.current) return;
      swallowClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
    style: handleStyle(disabled, dragging),
  });
}

/**
 * Pointer reordering of the rows inside `listRef` (see the file comment). `onMove(from, to)` receives row
 * indices, as `moveSection(page, from, to)` takes them. `disabled` (a read-only site) turns every handler
 * into a no-op. `listRef` is also where the line is drawn: give it `position: relative` and let an ancestor
 * (the sidebar) or the page do the scrolling, since `lineTop` is measured from its top edge.
 */
export function usePointerReorder({
  listRef,
  onMove,
  disabled = false,
}: {
  listRef: RefObject<HTMLElement | null>;
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
}): PointerReorder {
  const press = useRef<ReorderPress | null>(null);
  /** Where the pointer last was (viewport px): an edge-scroll frame re-measures the rows against it. */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const edge = useRef<ReturnType<typeof edgeScroller> | null>(null);
  const swallowClick = useRef(false);
  const [view, setView] = useState<{ from: number; lineTop: number | null } | null>(null);
  const dragging = view !== null;

  const stopEdgeScroll = () => {
    edge.current?.stop();
    edge.current = null;
  };

  const cancel = () => {
    const wasDrag = press.current?.dragging ?? false;
    press.current = null;
    stopEdgeScroll();
    if (wasDrag) swallowClick.current = true;
    setView(null);
  };

  useEffect(() => {
    if (!dragging) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      // With no press left, a pending edge-scroll frame finds no pointer and stops without scrolling.
      press.current = null;
      swallowClick.current = true;
      setView(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [dragging]);

  /** Re-measure the rows at the pointer's last position and move the line: after a move and after each edge-scroll frame. */
  const track = () => {
    const current = press.current;
    const list = listRef.current;
    const at = pointer.current;
    if (!current || !list || !at) return;
    const { rows, listTop } = measure(list);
    const next = reorderMove(current, at.x, at.y, rows);
    press.current = next;
    if (!next.dragging) return;
    const lineTop = reorderLine(next, rows, listTop);
    setView((shown) => (shown && shown.from === next.from && shown.lineTop === lineTop ? shown : { from: next.from, lineTop }));
  };

  const handleProps = useReorderHandles({
    listRef,
    onMove,
    disabled,
    dragging,
    press,
    pointer,
    edge,
    swallowClick,
    setView,
    stopEdgeScroll,
    cancel,
    track,
  });

  const lineTop = view?.lineTop ?? null;
  return { dragging: view?.from ?? null, lineTop, lineStyle: lineTop === null ? null : dropLineStyle(lineTop), handleProps };
}
