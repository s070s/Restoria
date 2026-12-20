import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { ServiceCard } from "@/lib/parts/presets/services";
import { alternatingRow } from "@/lib/parts/presets/services-looks";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import {
  SERVICE_ALTERNATING_ALONE_CLASS,
  SERVICE_ALTERNATING_CLASS,
  SERVICE_ALTERNATING_PICTURE_CLASS,
  SERVICE_ALTERNATING_PICTURE_LATER_CLASS,
  SERVICE_ALTERNATING_WORDS_CLASS,
} from "@/lib/parts/recipes";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml, type MarkupNode } from "@/lib/test-fixtures/spec-harness";

/*
 * «Εναλλάξ με φωτογραφία» (RS-UI-V11), a look of the services: one row per service with a large rounded picture beside its
 * words, the sides alternating from md.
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

/** One row at `index`, drawn alone. */
function drawRow(service: ServiceCard, index: number, rowClass = SERVICE_ALTERNATING_CLASS) {
  const recipes: RecipeMap = {};
  const card = alternatingRow({ id: "row", service, index, level: "h3", learnMore: "Περισσότερα", learnMoreName: `Περισσότερα: ${service.name}`, recipes });
  const tree = { id: "root", kind: "box" as const, children: [card] };
  const html = siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el");
  const markup = parseMarkup(html);
  const row = markup.querySelectorAll("div").find((node) => node.attrs.class === rowClass) as MarkupNode;
  assert.ok(row, html);
  return { html, markup, row };
}

/** A services section as the editor stores it. */
const STORED = { kicker: { el: "Υπηρεσίες", en: "Services" }, title: { el: "Τι προσφέρουμε", en: "What we offer" } };
const CONTENT = loadContent(DOCTOR_EXAMPLE);
const SERVICE_COUNT = CONTENT.practice.services.length;
/** The example's services have no photo of their own, so each is given one of its pictures. */
const PICTURED = {
  ...CONTENT,
  practice: { ...CONTENT.practice, services: CONTENT.practice.services.map((service) => ({ ...service, image: "content/media/portrait.svg" })) },
};

/** The rows of a drawn section that have `rowClass`. */
const rowsOf = (html: string, rowClass: string) =>
  parseMarkup(html)
    .querySelectorAll("div")
    .filter((node) => node.attrs.class === rowClass);

const isMoved = (box: MarkupNode) => box.attrs.class.split(" ").includes(SERVICE_ALTERNATING_PICTURE_LATER_CLASS);

test("«Εναλλάξ με φωτογραφία»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const readers = fixedReaders(PICTURED);
  const { chosen } = assertLookSwitch({ type: "services", look: "alternating", variant: "layout", bag: STORED, readers });
  const rows = rowsOf(chosen, SERVICE_ALTERNATING_CLASS);
  assert.ok(SERVICE_COUNT > 1);
  assert.equal(rows.length, SERVICE_COUNT, "one row per service");
  for (const row of rows) {
    const [picture, words] = row.children;
    assert.ok(picture.querySelector("img"), "the picture comes before its words");
    assert.ok(words.querySelector("h3"));
  }
  assert.deepEqual(
    rows.map((row) => isMoved(row.children[0])),
    rows.map((_, index) => index % 2 === 1),
    "every second picture, and only it, changes side",
  );
});

test("«Εναλλάξ με φωτογραφία»: with no service photo to show, every row is its words alone", () => {
  const readers = { ...fixedReaders(CONTENT), mediaUrl: () => null };
  const { chosen } = assertLookSwitch({ type: "services", look: "alternating", bag: STORED, readers });
  assert.equal(rowsOf(chosen, SERVICE_ALTERNATING_ALONE_CLASS).length, SERVICE_COUNT);
  assert.equal(rowsOf(chosen, SERVICE_ALTERNATING_CLASS).length, 0);
  assert.ok(!chosen.includes("<img"), chosen);
});

test("alternating: the first row holds the picture and then the words, in their own order", () => {
  const { row, html } = drawRow(SERVICE, 0);
  assert.deepEqual(
    row.children.map((child) => child.attrs.class),
    [SERVICE_ALTERNATING_PICTURE_CLASS, SERVICE_ALTERNATING_WORDS_CLASS],
  );
  assert.equal(row.querySelector("img")?.attrs.alt, "Το ιατρείο");
  assert.ok(!html.includes("md:order"), html);
});

test("alternating: the second row's picture moves to the right from md and stays first in the markup", () => {
  const [picture, words] = drawRow(SERVICE, 1).row.children;
  assert.equal(picture.attrs.class, `${SERVICE_ALTERNATING_PICTURE_CLASS} ${SERVICE_ALTERNATING_PICTURE_LATER_CLASS}`);
  assert.equal(words.attrs.class, SERVICE_ALTERNATING_WORDS_CLASS);
});

test("alternating: without a photo the words stand alone, with no empty picture box", () => {
  const { row, markup } = drawRow({ ...SERVICE, photo: null }, 1, SERVICE_ALTERNATING_ALONE_CLASS);
  assert.deepEqual(
    row.children.map((child) => child.attrs.class),
    [SERVICE_ALTERNATING_WORDS_CLASS],
  );
  assert.equal(markup.querySelectorAll("img").length, 0);
});

test("alternating: the name is a heading, over the text and a named page link", () => {
  const words = drawRow(SERVICE, 0).row.children[1];
  const [title, text] = words.children;
  assert.equal(title.tag, "h3");
  assert.equal(title.text, SERVICE.name);
  assert.equal(text.text, SERVICE.description);
  const link = words.querySelector("a");
  assert.equal(link?.text, "Περισσότερα");
  assert.equal(link?.attrs["aria-label"], "Περισσότερα: Εξέταση");
  assert.equal(drawRow({ ...SERVICE, href: null }, 0).markup.querySelectorAll("a").length, 0);
});
