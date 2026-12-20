"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { popupForLink } from "@/components/shared/popup-links";
import {
  buildGridGeometry,
  cellPatch,
  DEFAULT_SNAP_MODE,
  DRAG_START_DISTANCE,
  dragCell,
  elementTypeLabel,
  guideLines,
  isArrowKey,
  nudgeCell,
  parseTrackSizes,
  rectToCell,
  RESIZE_HANDLES,
  stackOrder,
  startCell,
  storedOverride,
  type DragHandle,
  type DragResult,
  type GridCell,
  type GridGeometry,
  type GuideLines,
  type LayoutPatch,
  type PixelRect,
  type SnapMode,
} from "@/lib/freeform-canvas";
import { breakpointForWidth, type LayoutBreakpoint } from "@/lib/layout-breakpoints";
import { ui } from "@/lib/ui-text";
import {
  FreeformCanvasDrag,
  FreeformCanvasFrame,
  FreeformCanvasToolbar,
  HANDLE_ATTRIBUTE,
  type DragView,
} from "./freeform-canvas-parts";
import { pickPart } from "./parts-layer";
import { EDITOR_CHROME, placeBox, slotElement, toParent, useMeasureLoop, type Box } from "./preview-overlay";
import { PREVIEW_LAYOUT, type LayoutPhase } from "./protocol";

/**
 * The freeform canvas (plan 42, request 4): on the selected «Ελεύθερη σύνθεση» of the preview, an element is
 * selected with a click or a tap, moved by dragging it and resized by its frame's 8 handles; the arrow keys move it
 * one cell and Shift + arrows resize it; Esc takes a drag back. The toolbar at the bottom of the frame chooses how
 * a drag snaps («Πλέγμα», «Οδηγοί», «Ελεύθερο») and restacks overlapping elements («Μπροστά», «Πίσω»).
 *
 * Every change goes to the editor as `PREVIEW_LAYOUT` for the frame's own screen size only (its width decides:
 * `breakpointForWidth`); the editor stores it (the sidebar's numbers follow) and sends the content back, which
 * redraws the element. Nothing here is site markup: the frame, handles, grid and guides are editor chrome, and the
 * section itself only gets a `data-editor-canvas` attribute while it is being arranged.
 */

/** The selected section when it is a «Ελεύθερη σύνθεση» that can be arranged here. */
export interface FreeformTarget {
  /** Raw index of the section. */
  index: number;
  /** Its `props.elements`, as stored; for a «Σύνθεση» box, its parts' places in the same shape (`layout`). */
  elements: readonly unknown[];
  /** A «Σύνθεση»'s «Ελεύθερο πλέγμα» box (plan 42 phase 4) instead of an «Ελεύθερη σύνθεση». */
  box?: PartsGrid;
}

/**
 * An «Ελεύθερο πλέγμα» box of a «Σύνθεση» on the canvas: its parts are its elements, in order. The chosen part is the
 * editor's selection (a press chooses with `pickPart`), and every change names the part (`PREVIEW_LAYOUT.part`).
 */
interface PartsGrid {
  id: string;
  /** The root box is the section's slot; any other box is found by its mark. */
  isRoot: boolean;
  children: readonly string[];
  /** Each part's name for the canvas's «Στοιχείο» list. */
  names: readonly string[];
  /** The chosen part's position among `children`, or null when the box itself (or nothing) is chosen. */
  selected: number | null;
}

/** Asked first by the frame's key listener: `true` when the canvas used the key. */
export type CanvasKeyHandler = (event: KeyboardEvent) => boolean;

/** Marks the section being arranged (the frame's click handling leaves it to the canvas). */
export const CANVAS_ATTRIBUTE = "data-editor-canvas";
/** Marks the selected element's cell (a finger drags it instead of scrolling the page). */
const SELECTED_ATTRIBUTE = "data-editor-el-selected";

/** A row the page draws with nothing in it has no height: only the gap between rows is left of it. */
const EMPTY_ROW_HEIGHT = 0;

