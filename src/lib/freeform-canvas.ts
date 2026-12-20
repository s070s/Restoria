import { clampLayoutValue, GRID_COLUMNS, GRID_ROWS, LAYOUT_BREAKPOINTS, LAYOUT_LIMITS, type LayoutBreakpoint } from "./layout-breakpoints";
import type { FreeformElement } from "./schema";
import { isRecord } from "@/lib/is-record";

/*
 * The math of moving and resizing an «Ελεύθερη διάταξη» element with the mouse, a finger or the arrow keys on the
 * editor's preview (plan 42, request 4). Pure, so `npm test` pins it; the frame's `freeform-canvas.tsx` measures
 * the page and draws, the editor stores the result in the element's layout of the current screen size.
 *
 * Pixel rectangles are measured from the grid's own top-left corner (inside the section's padding). The stored
 * unit stays the grid cell: 12 columns × 24 rows, every value clamped to `LAYOUT_LIMITS`.
 */

/** Each element type's Greek name: the editor's element list, the preview's field cards and the canvas toolbar. */
export const ELEMENT_TYPE_LABELS: Readonly<Record<FreeformElement["type"], string>> = {
  text: "Κείμενο",
  image: "Εικόνα",
  button: "Κουμπί",
  link: "Σύνδεσμος",
  divider: "Διαχωριστικό",
  spacer: "Κενό",
  gallery: "Συλλογή εικόνων",
  video: "Βίντεο",
  map: "Χάρτης",
};

/**
 * The element types «+ Προσθήκη στοιχείου» offers (plan 62 Phase 5): every type but «Κενό» (`spacer`). A spacer a
 * document already has still renders and edits.
 */
export const ADDABLE_ELEMENT_TYPES: readonly FreeformElement["type"][] = /* @__PURE__ */ (Object.keys(ELEMENT_TYPE_LABELS) as FreeformElement["type"][]).filter(
  (type) => type !== "spacer",
);

/** The Greek name of an element type (still to be passed through `ui()`); an unknown type is shown as it is stored. */
export function elementTypeLabel(type: string): string {
  return Object.hasOwn(ELEMENT_TYPE_LABELS, type) ? ELEMENT_TYPE_LABELS[type as FreeformElement["type"]] : type;
}

/** An element's place on the grid: first column and row (0-based), and how many columns and rows it spans. */
export interface GridCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A rectangle in CSS pixels. */
export interface PixelRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** «Πλέγμα»: to the cells. «Οδηγοί»: also to the other elements' edges and centres. «Ελεύθερο»: no pull at all. */
export type SnapMode = "grid" | "guides" | "free";
export const SNAP_MODES: readonly SnapMode[] = ["grid", "guides", "free"];
export const DEFAULT_SNAP_MODE: SnapMode = "grid";

/** What a drag holds: the element itself (move) or one of the 8 handles of its frame (compass directions). */
export type DragHandle = "move" | ResizeHandle;
type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export const RESIZE_HANDLES: readonly ResizeHandle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** How close (CSS px) an edge must come to another element's edge or centre before «Οδηγοί» pulls it there. */
const GUIDE_SNAP_DISTANCE = 8;
/** How far (CSS px) the pointer must travel before a press on an element becomes a drag (a shorter one is a click). */
export const DRAG_START_DISTANCE = 4;
/** An edge and a guide this close (CSS px) count as lined up: the guide line is drawn. */
const ALIGNED_DISTANCE = 1;
/** A resized rectangle never gets thinner than this while dragged (CSS px). */
const MIN_PIXEL_SIZE = 1;

/** Where every column and row of the grid starts and ends, in CSS px from the grid's top-left corner. */
export interface GridGeometry {
  columnStarts: number[];
  columnEnds: number[];
  rowStarts: number[];
  rowEnds: number[];
}

/** The lines «Οδηγοί» pulls to: the other elements' left, centre and right (vertical lines), top, middle and bottom. */
export interface GuideLines {
  vertical: number[];
  horizontal: number[];
}

