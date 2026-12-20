import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import type { HeadingTag } from "@/lib/heading-level";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import { stepPhotoCard } from "@/lib/parts/presets/steps";
import {
  PHOTO_FADE_CLASS,
  PHOTO_FADE_TITLE_CLASS,
  STEPS_PHOTO_BADGE_CLASS,
  STEPS_PHOTO_CAPTION_CLASS,
  STEPS_PHOTO_ITEM_CLASS,
  STEPS_PHOTO_ITEM_TINTED_CLASS,
  STEPS_PHOTO_LIST_CLASS,
  STEPS_PHOTO_TINTED_TITLE_CLASS,
  STEPS_TEXT_CLASS,
} from "@/lib/parts/recipes";
import type { RowPhotoReaders } from "@/lib/row-photo";
import { stepEntries, type StepEntry } from "@/lib/steps";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

/*
 * «Κάρτες με φωτογραφία» (RS-UI-V02), a look of the steps section: one photo card per step, with its number and its caption
 * on the photo, and a tinted card for a step without one.
 */

const READERS: RowPhotoReaders = {
  mediaUrl: (value) => (value === "content/media/a.jpg" ? "/media/a.jpg" : null),
  mediaDimensions: () => ({ width: 1200, height: 900 }),
};

const ROWS = [
  { title: "Ραντεβού", text: "Καλείτε το ιατρείο.", image: "content/media/a.jpg" },
  { title: "Εξέταση", text: "", image: "content/media/missing.jpg" },
  { title: "", text: "Οδηγίες." },
];

test("stepEntries: without the readers a step is its title and text, whatever else its row stores", () => {
  const expected = [
    { title: "Ραντεβού", text: "Καλείτε το ιατρείο." },
    { title: "Εξέταση", text: "" },
    { title: "", text: "Οδηγίες." },
  ];
  assert.deepStrictEqual(stepEntries(ROWS), expected);
  assert.deepStrictEqual(stepEntries(ROWS.map(({ title, text }) => ({ title, text }))), expected);
});

test("stepEntries: with the readers a row's image the site has comes along, and no other row gets a photo key", () => {
  const entries = stepEntries(ROWS, READERS);
  assert.deepStrictEqual(entries[0], {
    title: "Ραντεβού",
    text: "Καλείτε το ιατρείο.",
    photo: { src: "content/media/a.jpg", url: "/media/a.jpg", width: 1200, height: 900 },
  });
  assert.deepStrictEqual(entries.slice(1), [
    { title: "Εξέταση", text: "" },
    { title: "", text: "Οδηγίες." },
  ]);
});

test("stepEntries: a row with an image but neither title nor text is still left out", () => {
  assert.deepStrictEqual(stepEntries([{ title: " ", text: "", image: "content/media/a.jpg" }], READERS), []);
});

// --- the look in the editor -------------------------------------------------------------------------------------------

const pair = (el: string, en: string) => ({ el, en });
/** Three steps as the editor stores them; only the second has a photo, one of the doctor example's own. */
const STORED = {
  items: [
    { title: pair("Ραντεβού", "Booking"), text: pair("Καλείτε το ιατρείο.", "Call the office.") },
    { title: pair("Εξέταση", "Examination"), text: pair("Λίγα λεπτά.", "A few minutes."), image: "content/media/portrait.svg" },
    { title: pair("Οδηγίες", "Advice"), text: pair("Γραπτό πλάνο.", "A written plan.") },
  ],
};

