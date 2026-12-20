import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { Footer, type FooterProps } from "@/components/layout/footer";
import { SiteShell } from "@/components/layout/site-shell";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { FooterOracle } from "@/lib/test-fixtures/preset-oracles/footer";

import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/*
 * The frame's gate (plan 43, D7 b): the site's `Footer`, drawn from its preset by the part renderer, must be byte for
 * byte the frozen old footer (`preset-oracles/footer.tsx`) — on every golden document, and over a sweep of the footer's settings the goldens never
 * draw, in both languages. A complete render (not static markup): it waits for the lazy newsletter form, and the text
 * nodes' separators and every `useId` value (the form's) are compared too. The header and the phone menus stay on
 * their own components (`navbar-golden.test.ts`).
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "test-fixtures", "golden");
const DOCUMENTS = [
  { name: "doctor", path: join(HERE, "..", "..", "content", "examples", "doctor.content.json") },
  { name: "coverage", path: join(GOLDEN_DIR, "coverage.content.json") },
  { name: "site", path: join(HERE, "..", "..", "content", "content.json") },
] as const;
const CATALOGUES = { el, en } as const;
const LOCALES: readonly Locale[] = ["el", "en"];

async function render(node: ReactNode, locale: Locale): Promise<string> {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const { prelude } = await prerenderToNodeStream(createElement(NextIntlClientProvider, intl, node));
  const chunks: Buffer[] = [];
  for await (const chunk of prelude) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

/** The first element of `type` in an element tree, walking `props.children` (function components are NOT called). */
function findElement(node: ReactNode, type: unknown): ReactElement | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

/** The props `SiteShell` hands the footer for a document and a language. */
function footerProps(raw: unknown, locale: Locale): FooterProps {
  const readers = createReaders(parseContent(structuredClone(raw)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const footer = findElement(SiteShell({ readers, locale, analytics: false, children: null }), Footer);
  assert.ok(footer, "SiteShell draws the footer");
  // The frozen oracle is the footer as it was; the language link added by UXF2-B6-C (`locales`) is not part of it and needs a router, so it
  // is left out here and proved in footer-golden.test.ts and site-chrome.test.ts.
  const { locales: _locales, ...oldProps } = footer.props as FooterProps;
  return oldProps as FooterProps;
}

/** Characters shown on each side of the first difference. */
const DIFFERENCE_CONTEXT = 80;

/** Where two drawings first differ, with what each has around it (a whole page is too long to read in a diff). */
function firstDifference(drawn: string, old: string): string {
  let index = 0;
  while (index < drawn.length && drawn[index] === old[index]) index += 1;
  const from = Math.max(0, index - DIFFERENCE_CONTEXT);
  return `byte ${index}\n  new: …${drawn.slice(from, index + DIFFERENCE_CONTEXT)}\n  old: …${old.slice(from, index + DIFFERENCE_CONTEXT)}`;
}

/** Both footers for the same props: the new one must be the old one, byte for byte. */
async function assertSameFooter(props: FooterProps, locale: Locale, label: string): Promise<string> {
  const drawn = await render(createElement(Footer, props), locale);
  const old = await render(createElement(FooterOracle, props), locale);
  if (drawn !== old) assert.fail(`${label}: ${firstDifference(drawn, old)}`);
  return drawn;
}

/**
 * `next/dynamic` outside Next draws nothing on the first render of the newsletter form while it fetches the file, and
 * the form from then on: one render first, so both footers of every comparison draw it.
 */
test.before(async () => {
  const raw = JSON.parse(readFileSync(DOCUMENTS[0].path, "utf8"));
  await render(createElement(Footer, { ...footerProps(raw, "el"), newsletter: { title: "", body: "" } }), "el");
  await new Promise((resolve) => setTimeout(resolve, 0));
});

test("footer: every golden document's footer is byte-identical from its preset, in both languages", async () => {
  for (const doc of DOCUMENTS) {
    const raw = JSON.parse(readFileSync(doc.path, "utf8"));
    for (const locale of LOCALES) await assertSameFooter(footerProps(raw, locale), locale, `${doc.name}/${locale}`);
  }
});

/** One setting of the sweep: a name and how it changes the base props. */
type Variation = [name: string, change: (props: FooterProps) => FooterProps];

const LEGAL_LINKS = [
  { slug: "privacy", href: "/privacy", label: "Απόρρητο" },
  { slug: "terms", href: "/terms", label: "Όροι" },
  { slug: "services/cookies", href: "/services/cookies", label: "Cookies" },
];
const HOURS_VARIANTS: Array<FooterProps["contact"]["hours"]> = [
  // Every day closed.
  ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((day) => ({ day, open: false, ranges: [] })) as unknown as FooterProps["contact"]["hours"],
  // Open with no hours (a draft), one range, three ranges.
  ["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((day, index) => ({
    day,
    open: index > 0,
    ranges: index === 1 ? [] : index % 2 === 0 ? [{ open: "09:00", close: "14:00" }] : [{ open: "08:00", close: "10:00" }, { open: "12:00", close: "13:00" }, { open: "17:00", close: "21:00" }],
  })) as unknown as FooterProps["contact"]["hours"],
];

