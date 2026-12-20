import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { sizeProp } from "@/components/sections/registry/props";
import { Services, type ServiceCard } from "@/components/sections/services";
import { SizeScope } from "@/lib/test-fixtures/size-scope";
import { FIELD_SPECS } from "@/lib/field-specs";
import { galleryGridClass } from "@/lib/parts/recipes";
import { parseContent } from "@/lib/schema";
import { resolveSectionSizing, sizeAttributes, sizePropProblem, type SectionSizing } from "@/lib/section-size";
import { servicesGridClass } from "@/lib/services-layout";
import messages from "../messages/el.json";

/*
 * «Μέγεθος» (plan 42): the size → attribute and class mapping, the schema check, the editor fields, and that an
 * unsized section renders exactly what it rendered before.
 */

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const html = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
const SMALL: SectionSizing = { size: "small", phone: "small" };

test("resolveSectionSizing: normal on both (or nothing stored, or junk) is null; the phone follows «Ίδιο»", () => {
  assert.equal(resolveSectionSizing(undefined, undefined), null);
  assert.equal(resolveSectionSizing("normal", "same"), null);
  assert.equal(resolveSectionSizing("normal", "normal"), null);
  assert.equal(resolveSectionSizing("huge", 3), null, "unknown values count as unset");
  assert.deepEqual(resolveSectionSizing("small", undefined), { size: "small", phone: "small" });
  assert.deepEqual(resolveSectionSizing("large", "same"), { size: "large", phone: "large" });
  assert.deepEqual(resolveSectionSizing(undefined, "small"), { size: "normal", phone: "small" });
  assert.deepEqual(resolveSectionSizing("small", "normal"), { size: "small", phone: "normal" });
});

test("sizeAttributes: none unsized; the size always, the phone size only when it differs", () => {
  assert.deepEqual(sizeAttributes(null), {});
  assert.deepEqual(sizeAttributes(SMALL), { "data-section-size": "small" });
  assert.deepEqual(sizeAttributes({ size: "normal", phone: "small" }), { "data-section-size": "normal", "data-section-size-phone": "small" });
  assert.deepEqual(sizeAttributes({ size: "large", phone: "normal" }), { "data-section-size": "large", "data-section-size-phone": "normal" });
});

test("sizeProp: the registry reads the two props by name", () => {
  assert.equal(sizeProp({}), null);
  assert.deepEqual(sizeProp({ size: "large", sizePhone: "small" }), { size: "large", phone: "small" });
});

test("SizeScope: unsized it adds nothing; sized one div carries the attributes", () => {
  const child = createElement("p", null, "x");
  // children goes in as createElement's third argument (react/no-children-prop), so the props are cast.
  const scope = (size: SectionSizing | null) => createElement(SizeScope, { size } as ComponentProps<typeof SizeScope>, child);
  assert.equal(html(scope(null)), "<p>x</p>");
  assert.equal(html(scope({ size: "normal", phone: "small" })), '<div data-section-size="normal" data-section-size-phone="small"><p>x</p></div>');
});

test("servicesGridClass: unchanged without a small phone size; small phone cards go two to a row from 360 px", () => {
  const twoColumns = "min-[360px]:max-sm:grid-cols-2";
  for (const layout of ["icon-cards", "photo-cards", "compact-list", "accordion"] as const) {
    assert.equal(servicesGridClass(layout, 6, false), servicesGridClass(layout, 6), layout);
    assert.ok(!servicesGridClass(layout, 6).includes(twoColumns), layout);
  }
  assert.equal(servicesGridClass("icon-cards", 6, true), `grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${twoColumns}`);
  assert.ok(servicesGridClass("photo-cards", 2, true).endsWith(twoColumns), "two cards: the centred grid, two on a phone too");
  assert.ok(!servicesGridClass("icon-cards", 1, true).includes(twoColumns), "a single card keeps the full width");
  assert.ok(!servicesGridClass("compact-list", 6, true).includes(twoColumns), "rows stay one column");
  assert.ok(!servicesGridClass("accordion", 6, true).includes(twoColumns), "rows stay one column");
});

