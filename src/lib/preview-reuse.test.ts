import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { nextFrame, samePreviewSection, SECTION_ERROR_NOTICE, SectionErrorBoundary } from "@/app/admin/preview/PreviewApp";
import { PREVIEW_CONTENT, type PreviewContentMessage } from "@/app/admin/preview/protocol";
import { sameSiteContext, shareEqual } from "@/lib/preview-reuse";
import { parseContent, type Content } from "@/lib/schema";
import { renderPreview, TEST_EDITOR } from "@/lib/test-fixtures/preview-canvas";

/**
 * The preview frame keeps what did not change from one message to the next (audit 37, A-2): a keystroke in one
 * section's field redraws that section, not the whole site; and one section that cannot be drawn shows a small
 * box in its place, leaving the rest of the page (E-2).
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));

/** A fresh copy, as `postMessage` delivers it: nothing in it is the same object as before. */
const delivered = <T>(value: T): T => structuredClone(value);

function withHeroTitle(doc: Content, title: string): Content {
  const copy = delivered(doc);
  const home = copy.pages.find((page) => page.slug === "home")!;
  const first = home.sections[0];
  assert.ok("props" in first && first.props);
  home.sections[0] = { ...first, props: { ...first.props, title: { el: title, en: title } } };
  return copy;
}

function message(content: Content, overrides: Partial<PreviewContentMessage> = {}): PreviewContentMessage {
  return {
    source: PREVIEW_CONTENT,
    content,
    activePageSlug: "home",
    locale: "el",
    stagedMedia: {},
    mediaBase: null,
    publicBase: null,
    liveFonts: false,
    editor: TEST_EDITOR,
    ...overrides,
  };
}

test("shareEqual gives back the previous objects wherever the new copy is equal to them", () => {
  const prev = { a: { b: [1, 2, { c: "x" }] }, d: { e: true } };
  assert.equal(shareEqual(prev, delivered(prev)), prev, "an equal copy is the previous object itself");
  const next = delivered(prev);
  next.d.e = false;
  const shared = shareEqual(prev, next);
  assert.notEqual(shared, prev);
  assert.equal(shared.a, prev.a, "the unchanged branch is the previous object");
  assert.notEqual(shared.d, prev.d);
  assert.deepEqual(shared, next, "and the value is the new one");
  assert.notEqual(shareEqual([1, 2], [1, 2, 3]), [1, 2]);
  assert.deepEqual(shareEqual({ a: 1 }, { a: 1, b: 2 }), { a: 1, b: 2 }, "an added key is a change");
});

test("a typed letter in one section changes only that section's entry; the site context stays", () => {
  const prev = DOCTOR;
  const next = shareEqual(prev, withHeroTitle(prev, "Νέος τίτλος"));
  const before = prev.pages.find((page) => page.slug === "home")!;
  const after = next.pages.find((page) => page.slug === "home")!;
  assert.notEqual(after.sections[0], before.sections[0]);
  assert.ok(after.sections.slice(1).every((entry, index) => entry === before.sections[index + 1]), "every other section is the same object");
  assert.equal(next.theme, prev.theme);
  assert.equal(sameSiteContext(prev, next, "home"), true);
  assert.equal(sameSiteContext(prev, next, "about"), false, "the change is on another page than the one shown");
});

test("anything beyond section props is a new site context: the theme, a hidden section, a moved section", () => {
  const theme = delivered(DOCTOR);
  theme.theme.tokens = { ...theme.theme.tokens, primary: { light: "#123456", dark: "#123456" } };
  assert.equal(sameSiteContext(DOCTOR, shareEqual(DOCTOR, theme), "home"), false);

  const hidden = delivered(DOCTOR);
  const home = hidden.pages.find((page) => page.slug === "home")!;
  home.sections[1] = { ...home.sections[1], hidden: true };
  assert.equal(sameSiteContext(DOCTOR, shareEqual(DOCTOR, hidden), "home"), false);

  const moved = delivered(DOCTOR);
  const movedHome = moved.pages.find((page) => page.slug === "home")!;
  movedHome.sections.reverse();
  assert.equal(sameSiteContext(DOCTOR, shareEqual(DOCTOR, moved), "home"), false);
});

