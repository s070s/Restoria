import assert from "node:assert/strict";
import { test } from "node:test";
import { ADDABLE_PART_KINDS, PART_KINDS } from "./parts/tokens";
import {
  ADDABLE_ELEMENT_TYPES,
  ELEMENT_TYPE_LABELS,
  buildGridGeometry,
  cellRect,
  clampCell,
  dragCell,
  guideLines,
  nearestLine,
  nudgeCell,
  parseTrackSizes,
  readLayoutPatch,
  rectToCell,
  stackOrder,
  startCell,
  withElementLayout,
  type GridGeometry,
} from "@/lib/freeform-canvas";
import { breakpointForWidth } from "@/lib/layout-breakpoints";

/**
 * The freeform canvas's math (plan 42, request 4): the grid measured from the page, the three snapping modes,
 * the clamping to `LAYOUT_LIMITS`, the arrow keys, «Μπροστά» / «Πίσω» and the patch written into one screen
 * size's layout.
 */

/** 12 columns of 60 px with 20 px gaps (80 px apart); 3 drawn rows of 100 px with 20 px gaps; then 30 px rows. */
const GEOMETRY: GridGeometry = buildGridGeometry({
  columns: Array.from({ length: 12 }, () => 60),
  rows: [100, 100, 100],
  columnGap: 20,
  rowGap: 20,
  fallbackRowHeight: 30,
});
const NO_GUIDES = { vertical: [], horizontal: [] };

test("the computed track list is read as pixel sizes", () => {
  assert.deepEqual(parseTrackSizes("93.5px 93.5px  10px"), [93.5, 93.5, 10]);
  assert.deepEqual(parseTrackSizes("none"), []);
  assert.deepEqual(parseTrackSizes("[a] 10px [b] 20px"), [10, 20]);
});

test("the geometry has 12 columns and 24 rows, rows below the page at the fallback height", () => {
  assert.equal(GEOMETRY.columnStarts.length, 12);
  assert.equal(GEOMETRY.rowStarts.length, 24);
  assert.deepEqual(GEOMETRY.columnStarts.slice(0, 3), [0, 80, 160]);
  assert.equal(GEOMETRY.columnEnds[11], 940);
  assert.deepEqual(GEOMETRY.rowStarts.slice(0, 5), [0, 120, 240, 360, 410]);
});

test("the nearest line, and a cell's rectangle and back", () => {
  assert.equal(nearestLine([0, 80, 160], 119), 1);
  assert.equal(nearestLine([0, 80, 160], 121), 2);
  assert.deepEqual(cellRect(GEOMETRY, { x: 1, y: 0, w: 2, h: 1 }), { left: 80, top: 0, width: 140, height: 100 });
  assert.deepEqual(rectToCell(GEOMETRY, { left: 82, top: 3, width: 136, height: 215 }), { x: 1, y: 0, w: 2, h: 2 });
});

test("clamping keeps every value whole and inside the grid", () => {
  assert.deepEqual(clampCell({ x: 10, y: 0, w: 6, h: 1 }), { x: 10, y: 0, w: 2, h: 1 });
  assert.deepEqual(clampCell({ x: -3, y: 30, w: 0, h: 2.6 }), { x: 0, y: 23, w: 1, h: 1 });
  assert.deepEqual(clampCell({ x: 2.4, y: 1.6, w: 3, h: 1 }), { x: 2, y: 2, w: 3, h: 1 });
});

test("a drag starts from the stored values, filling the unset ones from the page", () => {
  assert.deepEqual(startCell({ x: 3, y: null, w: null, h: 2 }, { x: 0, y: 4, w: 12, h: 1 }), { x: 3, y: 4, w: 9, h: 2 });
});