/** The fields of one screen size's layout a canvas edit may change. `null` is «not set», as in the sidebar. */
type LayoutPatchField = "x" | "y" | "w" | "h" | "order";
export type LayoutPatch = Partial<Record<LayoutPatchField, number | null>>;
const PATCH_FIELDS: readonly LayoutPatchField[] = ["x", "y", "w", "h", "order"];

/**
 * The pixel sizes of a computed `grid-template-columns` / `grid-template-rows` (`"93.5px 93.5px …"`); anything
 * that is not a pixel size (`none`, a line name) is skipped.
 */
export function parseTrackSizes(value: string): number[] {
  const sizes: number[] = [];
  for (const token of value.trim().split(/\s+/)) {
    if (!token.endsWith("px")) continue;
    const size = Number.parseFloat(token);
    if (Number.isFinite(size)) sizes.push(size);
  }
  return sizes;
}

/** Starts and ends of `count` tracks laid one after the other with `gap` between them; a missing size is `fallback`. */
function trackLines(sizes: readonly number[], count: number, gap: number, fallback: number): { starts: number[]; ends: number[] } {
  const starts: number[] = [];
  const ends: number[] = [];
  let position = 0;
  for (let index = 0; index < count; index += 1) {
    const size = sizes[index] ?? fallback;
    starts.push(position);
    ends.push(position + size);
    position += size + gap;
  }
  return { starts, ends };
}

/**
 * The grid's lines from its measured tracks. Rows the page does not draw yet (below the last element) are
 * `fallbackRowHeight` tall, so an element can still be dragged down to row 24.
 */
export function buildGridGeometry(measured: {
  columns: readonly number[];
  rows: readonly number[];
  columnGap: number;
  rowGap: number;
  fallbackRowHeight: number;
}): GridGeometry {
  const lastColumn = measured.columns[measured.columns.length - 1] ?? 0;
  const columns = trackLines(measured.columns, GRID_COLUMNS, measured.columnGap, lastColumn);
  const rows = trackLines(measured.rows, GRID_ROWS, measured.rowGap, measured.fallbackRowHeight);
  return { columnStarts: columns.starts, columnEnds: columns.ends, rowStarts: rows.starts, rowEnds: rows.ends };
}

/** The index of the line nearest to `value` (the first one on a tie). */
export function nearestLine(lines: readonly number[], value: number): number {
  let best = 0;
  for (let index = 1; index < lines.length; index += 1) {
    if (Math.abs(lines[index] - value) < Math.abs(lines[best] - value)) best = index;
  }
  return best;
}

/** A cell that fits the grid: whole numbers inside `LAYOUT_LIMITS`, and a span that ends on the last column / row at most. */
export function clampCell(cell: GridCell): GridCell {
  const x = clampLayoutValue("x", cell.x) ?? 0;
  const y = clampLayoutValue("y", cell.y) ?? 0;
  const w = clampLayoutValue("w", cell.w) ?? 1;
  const h = clampLayoutValue("h", cell.h) ?? 1;
  return { x, y, w: Math.min(w, GRID_COLUMNS - x), h: Math.min(h, GRID_ROWS - y) };
}

/** The pixel rectangle a cell covers. */
export function cellRect(geometry: GridGeometry, cell: GridCell): PixelRect {
  const safe = clampCell(cell);
  const left = geometry.columnStarts[safe.x];
  const top = geometry.rowStarts[safe.y];
  return {
    left,
    top,
    width: geometry.columnEnds[safe.x + safe.w - 1] - left,
    height: geometry.rowEnds[safe.y + safe.h - 1] - top,
  };
}

/** The cell nearest to a pixel rectangle (an element drawn without a stored position, measured on the page). */
export function rectToCell(geometry: GridGeometry, rect: PixelRect): GridCell {
  const x = nearestLine(geometry.columnStarts, rect.left);
  const y = nearestLine(geometry.rowStarts, rect.top);
  const lastColumn = Math.max(x, nearestLine(geometry.columnEnds, rect.left + rect.width));
  const lastRow = Math.max(y, nearestLine(geometry.rowEnds, rect.top + rect.height));
  return clampCell({ x, y, w: lastColumn - x + 1, h: lastRow - y + 1 });
}

