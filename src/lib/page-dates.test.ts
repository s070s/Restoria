import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { readPageDatesFile, writePageDatesFile } from "@/lib/page-dates-file";
import {
  PAGE_DATES_PATH,
  pageHashes,
  pageLastModified,
  parsePageDates,
  serializePageDates,
  updatePageDates,
  type PageDates,
} from "@/lib/page-dates";
import { parseContent, type Content } from "@/lib/schema";

/** SEO-15: the sitemap's `<lastmod>` comes from a ledger of per-page content hashes, moved only by a real change. */

type Doc = Record<string, any>;
const EXAMPLE: Doc = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));

/** The doctor example, edited by `edit`, parsed. */
function contentOf(edit: (doc: Doc) => void = () => {}): Content {
  const doc = structuredClone(EXAMPLE);
  edit(doc);
  return parseContent(doc);
}

const DAY_ONE = "2026-11-01";
const DAY_TWO = "2026-11-16";

/** A ledger in which every page of `content` changed on DAY_ONE. */
function ledgerOf(content: Content): PageDates {
  const first = updatePageDates(null, content, DAY_ONE);
  return { ...first, pages: Object.fromEntries(Object.entries(first.pages).map(([key, page]) => [key, { ...page, date: DAY_ONE }])) };
}

/** The page keys whose date moved to DAY_TWO after publishing `after` on top of the ledger of `before`. */
function movedPages(before: Content, after: Content): string[] {
  const updated = updatePageDates(ledgerOf(before), after, DAY_TWO);
  return Object.entries(updated.pages)
    .filter(([, page]) => page.date === DAY_TWO)
    .map(([key]) => key)
    .sort();
}

const firstService = (doc: Doc) => doc.practice.services[0];
const SERVICE_KEY = `services/${EXAMPLE.practice.services[0].slug}`;

test("every served page has a hash: the enabled pages and each service page, none for a disabled page", () => {
  const keys = Object.keys(pageHashes(contentOf())).sort();
  assert.ok(keys.includes("home") && keys.includes("contact") && keys.includes(SERVICE_KEY));
  assert.equal(keys.length, EXAMPLE.pages.filter((page: Doc) => page.enabled !== false).length + EXAMPLE.practice.services.length);
  const off = Object.keys(pageHashes(contentOf((doc) => { doc.pages.find((page: Doc) => page.slug === "gallery").enabled = false; })));
  assert.ok(!off.includes("gallery"));
});

test("no ledger yet: every page is recorded with no date, so the sitemap says nothing until a page changes", () => {
  const content = contentOf();
  const first = updatePageDates(null, content, DAY_ONE);
  assert.deepEqual(Object.keys(first.pages).sort(), Object.keys(pageHashes(content)).sort());
  assert.ok(Object.values(first.pages).every((page) => page.date === null));
  assert.deepEqual(pageLastModified(first, content), {});
  assert.deepEqual(pageLastModified(null, content), {});
});

test("unchanged content keeps every date, in the same bytes", () => {
  const content = contentOf();
  const ledger = ledgerOf(content);
  const again = updatePageDates(ledger, content, DAY_TWO);
  assert.deepEqual(again, ledger);
  assert.equal(serializePageDates(again), serializePageDates(ledger));
  assert.ok(Object.values(pageLastModified(ledger, content)).every((date) => date === DAY_ONE));
});

test("editing a service's body moves only that service's page", () => {
  const before = contentOf();
  const after = contentOf((doc) => { firstService(doc).body = { el: "Νέο κείμενο.", en: "New text." }; });
  assert.deepEqual(movedPages(before, after), [SERVICE_KEY]);
});

test("editing a service's name or description also moves the pages that draw its card", () => {
  const before = contentOf();
  const renamed = contentOf((doc) => { firstService(doc).name = { el: "Άλλο όνομα", en: "Other name" }; });
  const moved = movedPages(before, renamed);
  assert.ok(moved.includes(SERVICE_KEY) && moved.includes("home") && moved.includes("services"), moved.join(", "));
  const described = contentOf((doc) => { firstService(doc).description = { el: "Άλλη περιγραφή.", en: "Other description." }; });
  assert.ok(movedPages(before, described).includes("services"));
  assert.ok(!movedPages(before, renamed).includes("privacy"), "a legal page draws no service");
});

