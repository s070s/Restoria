import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CTA_BAND_ACTIONS_CLASS,
  HERO_CENTERED_BUTTONS_EVERY_WIDTH_CLASS,
  HERO_CENTERED_BUTTONS_PHONE_ONLY_CLASS,
  HERO_FULL_BLEED_BUTTONS_CLASS,
  HERO_SPLIT_BUTTONS_CLASS,
  HERO_TEXT_ONLY_BUTTONS_CLASS,
} from "./parts/recipes";

/** RS-COMPACT-WIDTHS: a stacked phone row is as wide as its longest label (`w-fit`, buttons stretched to it), not as wide as the screen. */
const tokensOf = (className: string) => className.split(" ");

test("hero button rows: shrink to the longest label, stretch the buttons to it, centred (full-bleed: left with its text)", () => {
  const centredRows = [
    HERO_SPLIT_BUTTONS_CLASS,
    HERO_CENTERED_BUTTONS_EVERY_WIDTH_CLASS,
    HERO_CENTERED_BUTTONS_PHONE_ONLY_CLASS,
    HERO_TEXT_ONLY_BUTTONS_CLASS,
  ];
  for (const row of centredRows) {
    const tokens = tokensOf(row);
    for (const token of ["mx-auto", "w-fit", "max-w-full", "flex", "flex-col", "items-stretch"]) assert.ok(tokens.includes(token), `${token} in ${row}`);
    assert.ok(!tokens.includes("items-center") && !tokens.includes("w-full"), row);
  }
  const fullBleed = tokensOf(HERO_FULL_BLEED_BUTTONS_CLASS);
  for (const token of ["w-fit", "max-w-full", "flex-col", "items-stretch"]) assert.ok(fullBleed.includes(token), token);
  assert.ok(!fullBleed.includes("mx-auto") && !fullBleed.includes("items-start") && !fullBleed.includes("w-full"));
});

test("hero button rows: from sm the buttons size to their own text again; the split row goes left from md", () => {
  for (const row of [HERO_SPLIT_BUTTONS_CLASS, HERO_CENTERED_BUTTONS_EVERY_WIDTH_CLASS, HERO_FULL_BLEED_BUTTONS_CLASS, HERO_TEXT_ONLY_BUTTONS_CLASS]) {
    const tokens = tokensOf(row);
    assert.ok(tokens.includes("sm:flex-row") && tokens.includes("sm:items-center"), row);
  }
  const split = tokensOf(HERO_SPLIT_BUTTONS_CLASS);
  assert.ok(split.includes("sm:justify-center") && split.includes("md:justify-start") && split.includes("md:mx-0"));
});

test("CTA band actions: stacked equal-width and centred on a phone, one wrapping centred row from sm", () => {
  const tokens = tokensOf(CTA_BAND_ACTIONS_CLASS);
  for (const token of ["mt-8", "mx-auto", "flex", "w-fit", "max-w-full", "flex-col", "items-stretch", "gap-3", "sm:w-auto", "sm:flex-row", "sm:flex-wrap", "sm:justify-center"]) {
    assert.ok(tokens.includes(token), token);
  }
});