/** The grid as measured when a drag starts, with its top-left corner in document coordinates. */
interface MeasuredGrid {
  geometry: GridGeometry;
  left: number;
  top: number;
  height: number;
}

/** A press on an element or a handle, a drag once the pointer has travelled `DRAG_START_DISTANCE`. */
interface Gesture {
  id: number;
  pointerId: number;
  handle: DragHandle;
  section: number;
  element: number;
  /** A «Σύνθεση» part's id (its box's canvas). */
  part?: string;
  breakpoint: LayoutBreakpoint;
  startX: number;
  startY: number;
  started: boolean;
  /** A pop-up button: a plain click opens its pop-up, so it is selected (and captured) only once it is dragged. */
  popup: boolean;
  /** At least one new cell was sent: the drag is an edit (else it was only a click). */
  sent: boolean;
  start: GridCell;
  last: GridCell;
  /** The stored values from before the drag, for «cancel». */
  original: LayoutPatch;
  grid: MeasuredGrid;
  guides: GuideLines;
}

let gestureCount = 0;
/** The press that just ended was a drag: the click the browser sends after it must not open a pop-up. */
let dragJustEnded = false;

/** Whether this click only ends a canvas drag (asked once per click by the frame's click handler). */
export function clickEndsDrag(): boolean {
  const ended = dragJustEnded;
  dragJustEnded = false;
  return ended;
}

/** The cell (`data-el`) a «Σύνθεση» part sits in: its mark's parent, in the free grid box `grid`. */
function partCell(grid: ParentNode, id: string): HTMLElement | null {
  const mark = grid.querySelector(`:scope > [data-el] > [data-part="${CSS.escape(id)}"]`);
  return mark?.parentElement ?? null;
}

/** The grid being arranged: an «Ελεύθερη σύνθεση»'s, or a «Σύνθεση» box's (the parent of its parts' cells). */
function freeformGrid(target: FreeformTarget): HTMLElement | null {
  const slot = slotElement(target.index);
  if (!slot) return null;
  if (!target.box) {
    const grid = slot.querySelector(".freeform-section");
    return grid instanceof HTMLElement ? grid : null;
  }
  const scope = target.box.isRoot ? slot : slot.querySelector(`[data-part="${CSS.escape(target.box.id)}"]`);
  const firstCell = scope ? target.box.children.map((id) => scope.querySelector(`[data-el] > [data-part="${CSS.escape(id)}"]`)).find(Boolean) : null;
  const grid = firstCell?.parentElement?.parentElement;
  return grid instanceof HTMLElement ? grid : null;
}

/**
 * The grid's element cells, in the order of the target's elements: an «Ελεύθερη σύνθεση» draws every element, in
 * order; a «Σύνθεση» part that draws nothing has no cell (null).
 */
function elementCells(grid: HTMLElement, target: FreeformTarget): (HTMLElement | null)[] {
  if (target.box) return target.box.children.map((id) => partCell(grid, id));
  return Array.from(grid.children).filter((child): child is HTMLElement => child instanceof HTMLElement && child.hasAttribute("data-el"));
}

/** The rectangle of a cell, or an empty one for a part with no cell. */
function cellRectInGrid(cell: HTMLElement | null, grid: MeasuredGrid): PixelRect {
  return cell ? rectInGrid(cell, grid) : { left: 0, top: 0, width: 0, height: 0 };
}

/**
 * Whether a press on `pressed` is the plan-41 «try the pop-up» click: a pop-up button pressed without Alt. The canvas
 * selects and moves it only once the pointer travels `DRAG_START_DISTANCE`; a plain click opens the pop-up
 * (`PreviewApp`).
 */
export function opensPopup(pressed: Element, altKey: boolean): boolean {
  if (altKey) return false;
  const anchor = pressed.closest("a[href]");
  return anchor !== null && popupForLink(anchor) !== null;
}

function pixels(value: string): number {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : 0;
}