test("«Πλέγμα»: a move goes to the nearest cell and keeps the span", () => {
  const result = dragCell({ start: { x: 0, y: 0, w: 2, h: 1 }, handle: "move", dx: 130, dy: 70, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(result.cell, { x: 2, y: 1, w: 2, h: 1 });
  assert.deepEqual(result.ghost, cellRect(GEOMETRY, result.cell), "the outline sits on the cells");
  assert.deepEqual(result.shown, NO_GUIDES);
});

test("a move never leaves the grid", () => {
  const right = dragCell({ start: { x: 8, y: 0, w: 4, h: 1 }, handle: "move", dx: 900, dy: -500, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(right.cell, { x: 8, y: 0, w: 4, h: 1 });
  const down = dragCell({ start: { x: 0, y: 0, w: 1, h: 2 }, handle: "move", dx: 0, dy: 99_999, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(down.cell, { x: 0, y: 22, w: 1, h: 2 });
});

test("the handles resize from the edge held; the opposite edge stays", () => {
  const start = { x: 2, y: 1, w: 3, h: 1 };
  const east = dragCell({ start, handle: "e", dx: 160, dy: 0, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(east.cell, { x: 2, y: 1, w: 5, h: 1 });
  const west = dragCell({ start, handle: "w", dx: -80, dy: 0, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(west.cell, { x: 1, y: 1, w: 4, h: 1 });
  const southEast = dragCell({ start, handle: "se", dx: 80, dy: 120, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(southEast.cell, { x: 2, y: 1, w: 4, h: 2 });
  const north = dragCell({ start, handle: "n", dx: 0, dy: -120, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES });
  assert.deepEqual(north.cell, { x: 2, y: 0, w: 3, h: 2 });
});

test("a resize keeps at least one cell, however far the edge is pulled past the other one", () => {
  const start = { x: 4, y: 1, w: 3, h: 2 };
  assert.deepEqual(dragCell({ start, handle: "e", dx: -2000, dy: 0, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES }).cell, { x: 4, y: 1, w: 1, h: 2 });
  assert.deepEqual(dragCell({ start, handle: "w", dx: 2000, dy: 0, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES }).cell, { x: 6, y: 1, w: 1, h: 2 });
  assert.deepEqual(dragCell({ start, handle: "nw", dx: -2000, dy: -2000, geometry: GEOMETRY, mode: "grid", guides: NO_GUIDES }).cell, { x: 0, y: 0, w: 7, h: 3 });
});

test("«Ελεύθερο»: the outline follows the pointer, the stored value is still the nearest cell", () => {
  const result = dragCell({ start: { x: 0, y: 0, w: 2, h: 1 }, handle: "move", dx: 33, dy: 7, geometry: GEOMETRY, mode: "free", guides: NO_GUIDES });
  assert.deepEqual(result.ghost, { left: 33, top: 7, width: 140, height: 100 });
  assert.deepEqual(result.cell, { x: 0, y: 0, w: 2, h: 1 });
});

test("«Οδηγοί»: a nearby edge or centre of another element pulls, and its guide line is shown", () => {
  // Another element's centre line at x = 290 (columns 3–4): a 2-column element moved near it is centred on it.
  const guides = guideLines([cellRect(GEOMETRY, { x: 3, y: 2, w: 1, h: 1 }), cellRect(GEOMETRY, { x: 3, y: 2, w: 2, h: 1 })]);
  assert.ok(guides.vertical.includes(240) && guides.vertical.includes(310), "left and centre lines");
  const result = dragCell({ start: { x: 0, y: 0, w: 2, h: 1 }, handle: "move", dx: 236, dy: 0, geometry: GEOMETRY, mode: "guides", guides });
  assert.deepEqual(result.cell, { x: 3, y: 0, w: 2, h: 1 });
  assert.ok(result.shown.vertical.includes(240), "the shared left edge is drawn");
  // Far from every line: no pull and no line, the grid alone decides.
  const far = dragCell({ start: { x: 0, y: 0, w: 1, h: 1 }, handle: "move", dx: 600, dy: 0, geometry: GEOMETRY, mode: "guides", guides });
  assert.deepEqual(far.cell, { x: 7, y: 0, w: 1, h: 1 });
  assert.deepEqual(far.shown.vertical, []);
});

test("«Οδηγοί» on a resize: the held edge lines up with another element's edge, and that line is shown", () => {
  // The other element ends at 460 (the end of column 6); the right edge is let go 7 px past it.
  const guides = guideLines([cellRect(GEOMETRY, { x: 0, y: 2, w: 6, h: 1 })]);
  const pulled = dragCell({ start: { x: 0, y: 0, w: 2, h: 1 }, handle: "e", dx: 467 - 140, dy: 0, geometry: GEOMETRY, mode: "guides", guides });
  assert.deepEqual(pulled.cell, { x: 0, y: 0, w: 6, h: 1 });
  assert.ok(pulled.shown.vertical.includes(460));
  const grid = dragCell({ start: { x: 0, y: 0, w: 2, h: 1 }, handle: "e", dx: 467 - 140, dy: 0, geometry: GEOMETRY, mode: "grid", guides });
  assert.deepEqual(grid.shown.vertical, [], "«Πλέγμα» draws no guide lines");
});

test("the arrow keys move one cell; with Shift they resize; both stay inside the grid", () => {
  const cell = { x: 0, y: 0, w: 2, h: 1 };
  assert.deepEqual(nudgeCell(cell, "ArrowRight", false), { x: 1, y: 0, w: 2, h: 1 });
  assert.deepEqual(nudgeCell(cell, "ArrowLeft", false), cell);
  assert.deepEqual(nudgeCell(cell, "ArrowUp", false), cell);
  assert.deepEqual(nudgeCell(cell, "ArrowDown", false), { x: 0, y: 1, w: 2, h: 1 });
  assert.deepEqual(nudgeCell(cell, "ArrowRight", true), { x: 0, y: 0, w: 3, h: 1 });
  assert.deepEqual(nudgeCell(cell, "ArrowDown", true), { x: 0, y: 0, w: 2, h: 2 });
  assert.deepEqual(nudgeCell(cell, "ArrowUp", true), cell, "never below one row");
  assert.deepEqual(nudgeCell({ x: 10, y: 0, w: 2, h: 1 }, "ArrowRight", false), { x: 10, y: 0, w: 2, h: 1 });
  assert.deepEqual(nudgeCell({ x: 10, y: 0, w: 2, h: 1 }, "ArrowRight", true), { x: 10, y: 0, w: 2, h: 1 });
});

test("«Μπροστά» / «Πίσω» give the order that draws an element above or below the others", () => {
  assert.equal(stackOrder([null, null, null], 0, "front"), 1);
  assert.equal(stackOrder([null, 4, 2], 0, "front"), 5);
  assert.equal(stackOrder([5, 4, 2], 0, "front"), null, "already in front");
  assert.equal(stackOrder([null, null], 1, "back"), -1);
  assert.equal(stackOrder([-3, 0], 0, "back"), null, "already behind");
  assert.equal(stackOrder([99, 99], 1, "front"), null, "the limit is reached");
  assert.equal(stackOrder([null], 0, "front"), null, "alone: nothing to be in front of");
});

test("a message's patch passes only known fields with whole values inside the limits", () => {
  assert.deepEqual(readLayoutPatch({ x: 1, y: 2, w: 3, h: 4 }), { x: 1, y: 2, w: 3, h: 4 });
  assert.deepEqual(readLayoutPatch({ order: -2, x: null }), { order: -2, x: null });
  assert.equal(readLayoutPatch({}), null);
  assert.equal(readLayoutPatch({ x: 12 }), null);
  assert.equal(readLayoutPatch({ w: 0 }), null);
  assert.equal(readLayoutPatch({ x: 1.5 }), null);
  assert.equal(readLayoutPatch({ hidden: true }), null);
  assert.equal(readLayoutPatch({ x: "1" }), null);
  assert.equal(readLayoutPatch([1]), null);
});

test("a patch is written into one screen size only, and an unchanged one is no change", () => {
  const props = {
    title: "kept",
    elements: [
      { id: "a", type: "text", props: { text: "x" }, layout: { desktop: { x: 0, y: 0, w: 2, h: 1, order: null, hidden: false }, tablet: null } },
      { id: "b", type: "image" },
    ],
  };
  const next = withElementLayout(props, 0, "tablet", { x: 3, y: 1 });
  const element = (next.elements as Record<string, unknown>[])[0] as { layout: Record<string, unknown>; props: unknown };
  assert.deepEqual(element.layout.tablet, { x: 3, y: 1, w: null, h: null, order: null, hidden: false });
  assert.deepEqual(element.layout.desktop, props.elements[0].layout?.desktop, "the other sizes stay");
  assert.equal(element.props, props.elements[0].props, "the element's own props are the same object");
  assert.equal(next.title, "kept");
  assert.equal(withElementLayout(props, 0, "desktop", { x: 0, w: 2 }), props, "the same values: the same object");
  assert.equal(withElementLayout(props, 5, "desktop", { x: 1 }), props, "no such element");
  const second = withElementLayout(props, 1, "mobile", { order: 2 });
  assert.deepEqual((second.elements as { layout: Record<string, unknown> }[])[1].layout.mobile, { x: null, y: null, w: null, h: null, order: 2, hidden: false });
});

test("the frame's width tells which screen size's layout it shows", () => {
  assert.equal(breakpointForWidth(390), "mobile");
  assert.equal(breakpointForWidth(640), "mobile");
  assert.equal(breakpointForWidth(768), "tablet");
  assert.equal(breakpointForWidth(1024), "tablet");
  assert.equal(breakpointForWidth(1280), "desktop");
});

test("the add lists leave «Κενό» out: every other element type and part kind is offered (plan 62 Phase 5)", () => {
  assert.deepEqual([...ADDABLE_ELEMENT_TYPES], Object.keys(ELEMENT_TYPE_LABELS).filter((type) => type !== "spacer"));
  assert.deepEqual([...ADDABLE_PART_KINDS], PART_KINDS.filter((kind) => kind !== "spacer"));
  assert.ok(ADDABLE_PART_KINDS.includes("box") && ADDABLE_ELEMENT_TYPES.includes("text"));
});
