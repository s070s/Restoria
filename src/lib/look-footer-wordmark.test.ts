import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { Children, createElement, type ReactElement, type ReactNode } from "react";
import { Footer, type FooterProps } from "@/components/layout/footer";
import { SiteShell } from "@/components/layout/site-shell";
import { drawFramePreset } from "@/components/parts/frame-drawing";
import { SITE_FIELD_SPECS } from "@/lib/field-specs/site";
import {
  FOOTER_BIG_BLURB_CLASS,
  FOOTER_BIG_CALL_BUTTON_CLASS,
  FOOTER_BIG_COLUMNS_CLASS,
  FOOTER_BIG_LEAD_CLASS,
  FOOTER_BIG_NAME_BAND_CLASS,
  FOOTER_BIG_NAME_CLASS,
  FOOTER_BIG_TOP_CLASS,
  footerBigNameClass,
} from "@/lib/parts/frame-recipes";
import { footerColumnsPreset, footerPreset, type FooterInput, type FooterMessages } from "@/lib/parts/presets/footer";
import { phoneHref } from "@/lib/shop-pure";
import { softTintClass } from "@/lib/soft-tints";
import type { Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml, type MarkupNode } from "@/lib/test-fixtures/spec-harness";
import type { Locale } from "@/lib/types";

/*
 * «Μεγάλο όνομα» (RS-UI-V07), a look of the footer: a short line and a call button at the left, the other columns and
 * every link as before, and the office's name very large on a soft tint at the bottom.
 */

const MESSAGES: FooterMessages = {
  hoursTitle: "Ωράριο",
  contactTitle: "Επικοινωνία",
  pagesTitle: "Σελίδες",
  linksTitle: "Σύνδεσμοι",
  legalTitle: "Νομικά",
  closed: "Κλειστά",
  vat: "ΑΦΜ",
  doy: "ΔΟΥ",
  gemi: "ΓΕΜΗ",
  registryNumber: "Αρ. Μητρώου",
  days: { sun: "Κυριακή", mon: "Δευτέρα" },
  updated: "Τελευταία ενημέρωση: Μάιος 2026",
  madeIn: "Κέντρο, Αθήνα",
};

const INPUT: FooterInput = {
  brand: { name: "Ιατρείο Παπαδόπουλου", wordmark: "Παπαδόπουλος", brandLine: "Ουρολόγος" },
  blurb: "Ουρολογικό ιατρείο στο κέντρο.",
  newsletter: { title: "Ενημερωτικό", body: "Νέα του ιατρείου." },
  legalIdentity: null,
  contact: {
    phone: "+30 210 000 0000",
    hasHours: true,
    hours: [
      { day: "sun", open: false, ranges: [] },
      { day: "mon", open: true, ranges: [{ open: "09:00", close: "14:00" }] },
    ],
    address: { street: "Οδός 1", zip: "10000", area: "Κέντρο", city: "Αθήνα" },
    social: {},
    messengers: {},
  } as unknown as FooterInput["contact"],
  email: "info@example.gr",
  registry: { number: "12345", association: null },
  legalLinks: [{ slug: "privacy", href: "/privacy", label: "Απόρρητο" }],
  footerLinks: [{ slug: "about", href: "/about", label: "Σχετικά" }],
  mainLinks: [{ slug: "services", href: "/services", label: "Υπηρεσίες" }],
  messages: MESSAGES,
  islands: { social: null, newsletterForm: null, copyright: null, phoneIcon: null, mailIcon: null, addressIcon: null },
};

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

test("footer columns: without the layout, or with «columns», the footer's trees are what they were before the new look", () => {
  // Captured from the code before «Μεγάλο όνομα» was added, for this input.
  // Re-recorded RS-AUD-03-x-t: only class strings (min-w-0 / wrap) changed; layout gate 0 box differences on dr-deigmatias.
  // Re-recorded RS-AUD-03-x-yc: only ` [overflow-wrap:anywhere]` on the footer contact links' class string (checked by hashing with it taken out).
  for (const input of [INPUT, { ...INPUT, layout: "columns" as const }]) {
    assert.equal(digest(footerPreset(input)), "a699386da2e0c568f58f707029a87f6ec8f63f80bcc2cd3ad3090b3ae5a15ce4");
    assert.equal(digest(footerColumnsPreset(input, true)), "24197f2423602e2cfd64a55ed737a997c442449e203285660aff032cadac1ae1");
    assert.equal(digest(footerColumnsPreset(input, false)), "dab33eb801b5e4182171cee2b11404f3edbb4cd80806924c6e4b22a955f07bd3");
  }
});

