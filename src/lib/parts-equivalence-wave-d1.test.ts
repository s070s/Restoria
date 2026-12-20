import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ComponentProps, type FunctionComponent, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { renderSection } from "@/components/sections";
import { FaqSection } from "@/components/sections/faq";
import { Services, type ServiceCard, type ServicePhoto } from "@/components/sections/services";
import type { ResolvedSection } from "@/lib/content-resolve";
import { FAQ_LAYOUTS, faqEntries, type FaqEntry } from "@/lib/faq";
import { mediaOriginalUrl } from "@/lib/media-optimize";
import { createReaders, type Readers } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { SectionSizing } from "@/lib/section-size";
import { SERVICES_LAYOUTS, SERVICES_PHONE_LAYOUTS } from "@/lib/services-layout";
import { FaqOracle } from "@/lib/test-fixtures/preset-oracles/faq";
import { ServicesOracle } from "@/lib/test-fixtures/preset-oracles/services";
import { SECTION_TONES } from "@/lib/tone";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/*
 * The phase-3 gate for wave D1 (plan 42, DESIGN-PHASES-2-5 §3.3): `faq` and `services` drawn from their preset trees
 * by the part renderer must be byte for byte what their old markup drew (the frozen oracles of
 * `test-fixtures/preset-oracles/`) — on every golden page that has one (and that markup must be the committed
 * golden's), and over a sweep of the combinations the goldens never draw. Each pair is compared twice: as the goldens
 * render (static markup) and as a page is served (`renderToString`: text separators, and the ids `useId` gives).
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "test-fixtures", "golden");
const DOCUMENTS = [
  { name: "doctor", path: join(HERE, "..", "..", "content", "examples", "doctor.content.json") },
  { name: "coverage", path: join(GOLDEN_DIR, "coverage.content.json") },
] as const;
const CATALOGUES = { el, en } as const;
const LOCALES: readonly Locale[] = ["el", "en"];
const HEADING_LEVELS = ["h1", "h2"] as const;
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

/** The two ways a section is drawn: as the goldens render it, and as a page is served. */
const RENDERERS = [renderToStaticMarkup, renderToString] as const;

function render(node: ReactNode, locale: Locale, renderer: (node: ReactNode) => string = renderToStaticMarkup): string {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderer(createElement(NextIntlClientProvider, intl, node));
}

/** Where two drawings first differ, with 80 characters around it (§3.6), or "" when they are the same. */
function firstDifference(drawn: string, oracle: string): string {
  let index = 0;
  while (index < drawn.length && drawn[index] === oracle[index]) index += 1;
  if (index === drawn.length && index === oracle.length) return "";
  const around = (text: string) => text.slice(Math.max(0, index - 80), index + 80);
  return `at ${index}:
  preset: ${around(drawn)}
  oracle: ${around(oracle)}`;
}

/** The preset drawing and the oracle are the same bytes in both render modes. */
function assertSame(drawn: ReactNode, oracle: ReactNode, locale: Locale, where: unknown): void {
  for (const renderer of RENDERERS) {
    const difference = firstDifference(render(drawn, locale, renderer), render(oracle, locale, renderer));
    assert.equal(difference, "", `${JSON.stringify(where)} (${renderer.name})`);
  }
}

function readersOf(path: string): Readers {
  const content = parseContent(JSON.parse(readFileSync(path, "utf8")));
  return createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
}

/** One drawn section of a golden page, where it sits, and its golden page. */
interface GoldenSection {
  section: ResolvedSection;
  position: number;
  locale: Locale;
  readers: Readers;
  where: string;
  golden: string;
}

/** Every section of `type` on the golden pages, in both languages. */
function goldenSections(type: string): GoldenSection[] {
  const found: GoldenSection[] = [];
  for (const doc of DOCUMENTS) {
    const readers = readersOf(doc.path);
    for (const { slug } of readers.content.pages) {
      for (const locale of LOCALES) {
        const sections = readers.getPage(slug, locale)?.sections ?? [];
        sections.forEach((section, position) => {
          if (section.type !== type) return;
          const golden = readFileSync(join(GOLDEN_DIR, `${doc.name}-${slug}-${locale}.html`), "utf8");
          found.push({ section, position, locale, readers, where: `${doc.name}/${slug}/${locale} section ${position}`, golden });
        });
      }
    }
  }
  return found;
}

/** The accordion's `<details name>` comes from `useId`, which depends on where the section sits on its page: drawn
 * alone it differs from the golden page's, so the golden check leaves it out (the sweep compares it). */
function withoutAccordionName(markup: string): string {
  return markup.replace(/<details name="services-[^"]*"/g, '<details name="services"');
}

/**
 * Every golden section of `type`: the registry's element (its preset) equals the oracle given the very same props,
 * and is the committed golden's markup. Returns how many were compared.
 */
