import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PartsSection } from "@/components/parts/parts-section";
import { LIST_DISPLAY_CHOICES } from "@/lib/field-specs/parts-lists";
import { partsPropsIssues } from "@/lib/parts/checks";
import { listClassName } from "@/lib/parts/part-classes";
import type { PartsData } from "@/lib/parts/parts-data";
import { resolvePartTree, type PartsSources } from "@/lib/parts/resolve";
import { Part, type ListPart } from "@/lib/parts/schema";
import { LIST_DISPLAYS } from "@/lib/parts/tokens";
import { tabForKey } from "@/lib/tabs";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import en from "@/messages/en.json";

await loadLazyComponents();

/*
 * The four list displays of D4 b (plan 42 phase 2): «Καρουζέλ», «Ακορντεόν», «Συλλογή», «Καρτέλες» — their schema
 * values, the template rules the checks enforce, the tabs' keys and the drawn markup. The coverage page
 * `parts-lists` pins the whole markup in its goldens.
 */

const DATA: PartsData = {
  locale: "en",
  mediaUrl: (path) => (typeof path === "string" && path ? `/media/${path.replace("content/media/", "")}` : null),
  mediaDimensions: () => ({ width: 800, height: 600 }),
  actions: { book: null, call: null },
  formDefinition: () => null,
  turnstileSiteKey: null,
  deliveryEnabled: false,
  siteMapUrl: null,
  calcom: { username: null, eventType: null },
};

const NO_SOURCES: PartsSources = { component: () => null, listItems: () => [], siteValue: () => undefined };

function draw(root: unknown): string {
  const tree = resolvePartTree(Part.parse(root), NO_SOURCES);
  const intl = { locale: "en", messages: en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(PartsSection, { tree, as: "h2", data: DATA })));
}

const ITEMS = [
  { title: "First question", text: "The first answer." },
  { title: "Second question", text: "The second answer." },
  { title: "", text: "An item with no title." },
];

/** A box whose first part is the item's title and whose second is its text: the titled displays' template. */
const titledTemplate = { id: "item", kind: "box", children: [
  { id: "q", kind: "text", props: { text: { bind: "title" } } },
  { id: "a", kind: "text", props: { text: { bind: "text" } } },
] };

function listTree(display: string, template: unknown, extra: Record<string, unknown> = {}) {
  return { id: "root", kind: "box", children: [{ id: "list", kind: "list", props: { source: "own", display, items: ITEMS, ...extra }, children: [template] }] };
}

function issuesOf(root: unknown): string[] {
  return partsPropsIssues({ partsVersion: 1, root }).map((issue) => issue.message);
}

test("schema: a list has six displays, and the editor offers each with a short label", () => {
  assert.deepEqual([...LIST_DISPLAYS], ["grid", "stack", "carousel", "accordion", "gallery", "tabs"]);
  for (const display of LIST_DISPLAYS) assert.deepEqual(issuesOf(listTree(display, titledTemplate)).filter((message) => !message.includes("gallery")), [], display);
  assert.ok(issuesOf(listTree("slider", titledTemplate)).length > 0, "an unknown display is refused");
  assert.deepEqual(LIST_DISPLAY_CHOICES.map((choice) => choice.value), [...LIST_DISPLAYS]);
  for (const choice of LIST_DISPLAY_CHOICES) assert.ok(choice.label.split(" ").length <= 2, choice.label);
});

