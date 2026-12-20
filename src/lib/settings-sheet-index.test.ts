import assert from "node:assert/strict";
import { test } from "node:test";
import { SETTINGS_PANEL_QUERY, SETTINGS_PANEL_WIDTH } from "./admin-layout";
import { activeCardAtTop } from "./settings-sheet-index";

/** UXF-14: the index marks the card at the top of the sheet's visible area (the off-by-one marked the card above). */

test("the card jumped to wins over the card above it, whose tail still shows", () => {
  const cards = [
    { id: "contact", top: -380 },
    { id: "identity", top: 72 },
    { id: "presence", top: 640 },
  ];
  assert.equal(activeCardAtTop(cards, 72), "identity");
});

test("a card a pixel or two off the line (a rounded scroll) still counts as on it", () => {
  assert.equal(activeCardAtTop([{ id: "practice", top: -300 }, { id: "contact", top: 73.6 }], 72), "contact");
  assert.equal(activeCardAtTop([{ id: "practice", top: -300 }, { id: "contact", top: 70.2 }], 72), "contact");
});

test("a long open card stays marked while its body fills the view, though the next card is near the bottom", () => {
  const cards = [
    { id: "style", top: -1500 },
    { id: "media", top: 1200 },
  ];
  assert.equal(activeCardAtTop(cards, 72), "style");
});

test("before any card has reached the line the first one below it is marked; no cards, none", () => {
  assert.equal(activeCardAtTop([{ id: "b", top: 400 }, { id: "a", top: 150 }], 72), "a");
  assert.equal(activeCardAtTop([], 72), null);
});

test("the settings sheet is a 480 px panel from 1280 px wide (400 px from 1100 px, V3-10), so the preview stays visible beside it", () => {
  assert.equal(SETTINGS_PANEL_WIDTH, 480);
  // UXF-14 review: and 561 px high, so a short screen (bars scrolled away) gets the full modal sheet, not a panel over the bars.
  assert.equal(SETTINGS_PANEL_QUERY, "(min-width: 1100px) and (min-height: 561px)");
});