function measureGrid(grid: HTMLElement): MeasuredGrid {
  const style = getComputedStyle(grid);
  const rect = grid.getBoundingClientRect();
  const left = rect.left + window.scrollX + pixels(style.borderLeftWidth) + pixels(style.paddingLeft);
  const top = rect.top + window.scrollY + pixels(style.borderTopWidth) + pixels(style.paddingTop);
  const geometry = buildGridGeometry({
    columns: parseTrackSizes(style.gridTemplateColumns),
    rows: parseTrackSizes(style.gridTemplateRows),
    columnGap: pixels(style.columnGap),
    rowGap: pixels(style.rowGap),
    fallbackRowHeight: EMPTY_ROW_HEIGHT,
  });
  return { geometry, left, top, height: rect.bottom + window.scrollY - top };
}

/** An element's rectangle from the grid's top-left corner. */
function rectInGrid(element: Element, grid: MeasuredGrid): PixelRect {
  const rect = element.getBoundingClientRect();
  return { left: rect.left + window.scrollX - grid.left, top: rect.top + window.scrollY - grid.top, width: rect.width, height: rect.height };
}

function toDocument(rect: PixelRect, grid: MeasuredGrid): Box {
  return { left: grid.left + rect.left, top: grid.top + rect.top, width: rect.width, height: rect.height };
}

function sameCell(first: GridCell, second: GridCell): boolean {
  return first.x === second.x && first.y === second.y && first.w === second.w && first.h === second.h;
}

/** Where the arrow keys belong to the control itself (a list, a text field). */
function ownsArrowKeys(element: Element | null): boolean {
  if (!(element instanceof HTMLElement)) return false;
  return element.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(element.tagName);
}

function send(gesture: Pick<Gesture, "id" | "section" | "element" | "breakpoint" | "part">, phase: LayoutPhase, patch: LayoutPatch) {
  const part = gesture.part !== undefined ? { part: gesture.part } : {};
  toParent({ source: PREVIEW_LAYOUT, index: gesture.section, element: gesture.element, ...part, breakpoint: gesture.breakpoint, gesture: gesture.id, phase, patch });
}

/** What the drag draws: its outline, the grid's columns and row lines down to the lower of the grid and the outline. */
function dragView(gesture: Gesture, result: DragResult): DragView {
  const { geometry } = gesture.grid;
  const ghost = toDocument(result.ghost, gesture.grid);
  const bottom = Math.max(gesture.grid.height, result.ghost.top + result.ghost.height);
  const area = { left: gesture.grid.left, top: gesture.grid.top, width: geometry.columnEnds[geometry.columnEnds.length - 1], height: bottom };
  const columns = geometry.columnStarts.map((start, index) => ({ left: area.left + start, top: area.top, width: geometry.columnEnds[index] - start, height: bottom }));
  const rows = geometry.rowStarts.filter((start) => start <= bottom).map((start) => area.top + start);
  return {
    ghost,
    area,
    columns,
    rows,
    guides: {
      vertical: result.shown.vertical.map((line) => area.left + line),
      horizontal: result.shown.horizontal.map((line) => area.top + line),
    },
  };
}

/** What the window listeners of the canvas read and set: its latest values, the open gesture and the state setters. */
interface LiveValues {
  target: FreeformTarget | null;
  selected: number | null;
  mode: SnapMode;
}

interface CanvasContext {
  live: RefObject<LiveValues>;
  gesture: RefObject<Gesture | null>;
  setChoice: (choice: { section: number; element: number } | null) => unknown;
  setDrag: (drag: DragView | null) => unknown;
  setStatus: (status: string) => unknown;
  cancel: (current: Gesture) => unknown;
}

/** What a press and a drag do: choose an element, start, end and begin the drag. */
interface GestureActions {
  choose: (current: FreeformTarget, element: number | null) => void;
  begin: (event: PointerEvent, grid: HTMLElement, element: number, handle: DragHandle, popup: boolean) => void;
  end: (current: Gesture) => void;
  startDrag: (current: Gesture) => void;
}

