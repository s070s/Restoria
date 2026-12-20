import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registry } from "@/components/sections";
import { ServiceDetail } from "@/components/services/service-detail";
import { AccordionItem } from "@/components/shared/accordion-item";
import { easyMapOpenHref, easyUseOn, nextOpenAllState } from "@/lib/easy-use";
import type { PresetTree, Recipe } from "@/lib/parts/recipes";
import { reviewsStripPreset, type ReviewsStripInput } from "@/lib/parts/presets/reviews-strip";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { serviceDetailProps } from "@/lib/service-detail-props";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

await loadLazyComponents();

/** RS-UI-C01 «Εύκολη χρήση»: the switch, and what it changes for the visitor. */

const doctorExample = () => JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));

/** The doctor example with the switch on or off, as the registry reads it. */
function readersWith(easy: boolean) {
  const document = doctorExample();
  if (easy) document.site.easyUse = true;
  return createReaders(parseContent(document), { assertSample: false });
}

const IntlProvider = NextIntlClientProvider as unknown as (
  props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode },
) => ReactElement;

/** One section drawn by its registry entry, as the page draws it. */
function sectionMarkup(type: keyof typeof registry, props: Record<string, unknown>, easy: boolean, locale: "el" | "en" = "el"): string {
  const node = registry[type]({ props, locale, as: "h2", readers: readersWith(easy) }) as ReactElement;
  const messages = locale === "el" ? elMessages : enMessages;
  return renderToStaticMarkup(createElement(IntlProvider, { locale, messages, timeZone: "Europe/Athens" }, node));
}

const questions = (count: number) => Array.from({ length: count }, (_, index) => ({ q: `Ερώτηση ${index + 1};`, a: "Απάντηση." }));

test("a document without site.easyUse parses and gains no key", () => {
  assert.ok(!JSON.stringify(parseContent(doctorExample())).includes("easyUse"));
});

test("easyUseOn is true only for true, and the schema refuses another type", () => {
  assert.equal(easyUseOn({}), false);
  assert.equal(easyUseOn({ easyUse: false }), false);
  assert.equal(easyUseOn({ easyUse: true }), true);
  const wrong = doctorExample();
  wrong.site.easyUse = "yes";
  assert.throws(() => parseContent(wrong));
});

// --- the FAQ section ----------------------------------------------------------------------------------------

test("the FAQ's questions take the easy words only while the switch is on", () => {
  const off = sectionMarkup("faq", { items: questions(2) }, false);
  assert.ok(!off.includes("Εμφάνιση") && off.includes("min-h-11"));
  const on = sectionMarkup("faq", { items: questions(2) }, true);
  assert.equal(on.split("Εμφάνιση").length - 1, 2);
  assert.equal(on.split("Απόκρυψη").length - 1, 2);
  const english = sectionMarkup("faq", { items: questions(1) }, true, "en");
  assert.ok(english.includes(">Show</span>") && english.includes(">Hide</span>"));
});

const openAllButton = /<button type="button"[^>]*>Άνοιγμα όλων<[/]button>/g;

test("a list of five or more questions has one «Άνοιγμα όλων» before its first question, only while the switch is on", () => {
  const five = sectionMarkup("faq", { items: questions(5) }, true);
  assert.equal(five.match(openAllButton)?.length, 1);
  assert.ok(five.search(openAllButton) < five.indexOf("<details"));
  assert.equal(sectionMarkup("faq", { items: questions(4) }, true).match(openAllButton), null);
  assert.equal(sectionMarkup("faq", { items: questions(5) }, false).match(openAllButton), null);
});

test("«Χρωματιστές γραμμές» take the same easy additions as the accordion, only while the switch is on", () => {
  const draw = (count: number, easy: boolean) => sectionMarkup("faq", { items: questions(count), layout: "tinted" }, easy);
  const on = draw(5, true);
  assert.equal(on.split('<span aria-hidden="true" class="group-open:hidden">Εμφάνιση</span>').length - 1, 5, on);
  assert.equal(on.split('<span aria-hidden="true" class="hidden group-open:inline">Απόκρυψη</span>').length - 1, 5);
  assert.equal(on.match(openAllButton)?.length, 1);
  assert.ok(on.search(openAllButton) < on.indexOf("<details"));
  assert.ok(on.includes('class="mt-8 flex flex-col gap-3"'), "the rows keep their space inside the button's box");
  const four = draw(4, true);
  assert.equal(four.split("Εμφάνιση").length - 1, 4);
  assert.equal(four.match(openAllButton), null);
  const off = draw(5, false);
  assert.ok(!off.includes("Εμφάνιση") && !off.includes("<button") && off.includes('class="mt-8 space-y-3"'), off);
  // The look with every answer already open has nothing to open or close.
  assert.equal(sectionMarkup("faq", { items: questions(5), layout: "open" }, true).match(openAllButton), null);
});

test("the open-all button opens while any item is closed and closes once all are open", () => {
  assert.equal(nextOpenAllState([false, false]), true);
  assert.equal(nextOpenAllState([true, false]), true);
  assert.equal(nextOpenAllState([true, true]), false);
});

