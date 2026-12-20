import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { Children, createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionRenderer, type SectionEditorMarks, type SectionSlotProps } from "@/components/sections";
import { visibleSectionIndices } from "@/lib/content-resolve";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import el from "@/messages/el.json";

/**
 * `SectionRenderer`'s editor mode (plan 34, DESIGN §3.5): only the `/admin/preview` frame passes `editor`, and
 * then each rendered section sits in the frame's `Slot`, tagged with its RAW index (hidden sections counted),
 * keyed by its stable section key plus an epoch. Without `editor` nothing changes (the goldens pin that for
 * every public page); with it the page's HTML is the same apart from the wrappers.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const COVERAGE = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "golden", "coverage.content.json"), "utf8")));
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

/** A document whose `extras` page has its second section hidden. */
function withHidden(): Content {
  const doc = structuredClone(COVERAGE);
  const page = doc.pages.find((p) => p.slug === "extras");
  assert.ok(page && page.sections.length > 3);
  page.sections[1] = { ...page.sections[1], hidden: true };
  return doc;
}

function readersFor(doc: Content) {
  return createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
}

function renderEl(node: ReactNode): string {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

/** A stand-in for the preview's slot: a custom element that is easy to strip again. */
function TestSlot({ index, type, children }: SectionSlotProps) {
  return createElement("editor-slot", { "data-index": index, "data-type": type }, children);
}

function marksFor(doc: Content, epochs: Record<string, number> = {}): SectionEditorMarks {
  const raw = doc.pages.find((p) => p.slug === "extras")!.sections;
  const indices = visibleSectionIndices(doc, raw);
  const keys = indices.map((index) => sectionKey(raw[index]));
  return { indices, keys, epochs: keys.map((key) => epochs[key] ?? 0), Slot: TestSlot };
}

test("each rendered section is wrapped in the Slot with its raw index and type, hidden ones skipped", () => {
  const doc = withHidden();
  const readers = readersFor(doc);
  const page = readers.getPage("extras", "el")!;
  const marks = marksFor(doc);
  assert.equal(marks.indices[0], 0);
  assert.equal(marks.indices[1], 2, "raw index 1 is hidden, so the second drawn section is raw index 2");
  const html = renderEl(createElement(SectionRenderer, { sections: page.sections, locale: "el", readers, editor: marks }));
  const tagged = [...html.matchAll(/<editor-slot data-index="(\d+)" data-type="([a-z-]+)">/g)];
  assert.deepEqual(
    tagged.map((m) => Number(m[1])),
    [...marks.indices],
  );
  assert.deepEqual(
    tagged.map((m) => m[2]),
    page.sections.map((s) => s.type),
  );
});

test("the wrappers are all editor mode adds: without them the HTML is the public page's, byte for byte", () => {
  const doc = withHidden();
  const readers = readersFor(doc);
  const page = readers.getPage("extras", "el")!;
  const plain = renderEl(createElement(SectionRenderer, { sections: page.sections, locale: "el", readers }));
  const edited = renderEl(createElement(SectionRenderer, { sections: page.sections, locale: "el", readers, editor: marksFor(doc) }));
  assert.notEqual(edited, plain);
  // The header's jump target before the contact section (RS-UI-C12) is drawn by both, so the preview's skip link works too.
  const jumpTarget = '<span id="page-contact" tabindex="-1" class="sr-only"></span>';
  assert.equal(plain.split(jumpTarget).length, 2, "the public page draws the jump target once");
  assert.equal(edited.split(jumpTarget).length, 2, "the preview draws the jump target once");
  assert.equal(edited.replace(/<editor-slot[^>]*>|<\/editor-slot>/g, ""), plain);
});

/** The React keys `SectionRenderer` gives its children (it is a plain function component). */
function childKeys(element: ReactNode): string[] {
  assert.ok(isValidElement(element));
  const children = (element as ReactElement<{ children: ReactNode }>).props.children;
  return Children.toArray(children)
    .filter(isValidElement)
    .map((child) => String(child.key).replace(/^\.\$/, ""));
}

test("keys are stable: inserting a section above keeps every other section's key (no remount below)", () => {
  const doc = withHidden();
  const before = childKeys(SectionRenderer({ sections: readersFor(doc).getPage("extras", "el")!.sections, locale: "el", readers: readersFor(doc), editor: marksFor(doc) }));
  const page = doc.pages.find((p) => p.slug === "extras")!;
  page.sections.unshift({ type: "prose", props: { heading: { el: "Νέα", en: "New" }, body: { el: "Κείμενο", en: "Text" } } });
  const after = childKeys(SectionRenderer({ sections: readersFor(doc).getPage("extras", "el")!.sections, locale: "el", readers: readersFor(doc), editor: marksFor(doc) }));
  assert.equal(after.length, before.length + 1);
  assert.deepEqual(after.slice(1), before, "the old sections keep their keys after an insert above them");
  assert.ok(!before.includes(after[0]), "the new section has a key of its own");
});

test("a bumped epoch changes that one section's key (it remounts) and no other", () => {
  const doc = withHidden();
  const readers = readersFor(doc);
  const sections = readers.getPage("extras", "el")!.sections;
  const marks = marksFor(doc);
  const before = childKeys(SectionRenderer({ sections, locale: "el", readers, editor: marks }));
  const after = childKeys(SectionRenderer({ sections, locale: "el", readers, editor: marksFor(doc, { [marks.keys[2]]: 1 }) }));
  assert.equal(after.length, before.length);
  after.forEach((key, i) => (i === 2 ? assert.notEqual(key, before[i]) : assert.equal(key, before[i])));
});

test("without editor marks the keys are the public ones (type and position), as before", () => {
  const readers = readersFor(COVERAGE);
  const sections = readers.getPage("extras", "el")!.sections;
  assert.deepEqual(
    childKeys(SectionRenderer({ sections, locale: "el", readers })),
    sections.map((s, i) => `${s.type}-${i}`),
  );
});

test("the h1 goes to the first section that draws something, not to an empty first section", () => {
  const readers = readersFor(COVERAGE);
  const sections = [
    { type: "video-list", props: { title: "Κενά βίντεο", videos: [] } },
    { type: "episode-list", props: { title: "Επεισόδια", episodes: [{ title: "Ένα", description: "", date: "", href: "https://example.org/episode-1" }] } },
  ];
  const html = renderEl(createElement(SectionRenderer, { sections, locale: "el", readers }));
  assert.match(html, /<h1[^>]*>Επεισόδια<\/h1>/);
  assert.doesNotMatch(html, /<h2[^>]*>Επεισόδια<\/h2>/);
});