/** The pointer stays with the drag even when it leaves the element (or the frame). */
function capture(element: Element, pointerId: number) {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // The pointer is already gone: the drag simply ends with it.
  }
}

function createGestureActions({ live, gesture, setChoice, setDrag, setStatus, cancel }: CanvasContext): GestureActions {
  /** Choose element `element` (null: none): a «Σύνθεση» part becomes the editor's selection (null: its box). */
  function choose(current: FreeformTarget, element: number | null) {
    if (!current.box) {
      setChoice(element === null ? null : { section: current.index, element });
      return;
    }
    const id = element === null ? current.box.id : current.box.children[element];
    if (id !== undefined && element !== current.box.selected) pickPart(current.index, id);
  }

  function begin(event: PointerEvent, grid: HTMLElement, element: number, handle: DragHandle, popup: boolean) {
    const current = live.current.target;
    if (!current) return;
    const breakpoint = breakpointForWidth(window.innerWidth);
    const measured = measureGrid(grid);
    const rects = elementCells(grid, current).map((cell) => cellRectInGrid(cell, measured));
    const stored = storedOverride(current.elements[element], breakpoint);
    const start = startCell(stored, rectToCell(measured.geometry, rects[element]));
    const others = rects.filter((rect, position) => position !== element && (rect.width > 0 || rect.height > 0));
    gestureCount += 1;
    gesture.current = {
      id: gestureCount,
      pointerId: event.pointerId,
      handle,
      section: current.index,
      element,
      ...(current.box ? { part: current.box.children[element] } : {}),
      breakpoint,
      startX: event.pageX,
      startY: event.pageY,
      started: false,
      popup,
      sent: false,
      start,
      last: start,
      original: { x: stored.x, y: stored.y, w: stored.w, h: stored.h },
      grid: measured,
      guides: guideLines(others),
    };
  }

  /** The drag let go: its last cell closes the editor's undo step. */
  function end(current: Gesture) {
    // Back in the cell it started from: nothing changed, so its undo step is taken back instead of closed.
    if (current.sent && sameCell(current.last, current.start)) {
      cancel(current);
      return;
    }
    gesture.current = null;
    setDrag(null);
    dragJustEnded = current.started;
    if (!current.sent) return;
    send(current, "end", cellPatch(current.last));
    setStatus(positionText(current.last));
  }

  /** The pointer travelled far enough: the press is a drag (a pop-up button is selected and captured now). */
  function startDrag(current: Gesture) {
    current.started = true;
    const target = live.current.target;
    if (!current.popup || !target) return;
    choose(target, current.element);
    const grid = freeformGrid(target);
    const cell = grid ? elementCells(grid, target)[current.element] : undefined;
    if (cell) capture(cell, current.pointerId);
  }

  return { choose, begin, end, startDrag };
}

function onPointerDown({ live, gesture }: CanvasContext, { choose, begin, end }: GestureActions, event: PointerEvent) {
  const current = live.current.target;
  if (!current || !event.isPrimary || event.button !== 0) return;
  // A drag whose release was never seen (let go outside the editor) ends here.
  if (gesture.current) end(gesture.current);
  dragJustEnded = false;
  const pressed = event.target instanceof Element ? event.target : null;
  const grid = freeformGrid(current);
  if (!pressed || !grid) return;
  // A text being typed in place keeps its caret (a «Σύνθεση» text edited with a double-click).
  if (pressed instanceof HTMLElement && pressed.isContentEditable) return;
  const handleElement = pressed.closest(`[${HANDLE_ATTRIBUTE}]`);
  const handle = handleElement?.getAttribute(HANDLE_ATTRIBUTE);
  const selectedNow = live.current.selected;
  if (handleElement && handle && selectedNow !== null && (RESIZE_HANDLES as readonly string[]).includes(handle)) {
    // A handle is chrome: no text selection or scrolling starts from it.
    event.preventDefault();
    capture(handleElement, event.pointerId);
    begin(event, grid, selectedNow, handle as DragHandle, false);
    return;
  }
  if (!grid.contains(pressed)) return;
  const cell = pressed.closest("[data-el]");
  const element = cell instanceof HTMLElement ? elementCells(grid, current).indexOf(cell) : -1;
  // The section's empty space: no element is selected any more (a «Σύνθεση» box: the box itself is).
  if (element < 0) {
    choose(current, null);
    return;
  }
  // A pop-up button keeps opening its pop-up on a plain click (plan 41): it is selected once it is dragged.
  const popup = opensPopup(pressed, event.altKey);
  if (!popup) {
    choose(current, element);
    if (cell) capture(cell, event.pointerId);
  }
  begin(event, grid, element, "move", popup);
}