/** The cell a drag starts from: the stored values, and where one is not set, what the page draws. */
export function startCell(
  stored: { x: number | null; y: number | null; w: number | null; h: number | null },
  measured: GridCell,
): GridCell {
  return clampCell({ x: stored.x ?? measured.x, y: stored.y ?? measured.y, w: stored.w ?? measured.w, h: stored.h ?? measured.h });
}

/** The guide lines of the other elements' rectangles, each line once. */
export function guideLines(rects: readonly PixelRect[]): GuideLines {
  const vertical = new Set<number>();
  const horizontal = new Set<number>();
  for (const rect of rects) {
    vertical.add(rect.left).add(rect.left + rect.width / 2).add(rect.left + rect.width);
    horizontal.add(rect.top).add(rect.top + rect.height / 2).add(rect.top + rect.height);
  }
  return { vertical: [...vertical], horizontal: [...horizontal] };
}

/** The rectangle moved, or one edge / corner of it pulled, by the pointer's travel. */
function pulledRect(rect: PixelRect, handle: DragHandle, dx: number, dy: number): PixelRect {
  if (handle === "move") return { ...rect, left: rect.left + dx, top: rect.top + dy };
  let { left, top, width, height } = rect;
  if (handle.includes("w")) {
    const shift = Math.min(dx, width - MIN_PIXEL_SIZE);
    left += shift;
    width -= shift;
  }
  if (handle.includes("e")) width = Math.max(MIN_PIXEL_SIZE, width + dx);
  if (handle.includes("n")) {
    const shift = Math.min(dy, height - MIN_PIXEL_SIZE);
    top += shift;
    height -= shift;
  }
  if (handle.includes("s")) height = Math.max(MIN_PIXEL_SIZE, height + dy);
  return { left, top, width, height };
}

/** The smallest shift (within `GUIDE_SNAP_DISTANCE`) that puts one of `edges` on one of `lines`, or 0. */
function guideShift(edges: readonly number[], lines: readonly number[]): number {
  let best = 0;
  let bestDistance = GUIDE_SNAP_DISTANCE + 1;
  for (const edge of edges) {
    for (const line of lines) {
      const distance = Math.abs(line - edge);
      if (distance < bestDistance) {
        best = line - edge;
        bestDistance = distance;
      }
    }
  }
  return best;
}

/** «Οδηγοί»: the moving edges (all three of a moved element, only the held ones of a resize) pulled to the nearest guide. */
function snapToGuides(rect: PixelRect, handle: DragHandle, guides: GuideLines): PixelRect {
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  if (handle === "move") {
    const dx = guideShift([rect.left, rect.left + rect.width / 2, right], guides.vertical);
    const dy = guideShift([rect.top, rect.top + rect.height / 2, bottom], guides.horizontal);
    return { ...rect, left: rect.left + dx, top: rect.top + dy };
  }
  let { left, top, width, height } = rect;
  if (handle.includes("w")) {
    const shift = guideShift([left], guides.vertical);
    left += shift;
    width -= shift;
  }
  if (handle.includes("e")) width += guideShift([right], guides.vertical);
  if (handle.includes("n")) {
    const shift = guideShift([top], guides.horizontal);
    top += shift;
    height -= shift;
  }
  if (handle.includes("s")) height += guideShift([bottom], guides.horizontal);
  return { left, top, width: Math.max(MIN_PIXEL_SIZE, width), height: Math.max(MIN_PIXEL_SIZE, height) };
}

/** A moved element's new cell: the nearest column and row to its top-left corner, its span unchanged. */
function movedCell(geometry: GridGeometry, start: GridCell, rect: PixelRect): GridCell {
  const x = Math.min(nearestLine(geometry.columnStarts, rect.left), GRID_COLUMNS - start.w);
  const y = Math.min(nearestLine(geometry.rowStarts, rect.top), GRID_ROWS - start.h);
  return clampCell({ ...start, x, y });
}