test("checks: accordion and tabs need a box whose first part is a text bound to the item; a gallery a bound image", () => {
  const literalTitle = { ...titledTemplate, children: [{ id: "q", kind: "text", props: { text: "Same for all" } }] };
  assert.match(issuesOf(listTree("tabs", literalTitle)).join(), /tabs list's template is a box whose first part is a text bound to the item: the tab's name/);
  assert.match(issuesOf(listTree("accordion", { id: "q", kind: "text", props: { text: { bind: "title" } } })).join(), /accordion list's template/);
  assert.deepEqual(issuesOf(listTree("accordion", titledTemplate)), []);
  assert.match(issuesOf(listTree("gallery", titledTemplate)).join(), /gallery list draws one picture per item/);
  const picture = { id: "pic", kind: "image", props: { src: { bind: "image" } } };
  assert.deepEqual(issuesOf(listTree("gallery", picture)), []);
  assert.deepEqual(issuesOf(listTree("carousel", { id: "card", kind: "text", props: { text: { bind: "text" } } })), [], "a carousel takes any template");
});

test("tabs keys: the arrows move and wrap, Home and End jump, a modifier or another key does nothing", () => {
  assert.equal(tabForKey("ArrowRight", 0, 3), 1);
  assert.equal(tabForKey("ArrowRight", 2, 3), 0);
  assert.equal(tabForKey("ArrowLeft", 0, 3), 2);
  assert.equal(tabForKey("Home", 2, 3), 0);
  assert.equal(tabForKey("End", 0, 3), 2);
  assert.equal(tabForKey("ArrowLeft", 1, 3, { altKey: true }), null);
  assert.equal(tabForKey("Enter", 1, 3), null);
  assert.equal(tabForKey("ArrowRight", 0, 0), null);
});

test("accordion: one native <details> per titled item, the title in its <summary>, the rest under it", () => {
  const html = draw(listTree("accordion", titledTemplate));
  assert.equal(html.match(/<details /g)?.length, 2, "the item with no title is left out");
  assert.match(html, /<summary class="[^"]*min-h-11[^"]*">First question<svg[^>]*aria-hidden="true"/);
  assert.match(html, /<div class="mt-3 space-y-3 text-muted-foreground"><div class="flex flex-col"><p class="leading-relaxed">The first answer\.<\/p><\/div><\/div><\/details>/);
  assert.doesNotMatch(html, /<ul/, "an accordion is no list of bullets");
});

test("tabs: a tablist of buttons, the first chosen, one panel each named by its tab, the others hidden", () => {
  const html = draw(listTree("tabs", titledTemplate, { label: "Questions" }));
  assert.match(html, /<div role="tablist" aria-label="Questions"/);
  const tabs = [...html.matchAll(/<button id="([^"]+)" type="button" role="tab" aria-selected="(true|false)" aria-controls="([^"]+)" tabindex="(0|-1)"/g)];
  assert.equal(tabs.length, 2);
  assert.deepEqual(tabs.map((tab) => [tab[2], tab[4]]), [["true", "0"], ["false", "-1"]], "one tab stop: the chosen tab");
  for (const tab of tabs) {
    assert.ok(tab[1].endsWith("-tab") && tab[3] === tab[1].replace(/-tab$/, "-panel"));
    assert.match(html, new RegExp(`id="${tab[3]}" role="tabpanel" aria-labelledby="${tab[1]}" tabindex="0"`));
  }
  assert.equal(html.match(/role="tabpanel"[^>]*hidden=""/g)?.length, 1, "the second panel waits hidden");
  assert.ok(html.includes("The second answer."), "every panel is in the HTML");
});

test("carousel: the shared carousel, its region named by the list's label (else the default), one slide per item", () => {
  const card = { id: "card", kind: "text", props: { text: { bind: "text" } } };
  const named = draw(listTree("carousel", card, { label: "Our answers" }));
  assert.match(named, /role="region" aria-roledescription="carousel" aria-label="Our answers" tabindex="0"/);
  assert.equal(named.match(/aria-roledescription="slide"/g)?.length, 3);
  assert.match(draw(listTree("carousel", card)), /aria-label="Carousel"/);
});

test("gallery: a grid of picture buttons the lightbox opens, each named by its description or its place", () => {
  const items = [
    { image: "content/media/gallery/placeholder-1.svg", alt: "The waiting room" },
    { image: "content/media/gallery/placeholder-2.svg" },
  ];
  const picture = { id: "pic", kind: "image", props: { src: { bind: "image" } } };
  const root = { id: "root", kind: "box", children: [{ id: "list", kind: "list", props: { source: "own", display: "gallery", columns: 2, items }, children: [picture] }] };
  const html = draw(root);
  assert.match(html, /<ul class="list-none grid grid-cols-2 gap-6">/);
  assert.match(html, /data-gallery-index="0" aria-label="Enlarge: The waiting room, photo 1 of 2"/);
  assert.match(html, /data-gallery-index="1" aria-label="Enlarge: photo 2 of 2"/);
  assert.match(html, /<span class="block"><picture>|<span class="block"><img/);
});

test("list classes: a gallery is laid out as a grid of its columns", () => {
  const gallery = Part.parse({ id: "l", kind: "list", props: { source: "gallery", display: "gallery", columns: 3 }, phone: { columns: 2 } }) as ListPart;
  assert.equal(listClassName(gallery), "grid grid-cols-2 sm:grid-cols-3 gap-6");
});