test("galleryGridClass: unsized is today's grid; sized picks the phone and wide columns", () => {
  assert.equal(galleryGridClass(null), "mt-8 grid grid-cols-2 gap-3 md:mt-10 md:gap-4 lg:grid-cols-4");
  assert.equal(galleryGridClass(SMALL), "mt-8 grid grid-cols-3 gap-3 md:mt-10 md:gap-4 sm:grid-cols-3 lg:grid-cols-6");
  assert.equal(galleryGridClass({ size: "large", phone: "normal" }), "mt-8 grid grid-cols-2 gap-3 md:mt-10 md:gap-4 sm:grid-cols-2 lg:grid-cols-3");
  assert.equal(galleryGridClass({ size: "normal", phone: "small" }), "mt-8 grid grid-cols-3 gap-3 md:mt-10 md:gap-4 sm:grid-cols-2 lg:grid-cols-4");
});

test("Services: unsized markup has no size attribute; «Μικρό» wraps the cards and sets two phone columns", () => {
  const services: ServiceCard[] = ["a", "b", "c"].map((slug) => ({ slug, name: slug, description: "d", duration: null, iconSrc: null }));
  const plain = html(createElement(Services, { services }));
  assert.ok(!plain.includes("data-section-size"));
  assert.equal(html(createElement(Services, { services, size: null })), plain, "null is today's markup");
  const small = html(createElement(Services, { services, size: SMALL }));
  assert.ok(small.includes('<div data-section-size="small"><div class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 min-[360px]:max-sm:grid-cols-2">'));
  const desktopOnly = html(createElement(Services, { services, size: { size: "small", phone: "normal" } }));
  assert.ok(desktopOnly.includes('data-section-size-phone="normal"') && !desktopOnly.includes("max-sm:grid-cols-2"), "a normal phone keeps one column");
});

/** The doctor example with one more prop on its first section. */
function exampleWithSectionProps(extra: Record<string, unknown>) {
  const doc = structuredClone(doctorExample) as { pages: Array<{ sections: Array<{ props?: Record<string, unknown> }> }> };
  const section = doc.pages[0].sections[0];
  section.props = { ...section.props, ...extra };
  return doc;
}

test("schema: a known size parses, an unknown one is refused with the prop named, absent stays valid", () => {
  assert.doesNotThrow(() => parseContent(exampleWithSectionProps({ size: "small", sizePhone: "same" })));
  assert.doesNotThrow(() => parseContent(exampleWithSectionProps({})));
  assert.throws(() => parseContent(exampleWithSectionProps({ size: "tiny" })), /size must be one of small, normal, large/);
  assert.throws(() => parseContent(exampleWithSectionProps({ sizePhone: "small " })), /sizePhone must be one of same, small, normal, large/);
  assert.deepEqual(sizePropProblem({ size: 2 }), { prop: "size", message: "size must be one of small, normal, large" });
  assert.equal(sizePropProblem({ size: "large", sizePhone: "normal" }), null);
});

test("field specs: the sized sections offer «Μέγεθος» and «Στο κινητό» in «Εμφάνιση», defaulting to today's look", () => {
  for (const type of ["services", "reviews-strip", "photo-gallery", "cv", "credentials", "faq", "steps", "expertise", "insurance"]) {
    const fields = FIELD_SPECS[type].fields;
    const size = fields.find((field) => field.name === "size");
    const phone = fields.find((field) => field.name === "sizePhone");
    assert.ok(size?.kind === "choice" && size.default === "normal" && size.group === "style", type);
    assert.ok(phone?.kind === "choice" && phone.default === "same" && phone.group === "style", type);
    assert.deepEqual(size.options.map((option) => option.label), ["Μικρό", "Κανονικό", "Μεγάλο"]);
    assert.deepEqual(phone.options.map((option) => option.label), ["Όπως παραπάνω", "Μικρό", "Κανονικό", "Μεγάλο"]);
    for (const label of [size.label, phone.label]) assert.ok((label ?? "").split(" ").length <= 2, `${type}: «${label}» is 1-2 words`);
  }
});