// --- the footer on the site ------------------------------------------------------------------------------------------

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

/** The first element of `type` in an element tree, walking `props.children` (function components are not called). */
function findElement(node: ReactNode, type: unknown): ReactElement | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

/** The props `SiteShell` hands the footer for a document and a language, without the language link (it needs a router). */
function shellFooterProps(content: Content, locale: Locale): FooterProps {
  const footer = findElement(SiteShell({ readers: fixedReaders(content), locale, analytics: false, children: null }), Footer);
  assert.ok(footer, "SiteShell draws the footer");
  const { locales, ...props } = footer.props as FooterProps;
  assert.ok(locales);
  return props as FooterProps;
}

const footerHtml = (props: FooterProps, locale: Locale) => siteHtml(createElement(Footer, props), locale);

test("the large name is drawn smaller the longer its longest word, so no word breaks on a phone", () => {
  const sizeOf = (name: string) => Number(footerBigNameClass(name).match(/,([\d.]+)vw,/)?.[1]);
  assert.equal(footerBigNameClass("Ιατρείο Παπαδόπουλος"), FOOTER_BIG_NAME_CLASS, "a 12-letter word takes the usual size");
  for (const name of ["Ιατρείο Παπαδόπουλος", "Παπαδημητρόπουλος", "Παπαδημητρακόπουλος", "Αναστασία Παπαδοπούλου-Κωνσταντινίδη"]) {
    const longest = Math.max(...name.split(/[\s-]+/).map((word) => word.length));
    // A letter of the display font is at most about 0.6 of its size wide; 88vw is what a 320 px screen leaves the name.
    assert.ok(sizeOf(name) * longest * 0.6 <= 88, name);
  }
});

test("Footer: «Μεγάλο όνομα» draws the large name and a call button in the page's language", () => {
  const chosen: Content = { ...DOCTOR, site: { ...DOCTOR.site, footer: { ...DOCTOR.site.footer, layout: "wordmark" } } };
  for (const [locale, call] of [["el", "Καλέστε μας"], ["en", "Call us"]] as const) {
    const props = shellFooterProps(chosen, locale);
    assert.equal(props.layout, "wordmark");
    const markup = parseMarkup(footerHtml(props, locale));
    assert.equal(withClass(markup, FOOTER_BIG_NAME_CLASS)?.text, props.brand.wordmark);
    assert.equal(withClass(markup, FOOTER_BIG_CALL_BUTTON_CLASS)?.text, call);
  }
});

test("Footer: without a layout, and with «columns», SiteShell hands the old props and the markup is the same", () => {
  const stored: Content = { ...DOCTOR, site: { ...DOCTOR.site, footer: { ...DOCTOR.site.footer, layout: "columns" } } };
  for (const locale of ["el", "en"] as const) {
    const plain = shellFooterProps(DOCTOR, locale);
    assert.ok(!("layout" in plain) && !("layout" in shellFooterProps(stored, locale)));
    const before = footerHtml(plain, locale);
    assert.equal(footerHtml(shellFooterProps(stored, locale), locale), before);
    assert.equal(footerHtml({ ...plain, layout: "columns" }, locale), before);
  }
});

test("«Εμφάνιση»: choosing «Μεγάλο όνομα» in the footer's form shows it, and choosing «Στήλες» again draws today's footer", () => {
  const spec = SITE_FIELD_SPECS.footer;
  const choose = (content: Content, layout: string) => spec.write(content, { ...spec.read(spec.select(content)), layout });
  const wordmark = choose(DOCTOR, "wordmark");
  assert.ok(footerHtml(shellFooterProps(wordmark, "el"), "el").includes(FOOTER_BIG_NAME_CLASS));
  const back = choose(wordmark, "columns");
  assert.equal(back.site.footer.layout, "columns");
  const never = choose(DOCTOR, "columns");
  assert.equal(footerHtml(shellFooterProps(back, "el"), "el"), footerHtml(shellFooterProps(never, "el"), "el"));
});

test("«Εμφάνιση»: the footer's form ticks what the document stores, so «Στήλες» can be chosen again", () => {
  const spec = SITE_FIELD_SPECS.footer;
  const wordmark = spec.write(DOCTOR, { ...spec.read(spec.select(DOCTOR)), layout: "wordmark" });
  assert.equal(spec.read(spec.select(wordmark)).layout, "wordmark");
  assert.equal(spec.read(spec.select(DOCTOR)).layout, "columns");
  // Reading and writing the form back changes nothing, with and without a stored layout.
  assert.deepEqual(spec.write(wordmark, spec.read(spec.select(wordmark))), wordmark);
  assert.ok(!("layout" in spec.write(DOCTOR, spec.read(spec.select(DOCTOR))).site.footer));
});