test("without script the open-all button does nothing: a plain button in no form, with no link", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/shared/accordion-open-all.tsx"), "utf8");
  assert.ok(source.includes('type="button"'));
  assert.ok(!/<form|href|underline/.test(source));
});

// --- the reviews carousel ------------------------------------------------------------------------------------

/** A strip with two featured reviews, so it draws the carousel. */
function reviewsInput(): ReviewsStripInput {
  const review = { quote: "Άριστη εξυπηρέτηση.", author: "Α. Β.", stars: 5 };
  const word = () => "";
  return {
    locale: "el",
    rating: { average: 5, count: 2, asOf: "2026-01", sources: {}, featuredReviews: [review, review] } as unknown as ReviewsStripInput["rating"],
    testimonials: [],
    presence: {} as ReviewsStripInput["presence"],
    reviewsRoutable: false,
    rhythm: "classic",
    layout: "auto",
    tone: "surface",
    size: null,
    words: {
      kicker: "",
      carousel: { region: "", previous: "", next: "", pause: "", play: "" },
      goToPage: word,
      moreReviews: "",
      quote: { more: "", less: "", open: "", close: "" },
      platformName: word,
      starsLabel: word,
      ratingLabel: word,
      sourceLink: word,
      sourceProfile: word,
      headline: word,
    },
  };
}

test("the reviews carousel's recipe carries the easy words only while the switch is on", () => {
  const words = { pause: "Παύση", play: "Εκκίνηση" };
  const off = reviewsStripPreset(reviewsInput());
  const on = reviewsStripPreset({ ...reviewsInput(), easy: words });
  assert.ok(off && on);
  const carouselOf = (preset: PresetTree) => (preset.recipes["reviews-carousel"] as Recipe).carousel!;
  assert.ok(!("easy" in carouselOf(off)));
  assert.deepEqual(carouselOf(on).easy, words);
});

test("with the easy words the reviews row has 48 px arrows, a count for the dots and a worded pause button", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/shared/carousel.tsx"), "utf8");
  assert.ok(source.includes('const EASY_ARROW_CLASS = "size-12 rounded-full aria-disabled:pointer-events-none aria-disabled:opacity-50";'));
  assert.equal(source.split("className={arrowClass} {...easyArrow}").length - 1, 2);
  const easyControls = source.slice(source.indexOf("} else if (easyRow) {"), source.indexOf("} else if (!focus) {"));
  assert.ok(easyControls.includes("counterLive(autoplaying)") && easyControls.includes("counterText(page, pages)") && !easyControls.includes("{dots}"));
  assert.ok(source.includes("<span>{playing ? easyRow.pause : easyRow.play}</span>"));
  assert.ok(source.includes("aria-label={easyRow ? undefined : playing ? labels.pause : labels.play}"), "the visible word is the button's name (WCAG 2.5.3)");
  assert.ok(source.includes('easyRow ? "min-h-12" : CONTROLS_PLACEHOLDER_CLASS.reviews'));
});

// --- the map card --------------------------------------------------------------------------------------------

test("the easy map card links the embed's own map page, else a search of the address, else nothing", () => {
  assert.equal(easyMapOpenHref("https://maps.google.com/maps?q=a&z=16&output=embed", "Οδός 1"), "https://maps.google.com/maps?q=a&z=16");
  assert.equal(easyMapOpenHref("https://www.google.com/maps/embed?pb=1", "Οδός 1"), "https://www.google.com/maps/search/?api=1&query=%CE%9F%CE%B4%CF%8C%CF%82%201");
  assert.equal(easyMapOpenHref("https://www.google.com/maps/embed?pb=1", ""), null);
});

const mapCard = (easy: boolean) => sectionMarkup("map-embed", { requireConsent: true }, easy);
const MAP_LINES = /<p class="text-base text-foreground">[^<]+<[/]p><a [^>]*target="_blank"[^>]*>Άνοιγμα στους Χάρτες Google<span class="sr-only">[^<]+<[/]span><[/]a><button [^>]*class="[^"]*min-h-12 w-full"/;

test("while the switch is on the map card shows the address, the link and a full-width 48 px button", () => {
  assert.match(mapCard(true), MAP_LINES);
  assert.ok(!mapCard(false).includes("w-full min-h-12") && !mapCard(false).includes("Άνοιγμα στους Χάρτες"));
});

// --- a service page ------------------------------------------------------------------------------------------

/** The first service page's body, as the route draws it, from the doctor example with the switch on or off. */
function servicePage(easy: boolean, change: Partial<ComponentProps<typeof ServiceDetail>> = {}) {
  const readers = readersWith(easy);
  const slug = readers.getServicePages("el")[0].slug;
  const texts = {
    services: createTranslator({ locale: "el", messages: elMessages, namespace: "services" }),
    nav: createTranslator({ locale: "el", messages: elMessages, namespace: "nav" }),
    servicePage: createTranslator({ locale: "el", messages: elMessages, namespace: "servicePage" }),
    easyUse: createTranslator({ locale: "el", messages: elMessages, namespace: "easyUse" }),
  };
  const props = serviceDetailProps(readers, "el", slug, texts);
  assert.ok(props);
  const node = createElement(ServiceDetail, { ...props, ...change });
  return { props, markup: renderToStaticMarkup(createElement(IntlProvider, { locale: "el", messages: elMessages, timeZone: "Europe/Athens" }, node)) };
}

