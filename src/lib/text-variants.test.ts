import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { ContactDetails } from "@/components/sections/contact-details";
import { EDITOR_TABS } from "@/app/admin/editor-context";
import { FIELD_SPECS } from "@/lib/field-specs";
import { createReaders } from "@/lib/readers";
import { NEWSLETTER_CARD_CLASS } from "@/lib/parts/recipes";
import { parseContent } from "@/lib/schema";
import {
  CONTACT_CARDS_GRID_CLASS,
  CONTACT_DETAILS_LAYOUTS,
  CONTACT_SPLIT_CARDS_CLASS,
  CONTACT_SPLIT_CLASS,
  CONTACT_SPLIT_MAP_CLASS,
  NEWSLETTER_STYLES,
  PROSE_WIDTHS,
  resolveContactDetailsLayout,
  resolveNewsletterStyle,
  resolveProseWidth,
} from "@/lib/text-variants";
import messages from "@/messages/el.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/*
 * The text group's variants (plan 34, DESIGN §5.2, package D4): prose `width` (narrow | wide), newsletter `style`
 * (plain | card), contact-details `layout` (cards | split-with-map). Each default renders the markup the section had
 * before (the goldens pin it byte for byte; here: unset ≡ default ≡ a stray value), each other option is drawn
 * from literal classes, and every layout holds at phone width (base grid columns, no 5xl heading from 0 px). Server-
 * rendered through the registry with the doctor example, like `mobile-overflow.test.ts`.
 */

// NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
const readers = createReaders(parseContent(doctorExample), { generatedMediaDimensions: {}, mediaIndex: {}, assertSample: false });
const section = (type: string, props: Record<string, unknown>, as: "h1" | "h2" = "h2") =>
  render(registry[type]({ props, locale: "el", as, readers }));

/** Every `class` attribute of the markup, as token lists. */
const classLists = (html: string) => [...html.matchAll(/\sclass="([^"]*)"/g)].map((match) => match[1].split(/\s+/));
/** Grids whose columns come only from a breakpoint have one implicit auto column below it: it widens the page. */
const gridsWithoutBaseColumns = (html: string) =>
  classLists(html).filter((classes) => classes.includes("grid") && !classes.some((name) => /^grid-cols-/.test(name)));
/** An h1/h2 that is text-5xl or larger from the first pixel overflows a 320 px phone with one long Greek word. */
const bigHeadings = (html: string) =>
  [...html.matchAll(/<h[12] class="([^"]*)"/g)].filter((match) => match[1].split(/\s+/).some((name) => /^text-(5xl|6xl|7xl|8xl|9xl)$/.test(name)));

const PROSE = { heading: "Τίτλος κειμένου", body: "Πρώτη παράγραφος.\n\nΔεύτερη παράγραφος." };
const NEWSLETTER = { title: "Ενημερωτικό δελτίο", consentText: "Συμφωνώ." };
const CONTACT = { kicker: "Επικοινωνία", title: "Πώς θα μας βρείτε", intro: "Είμαστε κοντά σας.", phoneTitle: "Τηλέφωνο" };

test("the resolvers: a stored option wins; unset, a typo or another type is the default (the first keyword)", () => {
  const cases = [
    [resolveProseWidth, PROSE_WIDTHS],
    [resolveNewsletterStyle, NEWSLETTER_STYLES],
    [resolveContactDetailsLayout, CONTACT_DETAILS_LAYOUTS],
  ] as const;
  for (const [resolve, list] of cases) {
    for (const value of list) assert.equal(resolve(value), value);
    for (const stray of [undefined, null, "", "WIDE", 1, { el: "card" }]) assert.equal(resolve(stray), list[0], String(stray));
  }
});

test("the specs offer exactly the renderer's keywords, in order, with the renderer's default", () => {
  const expected = { prose: ["width", PROSE_WIDTHS], newsletter: ["style", NEWSLETTER_STYLES], "contact-details": ["layout", CONTACT_DETAILS_LAYOUTS] } as const;
  for (const [type, [name, list]] of Object.entries(expected)) {
    const variant = FIELD_SPECS[type].variant;
    assert.ok(variant, `${type} has a variant`);
    assert.equal(variant.name, name);
    assert.deepEqual(variant.options.map((option) => option.value), [...list]);
    assert.equal(variant.default, list[0]);
    for (const option of variant.options) assert.ok(option.schematic.length > 0, `${type}.${option.value} has a schematic`);
  }
});

test("prose: unset ≡ narrow ≡ a stray value (today's max-w-3xl box); wide changes only the box's width", () => {
  const narrow = section("prose", PROSE);
  assert.equal(section("prose", { ...PROSE, width: "narrow" }), narrow);
  assert.equal(section("prose", { ...PROSE, width: "full" }), narrow);
  assert.ok(narrow.startsWith('<section class="mx-auto max-w-3xl px-4 section-y md:px-6">'), narrow);
  const wide = section("prose", { ...PROSE, width: "wide" });
  assert.equal(wide, narrow.replace("max-w-3xl", "max-w-5xl"));
});

