import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import type { NumberEntry } from "@/lib/numbers";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { numbersFlipCards } from "@/lib/parts/presets/numbers";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import {
  NUMBERS_CARD_VALUE_CLASS,
  NUMBERS_FLIP_BACK_CLASS,
  NUMBERS_FLIP_CARD_CLASS,
  NUMBERS_FLIP_INNER_CLASS,
  NUMBERS_FLIP_SUMMARY_CLASS,
  NUMBERS_STILL_CARD_CLASS,
} from "@/lib/parts/recipes";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

/*
 * «Κάρτες με πηγή» (RS-UI-V01), the second look of the numbers band: a figure with a source is a card that turns over to
 * show it, with no script, and a figure without one is a still card.
 */

const HINT = "Δείτε την πηγή";
const SOURCED: NumberEntry = { value: "2.500", caption: "επεμβάσεις", source: "Αρχείο ιατρείου, 2025" };
const UNSOURCED: NumberEntry = { value: "20", caption: "χρόνια" };

/** The cards alone, drawn inside a plain box. */
function drawCards(entries: NumberEntry[]): string {
  const recipes: RecipeMap = {};
  const children = numbersFlipCards("t", entries, HINT, recipes);
  const node = drawPreset({ tree: { id: "t", kind: "box", children }, recipes }, "h2", NO_SITE_DATA);
  return siteHtml(node as ReactNode, "el");
}

/** The element carrying exactly the classes of `className`. */
const byClass = (html: string, className: string) =>
  parseMarkup(html)
    .querySelectorAll("div, details, summary, span")
    .filter((node) => node.attrs.class === className);

test("flip cards: a sourced figure is one details whose summary holds the figure, its caption and the hint, with the source on the back", () => {
  const html = drawCards([SOURCED]);
  const cards = parseMarkup(html).querySelectorAll("details");
  assert.equal(cards.length, 1);
  assert.equal(cards[0].attrs.class, NUMBERS_FLIP_CARD_CLASS);
  const summary = cards[0].querySelector("summary");
  assert.equal(summary?.attrs.class, NUMBERS_FLIP_SUMMARY_CLASS);
  for (const words of [SOURCED.value, SOURCED.caption, HINT]) assert.ok(summary?.text.includes(words), words);
  const [back] = byClass(html, NUMBERS_FLIP_BACK_CLASS);
  assert.equal(back.attrs["aria-hidden"], "true");
  assert.equal(back.text, SOURCED.source);
});

test("flip cards: the source is also a screen-reader paragraph after the summary, so it is read only while the card is open", () => {
  const [card] = parseMarkup(drawCards([SOURCED])).querySelectorAll("details");
  assert.deepEqual(
    card.children.map((child) => [child.tag, child.attrs.class]),
    [
      ["summary", NUMBERS_FLIP_SUMMARY_CLASS],
      ["p", "sr-only"],
    ],
  );
  assert.equal(card.children[1].text, SOURCED.source);
});

test("flip cards: a figure without a source is a still card with its figure and caption", () => {
  const html = drawCards([UNSOURCED]);
  assert.ok(!html.includes("<details"), html);
  const [card] = byClass(html, NUMBERS_STILL_CARD_CLASS);
  assert.equal(card.tag, "div");
  assert.deepEqual(
    card.children.map((child) => child.text),
    [UNSOURCED.value, UNSOURCED.caption],
  );
});

/** Two figures as the editor stores them: one with a source, one without. */
const STORED = {
  items: [
    { value: { el: "2.500", en: "2,500" }, caption: { el: "επεμβάσεις", en: "operations" }, source: { el: "Αρχείο ιατρείου, 2025", en: "Office records, 2025" } },
    { value: { el: "20", en: "20" }, caption: { el: "χρόνια", en: "years" } },
  ],
};

test("«Κάρτες με πηγή»: the editor offers it after the present look, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "numbers", look: "flip", variant: "layout", bag: STORED });
  const markup = parseMarkup(chosen);
  assert.equal(markup.querySelectorAll("details").length, 1, "only the sourced figure turns");
  assert.ok(markup.querySelector("details")?.text.includes("Αρχείο ιατρείου, 2025"));
  assert.equal(byClass(chosen, NUMBERS_STILL_CARD_CLASS).length, 1);
  assert.equal(markup.querySelectorAll("ul, li").length, 0);
});

test("«Κάρτες με πηγή»: with no figure sourced, no card turns", () => {
  const bag = { items: STORED.items.map((item) => ({ value: item.value, caption: item.caption })) };
  const { chosen } = assertLookSwitch({ type: "numbers", look: "flip", bag });
  assert.ok(!chosen.includes("<details"), chosen);
  assert.equal(byClass(chosen, NUMBERS_STILL_CARD_CLASS).length, 2);
});

test("«Κάρτες με πηγή»: in English the hint and the source are the English ones", () => {
  const { chosen } = assertLookSwitch({ type: "numbers", look: "flip", bag: STORED, locale: "en" });
  const summary = parseMarkup(chosen).querySelector("summary");
  assert.ok(summary?.text.includes("See the source"), chosen);
  assert.ok(chosen.includes("Office records, 2025"));
});

test("flip cards: a figure is never broken in the middle, and is smaller on a narrow phone", () => {
  const classes = NUMBERS_CARD_VALUE_CLASS.split(" ");
  for (const name of ["break-words", "break-all", "wrap-anywhere"]) assert.ok(!classes.includes(name), name);
  assert.ok(classes.includes("text-3xl") && classes.includes("sm:text-4xl"), NUMBERS_CARD_VALUE_CLASS);
});

test("flip cards: with reduced motion the faces swap at once, and no card ships a script", () => {
  const html = drawCards([SOURCED, UNSOURCED]);
  assert.ok(NUMBERS_FLIP_INNER_CLASS.split(" ").includes("motion-reduce:transition-none"));
  assert.equal(byClass(html, NUMBERS_FLIP_INNER_CLASS).length, 1);
  assert.ok(!html.includes("<script"), html);
});
