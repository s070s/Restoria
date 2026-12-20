import assert from "node:assert/strict";
import { test } from "node:test";
import { menuShift } from "./menu-placement";

const PHONE_WIDTH = 390;
const MARGIN = 8;

test("a 280 px menu hanging from a button at x=160 in a 390 px viewport stays within 8..382", () => {
  // «Περισσότερα» hangs from its button's right edge (right: 0): its natural box starts left of the window.
  const natural = { left: -120, right: 160 };
  const shift = menuShift(natural, PHONE_WIDTH);
  assert.ok(natural.left + shift >= MARGIN, "left edge inside the margin");
  assert.ok(natural.right + shift <= PHONE_WIDTH - MARGIN, "right edge inside the margin");
  assert.equal(shift, 128);
});

test("a menu that starts at x=10 and fits is left alone", () => {
  assert.equal(menuShift({ left: 10, right: 290 }, PHONE_WIDTH), 0);
});

test("a menu past the right edge moves left, never past the left margin", () => {
  assert.equal(menuShift({ left: 200, right: 450 }, PHONE_WIDTH), -68);
  assert.equal(menuShift({ left: 40, right: 500 }, PHONE_WIDTH), -32);
});

test("a menu too wide for the box keeps its left edge where it is", () => {
  assert.equal(menuShift({ left: 4, right: 500 }, PHONE_WIDTH), 0);
});

test("a menu past the left edge of a clipping box moves right to its margin", () => {
  assert.equal(menuShift({ left: -20, right: 120 }, { left: 0, right: 200 }), 28);
});
