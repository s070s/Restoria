import assert from "node:assert/strict";
import { test } from "node:test";
import { blockOpacity, focusOpacity } from "@/lib/section-focus";
import { FOCUS_BLOCK_SELECTOR, FOCUS_JUMP_TARGET_SELECTOR, sectionLookStyleSheet } from "@/lib/section-look";
import * as sectionLook from "@/lib/section-look";

const STRONG_25 = { sections: { focus: "fade", focusStrength: "strong", focusFloor: 25 } } as const;
const EDGE = { distance: 1000, areaHeight: 1000, strong: true, numbers: { floor: 25 }, isJumpTarget: false, focused: false };

test("one floor for every kind of block (Owner 2026-11-22)", () => {
  assert.ok(!("FOCUS_TEXT_FLOOR_PERCENT" in sectionLook) && !("FOCUS_TEXT_BAND_SELECTOR" in sectionLook), "no separate text floor is left");
});

test("blockOpacity (the script's per-block decision): the stored floor at the edge for every block, target and focus 1", () => {
  assert.equal(blockOpacity(EDGE), 0.25, "the stored floor, whatever the block holds");
  assert.equal(blockOpacity({ ...EDGE, isJumpTarget: true }), 1);
  assert.equal(blockOpacity({ ...EDGE, focused: true }), 1);
  assert.equal(blockOpacity({ ...EDGE, distance: 0 }), 1, "the middle is sharp");
  assert.equal(blockOpacity({ ...EDGE, strong: false, numbers: {} }), 0.4, "the soft preset (40)");
  assert.ok(Math.abs(blockOpacity({ ...EDGE, distance: 100 }) - 0.775) < 1e-9, "inside the reach the curve (strong, 25 %: 1 - 0.75 * 100 / 333.3)");
  assert.equal(blockOpacity({ ...EDGE, distance: 300 }) < 0.35, true, "below 35 % where the curve goes there: no clamp");
  assert.equal(blockOpacity(EDGE), focusOpacity(1000, 1000, "strong", { floor: 25 }));
});

test("the stylesheet: one floor for every kind of block, no text clamp; the first band's guard lifts only its upper fade", () => {
  const css = sectionLookStyleSheet(STRONG_25);
  assert.ok(css.includes("@keyframes focus-in{from{--focus-in:0.25}"), "every block fades to the stored floor");
  assert.ok(!css.includes("))!important"), "no stricter rule lifts any kind of block above the floor");
  assert.ok(!css.includes(":has(p,li,"), "no band is treated as a band with text");
  assert.ok(css.includes("filter:opacity(min(var(--focus-in),max(var(--focus-out),var(--focus-guard))))"), "the first band's lower fade runs from the first paint");
  for (const floor of [20, 34, 35, 54, 55, 70]) {
    assert.ok(!sectionLookStyleSheet({ sections: { focus: "fade", focusFloor: floor } }).includes("))!important"), `floor ${floor}: no text clamp`);
  }
});

test("the jump target is limited to a target in or on a band: the skip link's #main-content does not switch the effect off", () => {
  const css = sectionLookStyleSheet(STRONG_25);
  assert.equal(FOCUS_JUMP_TARGET_SELECTOR, ":is(:target,[data-focus-section]:target *,[data-focus-section] :target *,:has(:target))");
  assert.ok(css.includes(`${FOCUS_JUMP_TARGET_SELECTOR}{filter:none!important}`), "the sharp-target rule");
  assert.ok(!/[(,]:target \*/.test(css), "no bare `:target *` anywhere in the sheet");
});

test("high contrast and forced colours switch the effect off", () => {
  const css = sectionLookStyleSheet(STRONG_25);
  assert.ok(css.includes(`@media (prefers-contrast:more),(forced-colors:active){:root:root ${FOCUS_BLOCK_SELECTOR}{filter:none!important}}`));
});
