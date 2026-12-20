import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { resolveSectionEntry } from "./content-resolve";
import { freeformPreset } from "./parts/presets/freeform";
import type { SectionSpec } from "./field-spec";
import { specFor } from "./field-specs";
import { carryKey, sectionKey } from "./section-keys";
import { SECTION_TYPE_SET, sectionTypeLabel } from "./section-types";
import {
  duplicateSection,
  editorSectionLabel,
  editorTypeLabel,
  indexOfKey,
  insertSection,
  isSectionHidden,
  moveSection,
  removeSection,
  replacePage,
  sectionLockReason,
  ROW_TEXT_MAX,
  sectionRowLabel,
  setSectionHidden,
  updateSectionProps,
  updateSectionPropsByKey,
  canHideSection,
  type Page,
  type SectionEntry,
} from "./section-ops";
import type { Content } from "./schema";

function inline(type: string, props: Record<string, unknown> = {}): SectionEntry {
  return { type, props };
}

function pageOf(...sections: SectionEntry[]): Page {
  return { slug: "home", enabled: true, seo: null, nav: null, sections };
}

function keysOf(page: Page): string[] {
  return page.sections.map((entry) => sectionKey(entry));
}

test("sectionKey is lazy, stable per object and different per object; carryKey hands it to a replacement", () => {
  const a = inline("prose");
  const b = inline("prose");
  const key = sectionKey(a);
  assert.match(key, /^s\d+$/);
  assert.equal(sectionKey(a), key);
  assert.notEqual(sectionKey(b), key);
  const replacement = inline("prose", { heading: { el: "x", en: "" } });
  assert.equal(carryKey(a, replacement), replacement);
  assert.equal(sectionKey(replacement), key);
  // A replacement that never had a key of its own still gets the old one; the old object keeps it too.
  assert.equal(sectionKey(a), key);
});

test("keys follow sections through move, update, hide and remove, and survive undo by reference", () => {
  const page0 = pageOf(inline("doctor-hero"), inline("services"), inline("prose"));
  const [hero, services, prose] = keysOf(page0);

  const page1 = updateSectionProps(page0, 2, { heading: { el: "Ιατρείο", en: "" } });
  assert.notEqual(page1, page0);
  assert.notEqual(page1.sections[2], page0.sections[2]);
  assert.deepEqual(keysOf(page1), [hero, services, prose]);

  const page2 = moveSection(page1, 2, 0);
  assert.deepEqual(keysOf(page2), [prose, hero, services]);
  assert.equal(indexOfKey(page2, prose), 0);
  assert.equal(indexOfKey(page2, services), 2);

  const page3 = setSectionHidden(page2, 1, true);
  assert.deepEqual(keysOf(page3), [prose, hero, services]);

  const page4 = removeSection(page3, 0);
  assert.deepEqual(keysOf(page4), [hero, services]);
  assert.equal(indexOfKey(page4, prose), -1);

  // Undo restores the earlier page OBJECTS (undo-stack.ts); their entries still carry the same keys.
  assert.deepEqual(keysOf(page2), [prose, hero, services]);
  assert.deepEqual(keysOf(page0), [hero, services, prose]);
  assert.equal(indexOfKey(page0, prose), 2);
});

test("moveSection moves to the target index and leaves the other entry objects untouched", () => {
  const page = pageOf(inline("a"), inline("b"), inline("c"), inline("d"));
  const moved = moveSection(page, 0, 2);
  assert.deepEqual(
    moved.sections.map((entry) => ("type" in entry ? entry.type : "")),
    ["b", "c", "a", "d"],
  );
  assert.equal(moved.sections[2], page.sections[0]);
  assert.equal(page.sections.length, 4, "the original page is not mutated");
  assert.deepEqual(
    moveSection(page, 3, 1).sections.map((entry) => ("type" in entry ? entry.type : "")),
    ["a", "d", "b", "c"],
  );
});