/** A resized element's new cell: only the held edges move, to the nearest line, and it keeps at least one cell. */
function resizedCell(geometry: GridGeometry, start: GridCell, rect: PixelRect, handle: ResizeHandle): GridCell {
  let { x, y, w, h } = start;
  const lastColumn = start.x + start.w - 1;
  const lastRow = start.y + start.h - 1;
  if (handle.includes("w")) {
    x = Math.min(nearestLine(geometry.columnStarts, rect.left), lastColumn);
    w = lastColumn - x + 1;
  }
  if (handle.includes("e")) w = Math.max(start.x, nearestLine(geometry.columnEnds, rect.left + rect.width)) - start.x + 1;
  if (handle.includes("n")) {
    y = Math.min(nearestLine(geometry.rowStarts, rect.top), lastRow);
    h = lastRow - y + 1;
  }
  if (handle.includes("s")) h = Math.max(start.y, nearestLine(geometry.rowEnds, rect.top + rect.height)) - start.y + 1;
  return clampCell({ x, y, w, h });
}

/** The lines of `guides` the rectangle's edges or centres sit on. */
function alignedGuides(rect: PixelRect, guides: GuideLines): GuideLines {
  const onLine = (edges: number[]) => (line: number) => edges.some((edge) => Math.abs(edge - line) <= ALIGNED_DISTANCE);
  return {
    vertical: guides.vertical.filter(onLine([rect.left, rect.left + rect.width / 2, rect.left + rect.width])),
    horizontal: guides.horizontal.filter(onLine([rect.top, rect.top + rect.height / 2, rect.top + rect.height])),
  };
}

interface DragInput {
  start: GridCell;
  handle: DragHandle;
  /** The pointer's travel since the press, in CSS px. */
  dx: number;
  dy: number;
  geometry: GridGeometry;
  mode: SnapMode;
  /** The other elements' lines (`guideLines`), used by «Οδηγοί». */
  guides: GuideLines;
}

export interface DragResult {
  /** What is stored. */
  cell: GridCell;
  /** The outline drawn while dragging: the cell's rectangle, or under «Ελεύθερο» exactly where the pointer took it. */
  ghost: PixelRect;
  /** The guide lines drawn (only under «Οδηγοί»). */
  shown: GuideLines;
}

/**
 * Where a drag puts an element. The pointer's travel moves the element or the held edges; «Οδηγοί» first pulls
 * those edges to a nearby guide; then every mode stores the nearest cell (the grid is the stored unit).
 */
export function dragCell(input: DragInput): DragResult {
  const start = clampCell(input.start);
  const pulled = pulledRect(cellRect(input.geometry, start), input.handle, input.dx, input.dy);
  const snapped = input.mode === "guides" ? snapToGuides(pulled, input.handle, input.guides) : pulled;
  const cell = input.handle === "move" ? movedCell(input.geometry, start, snapped) : resizedCell(input.geometry, start, snapped, input.handle);
  const cellBox = cellRect(input.geometry, cell);
  const shown = input.mode === "guides" ? alignedGuides(cellBox, input.guides) : { vertical: [], horizontal: [] };
  return { cell, ghost: input.mode === "free" ? pulled : cellBox, shown };
}

/** The arrow keys the canvas answers. */
type ArrowKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";
const ARROW_KEYS: readonly string[] = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"];

export function isArrowKey(key: string): key is ArrowKey {
  return ARROW_KEYS.includes(key);
}

/** An arrow moves the element one cell; with Shift it resizes it (right / down grow, left / up shrink). */
export function nudgeCell(cell: GridCell, key: ArrowKey, resize: boolean): GridCell {
  const start = clampCell(cell);
  const step = key === "ArrowLeft" || key === "ArrowUp" ? -1 : 1;
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  if (resize && horizontal) return clampCell({ ...start, w: Math.max(1, start.w + step) });
  if (resize) return clampCell({ ...start, h: Math.max(1, start.h + step) });
  if (horizontal) return clampCell({ ...start, x: Math.min(Math.max(0, start.x + step), GRID_COLUMNS - start.w) });
  return clampCell({ ...start, y: Math.min(Math.max(0, start.y + step), GRID_ROWS - start.h) });
}