test("«Κάρτες με φωτογραφία»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "steps", look: "photo-cards", variant: "layout", bag: STORED });
  const list = parseMarkup(chosen).querySelector("ol");
  assert.equal(list?.attrs.class, STEPS_PHOTO_LIST_CLASS);
  const cards = list?.querySelectorAll("li") ?? [];
  assert.deepEqual(
    cards.map((card) => card.attrs.class),
    [STEPS_PHOTO_ITEM_TINTED_CLASS, STEPS_PHOTO_ITEM_CLASS, STEPS_PHOTO_ITEM_TINTED_CLASS],
  );
  const pictures = list?.querySelectorAll("img") ?? [];
  assert.deepEqual(
    pictures.map((picture) => picture.attrs.alt),
    [""],
  );
  const numbers = cards.map((card) => card.children.find((child) => child.attrs.class === STEPS_PHOTO_BADGE_CLASS)?.text);
  assert.deepEqual(numbers, ["1", "2", "3"]);
  const badges = cards.map((card) => card.children.find((child) => child.attrs.class === STEPS_PHOTO_BADGE_CLASS)?.attrs["aria-hidden"]);
  assert.deepEqual(badges, ["true", "true", "true"], "the ordered list already says each step's place");
});

test("«Κάρτες με φωτογραφία»: until it is chosen, a stored photo changes nothing in the present look", () => {
  const withoutPhoto = { items: STORED.items.map(({ title, text }) => ({ title, text })) };
  const stored = assertLookSwitch({ type: "steps", look: "photo-cards", bag: STORED });
  // Without any photo the look still differs from the present one: every card is then tinted.
  const plain = assertLookSwitch({ type: "steps", look: "photo-cards", bag: withoutPhoto });
  assert.equal(stored.present, plain.present);
});

// --- the card ---------------------------------------------------------------------------------------------------------

/** One card in the photo cards' list, under a section heading of the level above `level`. */
function drawCard(step: StepEntry, level: HeadingTag = "h3") {
  const recipes: RecipeMap = { "steps-list": { className: STEPS_PHOTO_LIST_CLASS, tag: "ol", role: "list" } };
  const tree = { id: "steps-list", kind: "box" as const, children: [stepPhotoCard(step, 0, level, recipes)] };
  const html = siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el");
  const [card] = parseMarkup(html).querySelectorAll("li");
  return { html, card };
}

const PHOTO_STEP = stepEntries(ROWS, READERS)[0];
const PLAIN_STEP: StepEntry = { title: "Εξέταση", text: "Λίγα λεπτά." };

test("photo card: a decorative picture under the shared fade, the number badge and the caption in white", () => {
  const { html, card } = drawCard(PHOTO_STEP);
  assert.equal(card.attrs.class, STEPS_PHOTO_ITEM_CLASS);
  const [image] = card.querySelectorAll("img");
  assert.equal(image.attrs.alt, "");
  assert.ok(image.attrs.src.includes("a.jpg"), html);
  const [picture, fade, badge, caption] = card.children;
  assert.ok(picture.tag === "img" || picture.contains(image), html);
  assert.equal(fade.attrs.class, PHOTO_FADE_CLASS);
  assert.deepEqual([badge.tag, badge.attrs.class, badge.text], ["span", STEPS_PHOTO_BADGE_CLASS, "1"]);
  assert.equal(caption.attrs.class, STEPS_PHOTO_CAPTION_CLASS);
  assert.ok(caption.querySelector("h3")?.attrs.class.startsWith(PHOTO_FADE_TITLE_CLASS), html);
});

test("photo card: a step without a photo is a tinted card in the site's own colors, with no picture and no fade", () => {
  const { html, card } = drawCard(PLAIN_STEP);
  assert.equal(card.attrs.class, STEPS_PHOTO_ITEM_TINTED_CLASS);
  assert.equal(card.querySelectorAll("img").length, 0);
  assert.ok(!html.includes(PHOTO_FADE_CLASS), html);
  assert.equal(card.querySelector("h3")?.attrs.class, STEPS_PHOTO_TINTED_TITLE_CLASS);
  assert.equal(card.querySelector("p")?.attrs.class, STEPS_TEXT_CLASS);
});

test("photo card: the title is a heading of the level it is given, one under the section's", () => {
  for (const level of ["h2", "h3"] as const) {
    assert.equal(drawCard(PLAIN_STEP, level).card.querySelector(level)?.text, PLAIN_STEP.title, level);
  }
});
