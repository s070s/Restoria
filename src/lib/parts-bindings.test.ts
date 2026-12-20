import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LIST_SOURCE_FIELDS, LIST_SOURCES } from "@/lib/parts/bindings";
import { PART_ICONS } from "@/lib/parts/tokens";
import type { Part } from "@/lib/parts/schema";
import { partsTree } from "@/lib/parts/section-data";
import { listSourceItems, siteFieldValue } from "@/lib/parts/sources";
import { createReaders, type Readers } from "@/lib/readers";
import { parseContent } from "@/lib/schema";

/*
 * Data binding (plan 42 phase 2, step 3, DESIGN-PHASES-2-5 §2.6): each list source gives records of exactly its
 * whitelisted fields, from the readers in the page's language; a tree bound to them resolves to those values, and
 * a button bound to «Ραντεβού» / «Κλήση» follows the site's own actions.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const COVERAGE = join(HERE, "test-fixtures", "golden", "coverage.content.json");

function readersOf(path: string): Readers {
  const content = parseContent(JSON.parse(readFileSync(path, "utf8")));
  return createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => 0 });
}

const readers = readersOf(COVERAGE);

/** A tree whose root box holds one list of `source`, its template a box of texts bound to `fields`. */
function listTree(source: string, fields: string[]) {
  return {
    partsVersion: 1,
    root: {
      id: "root",
      kind: "box",
      children: [{ id: "list", kind: "list", props: { source }, children: [{ id: "item", kind: "box", children: fields.map((field) => ({ id: field, kind: "text", props: { text: { bind: field } } })) }] }],
    },
  };
}

/** The texts each drawn item holds, field → text. */
function itemTexts(root: Part | null): Record<string, unknown>[] {
  const list = root?.kind === "box" ? root.children?.[0] : undefined;
  if (list?.kind !== "list") return [];
  return (list.children ?? []).map((item) =>
    Object.fromEntries((item.kind === "box" ? (item.children ?? []) : []).map((part) => [part.id.replace(/-\d+$/, ""), part.kind === "text" ? part.props.text : undefined])),
  );
}

test("every list source gives records of its whitelisted fields only (plus a picture's description)", () => {
  for (const source of LIST_SOURCES) {
    if (source === "own") continue;
    const allowed = new Set<string>(LIST_SOURCE_FIELDS[source]);
    for (const record of listSourceItems(source, readers, "el")) {
      for (const key of Object.keys(record)) assert.ok(allowed.has(key) || (key.endsWith("Alt") && allowed.has(key.slice(0, -3))), `${source}.${key}`);
    }
  }
});

test("services: name, description and the service page's link, in the page's language", () => {
  for (const locale of ["el", "en"] as const) {
    const services = readers.getPractice(locale).services;
    const pages = new Map(readers.getServicePages(locale).map((page) => [page.slug, page.path]));
    assert.ok(services.length > 0);
    const drawn = itemTexts(partsTree(listTree("services", ["name", "description", "href"]), readers, locale));
    assert.deepEqual(
      drawn,
      services.map((service) => ({ name: service.name, description: service.description, href: pages.get(service.slug) })),
    );
  }
});

test("credentials: title, year and institution", () => {
  const credentials = readers.getPractice("en").credentials;
  assert.ok(credentials.length > 0);
  const drawn = itemTexts(partsTree(listTree("credentials", ["title", "year", "institution"]), readers, "en"));
  assert.deepEqual(
    drawn,
    credentials.map((credential) => ({ title: credential.title, year: credential.year === null ? undefined : String(credential.year), institution: credential.institution })),
  );
});

test("reviews: the owner-chosen reviews, else the testimonials, quote and author", () => {
  const featured = readers.getRating()?.featuredReviews ?? [];
  const expected = featured.length > 0 ? featured.map((review) => ({ quote: review.text, author: review.author })) : readers.getTestimonials("el").map((item) => ({ quote: item.quote, author: item.author }));
  assert.deepEqual(itemTexts(partsTree(listTree("reviews", ["quote", "author"]), readers, "el")), expected);
});

test("site facts: name and phone as texts; «Ραντεβού» and «Κλήση» as the site's own actions", () => {
  assert.equal(siteFieldValue("name", readers, "en"), readers.getPractice("en").doctorName);
  assert.equal(siteFieldValue("phone", readers, "el"), readers.getContact().phone);
  const tree = partsTree(
    {
      partsVersion: 1,
      root: {
        id: "root",
        kind: "box",
        children: [
          { id: "who", kind: "text", props: { text: { bind: "site.name" } } },
          { id: "book", kind: "button", props: { label: { el: "Ραντεβού", en: "Book" }, target: { bind: "site.book" } } },
        ],
      },
    },
    readers,
    "el",
  );
  const [who, book] = tree?.kind === "box" ? (tree.children ?? []) : [];
  assert.equal(who?.kind === "text" ? who.props.text : null, readers.getPractice("el").doctorName);
  assert.deepEqual(book?.kind === "button" ? book.props.target : null, { type: "action", action: "book" });
});

test("a list draws at most its limit of the site's items, and a bound field the data lacks draws nothing", () => {
  const tree = listTree("services", ["name", "group"]);
  (tree.root.children[0].props as Record<string, unknown>).limit = 1;
  const drawn = itemTexts(partsTree(tree, readers, "el"));
  assert.equal(drawn.length, 1);
  assert.equal(drawn[0].group, readers.getPractice("el").services[0].group ?? undefined);
});

test("gallery: the first photo gallery's pictures, each with its path and description (plan 53 CODE-002)", () => {
  const gallery = readers.content.pages.flatMap((page) => page.sections).find((section) => "type" in section && section.type === "photo-gallery");
  const stored = gallery && "props" in gallery ? gallery.props?.photos : undefined;
  assert.ok(Array.isArray(stored));
  const photos = (stored as { photo?: unknown; alt?: { el: string } }[]).filter((photo) => typeof photo.photo === "string" && photo.photo !== "");
  assert.ok(photos.length > 0);
  assert.deepEqual(
    listSourceItems("gallery", readers, "el"),
    photos.map((photo) => ({ src: photo.photo, alt: photo.alt?.el })),
  );
});

test("hours: Monday first, the day's name in the page's language and every range of a split shift (plan 53 CODE-003)", () => {
  const greek = listSourceItems("hours", readers, "el");
  assert.deepEqual(greek[0], { day: "Δευτέρα", times: "09:00-13:00, 17:00-20:00", closed: undefined });
  assert.deepEqual(greek[1], { day: "Τρίτη", times: "09:00-13:00", open: "09:00", close: "13:00", closed: undefined });
  assert.deepEqual(greek.at(-1), { day: "Κυριακή", times: undefined, closed: "Κλειστά" });
  assert.deepEqual(
    listSourceItems("hours", readers, "en").map((item) => item.day),
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  );
});

test("presence: every platform item fills `icon` with a part icon the icon part can draw (plan 53 CODE-011)", () => {
  const items = listSourceItems("presence", readers, "el");
  assert.ok(items.length > 0);
  for (const item of items) assert.ok((PART_ICONS as readonly unknown[]).includes(item.icon), `${String(item.platform)}: ${String(item.icon)}`);
});