/**
 * «Μπροστά» / «Πίσω»: the `order` that draws element `index` above (or below) every other one where they overlap
 * (grid items are painted in `order`, then in document order). Unset counts as 0. `null` when nothing changes: it is
 * already in front (behind), or the limit (`LAYOUT_LIMITS.order`) is reached.
 */
export function stackOrder(orders: readonly (number | null)[], index: number, direction: "front" | "back"): number | null {
  if (index < 0 || index >= orders.length || orders.length < 2) return null;
  const own = orders[index] ?? 0;
  const others = orders.filter((_, position) => position !== index).map((order) => order ?? 0);
  const { min, max } = LAYOUT_LIMITS.order;
  if (direction === "front") {
    const highest = Math.max(...others);
    // Already drawn above them all: an equal order would still lose to a later element.
    if (own > highest) return null;
    const next = Math.min(max, highest + 1);
    return next === own ? null : next;
  }
  const lowest = Math.min(...others);
  if (own < lowest) return null;
  const next = Math.max(min, lowest - 1);
  return next === own ? null : next;
}

/** A cell as the patch of the four position fields. */
export function cellPatch(cell: GridCell): LayoutPatch {
  return { x: cell.x, y: cell.y, w: cell.w, h: cell.h };
}

/**
 * A patch from a message (`PREVIEW_LAYOUT`), or `null`: only the known fields, each a whole number inside
 * `LAYOUT_LIMITS` or `null`, and at least one of them.
 */
export function readLayoutPatch(value: unknown): LayoutPatch | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const patch: LayoutPatch = {};
  for (const key of Object.keys(record)) {
    if (!(PATCH_FIELDS as readonly string[]).includes(key)) return null;
    const field = key as LayoutPatchField;
    const fieldValue = record[field];
    if (fieldValue === null) {
      patch[field] = null;
      continue;
    }
    if (typeof fieldValue !== "number" || clampLayoutValue(field, fieldValue) !== fieldValue) return null;
    patch[field] = fieldValue;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

export function isLayoutBreakpoint(value: unknown): value is LayoutBreakpoint {
  return (LAYOUT_BREAKPOINTS as readonly unknown[]).includes(value);
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" ? value : null;
}

/** One screen size's stored layout of an element, read defensively (`null` for every field not set). */
export function storedOverride(element: unknown, breakpoint: LayoutBreakpoint) {
  const layout = isRecord(element) && isRecord(element.layout) ? element.layout : {};
  const override = isRecord(layout[breakpoint]) ? layout[breakpoint] : {};
  return {
    x: numberOrNull(override.x),
    y: numberOrNull(override.y),
    w: numberOrNull(override.w),
    h: numberOrNull(override.h),
    order: numberOrNull(override.order),
    hidden: override.hidden === true,
  };
}

/**
 * A freeform section's `props` with `patch` written into element `elementIndex`'s layout for `breakpoint` only.
 * The same `props` object back when nothing changes (an unknown element, or the values it already has), so the
 * editor records no undo step for it.
 */
export function withElementLayout(
  props: Record<string, unknown>,
  elementIndex: number,
  breakpoint: LayoutBreakpoint,
  patch: LayoutPatch,
): Record<string, unknown> {
  const elements = Array.isArray(props.elements) ? props.elements : [];
  const element: unknown = elements[elementIndex];
  if (!isRecord(element)) return props;
  const current = storedOverride(element, breakpoint);
  const changed = (Object.keys(patch) as LayoutPatchField[]).some((field) => patch[field] !== current[field]);
  if (!changed) return props;
  const layout = isRecord(element.layout) ? element.layout : {};
  const nextElement = { ...element, layout: { ...layout, [breakpoint]: { ...current, ...patch } } };
  const nextElements = elements.slice();
  nextElements[elementIndex] = nextElement;
  return { ...props, elements: nextElements };
}