/** Each setting the footer reads, with the values that change its markup. */
const VARIATIONS: Variation[][] = [
  [
    ["brand line", (props) => props],
    ["no brand line", (props) => ({ ...props, brand: { ...props.brand, brandLine: "" } })],
    ["empty name", (props) => ({ ...props, brand: { ...props.brand, wordmark: "" } })],
  ],
  [
    ["blurb", (props) => ({ ...props, blurb: "Ουρολογικό ιατρείο στο κέντρο." })],
    ["no blurb", (props) => ({ ...props, blurb: "" })],
  ],
  [
    ["no newsletter", (props) => ({ ...props, newsletter: null })],
    ["newsletter", (props) => ({ ...props, newsletter: { title: "Ενημερωτικό", body: "Νέα του ιατρείου.", consentText: "Συμφωνώ", turnstileSiteKey: "1x00000000000000000000AA" } })],
    ["newsletter without words", (props) => ({ ...props, newsletter: { title: "", body: "" } })],
  ],
  [
    ["no location", (props) => ({ ...props, showLocation: false })],
    ["location", (props) => ({ ...props, showLocation: true })],
  ],
  [
    ["no legal identity", (props) => ({ ...props, legalIdentity: null })],
    ["full legal identity", (props) => ({ ...props, legalIdentity: { legalName: "Ιατρείο ΙΚΕ", vatNumber: "123456789", doy: "Α' Αθηνών", gemi: "000111222000", registeredAddress: "Πανεπιστημίου 1" } })],
    ["legal identity, VAT only", (props) => ({ ...props, legalIdentity: { legalName: null, vatNumber: "123456789", doy: null, gemi: null, registeredAddress: null } })],
    ["legal identity, all empty", (props) => ({ ...props, legalIdentity: { legalName: null, vatNumber: null, doy: null, gemi: null, registeredAddress: null } })],
  ],
  [
    ["phone", (props) => props],
    ["no phone", (props) => ({ ...props, contact: { ...props.contact, phone: "  " } })],
  ],
  [
    ["no e-mail", (props) => ({ ...props, email: null })],
    ["e-mail", (props) => ({ ...props, email: "info@example-clinic.gr" })],
  ],
  [
    ["hours", (props) => props],
    ...HOURS_VARIANTS.map((hours, index): Variation => [`hours ${index}`, (props) => ({ ...props, contact: { ...props.contact, hours } })]),
  ],
  [
    ["no registry", (props) => ({ ...props, registry: null })],
    ["registry", (props) => ({ ...props, registry: { number: "12345", association: "Ιατρικός Σύλλογος Αθηνών" } })],
    ["registry number only", (props) => ({ ...props, registry: { number: "12345", association: null } })],
  ],
  [
    ["no update line", (props) => ({ ...props, lastUpdated: null })],
    ["update line", (props) => ({ ...props, lastUpdated: "Οκτώβριος 2026" })],
  ],
  [
    ["brand icons unset", (props) => ({ ...props, brandIcons: undefined })],
    ["brand icons always", (props) => ({ ...props, brandIcons: "always" })],
    ["brand icons hover", (props) => ({ ...props, brandIcons: "hover" })],
    ["no DoctorAnytime", (props) => ({ ...props, doctorAnytimeUrl: null })],
  ],
  [
    ["no legal links", (props) => ({ ...props, legalLinks: [] })],
    ["one legal link", (props) => ({ ...props, legalLinks: LEGAL_LINKS.slice(0, 1) })],
    ["three legal links", (props) => ({ ...props, legalLinks: LEGAL_LINKS })],
  ],
  [
    ["no main links", (props) => ({ ...props, mainLinks: undefined })],
    ["empty main links", (props) => ({ ...props, mainLinks: [] })],
    ["one main link", (props) => ({ ...props, mainLinks: LEGAL_LINKS.slice(0, 1) })],
    ["main links", (props) => ({ ...props, mainLinks: LEGAL_LINKS })],
  ],
];

/** A small fixed-seed random generator, so the sweep's combinations are the same on every run. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

test("footer: the preset matches the footer over every setting, alone and mixed, in both languages", async () => {
  const raw = JSON.parse(readFileSync(DOCUMENTS[0].path, "utf8"));
  const random = seededRandom(43);
  let compared = 0;
  for (const locale of LOCALES) {
    const base = footerProps(raw, locale);
    // Each value of each setting on its own.
    for (const options of VARIATIONS) {
      for (const [name, change] of options) {
        await assertSameFooter(change(base), locale, `${locale}: ${name}`);
        compared += 1;
      }
    }
    // Then many mixes: one value of every setting at once.
    for (let round = 0; round < 300; round += 1) {
      const picked = VARIATIONS.map((options) => options[Math.floor(random() * options.length)]);
      const props = picked.reduce((current, [, change]) => change(current), base);
      await assertSameFooter(props, locale, `${locale}: ${picked.map(([name]) => name).join(", ")}`);
      compared += 1;
    }
  }
  assert.ok(compared > 600, `${compared} footers compared`);
});

test("footer: the newsletter column draws its form and the hours column its marker, from the preset", async () => {
  const raw = JSON.parse(readFileSync(DOCUMENTS[0].path, "utf8"));
  const newsletter = { title: "Ενημερωτικό", body: "", turnstileSiteKey: "1x00000000000000000000AA" };
  const html = await assertSameFooter({ ...footerProps(raw, "el"), newsletter }, "el", "newsletter");
  assert.match(html, /<input[^>]*type="email"/, "the lazy form is drawn");
  assert.match(html, /<div id="[^"]+"><\/div>/, "the Turnstile box with its `useId` value");
  assert.ok(html.startsWith('<footer class="border-t border-border bg-surface">'), "the footer element first");
  assert.ok(html.includes("data-footer-hours"), "the hours column keeps its marker");
  assert.ok(html.includes("Ενημερωτικό"), "the newsletter title");
});