function onPointerMove({ live, gesture, setDrag }: CanvasContext, { startDrag }: GestureActions, event: PointerEvent) {
  const current = gesture.current;
  if (!current || event.pointerId !== current.pointerId) return;
  const dx = event.pageX - current.startX;
  const dy = event.pageY - current.startY;
  if (!current.started && Math.hypot(dx, dy) < DRAG_START_DISTANCE) return;
  if (!current.started) startDrag(current);
  event.preventDefault();
  const result = dragCell({ start: current.start, handle: current.handle, dx, dy, geometry: current.grid.geometry, mode: live.current.mode, guides: current.guides });
  setDrag(dragView(current, result));
  if (sameCell(result.cell, current.last)) return;
  current.last = result.cell;
  current.sent = true;
  send(current, "move", cellPatch(result.cell));
}

function finish({ gesture }: CanvasContext, { end }: GestureActions, event: PointerEvent) {
  const current = gesture.current;
  if (!current || event.pointerId !== current.pointerId) return;
  end(current);
}

function onPointerCancel({ gesture, cancel }: CanvasContext, event: PointerEvent) {
  const current = gesture.current;
  if (!current || event.pointerId !== current.pointerId) return;
  cancel(current);
}

function onDragStart(event: DragEvent) {
  // A picture or link of the section being arranged is moved by the canvas, not by the browser's drag and drop.
  if (event.target instanceof Element && event.target.closest(`[${CANVAS_ATTRIBUTE}]`)) event.preventDefault();
}

/** The window listeners of the canvas, registered once: a press, its moves, its release or loss, and the browser's own drag. */
function useCanvasListeners({ live, gesture, setChoice, setDrag, setStatus, cancel }: CanvasContext) {
  useEffect(() => {
    const context = { live, gesture, setChoice, setDrag, setStatus, cancel };
    const actions = createGestureActions(context);
    const onDown = (event: PointerEvent) => onPointerDown(context, actions, event);
    const onMove = (event: PointerEvent) => onPointerMove(context, actions, event);
    const onUp = (event: PointerEvent) => finish(context, actions, event);
    const onCancel = (event: PointerEvent) => onPointerCancel(context, event);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onCancel, true);
    window.addEventListener("dragstart", onDragStart, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onCancel, true);
      window.removeEventListener("dragstart", onDragStart, true);
    };
  }, [live, gesture, setChoice, setDrag, setStatus, cancel]);
}