test("the header, the footer and the menu are not a page's content", () => {
  const before = contentOf();
  const after = contentOf((doc) => {
    doc.site.footer.blurb = { el: "Άλλη γραμμή.", en: "Another line." };
    doc.pages.find((page: Doc) => page.slug === "about").nav = { label: { el: "Για μας", en: "About us" }, order: 9, area: "header", group: null };
  });
  assert.deepEqual(movedPages(before, after), []);
});

test("a page's own text moves only that page; a new page has today's date; a removed page is dropped", () => {
  const before = contentOf();
  const edited = contentOf((doc) => {
    doc.pages.find((page: Doc) => page.slug === "privacy").sections[0].props.title = { el: "Νέος τίτλος", en: "New title" };
  });
  assert.deepEqual(movedPages(before, edited), ["privacy"]);

  const withoutGallery = contentOf((doc) => { doc.pages = doc.pages.filter((page: Doc) => page.slug !== "gallery"); });
  assert.ok(!("gallery" in updatePageDates(ledgerOf(before), withoutGallery, DAY_TWO).pages));
  const ledgerWithoutGallery = ledgerOf(withoutGallery);
  const added = updatePageDates(ledgerWithoutGallery, before, DAY_TWO);
  assert.equal(added.pages.gallery.date, DAY_TWO, "a page the ledger has not seen is new today");
  assert.equal(added.pages.home.date, DAY_ONE);
});

test("the contact details move the pages that draw them, not a legal page", () => {
  const before = contentOf();
  const after = contentOf((doc) => { doc.contact.phone = "210 000 0000"; });
  const moved = movedPages(before, after);
  assert.ok(moved.includes("contact"), moved.join(", "));
  assert.ok(!moved.includes("privacy") && !moved.includes("gallery"));
});

test("the sitemap vouches only for a page whose content is the ledger's: an outrun ledger prints no date", () => {
  const before = contentOf();
  const ledger = ledgerOf(before);
  const after = contentOf((doc) => { firstService(doc).body = { el: "Άλλο.", en: "Else." }; });
  const dates = pageLastModified(ledger, after);
  assert.ok(!(SERVICE_KEY in dates), "this service changed after the last publish: no date rather than a wrong one");
  assert.equal(dates.home, DAY_ONE);
});

test("the ledger file: none, or a broken one, is no ledger; a written one is read back; an unchanged one is not written again", () => {
  const root = mkdtempSync(join(tmpdir(), "page-dates-"));
  try {
    assert.equal(readPageDatesFile(root), null, "no file");
    const ledger = updatePageDates(null, contentOf(), DAY_ONE);
    assert.equal(writePageDatesFile(root, ledger), true);
    assert.deepEqual(readPageDatesFile(root), ledger);
    assert.equal(writePageDatesFile(root, ledger), false, "the same ledger leaves the file alone");
    // A checkout with Windows line endings is the same ledger.
    writeFileSync(join(root, PAGE_DATES_PATH), serializePageDates(ledger).replace(/\n/g, "\r\n"));
    assert.equal(writePageDatesFile(root, ledger), false);
    writeFileSync(join(root, PAGE_DATES_PATH), "{ not json");
    assert.equal(readPageDatesFile(root), null, "a broken file says nothing, it does not stop the build");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the ledger file is read back from what was written; anything else is no ledger", () => {
  const ledger = updatePageDates(null, contentOf(), DAY_ONE);
  assert.deepEqual(parsePageDates(JSON.parse(serializePageDates(ledger))), ledger);
  const text = serializePageDates(ledger);
  assert.ok(text.endsWith("\n") && !text.includes("\r"));
  for (const bad of [null, "x", [], {}, { version: 2, pages: {} }, { version: 1 }, { version: 1, pages: { home: { hash: "", date: null } } }, { version: 1, pages: { home: { hash: "a", date: "yesterday" } } }]) {
    assert.equal(parsePageDates(bad), null, JSON.stringify(bad));
  }
});