function compareGoldenSections(type: string, oracle: FunctionComponent<never>, only: (section: ResolvedSection) => boolean = () => true): number {
  const sections = goldenSections(type).filter(({ section }) => only(section));
  for (const { section, position, locale, readers, where, golden } of sections) {
    const drawn = renderSection(section, position, locale, readers);
    assert.ok(isValidElement(drawn), `${where}: the registry draws a component`);
    const props = (drawn as ReactElement<Record<string, unknown>>).props;
    // The oracle gets exactly the props the registry handed the section.
    const old = createElement(oracle as unknown as FunctionComponent<Record<string, unknown>>, props);
    assertSame(drawn, old, locale, where);
    const markup = render(drawn, locale);
    assert.ok(markup.length > 0, `${where}: the section draws`);
    assert.ok(withoutAccordionName(golden).includes(withoutAccordionName(markup)), `${where}: the section is the golden's markup`);
  }
  return sections.length;
}

const SIZES: (SectionSizing | null)[] = [
  null,
  { size: "large", phone: "large" },
  { size: "small", phone: "normal" },
  { size: "normal", phone: "small" },
];

// --- faq ------------------------------------------------------------------------------------------------------------

test("faq: every FAQ of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("faq", FaqOracle, (section) => section.props.layout !== "open");
  assert.ok(compared >= 6, `the goldens draw FAQ sections (${compared} compared)`);
});

/** The stored `items` one sweep step reads: none, one, and a mix of groups, half-written rows and rich answers. */
const FAQ_ITEM_LISTS: FaqEntry[][] = [
  faqEntries([]),
  faqEntries([{ q: "Πόσο διαρκεί η επίσκεψη;", a: "Περίπου 30 λεπτά." }]),
  faqEntries([
    { q: "Χρειάζεται παραπεμπτικό;", a: "Όχι.\n\nΑλλά βοηθά.", group: "Πριν" },
    { q: "  ", a: "Χωρίς ερώτηση" },
    { q: "Χωρίς απάντηση", a: " " },
    { q: "Τι να φέρω;", a: "- Ταυτότητα\n- Εξετάσεις\n\n## Μετά\n\nΜια **σημαντική** σημείωση με [σύνδεσμο](/contact).", group: " Πριν " },
    { q: "Ασφάλεια;", a: "Ναι.", group: "" },
    { q: "Πληρωμή;", a: "1. Μετρητά\n2. Κάρτα", group: "Μετά" },
  ]),
];
/** The heading words, taken in turn. */
const FAQ_HEADINGS: { kicker?: string; title?: string; intro?: string }[] = [
  {},
  { kicker: "Ερωτήσεις" },
  { title: "Συχνές ερωτήσεις", intro: "Ό,τι ρωτούν συχνά." },
  { kicker: " ", title: " ", intro: " " },
];

/** The layouts the old markup drew; the newer looks have their own tests. */
const ORACLE_FAQ_LAYOUTS = ["single", "grouped", "two-column"] as const;