export function FreeformCanvas({ target, keyHandlerRef }: { target: FreeformTarget | null; keyHandlerRef: RefObject<CanvasKeyHandler | null> }) {
  const [choice, setChoice] = useState<{ section: number; element: number } | null>(null);
  const [mode, setMode] = useState<SnapMode>(DEFAULT_SNAP_MODE);
  const [screen, setScreen] = useState<LayoutBreakpoint>("desktop");
  const [drag, setDrag] = useState<DragView | null>(null);
  const [status, setStatus] = useState("");
  /** The toolbar's buttons shown; folded away it is one small button (it covers less of a phone's page). */
  const [toolbarOpen, setToolbarOpen] = useState(true);
  const frameRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const marked = useRef<{ grid: HTMLElement | null; cell: HTMLElement | null }>({ grid: null, cell: null });

  // A «Σύνθεση» box's chosen part is the editor's selection; an «Ελεύθερη σύνθεση» keeps its own choice here.
  const selected = target?.box
    ? target.box.selected
    : target && choice && choice.section === target.index && choice.element < target.elements.length
      ? choice.element
      : null;

  // The latest render's values, for the window listeners registered once below.
  const live = useRef({ target, selected, mode });
  useLayoutEffect(() => {
    live.current = { target, selected, mode };
  });

  // Marks the section and the selected cell, and draws the selection frame around that cell.
  useMeasureLoop(() => {
    const grid = target ? freeformGrid(target) : null;
    const cell = grid && target && selected !== null ? (elementCells(grid, target)[selected] ?? null) : null;
    const previous = marked.current;
    if (previous.grid !== grid) previous.grid?.removeAttribute(CANVAS_ATTRIBUTE);
    if (previous.cell !== cell) previous.cell?.removeAttribute(SELECTED_ATTRIBUTE);
    grid?.setAttribute(CANVAS_ATTRIBUTE, "");
    cell?.setAttribute(SELECTED_ATTRIBUTE, "");
    marked.current = { grid, cell };
    const rect = cell?.getBoundingClientRect();
    const visible = rect && (rect.width > 0 || rect.height > 0);
    placeBox(frameRef.current, visible ? { left: rect.left + window.scrollX, top: rect.top + window.scrollY, width: rect.width, height: rect.height } : null);
    const width = breakpointForWidth(window.innerWidth);
    if (width !== screen) setScreen(width);
  });

  // Unmount: the section is no longer marked.
  useEffect(() => {
    const current = marked;
    return () => {
      current.current.grid?.removeAttribute(CANVAS_ATTRIBUTE);
      current.current.cell?.removeAttribute(SELECTED_ATTRIBUTE);
    };
  }, []);

  /** Esc or a lost pointer: the drag is taken back (the editor reverts its undo step). */
  const cancel = useCallback((current: Gesture) => {
    gesture.current = null;
    setDrag(null);
    dragJustEnded = current.started;
    if (current.sent) send(current, "cancel", current.original);
  }, []);

  useCanvasListeners({ live, gesture, setChoice, setDrag, setStatus, cancel });

  /** One change of the selected element made by a key or a button: an undo step of its own. */
  function sendStep(element: number, patch: LayoutPatch) {
    if (!target) return;
    gestureCount += 1;
    const part = target.box?.children[element];
    send({ id: gestureCount, section: target.index, element, breakpoint: screen, ...(part !== undefined ? { part } : {}) }, "end", patch);
  }

  function nudge(event: KeyboardEvent): boolean {
    if (!target || selected === null || !isArrowKey(event.key)) return false;
    if (event.altKey || event.ctrlKey || event.metaKey || ownsArrowKeys(document.activeElement)) return false;
    // A drag in progress: the keys wait for it.
    if (gesture.current) return true;
    const grid = freeformGrid(target);
    const cell = grid ? elementCells(grid, target)[selected] : undefined;
    if (!grid || !cell) return true;
    const measured = measureGrid(grid);
    const start = startCell(storedOverride(target.elements[selected], screen), rectToCell(measured.geometry, rectInGrid(cell, measured)));
    const next = nudgeCell(start, event.key, event.shiftKey);
    if (!sameCell(start, next)) sendStep(selected, cellPatch(next));
    setStatus(positionText(next));
    return true;
  }

  // The frame asks the canvas first about every key (`PreviewApp`'s listener).
  useLayoutEffect(() => {
    keyHandlerRef.current = (event) => {
      if (event.key === "Escape") {
        if (gesture.current) {
          cancel(gesture.current);
          return true;
        }
        // A «Σύνθεση» part: Esc chooses its box (the builder's own key, `parts-layer.tsx`).
        if (selected === null || target?.box) return false;
        setChoice(null);
        return true;
      }
      return nudge(event);
    };
    return () => {
      keyHandlerRef.current = null;
    };
  });

  if (!target) return null;
  const orders = target.elements.map((element) => storedOverride(element, screen).order);
  const front = selected === null ? null : stackOrder(orders, selected, "front");
  const back = selected === null ? null : stackOrder(orders, selected, "back");
  const elementName = (element: unknown, position: number) => {
    if (target.box) return target.box.names[position] ?? String(position + 1);
    const type = element !== null && typeof element === "object" && "type" in element && typeof element.type === "string" ? element.type : "text";
    return `${position + 1}. ${ui(elementTypeLabel(type))}`;
  };
  const chooseFromList = (value: string) => {
    const element = value === "" ? null : Number(value);
    if (!target.box) {
      setChoice(element === null ? null : { section: target.index, element });
      return;
    }
    const id = element === null ? target.box.id : target.box.children[element];
    if (id !== undefined) pickPart(target.index, id);
  };

  return (
    <div {...{ [EDITOR_CHROME]: "" }}>
      <style href="admin-freeform-canvas" precedence="default">
        {CANVAS_STYLES}
      </style>
      {drag ? <FreeformCanvasDrag drag={drag} /> : null}
      <FreeformCanvasFrame frameRef={frameRef} selected={selected} />
      <FreeformCanvasToolbar
        toolbarOpen={toolbarOpen}
        setToolbarOpen={setToolbarOpen}
        hasBox={Boolean(target.box)}
        elements={target.elements}
        selected={selected}
        elementName={elementName}
        chooseFromList={chooseFromList}
        mode={mode}
        setMode={setMode}
        front={front}
        back={back}
        sendStep={sendStep}
        status={status}
      />
    </div>
  );
}

