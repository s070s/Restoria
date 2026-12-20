import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { ServiceCard, ServicePhoto } from "@/lib/parts/presets/services";
import { tickedRow, tickedSplit } from "@/lib/parts/presets/services-looks";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import {
  SERVICE_TICK_SUMMARY_CLASS,
  SERVICE_TICK_TEXT_CLASS,
  SERVICES_TICKED_ALONE_CLASS,
  SERVICES_TICKED_PICTURE_CLASS,
  SERVICES_TICKED_SPLIT_CLASS,
} from "@/lib/parts/recipes";
import type { Part } from "@/lib/parts/schema";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, loadContent, parseMarkup, siteHtml, type MarkupNode } from "@/lib/test-fixtures/spec-harness";

/*
 * «Λίστα με σημάδια» (RS-UI-V05), a look of the services: one ticked row per service that opens with no script, beside one
 * picture from md.
 */

const SERVICE: ServiceCard = { slug: "exam", name: "Εξέταση", description: "Πρώτη γραμμή\nδεύτερη", duration: 30, iconSrc: null, href: "/services/exam" };
const PHOTO: ServicePhoto = { src: "content/media/portrait.svg", url: "/media/portrait.svg", width: 800, height: 1000, alt: "Το ιατρείο" };

/** `build`'s parts inside a plain box, as the site's HTML. */
function draw(build: (recipes: RecipeMap) => Part[]) {
  const recipes: RecipeMap = {};
  const tree = { id: "root", kind: "box" as const, children: build(recipes) };
  const html = siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el");
  return { html, markup: parseMarkup(html) };
}

const drawRow = (service: ServiceCard) =>
  draw((recipes) => [
    tickedRow({ id: "row", service, index: 0, level: "h3", learnMore: "Περισσότερα", learnMoreName: `Περισσότερα: ${service.name}`, recipes }),
  ]);

const withClass = (markup: MarkupNode, className: string) => markup.querySelectorAll("div, p, summary").find((node) => node.attrs.class === className);

/** A services section as the editor stores it, with one of the doctor example's own pictures. */
const STORED = {
  kicker: { el: "Υπηρεσίες", en: "Services" },
  title: { el: "Τι προσφέρουμε", en: "What we offer" },
  photo: "content/media/portrait.svg",
  photoAlt: { el: "Το ιατρείο", en: "The office" },
};
const SERVICE_COUNT = loadContent(DOCTOR_EXAMPLE).practice.services.length;

test("«Λίστα με σημάδια»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "services", look: "ticked", variant: "layout", bag: STORED });
  const markup = parseMarkup(chosen);
  const rows = markup.querySelectorAll("details");
  assert.ok(SERVICE_COUNT > 1);
  assert.equal(rows.length, SERVICE_COUNT, "one row per service");
  for (const row of rows) {
    const [summary] = row.children;
    assert.equal(summary.tag, "summary");
    assert.deepEqual(
      summary.children.map((child) => child.tag),
      ["svg", "h3", "svg"],
      "the tick, the name and the chevron are all in the tap target",
    );
  }
  assert.equal(markup.querySelector("img")?.attrs.alt, "Το ιατρείο");
  assert.ok(!chosen.includes("<script"), chosen);
});

test("«Λίστα με σημάδια»: without a photo the list is centred alone, and a stored photo changes nothing in another layout", () => {
  const bag = { kicker: STORED.kicker, title: STORED.title };
  const plain = assertLookSwitch({ type: "services", look: "ticked", bag });
  assert.ok(withClass(parseMarkup(plain.chosen), SERVICES_TICKED_ALONE_CLASS), plain.chosen);
  assert.equal(parseMarkup(plain.chosen).querySelectorAll("img").length, 0);
  const stored = assertLookSwitch({ type: "services", look: "ticked", bag: STORED });
  assert.equal(stored.present, plain.present);
});

test("«Λίστα με σημάδια»: each row's page link is named with its service, in both languages", () => {
  const services = loadContent(DOCTOR_EXAMPLE).practice.services;
  for (const [locale, words] of [["el", "Μάθετε περισσότερα"], ["en", "Learn more"]] as const) {
    const { chosen } = assertLookSwitch({ type: "services", look: "ticked", bag: STORED, locale });
    const links = parseMarkup(chosen)
      .querySelectorAll("details")
      .flatMap((row) => row.querySelectorAll("a"));
    assert.ok(links.length > 1, chosen);
    const names = links.map((link) => link.attrs["aria-label"]);
    assert.equal(new Set(names).size, links.length, "no two links read alike");
    for (const link of links) {
      assert.equal(link.text, words, "the visible words stay the same");
      assert.ok(services.some((service) => link.attrs["aria-label"] === `${words}: ${service.name[locale]}`), link.attrs["aria-label"]);
    }
  }
});

test("ticked row: a details with a tick, the name as a heading and the chevron, opening to the description and a page button", () => {
  const { markup } = drawRow(SERVICE);
  const summary = markup.querySelector("details")?.querySelector("summary");
  assert.equal(summary?.attrs.class, SERVICE_TICK_SUMMARY_CLASS);
  assert.deepEqual(
    summary?.children.map((child) => child.tag),
    ["svg", "h3", "svg"],
  );
  assert.equal(summary?.querySelector("h3")?.text, SERVICE.name);
  assert.equal(withClass(markup, SERVICE_TICK_TEXT_CLASS)?.text, SERVICE.description);
  const links = markup.querySelectorAll("a");
  assert.deepEqual(
    links.map((link) => [link.text, link.attrs.href.endsWith("/services/exam")]),
    [["Περισσότερα", true]],
  );
  assert.equal(markup.querySelector("details")?.attrs.name, undefined, "the rows open independently");
});

test("ticked row: a service without a page has no button", () => {
  assert.equal(drawRow({ ...SERVICE, href: null }).markup.querySelectorAll("a").length, 0);
});

const LIST: Part = { id: "list", kind: "box", children: [] };

test("ticked split: the list beside a picture hidden on a phone, or centred alone without one", () => {
  const split = draw((recipes) => tickedSplit([LIST], PHOTO, recipes));
  const grid = withClass(split.markup, SERVICES_TICKED_SPLIT_CLASS);
  assert.deepEqual(
    grid?.children.map((child) => child.attrs.class),
    ["min-w-0", SERVICES_TICKED_PICTURE_CLASS],
  );
  assert.ok(SERVICES_TICKED_PICTURE_CLASS.split(" ").includes("hidden"));
  assert.ok(SERVICES_TICKED_PICTURE_CLASS.split(" ").includes("mt-10"), "the picture keeps the rows' space under the heading");
  const alone = draw((recipes) => tickedSplit([LIST], null, recipes));
  assert.ok(withClass(alone.markup, SERVICES_TICKED_ALONE_CLASS), alone.html);
  assert.equal(alone.markup.querySelectorAll("img").length, 0);
});

test("ticked split: the picture has the photo's alt text, and is decorative without one", () => {
  for (const alt of [PHOTO.alt, ""]) {
    const { markup } = draw((recipes) => tickedSplit([LIST], { ...PHOTO, alt }, recipes));
    assert.equal(markup.querySelector("img")?.attrs.alt, alt);
  }
});