test("faq: the preset matches the old section over every layout, tone, size, list, heading, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of ORACLE_FAQ_LAYOUTS) {
      for (const tone of SECTION_TONES) {
        for (const size of SIZES) {
          for (const entries of FAQ_ITEM_LISTS) {
            for (const as of HEADING_LEVELS) {
              const heading = FAQ_HEADINGS[compared % FAQ_HEADINGS.length];
              const props = { ...heading, entries, layout, tone, size, as };
              assertSame(createElement(FaqSection, props), createElement(FaqOracle, props), locale, { locale, ...props });
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * ORACLE_FAQ_LAYOUTS.length * SECTION_TONES.length * SIZES.length * FAQ_ITEM_LISTS.length * HEADING_LEVELS.length);
});

// --- services -------------------------------------------------------------------------------------------------------

test("services: every services section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  // The oracle (the old section) never learns the photo tiles: their golden is held by `golden-sections.test.ts` alone.
  const compared = compareGoldenSections("services", ServicesOracle, (section) => section.props.layout !== "photo-tiles");
  assert.ok(compared >= 6, `the goldens draw services sections (${compared} compared)`);
});

/** A raster picture with its size variants (its URL is its published original, so `<picture>` is drawn). */
function raster(path: string, alt: string, width: number | null = 1200, height: number | null = 900): ServicePhoto {
  return { src: path, url: mediaOriginalUrl(path), width, height, alt };
}

const SVG_ICON = { src: "content/media/services/kidney.svg", url: "/media/services/kidney.svg", width: null, height: null, alt: "" };
const PHOTO_ICON = raster("content/media/services/rezum.jpg", "");
const PHOTO = raster("content/media/services/clinic.jpg", "Το ιατρείο");
const PHOTO_NO_SIZE = raster("content/media/services/old.png", "Παλιά φωτογραφία", null, null);

/** One service, a little different each time: icon kind, photo, page, group, duration and page text. */
function service(index: number, overrides: Partial<ServiceCard> = {}): ServiceCard {
  const icons = [
    { iconSrc: SVG_ICON.url, icon: SVG_ICON },
    { iconSrc: PHOTO_ICON.url, icon: PHOTO_ICON },
    { iconSrc: null, icon: null },
    { iconSrc: "/media/services/other.svg", icon: SVG_ICON },
  ];
  const photos = [null, PHOTO, PHOTO_NO_SIZE];
  return {
    slug: `service-${index}`,
    name: index === 5 ? "" : `Υπηρεσία ${index} με ένα μεγάλο όνομα`,
    description: index === 4 ? "" : `Η περιγραφή της υπηρεσίας ${index}.`,
    duration: index % 3 === 0 ? null : 15 * index,
    ...icons[index % icons.length],
    href: index % 2 === 0 ? `/services/service-${index}` : null,
    photo: photos[index % photos.length],
    group: null,
    body: index % 3 === 1 ? ["Πρώτη παράγραφος.", "## Υπότιτλος", "- ένα\n- δύο"] : [],
    ...overrides,
  };
}

/** The lists one sweep step draws: one card, two (the few-cards grid), many, and groups with and without a heading. */
const SERVICE_LISTS: ServiceCard[][] = [
  [],
  [service(0)],
  [service(1), service(2)],
  [0, 1, 2, 3, 4, 5, 6, 9].map((index) => service(index)),
  [service(0, { group: "Ουρολογία" }), service(1), service(2, { group: " Ανδρολογία " }), service(3, { group: "Ουρολογία" })],
  [service(1, { group: "Μία ομάδα" }), service(2, { group: "Μία ομάδα" }), service(3, { group: "Δεύτερη" })],
];
/** Which part of the list is shown and where «all services» leads. */
const LIMITS: { limit?: number; allServicesHref?: string | null }[] = [{}, { limit: 2, allServicesHref: "/services" }, { limit: 2, allServicesHref: null }, { limit: 3, allServicesHref: "/el/services" }];
/** The heading words and the shared pictogram, taken in turn. */
const SERVICE_WORDS: { kicker?: string; title?: string; defaultIcon?: string | null }[] = [
  {},
  { kicker: "Υπηρεσίες", title: "Τι κάνουμε", defaultIcon: "/media/services/default.svg" },
  { title: "Μόνο τίτλος", defaultIcon: null },
  { kicker: "Μόνο ετικέτα", defaultIcon: "/media/services/default.svg" },
];
const SERVICE_HEADING_LEVELS = [undefined, ...HEADING_LEVELS];
/** The layouts the old section drew, the only ones the oracle knows: the newer looks have tests of their own. */
const ORACLE_SERVICES_LAYOUTS = ["icon-cards", "photo-cards", "compact-list", "accordion"] as const;

test("services: the preset matches the old section over every layout, phone layout, size, list and language", () => {
  let compared = 0;
  let pictures = 0;
  const turns = new Set<string>();
  for (const locale of LOCALES) {
    for (const layout of ORACLE_SERVICES_LAYOUTS) {
      for (const phoneLayout of SERVICES_PHONE_LAYOUTS) {
        for (const size of SIZES) {
          for (const services of SERVICE_LISTS) {
            // The limits, the heading levels and the words come round in turn (every pair of limit and level many times).
            const limits = LIMITS[compared % LIMITS.length];
            const as = SERVICE_HEADING_LEVELS[Math.floor(compared / LIMITS.length) % SERVICE_HEADING_LEVELS.length];
            const words = SERVICE_WORDS[compared % SERVICE_WORDS.length];
            const props = { ...words, ...limits, services, layout, phoneLayout, size, as };
            const oracle = createElement(ServicesOracle, props);
            assertSame(createElement(Services, props), oracle, locale, { locale, ...props });
            if (render(oracle, locale).includes("<picture")) pictures += 1;
            turns.add(`${JSON.stringify(limits)} ${as}`);
            compared += 1;
          }
        }
      }
    }
  }
  assert.ok(pictures > 0, "the sweep draws photos with their size variants");
  assert.equal(turns.size, LIMITS.length * SERVICE_HEADING_LEVELS.length, "every limit meets every heading level");
  assert.equal(compared, LOCALES.length * ORACLE_SERVICES_LAYOUTS.length * SERVICES_PHONE_LAYOUTS.length * SIZES.length * SERVICE_LISTS.length);
});

test("services: two sections on one page keep their own accordion names (the ids `useId` gives) in the served markup", () => {
  // Filled cards only: a card with no description leaves its empty text out (AUD-02-c-001), where the frozen oracle draws it empty.
  const services = SERVICE_LISTS[3].filter((card) => card.description !== "");
  const pair = (component: typeof Services | typeof ServicesOracle) =>
    createElement("main", null, createElement(component, { services, layout: "accordion", as: "h2" }), createElement(component, { services, layout: "accordion", as: "h2" }));
  const drawn = render(pair(Services), "el", renderToString);
  assert.equal(drawn, render(pair(ServicesOracle), "el", renderToString));
  const names = new Set([...drawn.matchAll(/<details name="([^"]+)"/g)].map((match) => match[1]));
  assert.equal(names.size, 2, "one name per section");
});
