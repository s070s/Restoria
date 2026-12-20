import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { aboutStoryTree, type AboutDoctorInput } from "@/lib/parts/presets/about-doctor";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import { ABOUT_STORY_CAPTION_CLASS, ABOUT_STORY_FIGURE_CLASS, ABOUT_STORY_SUBHEADING_CLASS, ABOUT_TEXT_ONLY_CLASS } from "@/lib/parts/recipes";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { parseMarkup, siteHtml, type MarkupNode } from "@/lib/test-fixtures/spec-harness";

/*
 * «Προσωπική ιστορία» (RS-UI-V03), a look of the about section: the photo in a frame, tilted from md, with a caption,
 * beside the text whose «### » lines are its small headings.
 */

const INPUT: AboutDoctorInput = {
  layout: "photo-left",
  tone: "surface",
  kicker: "Ο ιατρός",
  title: "Η πορεία μου",
  body: "### Η αρχή\n\nΚείμενο.\n\n### Σήμερα\n\nΚείμενο.",
  portraitSrc: "content/media/portrait.svg",
  portraitUrl: "/media/portrait.svg",
  portraitWidth: 800,
  portraitHeight: 1000,
  portraitAlt: "Ο ιατρός",
  portraitCaption: "Στο ιατρείο",
  opensPage: false,
};

/** The story tree alone, drawn inside the section's own box. */
function drawStory(over: Partial<AboutDoctorInput> = {}) {
  const recipes: RecipeMap = {};
  const tree = { id: "about", kind: "box" as const, children: [aboutStoryTree({ ...INPUT, ...over }, recipes)] };
  const html = siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el");
  return { html, markup: parseMarkup(html) };
}

/** The first element with exactly these classes. */
const withClass = (markup: MarkupNode, className: string) => markup.querySelectorAll("div, figure, figcaption, h3").find((node) => node.attrs.class === className);

const pair = (el: string, en: string) => ({ el, en });
/** An About section as the editor stores it, with the doctor example's own portrait. */
const STORED = {
  kicker: pair("Ο ιατρός", "The doctor"),
  title: pair("Η πορεία μου", "My story"),
  body: pair("### Η αρχή\n\nΚείμενο.\n\n### Σήμερα\n\nΚείμενο.", "### The start\n\nText.\n\n### Today\n\nText."),
  portrait: "content/media/portrait.svg",
  portraitCaption: pair("Στο ιατρείο", "At the office"),
};

test("«Προσωπική ιστορία»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const { chosen, present } = assertLookSwitch({ type: "about-doctor", look: "story", variant: "layout", bag: STORED });
  const markup = parseMarkup(chosen);
  assert.equal(markup.querySelectorAll("figure").length, 1);
  assert.equal(markup.querySelector("figcaption")?.text, "Στο ιατρείο");
  assert.ok(chosen.indexOf("<figure") < chosen.indexOf("<h2"), "the photo comes before the words");
  assert.deepEqual(
    markup.querySelectorAll("h3").map((heading) => heading.text),
    ["Η αρχή", "Σήμερα"],
  );
  assert.ok(!present.includes("<figure") && !present.includes("Στο ιατρείο"), "the present look draws no caption");
});

test("«Προσωπική ιστορία»: a stored caption changes nothing in another layout", () => {
  const withoutCaption = { kicker: STORED.kicker, title: STORED.title, body: STORED.body, portrait: STORED.portrait };
  const stored = assertLookSwitch({ type: "about-doctor", look: "story", bag: STORED });
  const plain = assertLookSwitch({ type: "about-doctor", look: "story", bag: withoutCaption });
  assert.equal(stored.present, plain.present);
});

test("about story: a figure holds the photo and its caption, tilted only from md", () => {
  const { markup } = drawStory();
  const figure = markup.querySelector("figure");
  assert.equal(figure?.attrs.class, ABOUT_STORY_FIGURE_CLASS);
  assert.equal(figure?.querySelectorAll("img").length, 1);
  const caption = figure?.querySelector("figcaption");
  assert.deepEqual([caption?.attrs.class, caption?.text], [ABOUT_STORY_CAPTION_CLASS, "Στο ιατρείο"]);
  const classes = ABOUT_STORY_FIGURE_CLASS.split(" ");
  assert.ok(classes.includes("md:-rotate-2"));
  assert.ok(!classes.some((name) => /^-?rotate-/.test(name)), "no tilt on a phone");
});

test("about story: the photo comes first, and the bio's sub-headings are the look's small headings", () => {
  const { html, markup } = drawStory();
  assert.ok(html.indexOf("<figure") < html.indexOf(INPUT.title ?? ""), html);
  const headings = markup.querySelectorAll("h3");
  assert.deepEqual(
    headings.map((heading) => heading.text),
    ["Η αρχή", "Σήμερα"],
  );
  // The rich text's own heading classes come first, the look's are added after them.
  for (const heading of headings) assert.ok(heading.attrs.class.endsWith(` ${ABOUT_STORY_SUBHEADING_CLASS}`), heading.attrs.class);
});

test("about story: without a photo it is the text alone, and without a caption no figcaption", () => {
  const alone = drawStory({ portraitSrc: null, portraitUrl: null });
  assert.ok(withClass(alone.markup, ABOUT_TEXT_ONLY_CLASS), alone.html);
  assert.equal(alone.markup.querySelectorAll("figure, figcaption, img").length, 0);
  for (const portraitCaption of [undefined, ""]) {
    assert.equal(drawStory({ portraitCaption }).markup.querySelectorAll("figcaption").length, 0, String(portraitCaption));
  }
});
