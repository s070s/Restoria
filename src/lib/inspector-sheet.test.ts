import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_SHEET_DVH,
  EXPANDED_SHEET_DVH,
  openingSheetHeight,
  SHEET_HEIGHTS_DVH,
  snapSheetHeight,
  stepSheetHeight,
  toggleExpandedSheet,
} from "./inspector-sheet";

test("V3-10 (B3-12): a sheet opened by a tap in the preview opens at 30 dvh, one opened from the panel at 62", () => {
  assert.equal(openingSheetHeight("preview"), 30);
  assert.equal(openingSheetHeight("panel"), 62);
  assert.equal(openingSheetHeight("panel"), DEFAULT_SHEET_DVH);
});

test("the phone sheet has three heights: 30, 62 and 90 dvh, opening at 62 (UXF-15)", () => {
  assert.deepEqual([...SHEET_HEIGHTS_DVH], [30, 62, 90]);
  assert.equal(DEFAULT_SHEET_DVH, 62);
  assert.equal(EXPANDED_SHEET_DVH, 90);
});

test("a dragged height snaps to the nearest of the three", () => {
  assert.equal(snapSheetHeight(10), 30);
  assert.equal(snapSheetHeight(45), 30);
  assert.equal(snapSheetHeight(47), 62);
  assert.equal(snapSheetHeight(80), 90);
  assert.equal(snapSheetHeight(100), 90);
  assert.equal(snapSheetHeight(Number.NaN), 62);
});

test("the handle's keys step one height up or down and stop at the ends", () => {
  assert.equal(stepSheetHeight(62, "up"), 90);
  assert.equal(stepSheetHeight(62, "down"), 30);
  assert.equal(stepSheetHeight(90, "up"), 90);
  assert.equal(stepSheetHeight(30, "down"), 30);
});

test("«Μεγέθυνση» takes the sheet to 90 dvh and back to 62", () => {
  assert.equal(toggleExpandedSheet(62), 90);
  assert.equal(toggleExpandedSheet(30), 90);
  assert.equal(toggleExpandedSheet(90), 62);
});
