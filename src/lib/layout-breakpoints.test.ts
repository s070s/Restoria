import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampLayoutValue,
  freeformElementCss,
  GRID_COLUMNS,
  GRID_ROWS,
  layoutOverrideDeclarations,
  MOBILE_MAX_WIDTH,
  safeLayoutOverride,
  TABLET_MAX_WIDTH,
} from "./layout-breakpoints";

const NULL_OVERRIDE = { x: null, y: null, w: null, h: null, order: null, hidden: false };

test("layoutOverrideDeclarations returns nothing for a null override", () => {
  assert.deepEqual(layoutOverrideDeclarations(null), {});
});

test("layoutOverrideDeclarations combines x/w into one grid-column shorthand", () => {
  const decl = layoutOverrideDeclarations({ ...NULL_OVERRIDE, x: 2, w: 4 });
  assert.equal(decl["grid-column"], "3 / span 4");
});

test("layoutOverrideDeclarations sets order and hidden independently of position", () => {
  const decl = layoutOverrideDeclarations({ ...NULL_OVERRIDE, order: -1, hidden: true });
  assert.equal(decl.order, "-1");
  assert.equal(decl.display, "none");
  assert.ok(!("grid-column" in decl));
});

test("freeformElementCss emits only the base rule when no breakpoint has an override", () => {
  const css = freeformElementCss("el-1", { desktop: null, tablet: null, mobile: null });
  assert.match(css, /\[data-el="el-1"\] \{ grid-column: 1 \/ -1; \}/);
  assert.ok(!css.includes("@media"));
});

test("freeformElementCss scopes a mobile-only hidden flag inside the mobile media query only", () => {
  const css = freeformElementCss("el-2", {
    desktop: null,
    tablet: null,
    mobile: { ...NULL_OVERRIDE, hidden: true },
  });
  const mediaBlocks = css.split("\n").filter((line) => line.startsWith("@media"));
  assert.equal(mediaBlocks.length, 1);
  assert.match(mediaBlocks[0], new RegExp(`max-width: ${MOBILE_MAX_WIDTH}px`));
  assert.match(mediaBlocks[0], /display: none/);
});

test("freeformElementCss's desktop rule is scoped strictly above the tablet max width", () => {
  const css = freeformElementCss("el-3", {
    desktop: { ...NULL_OVERRIDE, order: 2 },
    tablet: null,
    mobile: null,
  });
  assert.match(css, new RegExp(`min-width: ${TABLET_MAX_WIDTH + 1}px`));
});

test("clampLayoutValue: a whole number inside the field's limits; null and non-numbers stay unset (audit 38 FREE-5)", () => {
  assert.equal(clampLayoutValue("x", 50), 11);
  assert.equal(clampLayoutValue("x", -3), 0);
  assert.equal(clampLayoutValue("w", 0), 1);
  assert.equal(clampLayoutValue("w", -3), 1);
  assert.equal(clampLayoutValue("w", 13), 12);
  assert.equal(clampLayoutValue("h", 999), 24);
  assert.equal(clampLayoutValue("y", 999), 23);
  assert.equal(clampLayoutValue("order", 2.5), 3);
  assert.equal(clampLayoutValue("order", -0.4), 0);
  assert.ok(Object.is(clampLayoutValue("order", -0.4), 0), "never -0");
  assert.equal(clampLayoutValue("x", null), null);
  assert.equal(clampLayoutValue("x", Number.NaN), null);
});

test("safeLayoutOverride: a span never runs past the grid's last column or row", () => {
  assert.deepEqual(safeLayoutOverride({ ...NULL_OVERRIDE, x: 10, w: 6, y: 20, h: 10 }), { ...NULL_OVERRIDE, x: 10, w: 2, y: 20, h: 4 });
  // A value inside the limits is kept exactly: an existing layout draws as before.
  const fine = { x: 2, y: 1, w: 4, h: 3, order: -1, hidden: true };
  assert.deepEqual(safeLayoutOverride(fine), fine);
  assert.equal(GRID_COLUMNS, 12);
  assert.equal(GRID_ROWS, 24);
});

test("layoutOverrideDeclarations draws an out-of-range layout inside the grid instead of past it", () => {
  assert.equal(layoutOverrideDeclarations({ ...NULL_OVERRIDE, x: 50 })["grid-column-start"], "12");
  assert.equal(layoutOverrideDeclarations({ ...NULL_OVERRIDE, x: 50, w: 4 })["grid-column"], "12 / span 1");
  assert.equal(layoutOverrideDeclarations({ ...NULL_OVERRIDE, h: 999 })["grid-row"], "span 24");
  assert.equal(layoutOverrideDeclarations({ ...NULL_OVERRIDE, w: 0 })["grid-column"], "span 1");
  assert.equal(layoutOverrideDeclarations({ ...NULL_OVERRIDE, order: 2.5 }).order, "3");
});