test("newsletter: unset ≡ plain ≡ a stray value (no box); card puts the heading and the form in one bordered surface box", () => {
  const plain = section("newsletter", NEWSLETTER);
  assert.equal(section("newsletter", { ...NEWSLETTER, style: "plain" }), plain);
  assert.equal(section("newsletter", { ...NEWSLETTER, style: "boxed" }), plain);
  assert.ok(!plain.includes(NEWSLETTER_CARD_CLASS));
  const card = section("newsletter", { ...NEWSLETTER, style: "card" }, "h1");
  const boxAt = card.indexOf(`class="${NEWSLETTER_CARD_CLASS}"`);
  assert.ok(boxAt > 0, card);
  assert.ok(card.indexOf("<h1") > boxAt && card.indexOf("<form") > boxAt, "the heading and the form are inside the box");
  assert.equal(card.match(/<h1/g)?.length, 1);
});

test("contact-details: unset ≡ cards ≡ a stray value (today's centred card grid, no map)", () => {
  const cards = section("contact-details", CONTACT, "h1");
  assert.equal(section("contact-details", { ...CONTACT, layout: "cards" }, "h1"), cards);
  assert.equal(section("contact-details", { ...CONTACT, layout: "map" }, "h1"), cards);
  assert.ok(cards.includes(`class="${CONTACT_CARDS_GRID_CLASS}"`), cards);
  assert.ok(!cards.includes(messages.consent.mapButton) && !cards.includes("<iframe"));
});

test("contact-details split-with-map: the same header and cards, the cards left and the map behind the click-to-load card", () => {
  const cards = section("contact-details", CONTACT, "h1");
  const split = section("contact-details", { ...CONTACT, layout: "split-with-map" }, "h1");
  const header = cards.slice(0, cards.indexOf("</header>"));
  assert.ok(split.startsWith(header), "the header is the cards layout's");
  const splitAt = split.indexOf(`class="${CONTACT_SPLIT_CLASS}"`);
  const cardsAt = split.indexOf(`class="${CONTACT_SPLIT_CARDS_CLASS}"`);
  const mapAt = split.indexOf(`class="${CONTACT_SPLIT_MAP_CLASS}"`);
  assert.ok(splitAt > 0 && splitAt < cardsAt && cardsAt < mapAt, "the cards come first, the map second");
  assert.ok(split.indexOf("Τηλέφωνο</h2>") > cardsAt && split.indexOf("Τηλέφωνο</h2>") < mapAt, "card headings stay one level under the h1");
  assert.ok(split.includes('href="tel:'), "the phone card is drawn");
  assert.ok(split.slice(mapAt).includes(messages.consent.mapButton), "the map waits for the visitor's click");
  assert.ok(!split.includes("<iframe"), "no request to Google before consent: the static HTML holds no iframe");
  assert.ok(!split.includes(CONTACT_CARDS_GRID_CLASS));
});

test("contact-details split-with-map without anything to build a map from keeps the cards layout", () => {
  const contact = readers.getContactFacts();
  const props = { ...CONTACT, contact, as: "h1" as const };
  const cards = render(createElement(ContactDetails, props));
  assert.equal(render(createElement(ContactDetails, { ...props, layout: "split-with-map" })), cards, "no map facts at all");
  const noMap = { googleMapsUrl: null, coords: null, addressQuery: "" };
  assert.equal(render(createElement(ContactDetails, { ...props, layout: "split-with-map", map: noMap })), cards, "empty map facts");
});

test("every text layout holds at phone width: grids name a base column, no h1/h2 is 5xl from the first pixel", () => {
  const markups = [
    ...PROSE_WIDTHS.map((width) => section("prose", { ...PROSE, width }, "h1")),
    ...NEWSLETTER_STYLES.map((style) => section("newsletter", { ...NEWSLETTER, style }, "h1")),
    ...CONTACT_DETAILS_LAYOUTS.map((layout) => section("contact-details", { ...CONTACT, layout }, "h1")),
  ];
  for (const html of markups) {
    assert.deepEqual(bigHeadings(html), [], html);
    // The cards layout's grid is today's (`gap-8 sm:grid-cols-2`, pinned by the goldens): its cards are short label/value
    // pairs. Only the new split layout is held to the base-column rule.
    const grids = gridsWithoutBaseColumns(html).filter((classes) => classes.join(" ") !== CONTACT_CARDS_GRID_CLASS);
    assert.deepEqual(grids, [], html);
  }
  for (const name of [CONTACT_SPLIT_CARDS_CLASS, CONTACT_SPLIT_MAP_CLASS]) assert.ok(name.split(" ").includes("min-w-0"), `${name}: a grid item that can shrink`);
});

test("contact-details reuses the shared kicker/title rule (KickerTitle) instead of its own copy", () => {
  const source = readFileSync("src/components/sections/contact-details.tsx", "utf8");
  assert.ok(source.includes("<KickerTitle"), "contact-details draws its header with KickerTitle");
  assert.ok(!source.includes('<p className="kicker">'), "no second copy of the kicker label");
  assert.ok(readFileSync("src/components/shared/section-heading.tsx", "utf8").includes("<KickerTitle"), "SectionHeading uses it too");
});

test("no section's variant is named after an editor tab (the newsletter's was «Στυλ»)", () => {
  const tabNames = new Set<string>(EDITOR_TABS.map((tab) => tab.label));
  for (const [type, spec] of Object.entries(FIELD_SPECS)) {
    if (spec.variant) assert.ok(!tabNames.has(spec.variant.label), `${type}: «${spec.variant.label}» is a tab's name`);
  }
  assert.equal(FIELD_SPECS.newsletter.variant?.label, "Εμφάνιση φόρμας");
});