test("nextFrame: the site version moves on only for a new site context, a locale or media change", () => {
  const first = nextFrame(null, message(DOCTOR));
  assert.equal(first.siteVersion, 0);
  assert.equal(nextFrame(first, message(delivered(DOCTOR))), first, "an equal message is no change at all");

  const typed = nextFrame(first, message(withHeroTitle(DOCTOR, "Α")));
  assert.equal(typed.siteVersion, 0, "a typed letter keeps the site version");
  const home = (frame: typeof first) => frame.message.content.pages.find((page) => page.slug === "home")!;
  assert.equal(home(typed).sections[1], home(first).sections[1], "an untouched section is the same entry");

  assert.equal(nextFrame(typed, message(typed.message.content, { locale: "en" })).siteVersion, 1);
  assert.equal(nextFrame(typed, message(typed.message.content, { stagedMedia: { "content/media/a.jpg": "blob:x" } })).siteVersion, 1);
  assert.equal(nextFrame(typed, message(typed.message.content, { mediaSizes: { "content/media/a.jpg": { width: 240, height: 300 } } })).siteVersion, 1, "a photo size is media too");
});

test("a memoised section is drawn again only when its entry, the site version or its place changed", () => {
  const entry = DOCTOR.pages[0].sections[0];
  const props = {
    entry,
    section: { type: "doctor-hero", props: {} },
    index: 0,
    position: 0,
    pageHasMap: false,
    bandPosition: 0 as number | null,
    bandLast: false,
    locale: "el" as const,
    readers: {} as never,
    siteVersion: 0,
  };
  // UXF2-B6-D review (R8): a map added to or taken off the page redraws its profile links (the «Google Maps» chip).
  assert.equal(samePreviewSection(props, { ...props, pageHasMap: true }), false, "a map came onto the page");
  assert.equal(samePreviewSection(props, { ...props, section: { type: "doctor-hero", props: { x: 1 } }, readers: {} as never }), true);
  assert.equal(samePreviewSection(props, { ...props, entry: { ...entry } }), false);
  assert.equal(samePreviewSection(props, { ...props, siteVersion: 1 }), false);
  assert.equal(samePreviewSection(props, { ...props, index: 2 }), false);
  assert.equal(samePreviewSection(props, { ...props, position: 1 }), false, "no longer the page's first: its heading level changes");
  assert.equal(samePreviewSection(props, { ...props, bandPosition: 1 }), false, "its band colour changes");
  assert.equal(samePreviewSection(props, { ...props, bandPosition: null }), false, "it no longer has a band");
  assert.equal(samePreviewSection(props, { ...props, bandLast: true }), false, "it is now the page's last band");
  assert.equal(samePreviewSection(props, { ...props, frameClass: "mx-auto max-w-3xl" }), false, "its frame inside the band changes");
});

test("the preview still draws every section of the page, in its slot (the memoised slots keep the markup)", () => {
  const html = renderPreview(DOCTOR, "home");
  const slots = [...html.matchAll(/data-section-index="(\d+)"/g)].map((match) => Number(match[1]));
  assert.deepEqual(slots, DOCTOR.pages.find((page) => page.slug === "home")!.sections.map((_, index) => index));
});

test("a section that cannot be drawn shows a small box in its place (its own boundary), tried again when it changes", () => {
  assert.deepEqual(SectionErrorBoundary.getDerivedStateFromError(new Error("bad")), { error: new Error("bad") });
  const boundary = new SectionErrorBoundary({ resetToken: 1, children: createElement("p", null, "ok") });
  assert.equal(renderToStaticMarkup(boundary.render() as ReactElement), "<p>ok</p>");
  boundary.state = { error: new Error("Objects are not valid as a React child") };
  const html = renderToStaticMarkup(boundary.render() as ReactElement);
  assert.ok(html.includes(SECTION_ERROR_NOTICE));
  assert.match(html, /data-editor-chrome=""/, "the box is editor chrome: no field marks, a click selects the section");
  assert.doesNotMatch(html, /data-editor-empty/, "never hidden as an empty-section card");
});