test("an op that changes nothing returns the same page", () => {
  const page = pageOf(inline("a"), inline("b"));
  assert.equal(moveSection(page, 0, 0), page);
  assert.equal(moveSection(page, -1, 0), page);
  assert.equal(moveSection(page, 0, 2), page);
  assert.equal(moveSection(page, 0.5, 1), page);
  assert.equal(duplicateSection(page, 5), page);
  assert.equal(removeSection(page, 2), page);
  assert.equal(setSectionHidden(page, 0, false), page, "showing a shown section");
  assert.equal(setSectionHidden(page, 9, true), page);
  assert.equal(updateSectionProps(page, 0, page.sections[0].props as Record<string, unknown>), page);
  assert.equal(updateSectionProps(page, 3, {}), page);
});

test("insertSection clamps the position and never lets two rows share one entry object", () => {
  const page = pageOf(inline("a"), inline("b"));
  const fresh = inline("c");
  assert.deepEqual(
    insertSection(page, 1, fresh).sections.map((entry) => ("type" in entry ? entry.type : "")),
    ["a", "c", "b"],
  );
  assert.equal(insertSection(page, 1, fresh).sections[1], fresh);
  assert.equal(insertSection(page, 99, fresh).sections[2], fresh);
  assert.equal(insertSection(page, -3, fresh).sections[0], fresh);
  assert.equal(insertSection(page, Number.NaN, fresh).sections[2], fresh);

  const again = insertSection(page, 0, page.sections[1]);
  assert.notEqual(again.sections[0], page.sections[1]);
  assert.deepEqual(again.sections[0], page.sections[1]);
  assert.notEqual(sectionKey(again.sections[0]), sectionKey(again.sections[2]));
});

test("duplicateSection deep-copies the section right after it, with a new key", () => {
  const photos = [{ src: "content/media/a.jpg", alt: { el: "α", en: "a" } }];
  const page = pageOf(inline("photo-gallery", { photos }), inline("prose"));
  const next = duplicateSection(page, 0);
  assert.equal(next.sections.length, 3);
  assert.deepEqual(next.sections[1], page.sections[0]);
  assert.notEqual(next.sections[1], page.sections[0]);
  assert.notEqual((next.sections[1].props as { photos: unknown }).photos, photos, "props are cloned, not shared");
  assert.notEqual(sectionKey(next.sections[1]), sectionKey(next.sections[0]));
  assert.equal(next.sections[0], page.sections[0]);
  assert.equal(next.sections[2], page.sections[1]);
});

