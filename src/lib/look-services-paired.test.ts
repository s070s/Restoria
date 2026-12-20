import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { ServiceCard } from "@/lib/parts/presets/services";
import { pairedCard } from "@/lib/parts/presets/services-looks";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import { SERVICE_PAIR_CLASS, SERVICE_PAIR_PHOTO_CLASS, SERVICE_PAIR_PHOTO_LATER_CLASS, SERVICE_PAIR_TINT_CLASS } from "@/lib/parts/recipes";
import { softTintClass } from "@/lib/soft-tints";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml, type MarkupNode } from "@/lib/test-fixtures/spec-harness";

/*
 * «Φωτογραφία και χρώμα» (RS-UI-V09), a look of the services: each service as two equal cards, its photo and a soft tint card,
 * the sides alternating from md.
 */

const SERVICE: ServiceCard = {
  slug: "exam",
  name: "Εξέταση",
  description: "Πρώτη γραμμή\nδεύτερη",
  duration: 30,
  iconSrc: null,
  href: "/services/exam",
  photo: { src: "content/media/portrait.svg", url: "/media/portrait.svg", width: 800, height: 1000, alt: "Το ιατρείο" },
};

/** One pair at `index`, drawn alone, as its box and two cards. */
function drawPair(service: ServiceCard, index: number) {
  const recipes: RecipeMap = {};
  const card = pairedCard({ id: "pair", service, index, level: "h3", learnMore: "Περισσότερα", learnMoreName: `Περισσότερα: ${service.name}`, recipes });
  const tree = { id: "root", kind: "box" as const, children: [card] };
  const html = siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el");
  const markup = parseMarkup(html);
  const box = markup.querySelectorAll("div").find((node) => node.attrs.class === SERVICE_PAIR_CLASS) as MarkupNode;
  assert.ok(box, html);
  const [picture, tint] = box.children;
  return { html, markup, box, picture, tint };
}

/** A services section as the editor stores it. */
const STORED = { kicker: { el: "Υπηρεσίες", en: "Services" }, title: { el: "Τι προσφέρουμε", en: "What we offer" } };
const CONTENT = loadContent(DOCTOR_EXAMPLE);
const SERVICE_COUNT = CONTENT.practice.services.length;

const pairsOf = (html: string) =>
  parseMarkup(html)
    .querySelectorAll("div")
    .filter((node) => node.attrs.class === SERVICE_PAIR_CLASS);

const isMoved = (card: MarkupNode) => card.attrs.class.split(" ").includes(SERVICE_PAIR_PHOTO_LATER_CLASS);

test("«Φωτογραφία και χρώμα»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "services", look: "paired", variant: "layout", bag: STORED });
  const pairs = pairsOf(chosen);
  assert.ok(SERVICE_COUNT > 1);
  assert.equal(pairs.length, SERVICE_COUNT, "one pair per service");
  assert.deepEqual(
    pairs.map((pair) => isMoved(pair.children[0])),
    pairs.map((_, index) => index % 2 === 1),
    "every second photo, and only it, changes side",
  );
});

test("«Φωτογραφία και χρώμα»: with no service photo to show, each pair is two tint blocks and no picture", () => {
  const readers = { ...fixedReaders(CONTENT), mediaUrl: () => null };
  const { chosen } = assertLookSwitch({ type: "services", look: "paired", bag: STORED, readers });
  assert.equal(pairsOf(chosen).length, SERVICE_COUNT);
  assert.ok(!chosen.includes("<img"), chosen);
  for (const pair of pairsOf(chosen)) {
    for (const card of pair.children) assert.ok(card.attrs.class.startsWith(SERVICE_PAIR_TINT_CLASS), card.attrs.class);
  }
});

test("paired: the first pair holds the photo card and then the tint card, in their own order", () => {
  const { box, picture, tint, html } = drawPair(SERVICE, 0);
  assert.equal(box.children.length, 2);
  assert.equal(picture.attrs.class, SERVICE_PAIR_PHOTO_CLASS);
  assert.equal(picture.querySelector("img")?.attrs.alt, "Το ιατρείο");
  assert.equal(tint.attrs.class, `${SERVICE_PAIR_TINT_CLASS} ${softTintClass(0)}`);
  assert.ok(!html.includes("md:order"), html);
});

test("paired: the second pair's photo moves to the right from md and stays first in the markup", () => {
  const { picture, tint } = drawPair(SERVICE, 1);
  assert.equal(picture.attrs.class, `${SERVICE_PAIR_PHOTO_CLASS} ${SERVICE_PAIR_PHOTO_LATER_CLASS}`);
  assert.ok(picture.querySelector("img"));
  assert.equal(tint.attrs.class, `${SERVICE_PAIR_TINT_CLASS} ${softTintClass(1)}`);
});

test("paired: the tint card has the name at the top and the text and a named page link at the bottom", () => {
  const { tint } = drawPair(SERVICE, 0);
  const [title, words] = tint.children;
  assert.equal(title.tag, "h3");
  assert.equal(title.text, SERVICE.name);
  assert.equal(words.querySelector("p")?.text, SERVICE.description);
  const link = words.querySelector("a");
  assert.equal(link?.text, "Περισσότερα");
  assert.equal(link?.attrs["aria-label"], "Περισσότερα: Εξέταση");
  assert.ok(link?.attrs.href.endsWith("/services/exam"));
  assert.equal(drawPair({ ...SERVICE, href: null }, 0).markup.querySelectorAll("a").length, 0);
});

test("paired: without a photo the photo's place is a second tint block with no picture", () => {
  const { picture, markup } = drawPair({ ...SERVICE, photo: null }, 1);
  assert.equal(picture.attrs.class, `${SERVICE_PAIR_TINT_CLASS} ${softTintClass(2)} ${SERVICE_PAIR_PHOTO_LATER_CLASS}`);
  assert.equal(picture.children.length, 0);
  assert.equal(markup.querySelectorAll("img").length, 0);
});
