import assert from "node:assert/strict";
import { test } from "node:test";
import { fitKey, nameHiddenAfterOpen, nextFitStep, NOTHING_NEEDED, OVERFLOW_TOLERANCE_PX, rowOverflowPx, shouldReopen, type FitState } from "@/lib/header-fit";

const fits: FitState = { overflow: 0, rowWidth: 1222, collapsed: false, nameHidden: false, nameDrawn: true, hasLogo: true, needed: NOTHING_NEEDED };
const tooFull = { ...fits, overflow: 105 };

test("rowOverflowPx: the most of the last item past the edge, the brand's own slack and the widest overlap", () => {
  assert.equal(rowOverflowPx({ lastRight: 900, contentRight: 1000, brandSlack: 0, overlap: 0 }), 0, "everything fits");
  assert.equal(rowOverflowPx({ lastRight: 1105, contentRight: 1000, brandSlack: 0, overlap: 0 }), 105, "the last item runs out of the row");
  assert.equal(rowOverflowPx({ lastRight: 900, contentRight: 1000, brandSlack: 40, overlap: 0 }), 40, "the name runs out of the brand link");
  assert.equal(rowOverflowPx({ lastRight: 900, contentRight: 1000, brandSlack: 0, overlap: 12 }), 12, "two items drawn over each other");
  assert.equal(rowOverflowPx({ lastRight: 1010, contentRight: 1000, brandSlack: 40, overlap: 12 }), 40, "the most of the three");
});

test("nextFitStep: a row that fits is left alone", () => {
  assert.equal(nextFitStep(fits), "keep");
  assert.equal(nextFitStep({ ...fits, overflow: OVERFLOW_TOLERANCE_PX }), "keep", "sub-pixel rounding is not overflow");
});

test("nextFitStep: stepping down A to B to C to D, the name goes before the menu and the name is tried beside the hamburger", () => {
  assert.equal(nextFitStep(tooFull), "hide-name", "A: the name is left out first");
  assert.equal(nextFitStep({ ...tooFull, nameHidden: true }), "collapse", "B: the logo alone is still too full: the menu collapses");
  assert.equal(nextFitStep({ ...tooFull, collapsed: true }), "hide-name", "C: the name beside the hamburger is too full: the name goes again");
  assert.equal(nextFitStep({ ...tooFull, collapsed: true, nameHidden: true }), "keep", "D: nothing is left to give up");
});

test("nextFitStep: no name to leave out (not drawn at this width, or no logo) collapses the menu at once", () => {
  assert.equal(nextFitStep({ ...tooFull, nameDrawn: false }), "collapse", "the centred header below xl draws no name");
  assert.equal(nextFitStep({ ...tooFull, hasLogo: false }), "collapse", "a wordmark-only header has nothing to stand in for the name");
  assert.equal(nextFitStep({ ...tooFull, hasLogo: false, collapsed: true }), "keep");
});

test("nextFitStep: stepping up D to C to B to A as the row grows, each as wide as the shape it opens needed", () => {
  const needed = { A: 1300, B: 1100, C: 900 };
  const collapsedNoName = { ...fits, collapsed: true, nameHidden: true, needed };
  assert.equal(nextFitStep({ ...collapsedNoName, rowWidth: 850 }), "keep");
  assert.equal(nextFitStep({ ...collapsedNoName, rowWidth: 900 }), "show-name", "D to C: the name beside the hamburger");
  const collapsedName = { ...fits, collapsed: true, nameHidden: false, needed };
  assert.equal(nextFitStep({ ...collapsedName, rowWidth: 1050 }), "keep");
  assert.equal(nextFitStep({ ...collapsedName, rowWidth: 1100 }), "open-menu", "C to B: the menu opens, the name still left out");
  const openNoName = { ...fits, nameHidden: true, needed };
  assert.equal(nextFitStep({ ...openNoName, rowWidth: 1250 }), "keep");
  assert.equal(nextFitStep({ ...openNoName, rowWidth: 1300 }), "show-name", "B to A: the name returns");
});

test("nextFitStep: with nothing recorded (a menu or name that changed, a breakpoint crossed) every part opens again", () => {
  assert.equal(nextFitStep({ ...fits, collapsed: true, nameHidden: true }), "show-name");
  assert.equal(nextFitStep({ ...fits, collapsed: true }), "open-menu");
  assert.equal(nextFitStep({ ...fits, nameHidden: true }), "show-name");
});

test("nextFitStep: a header with no name to hide opens its menu into the shape it had", () => {
  const needed = { A: 1300, B: 1100, C: 900 };
  assert.equal(nextFitStep({ ...fits, collapsed: true, hasLogo: false, needed, rowWidth: 1250 }), "keep", "no logo: the menu needs the name too (A)");
  assert.equal(nextFitStep({ ...fits, collapsed: true, hasLogo: false, needed, rowWidth: 1300 }), "open-menu");
  assert.equal(nextFitStep({ ...fits, collapsed: true, nameDrawn: false, needed, rowWidth: 1100 }), "open-menu", "no name drawn: the shape without it (B)");
});

test("fitKey and nameHiddenAfterOpen name the shape the row is in and what the menu opens into", () => {
  assert.equal(fitKey({ collapsed: false, nameHidden: false, nameDrawn: true }), "A");
  assert.equal(fitKey({ collapsed: false, nameHidden: true, nameDrawn: true }), "B");
  assert.equal(fitKey({ collapsed: false, nameHidden: false, nameDrawn: false }), "B", "a name that is not drawn is left out already");
  assert.equal(fitKey({ collapsed: true, nameHidden: false, nameDrawn: true }), "C");
  assert.equal(nameHiddenAfterOpen({ nameDrawn: true, hasLogo: true }), true);
  assert.equal(nameHiddenAfterOpen({ nameDrawn: true, hasLogo: false }), false);
});

test("shouldReopen: once the row is as wide as it needed, and not before", () => {
  assert.equal(shouldReopen(1222, 1327), false);
  assert.equal(shouldReopen(1327, 1327), true);
  assert.equal(shouldReopen(1400, 0), true, "a changed menu or name resets what was needed to nothing");
});