test("duplicateSection gives a copied freeform section element ids of its own, so the copy's placement never moves the original (ENGINE2-02)", () => {
  const element = (id: string, desktop: unknown) => ({ id, type: "text", props: { text: "x" }, layout: { desktop, tablet: null, mobile: null, animations: {} } });
  const original = inline("freeform", { elements: [element("el-a-1", { x: 0, y: 0, w: 6, h: 1 }), element("el-a-2", null)] });
  const page = pageOf(original, inline("prose"));
  const once = duplicateSection(page, 0);
  const twice = duplicateSection(once, 0);
  const elementsOf = (entry: SectionEntry) => ((entry.props as unknown as { elements: { id: string }[] }).elements);
  const idsOf = (entry: SectionEntry) => elementsOf(entry).map((each) => each.id);
  assert.deepEqual(idsOf(once.sections[0]), ["el-a-1", "el-a-2"], "the original keeps its ids (a site with one freeform section is untouched)");
  assert.deepEqual(idsOf(once.sections[1]), ["el-a-1-copy", "el-a-2-copy"]);
  assert.deepEqual(idsOf(twice.sections[1]), ["el-a-1-copy2", "el-a-2-copy2"], "a second copy does not repeat the first copy's ids");
  const everyId = twice.sections.flatMap((entry) => ("type" in entry && entry.type === "freeform" ? idsOf(entry) : []));
  assert.equal(new Set(everyId).size, everyId.length, "no two elements of the page share an id");
  // The consumer: the rules each section draws select disjoint `data-el` ids.
  const sheetOf = (entry: SectionEntry) => (freeformPreset(elementsOf(entry), { mediaUrl: () => null }, "scope")?.recipes.freeform as { styleSheet: string }).styleSheet;
  const selectors = (entry: SectionEntry) => [...sheetOf(entry).matchAll(/data-el="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(selectors(once.sections[0]).filter((id) => selectors(once.sections[1]).includes(id)), []);
  assert.equal(once.sections[0], original, "the original section is the same object");
});

test("hiding writes `hidden: true`; showing again deletes the key (nothing new stored)", () => {
  // An ordinary page: the home page keeps its last visible section.
  const page: Page = { ...pageOf(inline("prose", { body: { el: "x", en: "" } })), slug: "about" };
  const hidden = setSectionHidden(page, 0, true);
  assert.equal(isSectionHidden(hidden.sections[0]), true);
  assert.equal((hidden.sections[0] as { hidden?: boolean }).hidden, true);
  assert.deepEqual(hidden.sections[0].props, page.sections[0].props);

  const shown = setSectionHidden(hidden, 0, false);
  assert.equal(isSectionHidden(shown.sections[0]), false);
  assert.equal("hidden" in shown.sections[0], false);
  assert.deepEqual(shown.sections[0], page.sections[0]);
  assert.equal(sectionKey(shown.sections[0]), sectionKey(page.sections[0]));
  assert.equal(isSectionHidden({ type: "prose", props: {}, hidden: false } as SectionEntry), false);
});

test("«Απόκρυψη» is offered for a shown section in range; showing a hidden one again is always allowed", () => {
  const page: Page = { ...pageOf(inline("prose"), inline("about-doctor")), slug: "about" };
  assert.equal(canHideSection(page, 0), true);
  assert.equal(canHideSection(page, 1), true);
  assert.equal(canHideSection(page, 7), false, "out of range");
  // An ordinary page can hide even its last visible section: the page is then not served (page-rules), which the
  // outline says. The home and the legal pages cannot (next test).
  const oneLeft = setSectionHidden(page, 0, true);
  assert.notEqual(oneLeft, page);
  assert.equal(canHideSection(oneLeft, 1), true, "the last visible section");
  assert.equal(canHideSection(oneLeft, 0), false, "already hidden");
  const noneLeft = setSectionHidden(oneLeft, 1, true);
  assert.ok(noneLeft.sections.every(isSectionHidden));
  assert.equal(isSectionHidden(setSectionHidden(noneLeft, 0, false).sections[0]), false);
});

test("updateSectionProps writes an inline section's and a detached copy's props, never a synced block's", () => {
  const synced: SectionEntry = { $ref: "cta", mode: "synced", props: null };
  const copy: SectionEntry = { $ref: "cta", mode: "copy", props: null };
  const page = pageOf(inline("prose"), synced, copy);
  const props = { heading: { el: "Νέο", en: "" } };

  const first = updateSectionProps(page, 0, props);
  assert.equal(first.sections[0].props, props);
  assert.equal(updateSectionProps(page, 1, props), page, "a synced placement renders the shared block");
  const third = updateSectionProps(page, 2, props);
  assert.deepEqual(third.sections[2], { $ref: "cta", mode: "copy", props });
  assert.equal(sectionKey(third.sections[2]), sectionKey(copy));
});

test("updateSectionPropsByKey edits what a section renders with — a copy still borrowing its block's props gets its own", () => {
  const blocks = { cta: { type: "prose", props: { heading: { el: "Μπλοκ", en: "Block" } } } };
  const copy: SectionEntry = { $ref: "cta", mode: "copy", props: null };
  const synced: SectionEntry = { $ref: "cta", mode: "synced", props: null };
  const doc = { pages: [pageOf(inline("prose", { heading: { el: "Α", en: "" } }), synced, copy)], blocks } as unknown as Content;
  const [ownKey, syncedKey, copyKey] = keysOf(doc.pages[0]);
  const heading = (props: Record<string, unknown>) => ({ ...props, heading: { ...(props.heading as object), el: "Νέο" } });

  assert.deepEqual(resolveSectionEntry({ blocks }, copy), { type: "prose", props: blocks.cta.props }, "a copy with props: null renders the block's");
  assert.equal(resolveSectionEntry({ blocks }, { $ref: "gone", mode: "copy", props: null }), undefined);

  const edited = updateSectionPropsByKey(doc, "home", copyKey, heading);
  assert.deepEqual(edited.pages[0].sections[2].props, { heading: { el: "Νέο", en: "Block" } }, "the inline edit is kept, not dropped");
  assert.deepEqual(blocks.cta.props, { heading: { el: "Μπλοκ", en: "Block" } }, "the block itself is untouched");
  assert.deepEqual(updateSectionPropsByKey(doc, "home", ownKey, heading).pages[0].sections[0].props, { heading: { el: "Νέο", en: "" } });
  assert.equal(updateSectionPropsByKey(doc, "home", syncedKey, heading), doc, "a synced placement is edited in «Κοινές ενότητες»");
  assert.equal(updateSectionPropsByKey(doc, "home", "no-such-key", heading), doc);
  assert.equal(updateSectionPropsByKey(doc, "about", ownKey, heading), doc);
});

test("replacePage swaps the page with the same slug, and returns the same document when nothing changes", () => {
  const home = pageOf(inline("prose"));
  const about: Page = { ...pageOf(inline("about-doctor")), slug: "about" };
  const content = { pages: [home, about] } as unknown as Content;
  const nextHome = moveSection(pageOf(inline("a"), inline("b")), 0, 1);
  const replaced = replacePage(content, nextHome);
  assert.notEqual(replaced, content);
  assert.equal(replaced.pages[0], nextHome);
  assert.equal(replaced.pages[1], about);
  assert.equal(replacePage(content, home), content);
  assert.equal(replacePage(content, { ...home, slug: "missing" }), content);
});

const PROSE_SPEC: SectionSpec = {
  type: "prose",
  fields: [
    { name: "kicker", kind: "text", localized: true, inline: false, label: "Επικεφαλίδα", description: "—" },
    { name: "body", kind: "text", localized: true, multiline: true, label: "Κείμενο", description: "—" },
    { name: "link", kind: "text", localized: false, label: "Σύνδεσμος", description: "—" },
    { name: "heading", kind: "text", localized: true, label: "Τίτλος", description: "—" },
  ],
  defaults: {},
};

test("sectionRowLabel is the type label plus the first single-line inline text, per locale, truncated", () => {
  const entry = inline("prose", {
    kicker: { el: "Όχι αυτό (inline: false)", en: "" },
    body: { el: "Ούτε αυτό (multiline)", en: "" },
    link: "https://example.com",
    heading: { el: "  Ιατρείο   &  πρόσβαση ", en: "Practice & access" },
  });
  assert.equal(sectionRowLabel(entry, PROSE_SPEC, "el"), "Ελεύθερο κείμενο — Ιατρείο & πρόσβαση");
  assert.equal(sectionRowLabel(entry, PROSE_SPEC, "en"), "Ελεύθερο κείμενο — Practice & access");
  // An empty English text falls back to the Greek one, like the site does.
  const greekOnly = inline("prose", { heading: { el: "Μόνο ελληνικά", en: "" } });
  assert.equal(sectionRowLabel(greekOnly, PROSE_SPEC, "en"), "Ελεύθερο κείμενο — Μόνο ελληνικά");
  // No text, no spec or an unknown type: the type label alone (the raw type for an unknown one).
  assert.equal(sectionRowLabel(inline("prose", { heading: { el: " ", en: "" } }), PROSE_SPEC, "el"), "Ελεύθερο κείμενο");
  assert.equal(sectionRowLabel(entry, undefined, "el"), "Ελεύθερο κείμενο");
  assert.equal(sectionRowLabel(inline("mystery", { heading: { el: "x", en: "" } }), undefined, "el"), "mystery");

  const long = "Α".repeat(ROW_TEXT_MAX + 10);
  const label = sectionRowLabel(inline("prose", { heading: { el: long, en: "" } }), PROSE_SPEC, "el");
  const text = label.split(" — ")[1];
  assert.equal(text.length, ROW_TEXT_MAX);
  assert.ok(text.endsWith("…"));
});

test("a row never says its type twice: a text that repeats the type's label is passed over for the next one", () => {
  // Review round 4 of wave C: the doctor example's rows read «Υπηρεσίες — Υπηρεσίες» and «Βιογραφικό —
  // Βιογραφικό» (the kicker is the type's name), and so did the settings' caption, the handles and every announcement.
  const spec: SectionSpec = {
    type: "services",
    fields: [
      { name: "kicker", kind: "text", localized: true, label: "Υπέρτιτλος", description: "—" },
      { name: "title", kind: "text", localized: true, label: "Τίτλος", description: "—" },
    ],
    defaults: {},
  };
  const kicker = { el: "Υπηρεσίες", en: "Services" };
  assert.equal(sectionRowLabel(inline("services", { kicker, title: { el: "Τι αναλαμβάνουμε", en: "" } }), spec, "el"), "Υπηρεσίες — Τι αναλαμβάνουμε");
  assert.equal(sectionRowLabel(inline("services", { kicker }), spec, "el"), "Υπηρεσίες", "nothing more to say: the label alone");
  assert.equal(sectionRowLabel(inline("services", { kicker: { el: " υπηρεσίες ", en: "" }, title: kicker }), spec, "el"), "Υπηρεσίες", "whatever the case or the spaces");
  assert.equal(sectionRowLabel(inline("services", { kicker }), spec, "en"), "Υπηρεσίες — Services", "another language's word is not a repeat");
  // A block placement is named by its block, so its type's name is still news.
  const blocks = { koino: { type: "services", props: { kicker, title: { el: "Τι αναλαμβάνουμε", en: "" } } } };
  assert.equal(sectionRowLabel({ $ref: "koino", mode: "synced", props: null }, spec, "el", blocks), "Κοινή ενότητα «koino» (συγχρονισμένη) — Τι αναλαμβάνουμε");

  // On the example itself, no row of any page repeats its type.
  const doc = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")) as Content;
  const rows = doc.pages.flatMap((page) => page.sections.map((entry) => sectionRowLabel(entry, specFor(resolveSectionEntry(doc, entry)?.type ?? ""), "el", doc.blocks)));
  assert.ok(rows.length >= 15);
  for (const row of rows) {
    const [type, text] = row.split(" — ");
    assert.notEqual(text?.toLocaleLowerCase("el"), type.toLocaleLowerCase("el"), row);
  }
  assert.ok(rows.includes("Βιογραφικό — Βιογραφικό & καριέρα"), "the CV row reads by its title");
});

test("every section of the doctor example has a Greek name in the editor", () => {
  const typesOf = (file: string) => {
    const doc = JSON.parse(readFileSync(resolve(process.cwd(), file), "utf8")) as { pages: { sections: { type?: string }[] }[] };
    return [...new Set(doc.pages.flatMap((page) => page.sections.flatMap((section) => (section.type ? [section.type] : []))))];
  };
  for (const type of typesOf("content/examples/doctor.content.json")) {
    const label = editorTypeLabel(type);
    assert.notEqual(label, type, `${type} is listed under its raw key`);
    assert.match(label, /\p{Script=Greek}/u, type);
    assert.equal(sectionRowLabel(inline(type), specFor(type), "el"), label, "the outline row reads it");
    assert.equal(editorSectionLabel({ type }), label);
  }
  assert.equal(editorTypeLabel("prose"), sectionTypeLabel("prose"));
  assert.equal(editorTypeLabel("mystery"), "mystery", "an unknown type still gets a row, under its key");
  // A type no registry has that a hand-edited document still holds gets a row under its key, never a crash.
  assert.equal(editorTypeLabel("retired-type"), "retired-type");
  assert.ok(!SECTION_TYPE_SET.has("retired-type"));
  assert.equal(editorSectionLabel({ $ref: "cta", mode: "synced" }), "Κοινή ενότητα «cta» (συγχρονισμένη)");
});

test("sectionRowLabel names a block placement and reads the block's text (or a copy's own)", () => {
  const blocks = { cta: { type: "prose", props: { heading: { el: "Κλείστε ραντεβού", en: "" } } } };
  const synced: SectionEntry = { $ref: "cta", mode: "synced", props: null };
  assert.equal(
    sectionRowLabel(synced, PROSE_SPEC, "el", blocks),
    "Κοινή ενότητα «cta» (συγχρονισμένη) — Κλείστε ραντεβού",
  );
  const copy: SectionEntry = { $ref: "cta", mode: "copy", props: { heading: { el: "Δικό μου", en: "" } } };
  assert.equal(sectionRowLabel(copy, PROSE_SPEC, "el", blocks), "Κοινή ενότητα «cta» (ανεξάρτητο αντίγραφο) — Δικό μου");
  const unseeded: SectionEntry = { $ref: "cta", mode: "copy", props: null };
  assert.equal(sectionRowLabel(unseeded, PROSE_SPEC, "el", blocks), "Κοινή ενότητα «cta» (ανεξάρτητο αντίγραφο) — Κλείστε ραντεβού");
  assert.equal(sectionRowLabel(synced, PROSE_SPEC, "el"), "Κοινή ενότητα «cta» (συγχρονισμένη)");
});

test("the last visible section of the home or a legal page can be neither deleted nor hidden; other pages are free", () => {
  for (const slug of ["home", "privacy", "terms", "cookies"]) {
    const only: Page = { ...pageOf(inline("prose")), slug };
    assert.ok(sectionLockReason(only, 0), slug);
    assert.equal(removeSection(only, 0), only, slug);
    assert.equal(canHideSection(only, 0), false, slug);
    assert.equal(setSectionHidden(only, 0, true), only, slug);

    // A second visible section frees both; a hidden one never counts as visible, so the shown one stays locked.
    const two: Page = { ...pageOf(inline("prose"), inline("about-doctor")), slug };
    assert.equal(sectionLockReason(two, 0), null, slug);
    assert.equal(removeSection(two, 0).sections.length, 1, slug);
    assert.equal(canHideSection(two, 1), true, slug);
    const oneHidden = setSectionHidden(two, 0, true);
    assert.notEqual(oneHidden, two, slug);
    assert.ok(sectionLockReason(oneHidden, 1), slug);
    assert.equal(removeSection(oneHidden, 1), oneHidden, slug);
    assert.equal(sectionLockReason(oneHidden, 0), null, "the hidden section can go");
    assert.equal(removeSection(oneHidden, 0).sections.length, 1, slug);
    assert.equal(isSectionHidden(setSectionHidden(oneHidden, 0, false).sections[0]), false, "showing is always allowed");
  }
  const ordinary: Page = { ...pageOf(inline("prose")), slug: "about" };
  assert.equal(sectionLockReason(ordinary, 0), null);
  assert.equal(removeSection(ordinary, 0).sections.length, 0);
  assert.equal(canHideSection(ordinary, 0), true);
  assert.equal(sectionLockReason(ordinary, 5), null, "out of range");
});