test("every site form reads each field it shows: a choice it cannot read would always look unchosen", () => {
  for (const [id, spec] of Object.entries(SITE_FIELD_SPECS)) {
    const bag = spec.read(spec.select(DOCTOR) as never);
    assert.deepEqual(spec.fields.map((field) => field.name).filter((name) => !(name in bag)), [], id);
  }
});

// --- the new look -----------------------------------------------------------------------------------------------------

const WORDMARK_INPUT: FooterInput = { ...INPUT, layout: "wordmark", messages: { ...MESSAGES, call: "Καλέστε μας" } };

/** A footer preset as the site draws it. */
function draw(input: FooterInput) {
  const html = siteHtml(drawFramePreset(footerPreset(input), "h2") as ReactElement, "el");
  return { html, footer: parseMarkup(html).querySelector("footer") as MarkupNode };
}

const withClass = (node: MarkupNode, className: string) => node.querySelectorAll("div, p, a").find((found) => found.attrs.class === className);

test("footer wordmark: the line and the call link lead, then the columns without the brand, every link, and the big name last", () => {
  const { html, footer } = draw({ ...WORDMARK_INPUT, footerLinks: INPUT.footerLinks });
  const [top, ...rest] = footer.children;
  assert.equal(top.attrs.class, FOOTER_BIG_TOP_CLASS);
  const [lead, columns] = top.children;
  assert.equal(lead.attrs.class, FOOTER_BIG_LEAD_CLASS);
  assert.deepEqual(
    lead.children.map((child) => [child.tag, child.attrs.class]),
    [
      ["p", FOOTER_BIG_BLURB_CLASS],
      ["a", FOOTER_BIG_CALL_BUTTON_CLASS],
    ],
  );
  const call = lead.children[1];
  assert.deepEqual([call.attrs.href, call.text], [phoneHref(INPUT.contact), "Καλέστε μας"]);
  assert.equal(columns.attrs.class, FOOTER_BIG_COLUMNS_CLASS);
  assert.ok(!columns.text.includes(INPUT.brand.wordmark) && !columns.text.includes(INPUT.blurb), columns.text);
  for (const words of ["Ωράριο", "Επικοινωνία", "info@example.gr", "Ενημερωτικό"]) assert.ok(columns.text.includes(words), words);
  // The legal line, the no-JavaScript pages, the footer pages and the last row keep their order; the big name closes the footer.
  const order = ["Αρ. Μητρώου 12345", "<noscript>", "/about\"", "/privacy\"", FOOTER_BIG_NAME_CLASS];
  const places = order.map((words) => html.indexOf(words));
  assert.ok(places.every((place, index) => place > (index === 0 ? 0 : places[index - 1])), JSON.stringify(places));
  const band = rest.at(-1) as MarkupNode;
  assert.equal(band.attrs.class, `${FOOTER_BIG_NAME_BAND_CLASS} ${softTintClass(0)}`);
  assert.deepEqual(
    band.children.map((child) => [child.tag, child.attrs.class, child.text, child.attrs["aria-hidden"]]),
    [["p", FOOTER_BIG_NAME_CLASS, INPUT.brand.wordmark, undefined]],
  );
});

test("footer wordmark: no call link without a phone or its words, and no line without a blurb", () => {
  const noPhone = { ...WORDMARK_INPUT, contact: { ...INPUT.contact, phone: "  " } };
  for (const input of [noPhone, { ...WORDMARK_INPUT, messages: MESSAGES }]) {
    assert.equal(withClass(draw(input).footer, FOOTER_BIG_CALL_BUTTON_CLASS), undefined);
  }
  assert.equal(withClass(draw({ ...WORDMARK_INPUT, blurb: "" }).footer, FOOTER_BIG_BLURB_CLASS), undefined);
});

test("footer wordmark: the client gate's two sets of columns use the look's grid and leave the brand out", () => {
  for (const withNewsletter of [true, false]) {
    const preset = footerColumnsPreset(WORDMARK_INPUT, withNewsletter);
    const html = siteHtml(drawFramePreset(preset, "h2") as ReactElement, "el");
    const columns = parseMarkup(html).querySelector("div") as MarkupNode;
    assert.equal(columns.attrs.class, FOOTER_BIG_COLUMNS_CLASS);
    assert.ok(!html.includes(INPUT.brand.wordmark), html);
    assert.equal(html.includes("Ενημερωτικό"), withNewsletter);
  }
});