/** The position said after a drag or a key: the same numbers the sidebar's fields show. */
function positionText(cell: GridCell): string {
  return ui("Στήλη {x}, σειρά {y}, πλάτος {w}, ύψος {h}", { x: cell.x, y: cell.y, w: cell.w, h: cell.h });
}

// The editor's accent (`#2563eb`, as the section outline); the guides in a contrasting magenta. Every size is divided
// by the frame's scale `--k`, so the chrome keeps the editor's size on screen (see `preview-overlay.tsx`).
const CANVAS_STYLES = `
[data-editor-canvas] { -webkit-user-select: none; user-select: none; }
[data-editor-canvas] > [data-el] { cursor: move; outline: calc(1px / var(--k, 1)) dashed rgba(37, 99, 235, 0.45); outline-offset: -1px; }
[data-editor-canvas] > [data-editor-el-selected] { touch-action: none; }
[data-editor-canvas] img { -webkit-user-drag: none; }
.canvas-frame { position: absolute; z-index: 2147483000; box-sizing: border-box; outline: calc(2px / var(--k, 1)) solid #2563eb; box-shadow: 0 0 0 calc(4px / var(--k, 1)) #ffffff, inset 0 0 0 calc(1px / var(--k, 1)) rgba(255, 255, 255, 0.85); pointer-events: none; }
.canvas-frame[hidden] { display: none; }
/* The frame's line and its handles sit just OUTSIDE the element's box, so they never cover its first letter. */
.canvas-handle { position: absolute; box-sizing: border-box; width: calc(12px / var(--k, 1)); height: calc(12px / var(--k, 1)); border: calc(2px / var(--k, 1)) solid #2563eb; border-radius: calc(2px / var(--k, 1)); background: #fff; pointer-events: auto; touch-action: none; }
.canvas-handle[data-canvas-handle="nw"] { left: 0; top: 0; cursor: nwse-resize; transform: translate(-100%, -100%); }
.canvas-handle[data-canvas-handle="n"] { left: 50%; top: 0; cursor: ns-resize; transform: translate(-50%, -100%); }
.canvas-handle[data-canvas-handle="ne"] { left: 100%; top: 0; cursor: nesw-resize; transform: translate(0, -100%); }
.canvas-handle[data-canvas-handle="e"] { left: 100%; top: 50%; cursor: ew-resize; transform: translate(0, -50%); }
.canvas-handle[data-canvas-handle="se"] { left: 100%; top: 100%; cursor: nwse-resize; }
.canvas-handle[data-canvas-handle="s"] { left: 50%; top: 100%; cursor: ns-resize; transform: translate(-50%, 0); }
.canvas-handle[data-canvas-handle="sw"] { left: 0; top: 100%; cursor: nesw-resize; transform: translate(-100%, 0); }
.canvas-handle[data-canvas-handle="w"] { left: 0; top: 50%; cursor: ew-resize; transform: translate(-100%, -50%); }
.canvas-column, .canvas-row, .canvas-guide, .canvas-ghost { position: absolute; z-index: 2147482999; box-sizing: border-box; pointer-events: none; }
.canvas-column { background: rgba(37, 99, 235, 0.07); }
.canvas-row { height: 0; border-top: calc(1px / var(--k, 1)) dashed rgba(37, 99, 235, 0.4); }
.canvas-guide-vertical { width: 0; border-left: calc(1px / var(--k, 1)) solid #db2777; }
.canvas-guide-horizontal { height: 0; border-top: calc(1px / var(--k, 1)) solid #db2777; }
.canvas-ghost { border: calc(2px / var(--k, 1)) dashed #2563eb; background: rgba(37, 99, 235, 0.1); }
/* One row of icon buttons (their names are tooltips and screen-reader labels), folded away with its first button. */
.canvas-toolbar { position: fixed; bottom: calc(12px / var(--k, 1)); left: 50%; z-index: 2147483001; display: flex; flex-wrap: nowrap; align-items: center; gap: calc(4px / var(--k, 1)); box-sizing: border-box; max-width: calc(100vw - 16px / var(--k, 1)); overflow-x: auto; padding: calc(4px / var(--k, 1)); border: calc(1px / var(--k, 1)) solid #2563eb; border-radius: calc(8px / var(--k, 1)); background: #fff; color: #111827; font: 500 calc(13px / var(--k, 1)) / 1.2 system-ui, sans-serif; box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25); transform: translateX(-50%); }
:root[data-editor-controls-top] .canvas-toolbar { top: calc(12px / var(--k, 1)); bottom: auto; }
.canvas-toolbar [role="group"] { display: flex; flex: none; gap: calc(2px / var(--k, 1)); }
.canvas-toolbar button, .canvas-toolbar select { box-sizing: border-box; min-height: calc(32px / var(--k, 1)); border: calc(1px / var(--k, 1)) solid #cbd5e1; border-radius: calc(6px / var(--k, 1)); background: #fff; color: inherit; font: inherit; cursor: pointer; }
.canvas-toolbar button { flex: none; display: inline-grid; place-items: center; width: calc(32px / var(--k, 1)); padding: 0; }
.canvas-toolbar button svg { width: calc(16px / var(--k, 1)); height: calc(16px / var(--k, 1)); }
.canvas-toolbar select { min-width: 0; max-width: min(calc(200px / var(--k, 1)), 26vw); padding: 0 calc(6px / var(--k, 1)); }
.canvas-toolbar button[aria-pressed="true"] { border-color: #2563eb; background: #2563eb; color: #fff; }
.canvas-toolbar button:disabled { opacity: 0.45; cursor: default; }
.canvas-toolbar button:focus-visible, .canvas-toolbar select:focus-visible { outline: calc(2px / var(--k, 1)) solid #1d4ed8; outline-offset: calc(2px / var(--k, 1)); }
.canvas-status { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
@media (pointer: coarse) {
  .canvas-handle { width: calc(24px / var(--k, 1)); height: calc(24px / var(--k, 1)); }
  /* 40 px keeps all seven buttons and the list on one row of a 390 px phone. */
  .canvas-toolbar button, .canvas-toolbar select { min-height: calc(40px / var(--k, 1)); }
  .canvas-toolbar button { width: calc(40px / var(--k, 1)); }
}
`;
