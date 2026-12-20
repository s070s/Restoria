import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { ServiceDetail } from "@/components/services/service-detail";
import { GalleryOpenButton } from "@/components/shared/gallery-open-button";
import { openForPrint } from "@/components/shared/print-open-details";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import type { ServicePage } from "@/lib/readers";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, siteHtml } from "@/lib/test-fixtures/spec-harness";
import messages from "../messages/el.json";

/**
 * UXF2-B6-D (B6-13): on paper every button is left out (`print.css`), and with it the phone number of a service page's
 * booking panel, which is drawn as an outline button link. A printed page must keep the number. The rule is selectors
 * only, so the screen markup stays as it is: this test holds the rule to the markup it has to find.
 */

const printCss = readFileSync(new URL("../app/print.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const service: ServicePage = {
  slug: "rezum",
  path: "/services/rezum",
  name: "Θεραπεία Rezūm",
  description: "Περιγραφή.",
  paragraphs: [],
  duration: null,
  image: null,
  imageUrl: null,
  imageWidth: null,
  imageHeight: null,
  imageAlt: "",
  placeholderUrl: null,
  seo: { title: undefined, description: undefined },
};
const props: ComponentProps<typeof ServiceDetail> = {
  service,
  related: [],
  homeLabel: "Αρχική",
  indexLabel: "Υπηρεσίες",
  indexHref: "/services",
  durationLabel: null,
  cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/d/x" },
  phone: { display: "+30 210 1234567", href: "tel:+302101234567" },
  labels: { breadcrumb: "Διαδρομή πλοήγησης", other: "Άλλες υπηρεσίες", bookTitle: "Κλείστε το ραντεβού σας" },
};

test("print.css keeps the phone link of a service page's booking panel as plain text, after the rule that hides buttons", () => {
  const hideRule = printCss.indexOf('[data-slot="button"],');
  const keepRule = printCss.indexOf('p.font-display + div > [data-slot="button"][href^="tel:"]');
  assert.ok(hideRule >= 0, "the rule that leaves buttons out is still there");
  assert.ok(keepRule > hideRule, "the phone link's rule comes after it and names the booking panel");
  const block = printCss.slice(keepRule, printCss.indexOf("}", keepRule));
  for (const declaration of ["display: inline;", "border: 0;", "background: none;", "padding: 0;", "color: var(--foreground);"]) {
    assert.ok(block.includes(declaration), declaration);
  }
});

test("AUD-11-h-001: a photo that opens the viewer is a button; print.css shows it as the photo, after the rule that hides buttons", () => {
  const hideRule = printCss.indexOf('[data-slot="button"],');
  const photoRule = printCss.indexOf("button[data-gallery-index] {");
  assert.ok(hideRule >= 0, "the rule that leaves buttons out is still there");
  assert.ok(photoRule > hideRule, "the photo rule comes after it");
  const block = printCss.slice(photoRule, printCss.indexOf("}", photoRule));
  for (const declaration of ["display: block;", "border: 0;", "background: none;", "padding: 0;", "cursor: auto;"]) {
    assert.ok(block.includes(declaration), declaration);
  }
  const buttonProps: ComponentProps<typeof GalleryOpenButton> = { index: 0, label: "Μεγέθυνση", frameClass: "", children: null };
  const html = renderToStaticMarkup(createElement(GalleryOpenButton, buttonProps));
  assert.match(html, /<button [^>]*data-gallery-index="0"/);
});

test("AUD-11-h-002: on paper cards, figures, quotes and footer columns are not split, and headings stay with what follows", () => {
  const keepRule = printCss.indexOf(".m-card,");
  assert.ok(keepRule >= 0, "the rule for cards starts with .m-card");
  const keepBlock = printCss.slice(keepRule, printCss.indexOf("}", keepRule));
  for (const selector of ["figure,", "blockquote,", "details,", "footer li,", "footer .grid > * {"]) {
    assert.ok(keepBlock.includes(selector), selector);
  }
  assert.ok(keepBlock.includes("break-inside: avoid;"), "break-inside: avoid;");
  const headingRule = printCss.indexOf(":is(h1, h2, h3, h4, .kicker) {");
  assert.ok(headingRule >= 0, "the rule for headings is there");
  const headingBlock = printCss.slice(headingRule, printCss.indexOf("}", headingRule));
  assert.ok(headingBlock.includes("break-after: avoid;"), "break-after: avoid;");
});

test("UXF3-C14-V (C4-02): on paper a folded answer prints its text, however the screen folds it", () => {
  const rule = printCss.indexOf(":root details::details-content");
  assert.ok(rule >= 0, "the rule names every <details> panel");
  const block = printCss.slice(rule, printCss.indexOf("}", rule));
  for (const declaration of ["content-visibility: visible !important;", "block-size: auto !important;", "transition: none !important;"]) {
    assert.ok(block.includes(declaration), declaration);
  }
});

test("UXF3-C14-V: before printing every closed <details> opens, its accordion group set aside; after printing exactly those close again", () => {
  const row = (open: boolean, name: string | null) => {
    const attributes = new Map<string, string>(name === null ? [] : [["name", name]]);
    return {
      open,
      getAttribute: (key: string) => attributes.get(key) ?? null,
      setAttribute: (key: string, value: string) => void attributes.set(key, value),
      removeAttribute: (key: string) => void attributes.delete(key),
    };
  };
  const rows = [row(true, "services-1"), row(false, "services-1"), row(false, null)];
  const restore = openForPrint(rows);
  assert.deepEqual(rows.map((item) => item.open), [true, true, true], "every row prints open");
  assert.deepEqual(rows.map((item) => item.getAttribute("name")), [null, null, null], "no group closes a row while printing");
  restore();
  assert.deepEqual(rows.map((item) => item.open), [true, false, false], "the visitor's own open row stays open, the rest close");
  assert.deepEqual(rows.map((item) => item.getAttribute("name")), ["services-1", "services-1", null], "the groups come back");
});

test("AUD-11-h-003: on paper a band left with only its heading and button links is left out; a band with text or an h1 title stays", () => {
  const selector =
    'section:has(> div > h2:first-child + div:last-child > [data-slot="button"]):not(:has(> div > h2:first-child + div:last-child > :not([data-slot="button"])))';
  const rule = printCss.indexOf(selector);
  assert.ok(rule >= 0, "the rule for a heading-only band is there");
  // A browser drops a whole rule whose selector has a :has() inside another :has() (the first fix did, AUD-11 re-audit).
  const hasStarts = [...selector.matchAll(/:has\(/g)].map((match) => (match.index ?? 0) + ":has(".length);
  for (const start of hasStarts) {
    let depth = 1;
    let end = start;
    while (depth > 0 && end < selector.length) {
      if (selector[end] === "(") depth += 1;
      if (selector[end] === ")") depth -= 1;
      end += 1;
    }
    assert.ok(!selector.slice(start, end).includes(":has("), "no :has() inside a :has()");
  }
  const block = printCss.slice(rule, printCss.indexOf("}", rule));
  assert.ok(block.includes("display: none;"), "display: none;");
  // The shape the selector needs: section > div > h2 (first child) + div (last child) holding only button links.
  const headingOnly = /^<section[^>]*><div[^>]*><h2[^>]*>[^<]*<\/h2><div[^>]*>(?:<a [^>]*data-slot="button"[^>]*>(?:(?!<\/a>).)*<\/a>)+<\/div><\/div><\/section>$/;
  const title = { title: { el: "Κλείστε ραντεβού", en: "Book an appointment" } };
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const band = (bag: Record<string, unknown>, as: "h1" | "h2") =>
    siteHtml(registry["cta-band"]({ props: resolveLocale(bag, "el"), locale: "el", as, readers }) as ReactNode, "el");
  assert.match(band(title, "h2"), headingOnly, "a band with title only matches");
  assert.doesNotMatch(band({ ...title, text: { el: "Είμαστε εδώ.", en: "We are here." } }, "h2"), headingOnly, "a band with title and text does not match");
  assert.match(band({ ...title, text: { el: "Είμαστε εδώ.", en: "We are here." } }, "h2"), /<\/h2><p /, "its paragraph stands between the h2 and the buttons");
  const pageTitle = band(title, "h1");
  assert.doesNotMatch(pageTitle, headingOnly, "a band whose title is the page's h1 does not match");
  assert.ok(!pageTitle.includes("<h2"), "the selector names an h2 only");
});

test("AUD-11-h-005: on paper gold and primary badges and step numbers print dark text in a thin ring, never white on white", () => {
  const rule = printCss.indexOf(".bg-gold.text-primary-foreground,");
  assert.ok(rule >= 0, "the rule for gold badges and step numbers is there");
  const block = printCss.slice(rule, printCss.indexOf("}", rule));
  assert.ok(block.includes('[data-slot="badge"].bg-primary {'), "primary badges share the rule");
  for (const declaration of ["background: none;", "color: var(--foreground);", "outline: 1px solid currentColor;", "outline-offset: -1px;"]) {
    assert.ok(block.includes(declaration), declaration);
  }
  // The rule's target: the class strings of the badge, the step numbers and the announcement bar still hold both classes.
  const sources = ["components/blog/post-grid.tsx", "app/[locale]/blog/[slug]/page.tsx", "lib/steps.ts", "lib/parts/style-classes.ts", "components/layout/announcement-bar.tsx"];
  for (const source of sources) {
    const text = readFileSync(new URL(`../${source}`, import.meta.url), "utf8");
    assert.ok(text.includes("bg-gold") && text.includes("text-primary-foreground"), `${source} still has bg-gold and text-primary-foreground`);
  }
});

test("the booking panel's markup is what the print rule finds: the title paragraph, then a row holding the phone as a button link", () => {
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ServiceDetail, props)));
  assert.match(html, /<p class="font-display[^"]*">Κλείστε το ραντεβού σας<\/p><div [^>]*>(?:<a [^>]*>.*?<\/a>)?<a [^>]*href="tel:\+302101234567"[^>]*data-slot="button"/);
});