const BACK_LINK = /<a class="[^"]*min-h-11[^"]*md:hidden"[^>]*><span aria-hidden="true">‹<[/]span> Υπηρεσίες<[/]a><nav [^>]*class="max-md:sr-only"/;

test("with the switch off a service page gets no easy prop", () => {
  assert.ok(!("easy" in servicePage(false).props));
  assert.ok(!("easyContents" in servicePage(false).props));
});

test("a service page with three or more headings gets «Σε αυτή τη σελίδα» only while the switch is on (RS-UI-C15)", () => {
  const propsFor = (easy: boolean, headings: number, locale: "el" | "en" = "el") => {
    const document = doctorExample();
    if (easy) document.site.easyUse = true;
    const long = Array.from({ length: headings }, (_, index) => `### Μέρος ${index + 1}`).join("\n\n");
    Object.assign(document.practice.services[0], { body: { el: long, en: long }, sections: [], faq: [] });
    const readers = createReaders(parseContent(document), { assertSample: false });
    const messages = locale === "el" ? elMessages : enMessages;
    const reader = (namespace: "services" | "nav" | "servicePage" | "easyUse") => createTranslator({ locale, messages, namespace });
    const texts = { services: reader("services"), nav: reader("nav"), servicePage: reader("servicePage"), easyUse: reader("easyUse") };
    return serviceDetailProps(readers, locale, readers.getServicePages(locale)[0].slug, texts);
  };
  assert.equal(propsFor(true, 3)?.easyContents?.entries.length, 3);
  assert.equal(propsFor(true, 3)?.easyContents?.title, "Σε αυτή τη σελίδα");
  assert.equal(propsFor(true, 3, "en")?.easyContents?.title, "On this page");
  assert.equal(propsFor(true, 2)?.easyContents, undefined);
  assert.equal(propsFor(false, 3)?.easyContents, undefined);
});

test("with a services page a phone gets «‹ Υπηρεσίες» before the trail, which stays for screen readers", () => {
  const { markup } = servicePage(true, { indexHref: "/services", indexLabel: "Υπηρεσίες" });
  assert.match(markup, BACK_LINK);
});

test("with no services page there is no back link and the trail is today's", () => {
  const on = servicePage(true, { indexHref: null }).markup;
  assert.ok(!on.includes("‹") && !on.includes("max-md:sr-only"));
});

test("a service page's questions take the easy words, and five or more the open-all button", () => {
  const extrasWith = (count: number): Partial<ComponentProps<typeof ServiceDetail>> => ({
    extras: {
      parts: [],
      faq: questions(count).map(({ q, a }) => ({ q, paragraphs: [a], group: null })),
      note: null,
      reviewed: null,
      labels: { contents: "Περιεχόμενα", faq: "Συχνές ερωτήσεις", reviewed: "Έλεγχος" },
    },
  });
  const five = servicePage(true, extrasWith(5)).markup;
  assert.equal(five.split("group-open:hidden").length - 1, 5);
  assert.equal(five.match(openAllButton)?.length, 1);
  assert.equal(servicePage(true, extrasWith(4)).markup.match(openAllButton), null);
  assert.equal(servicePage(false, extrasWith(5)).markup.match(openAllButton), null);
});

// --- the accordion item ------------------------------------------------------------------------------------

/** The item with its answer as the third argument (`react/no-children-prop`). */
const accordion = (props: Omit<ComponentProps<typeof AccordionItem>, "children">) =>
  renderToStaticMarkup(createElement(AccordionItem, props as ComponentProps<typeof AccordionItem>, "A"));

const ARROW =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-down size-4 shrink-0 motion-safe:transition-transform group-open:rotate-180" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>';

test("without easy words the accordion item is today's markup, byte for byte", () => {
  assert.equal(
    accordion({ summary: "Q" }),
    '<details class="group border-b border-border py-4"><summary class="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium [overflow-wrap:anywhere] [&amp;::-webkit-details-marker]:hidden">Q' +
      ARROW +
      '</summary><div class="mt-3 space-y-3 text-muted-foreground">A</div></details>',
  );
});

test("with easy words the row is 56 px high and says «Εμφάνιση» or «Απόκρυψη» beside the arrow", () => {
  const markup = accordion({ summary: "Q", easy: { show: "Εμφάνιση", hide: "Απόκρυψη" } });
  assert.match(markup, /<summary class="flex min-h-14 /);
  assert.ok(markup.includes('<span aria-hidden="true" class="group-open:hidden">Εμφάνιση</span><span aria-hidden="true" class="hidden group-open:inline">Απόκρυψη</span>' + ARROW));
});
