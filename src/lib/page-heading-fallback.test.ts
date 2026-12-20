import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { HEADING_TEXT_MISSING } from "@/components/sections/registry/heading-text";
import { SectionRenderer } from "@/components/sections";
import { isLocPair, resolveSections } from "@/lib/content-resolve";
import { parseContent, type Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, siteHtml } from "@/lib/test-fixtures/spec-harness";
import type { Locale } from "@/lib/types";

/*
 * Audit AUD-02-b-001 (with a-001, c-003) and d-005: every public page keeps exactly one non-empty h1. When the section that
 * opens a page has no heading text (every `{el, en}` pair of it emptied), or no section draws a heading, `SectionRenderer`
 * draws the page's own title as a visually hidden h1 (`pageTitle`); a section that has its heading changes nothing.
 */

const COVERAGE = loadContent("src/lib/test-fixtures/golden/coverage.content.json");
/** A page of the coverage document, its sections replaced by the one under test. */
const SLOT = COVERAGE.pages[0].slug;
const EMPTY = { el: "", en: "" };
const PAGE_TITLE = "Σχετικά με τον ιατρό";
const FALLBACK_H1 = `<h1 class="sr-only">${PAGE_TITLE}</h1>`;

type Entry = { type: string; props?: Record<string, unknown> };
type Bag = Record<string, unknown>;

/** The document with one page's sections replaced by `edit(sections)`. */
function withPage(content: Content, slug: string, edit: (sections: Entry[]) => Entry[]): Content {
  const copy = structuredClone(content) as unknown as { pages: { slug: string; sections: Entry[] }[] };
  const page = copy.pages.find((candidate) => candidate.slug === slug)!;
  page.sections = edit(page.sections);
  return copy as unknown as Content;
}

/** `value` with every `{el, en}` pair emptied, however deep. */
function emptiedPairs<T>(value: T): T {
  if (isLocPair(value)) return { ...EMPTY } as T;
  if (Array.isArray(value)) return value.map(emptiedPairs) as T;
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Bag).map(([key, inner]) => [key, emptiedPairs(inner)])) as T;
  }
  return value;
}

/** The page's sections drawn by `SectionRenderer`, with the page title when given. */
function pageHtml(content: Content, slug: string, pageTitle?: string, locale: Locale = "el"): string {
  const readers = fixedReaders(content);
  const sections = resolveSections(content, content.pages.find((page) => page.slug === slug)!.sections, locale);
  return siteHtml(createElement(SectionRenderer, { sections, locale, readers, ...(pageTitle === undefined ? {} : { pageTitle }) }), locale);
}

const h1s = (html: string) => [...html.matchAll(/<h1[\s>][\s\S]*?<\/h1>/g)].map((match) => match[0]);
const levelsOf = (html: string) => [...html.matchAll(/<h([1-6])[\s>]/g)].map((match) => Number(match[1]));
const visibleText = (markup: string) => markup.replace(/<[^>]*>/g, "").trim();

/** The rules of `npm run audit-headings`: one h1, and no level skipped on the way down. */
function assertOutline(html: string, where: string) {
  const levels = levelsOf(html);
  assert.equal(levels.filter((level) => level === 1).length, 1, `${where}: exactly one h1`);
  for (let index = 1; index < levels.length; index += 1) {
    assert.ok(levels[index] <= levels[index - 1] + 1, `${where}: h${levels[index - 1]} → h${levels[index]}`);
  }
}

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

/** The doctor example with its about page's first section's kicker and title emptied. */
const ABOUT_EMPTIED = withPage(DOCTOR, "about", (sections) =>
  sections.map((section, index) => (index === 0 ? { ...section, props: { ...section.props, kicker: EMPTY, title: EMPTY } } : section)),
);

test("a) an about page whose first section has no kicker and no title draws exactly one h1: the hidden page title", () => {
  const html = pageHtml(ABOUT_EMPTIED, "about", PAGE_TITLE);
  assert.deepEqual(h1s(html), [FALLBACK_H1]);
  assertOutline(html, "about");
  // A kicker alone is a paragraph on this section: the page still needs its hidden h1.
  const kickerOnly = withPage(DOCTOR, "about", (sections) => sections.map((section, index) => (index === 0 ? { ...section, props: { ...section.props, title: EMPTY } } : section)));
  assert.deepEqual(h1s(pageHtml(kickerOnly, "about", PAGE_TITLE)), [FALLBACK_H1]);
  assert.ok(html.indexOf(FALLBACK_H1) < html.indexOf("<h2"), "the hidden h1 comes before the first sub-heading");
});

test("b) a page with its heading is byte for byte the same with and without the page title", () => {
  for (const slug of ["home", "about", "contact", "privacy"]) {
    const withTitle = pageHtml(DOCTOR, slug, PAGE_TITLE);
    assert.equal(withTitle, pageHtml(DOCTOR, slug), `${slug}: pageTitle changes nothing when the heading has its text`);
    assert.ok(!withTitle.includes("sr-only\">" + PAGE_TITLE), `${slug}: no hidden h1`);
  }
  assert.equal(pageHtml(ABOUT_EMPTIED, "about"), pageHtml(ABOUT_EMPTIED, "about", ""), "a blank page title is no title");
  assert.deepEqual(h1s(pageHtml(ABOUT_EMPTIED, "about")), [], "without a page title nothing is added (the editor's preview)");
});

test("c) a hero with no name and a practice with no doctor name draws the hidden page title", () => {
  const noPracticeName = structuredClone(DOCTOR) as unknown as { practice: { doctorName: unknown } };
  noPracticeName.practice.doctorName = EMPTY;
  const content = withPage(noPracticeName as unknown as Content, "home", (sections) =>
    sections.slice(0, 1).map((section) => ({ ...section, props: { ...section.props, doctorName: EMPTY } })),
  );
  const html = pageHtml(content, "home", PAGE_TITLE);
  assert.deepEqual(h1s(html), [FALLBACK_H1]);
  assertOutline(html, "home");
  // The practice's name still saves a hero without its own.
  const named = withPage(DOCTOR, "home", (sections) => sections.slice(0, 1).map((section) => ({ ...section, props: { ...section.props, doctorName: EMPTY } })));
  assert.deepEqual(h1s(pageHtml(named, "home", PAGE_TITLE)).map(visibleText), [DOCTOR.practice.doctorName.el]);
});

test("d) a legal page with an empty title and an empty clause heading has no empty h1 or h2 and draws the hidden page title", () => {
  const content = withPage(DOCTOR, "privacy", (sections) =>
    sections.map((section) => {
      const clauses = (section.props?.sections ?? []) as { h: unknown; p: unknown }[];
      return { ...section, props: { ...section.props, title: EMPTY, sections: clauses.map((clause, index) => (index === 0 ? { ...clause, h: EMPTY } : clause)) } };
    }),
  );
  const html = pageHtml(content, "privacy", PAGE_TITLE);
  assert.ok(!/<h[1-6][^>]*>\s*<\/h[1-6]>/.test(html), "no empty heading");
  assert.deepEqual(h1s(html), [FALLBACK_H1]);
  assert.ok(html.includes("<h2"), "the other clauses keep their h2");
  assertOutline(html, "privacy");
});

const BLANK = { el: "   ", en: "   " };
const EMPTY_HEADING = /<h[1-6][^>]*>\s+<\/h[1-6]>/;

test("f) a title and a kicker of only spaces draw the hidden page title alone, with no white-space heading (AUD-03-b-001)", () => {
  const blanked = withPage(DOCTOR, "about", (sections) =>
    sections.map((section, index) => (index === 0 ? { ...section, props: { ...section.props, kicker: BLANK, title: BLANK } } : section)),
  );
  // Through parseContent, as the build, the editor's save and the Worker's draft reader read a document.
  const html = pageHtml(parseContent(blanked), "about", PAGE_TITLE);
  assert.deepEqual(h1s(html), [FALLBACK_H1]);
  assert.ok(!EMPTY_HEADING.test(html), "no heading of only white space");
  assertOutline(html, "about");
});

test("g) a services section titled with spaces draws no h1 of only white space", () => {
  const blanked = withPage(COVERAGE, "service-tiles", (sections) =>
    sections.map((section) => ({ ...section, props: { ...section.props, title: BLANK } })),
  );
  const html = pageHtml(parseContent(blanked), "service-tiles", PAGE_TITLE);
  assert.ok(!EMPTY_HEADING.test(html), "no heading of only white space");
  for (const found of h1s(html)) assert.notEqual(visibleText(found), "", "no empty h1");
});

/** The coverage document's one-section page, drawn with a page title. */
const drawn = (content: Content) => pageHtml(content, SLOT, PAGE_TITLE);

test("e) parity: every section type of the coverage document, emptied and opening a page, leaves the page one non-empty h1", () => {
  const first = new Map<string, Entry>();
  for (const page of COVERAGE.pages) {
    for (const section of page.sections as unknown as Entry[]) {
      if (section.type && !first.has(section.type)) first.set(section.type, section);
    }
  }
  assert.ok(first.size >= 20, "the coverage document holds the section types");
  const problems: string[] = [];
  for (const [type, entry] of first) {
    const emptied = { ...entry, props: emptiedPairs(entry.props ?? {}) };
    const content = withPage(COVERAGE, SLOT, () => [emptied]);
    const html = drawn(content);
    const found = h1s(html);
    if (found.length !== 1 || visibleText(found[0]) === "") problems.push(`${type}: ${found.length} h1 when its texts are emptied (add a HEADING_TEXT_MISSING entry?): ${html.slice(0, 300)}`);
    // The same holds for the section as stored (its heading drawn, or the hidden title instead, never both).
    const full = withPage(COVERAGE, SLOT, () => [entry]);
    const fullFound = h1s(drawn(full));
    if (fullFound.length !== 1 || visibleText(fullFound[0]) === "") problems.push(`${type}: ${fullFound.length} h1 with its texts`);
  }
  assert.deepEqual(problems, []);
});

test("h) a services page while the site has no service yet: the next section takes the h1 (live run 2026-12-10, a new client's first build)", () => {
  const noServices = structuredClone(DOCTOR) as unknown as { practice: { services: unknown[] } };
  noServices.practice.services = [];
  const content = noServices as unknown as Content;
  const html = pageHtml(content, "services", PAGE_TITLE);
  assertOutline(html, "services");
  assert.deepEqual(h1s(html).length, 1);
  assert.ok(!h1s(html)[0].includes("sr-only"), "a section that draws its heading opens the page, not the hidden title");
  // Nothing else on the page: the hidden page title is the h1.
  const alone = withPage(content, "services", (sections) => sections.filter((section) => section.type === "services"));
  assert.deepEqual(h1s(pageHtml(alone, "services", PAGE_TITLE)), [FALLBACK_H1]);
});
