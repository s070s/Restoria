import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionSlot } from "@/app/admin/preview/preview-overlay";
import { drawPreset, PartsSection } from "@/components/parts/parts-section";
import { PostGrid } from "@/components/blog/post-grid";
import { registry, renderSection, SectionRenderer, type SectionEditorMarks } from "@/components/sections";
import { withImageMotion } from "@/components/shared/image-motion";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { ServiceDetail } from "@/components/services/service-detail";
import { mediaOriginalUrl } from "@/lib/media-optimize";
import { ROW_ITEM_CLASS } from "@/lib/parts/style-classes";
import { fromLegacy } from "@/lib/animation/legacy";
import { needsAnimationPlays } from "@/lib/animation/resolve";
import { ComponentAnimations, ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS, type Animation } from "@/lib/animation/schema";
import { resolveSections, visibleSectionIndices } from "@/lib/content-resolve";
import { normalizeFreeformElement } from "@/lib/freeform-element";
import { NO_SITE_DATA, withSiteMotion, type PartsData } from "@/lib/parts/parts-data";
import { freeformPreset } from "@/lib/parts/presets/freeform";
import { resolvePartTree, type PartsSources } from "@/lib/parts/resolve";
import { partsData } from "@/lib/parts/section-data";
import { Part } from "@/lib/parts/schema";
import { createReaders } from "@/lib/readers";
import { parseContent, type BlogIndexEntry, type Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import en from "@/messages/en.json";
import el from "@/messages/el.json";

/*
 * RS-ANIM-02, FR-002, FR-007 and FR-009: what the server writes. Content that sets nothing writes no `data-ra-*` and no `--ra-*` and
 * keeps today's `PartsData` keys (rule 28); an old preset and its mapped value draw the same HTML (5.3); a section's context, its own
 * entrance and the site's component kinds reach the drawing points of the 4.3 table; an off section writes nothing. Effect ids come
 * from `src/lib/animation/` (a test file is scanned by Tailwind like any source).
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const COVERAGE = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "golden", "coverage.content.json"), "utf8")));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

const [, ENTER_FADE, ENTER_SLIDE] = ENTER_EFFECTS;
const [, HOVER_LIFT, HOVER_SCALE_UP] = HOVER_EFFECTS;
const [, PLAY_PULSE] = PLAY_EFFECTS;
const [, FOLLOW_FADE] = FOLLOW_EFFECTS;

/** A class word joined from its parts: Tailwind scans this test like any source, and a word spelled here that no site source uses would add a rule to every site's CSS. */
const classWord = (...parts: string[]) => parts.join("-");

const intl = (locale: "el" | "en") => ({ locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} }) as unknown as ComponentProps<typeof NextIntlClientProvider>;
const inIntl = (node: ReactNode, locale: "el" | "en" = "el") => renderToStaticMarkup(createElement(NextIntlClientProvider, intl(locale), node));

function readersOf(doc: Content) {
  return createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
}

function renderPage(doc: Content, slug: string, editor?: SectionEditorMarks): string {
  const readers = readersOf(doc);
  const page = readers.getPage(slug, "el");
  assert.ok(page, slug);
  return inIntl(createElement(SectionRenderer, { sections: page.sections, locale: "el", readers, editor }));
}

/** The document with a change made on a copy. */
function changed(doc: Content, change: (copy: Content) => void): Content {
  const copy = structuredClone(doc);
  change(copy);
  return copy;
}

function page(doc: Content, slug: string) {
  const found = doc.pages.find((candidate) => candidate.slug === slug);
  assert.ok(found, slug);
  return found;
}

/** Every opening tag of `name` in `html`. */
const tagsOf = (html: string, name: string) => html.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];
/** The `index`-th opening tag of `name`; the test fails when there is none. */
function tagAt(html: string, name: string, index = 0): string {
  const found = tagsOf(html, name)[index];
  assert.ok(found, `no <${name}> number ${index} in ${html.slice(0, 200)}`);
  return found;
}
const hasClass = (tag: string, word: string) => new RegExp(`class="[^"]*(^|[\\s"])${word.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&")}([\\s"]|$)`).test(tag) || tag.split(/[\s"=]/).includes(word);

test("rule 28: content that sets no animation writes no data-ra-* and no --ra-*, on every page of the coverage document and of the doctor example", () => {
  for (const doc of [COVERAGE, DOCTOR]) {
    for (const { slug } of doc.pages.filter((candidate) => candidate.enabled !== false)) {
      const html = renderPage(doc, slug);
      assert.ok(!html.includes("data-ra-"), `${slug}: data-ra-`);
      assert.ok(!html.includes("--ra-"), `${slug}: --ra-`);
    }
  }
});

test("rule 28: partsData keeps exactly today's keys for a site that sets nothing, and adds components and section only when set", () => {
  // UXF-09 added contactEmail and contactPhone (what a form that cannot send offers instead).
  const TODAY = ["actions", "calcom", "contactEmail", "contactPhone", "deliveryEnabled", "formDefinition", "locale", "mediaDimensions", "mediaUrl", "siteMapUrl", "turnstileSiteKey"];
  assert.deepEqual(Object.keys(partsData(readersOf(COVERAGE), "el")).sort(), TODAY);
  assert.deepEqual(Object.keys(partsData(readersOf(COVERAGE), "el", undefined)).sort(), TODAY);
  const withKinds = changed(COVERAGE, (copy) => {
    copy.theme.motion = { components: { button: { hover: { effect: HOVER_LIFT } } } };
  });
  assert.deepEqual(Object.keys(partsData(readersOf(withKinds), "el")).sort(), [...TODAY, "components"].sort());
  assert.deepEqual(Object.keys(partsData(readersOf(withKinds), "el", { off: true })).sort(), [...TODAY, "components", "section"].sort());
  assert.deepEqual(Object.keys(partsData(readersOf(COVERAGE), "el", { stillOn: { phone: true } })).sort(), [...TODAY, "section"].sort());
  assert.equal(withSiteMotion(NO_SITE_DATA, {}), NO_SITE_DATA, "neither set: the very same data");
  assert.deepEqual(Object.keys(withSiteMotion(NO_SITE_DATA, { components: { image: { follow: { effect: FOLLOW_FADE } } } })), [...Object.keys(NO_SITE_DATA), "components"]);
});

test("renderSection hands an entry the section context only when the section sets `motion` or an animation with stillOn / reducedMotion (4.3)", () => {
  const readers = readersOf(COVERAGE);
  const seen: string[][] = [];
  registry["anim-probe"] = (input) => {
    seen.push(Object.keys(input).sort());
    return createElement("i", { "data-section": JSON.stringify((input as { section?: unknown }).section ?? null) });
  };
  try {
    const drawn = (section: Parameters<typeof renderSection>[0]) => inIntl(renderSection(section, 1, "el", readers) as ReactNode);
    const base = ["as", "locale", "props", "readers"];
    assert.ok(drawn({ type: "anim-probe", props: {} }).includes("data-section=\"null\""));
    assert.deepEqual(seen.at(-1), base);
    drawn({ type: "anim-probe", props: {}, motion: "off" });
    assert.deepEqual(seen.at(-1), [...base, "section"]);
    assert.ok(drawn({ type: "anim-probe", props: {}, motion: "off" }).includes("{&quot;off&quot;:true}"));
    drawn({ type: "anim-probe", props: {}, animation: { stillOn: { phone: true } } });
    assert.deepEqual(seen.at(-1), [...base, "section"]);
    drawn({ type: "anim-probe", props: {}, animation: { reducedMotion: "fade" } });
    assert.deepEqual(seen.at(-1), [...base, "section"]);
    drawn({ type: "anim-probe", props: {}, animation: { enter: { effect: ENTER_FADE } } });
    assert.deepEqual(seen.at(-1), base, "an entrance alone hands nothing down");
    drawn({ type: "anim-probe", props: {} }, );
    assert.deepEqual(seen.at(-1), base);
  } finally {
    delete registry["anim-probe"];
  }
});

test("a section's own entrance sits on a display:contents wrapper with its attributes and data-ra-scope; an off section never gets one (6.1)", () => {
  const doc = changed(COVERAGE, (copy) => {
    page(copy, "extras").sections[0] = { ...page(copy, "extras").sections[0], animation: { enter: { effect: ENTER_SLIDE, distance: 40, items: true }, stillOn: { phone: true } } } as never;
  });
  const html = renderPage(doc, "extras");
  const wrapper = '<div class="contents" data-ra-enter="slide" data-ra-items="" data-ra-still="phone" data-ra-scope="section" style="--ra-enter-y:40px">';
  assert.equal(html.split(wrapper).length - 1, 1);
  const plain = renderPage(COVERAGE, "extras");
  // A page with a scroll entrance also draws the entrance script (RS-ANIM-03): it adds a child to the page's fragment, which renumbers the
  // generated ids (`useId`) of the sections, so those are compared by shape; the script itself draws no markup.
  const sameIds = (text: string) => text.replace(/_R_[0-9a-z]+_/g, "_R_#_");
  assert.equal(sameIds(html).length, sameIds(plain).length + wrapper.length + "</div>".length, "the wrapper's two tags are the only addition");
  assert.ok(!html.includes('data-ra-state'), "no state is ever server-written (rule 17)");
  const off = changed(doc, (copy) => {
    (page(copy, "extras").sections[0] as { motion?: "off" }).motion = "off";
  });
  const offHtml = renderPage(off, "extras");
  assert.ok(!offHtml.includes("data-ra-"), "an off section writes no data-ra-* at all");
  assert.ok(offHtml.includes('<div data-motion="off" class="contents">'));
});

test("the entrance script is drawn once, and only on a page that holds a scroll entrance: a load entrance and a page without keep the tree they had (RS-ANIM-03, FR-006)", () => {
  const withEntrance = (enter: object) =>
    changed(COVERAGE, (copy) => {
      page(copy, "extras").sections[0] = { ...page(copy, "extras").sections[0], animation: { enter } } as never;
    });
  const plain = renderPage(COVERAGE, "extras");
  const scroll = renderPage(withEntrance({ effect: ENTER_SLIDE }), "extras");
  const load = renderPage(withEntrance({ effect: ENTER_SLIDE, trigger: "load" }), "extras");
  const bytes = (html: string) => html.length - plain.length;
  const wrapperOf = (html: string) => html.slice(html.indexOf('<div class="contents"'), html.indexOf(">", html.indexOf('<div class="contents"')) + 1).length + "</div>".length;
  assert.equal(bytes(load), wrapperOf(load), "a load entrance writes its wrapper only: the same ids, so the same bytes besides it");
  const sameIds = (html: string) => html.replace(/_R_[0-9a-z]+_/g, "_R_#_");
  assert.notEqual(sameIds(scroll), scroll, "the page has generated ids to compare");
  assert.notEqual(scroll.slice(scroll.indexOf("_R_")), load.slice(load.indexOf("_R_")), "a scroll entrance adds the script to the page's fragment, which renumbers the ids");
  const source = readFileSync("src/components/sections/index.tsx", "utf8");
  assert.equal(source.match(/<AnimationRuntime \/>/g)?.length, 1, "drawn at one place");
  assert.ok(source.includes("needsAnimationRuntime([...sections, ...popups.map((popup) => popup.section)], readers.getContent().blocks)"), "the page's sections and its pop-ups");
  assert.equal(source.match(/<AnimationPlays \/>/g)?.length, 1, "the play script is drawn at one place, from the sections, pop-ups and the site's kinds");
  assert.ok(source.includes("needsAnimationPlays([...sections, ...popups.map((popup) => popup.section)], readers.getContent().blocks, readers.getContent().theme)"));
});

test("content-resolve copies a section's animation only when the entry sets one (FR-002)", () => {
  const animation = { enter: { effect: ENTER_FADE }, stillOn: { phone: true } };
  const doc = changed(COVERAGE, (copy) => {
    page(copy, "extras").sections[1] = { ...page(copy, "extras").sections[1], animation } as never;
  });
  const resolved = resolveSections(doc, page(doc, "extras").sections, "el");
  assert.deepEqual(resolved[1].animation, animation);
  assert.deepEqual(resolved.map((section) => Object.hasOwn(section, "animation")), resolved.map((_, index) => index === 1));
  const plain = resolveSections(COVERAGE, page(COVERAGE, "extras").sections, "el");
  assert.ok(plain.every((section) => !Object.hasOwn(section, "animation")), "a document that sets none resolves exactly as before");
});

test("the editor's preview slot carries the same wrapper attributes as the site (6.1, preview-overlay)", () => {
  const doc = changed(COVERAGE, (copy) => {
    page(copy, "extras").sections[0] = { ...page(copy, "extras").sections[0], animation: { enter: { effect: ENTER_FADE, duration: 500 } } } as never;
  });
  const raw = page(doc, "extras").sections;
  const indices = visibleSectionIndices(doc, raw);
  const html = renderPage(doc, "extras", { indices, keys: indices.map((index) => sectionKey(raw[index])), Slot: SectionSlot });
  assert.match(html, /<div data-section-index="0" data-section-type="prose"[^>]*data-ra-enter="fade"[^>]*data-ra-scope="section" style="display:contents;--ra-enter-dur:500ms">/);
  assert.equal((html.match(/data-ra-enter=/g) ?? []).length, 1, "only the section that sets one");
});

test("withImageMotion writes the attributes and custom properties onto the <img> itself, inside or outside a <picture>, and leaves ResponsiveImage and an unset image as they are", () => {
  const motion = { attributes: { "data-ra-follow": FOLLOW_FADE }, style: { "--ra-follow-i": "0.4" } };
  const plainImage = createElement(ResponsiveImage, { src: null, url: "/a.jpg", alt: "x" });
  const plain = renderToStaticMarkup(withImageMotion(plainImage, motion));
  assert.match(plain, /<img [^>]*style="--ra-follow-i:0.4"[^>]*data-ra-follow="fade"/);
  const pictureImage = createElement(ResponsiveImage, { src: "content/media/a.jpg", url: mediaOriginalUrl("content/media/a.jpg"), alt: "x", width: 800, fill: true });
  const picture = renderToStaticMarkup(withImageMotion(pictureImage, motion));
  assert.match(picture, /<picture style="display:contents">.*<img [^>]*data-ra-follow="fade"/);
  assert.match(picture, /position:absolute[^"]*;--ra-follow-i:0.4/, "the fill style keeps its own declarations");
  assert.equal((picture.match(/<source /g) ?? []).length, 2, "the picture's sources stay");
  assert.equal(withImageMotion(plainImage, null), plainImage, "an image that sets none comes back as the very same element");
  assert.ok(!renderToStaticMarkup(plainImage).includes("data-ra"));
  const keyed = withImageMotion(createElement(ResponsiveImage, { key: "k", src: null, url: "/a.jpg", alt: "x" }), motion);
  assert.ok(isValidElement(keyed) && keyed.key === "k", "the part's key is kept");
  assert.equal(withImageMotion(createElement(ResponsiveImage, { src: null, url: null, alt: "x" }), motion), null, "an image with no URL draws nothing, with or without motion");
});

// ---- the parts drawers -------------------------------------------------------------------------------------------------------

const DATA: PartsData = {
  locale: "en",
  mediaUrl: (path) => (typeof path === "string" && path ? `/media/${path.replace("content/media/", "")}` : null),
  mediaDimensions: () => null,
  actions: { book: null, call: null },
  formDefinition: () => null,
  turnstileSiteKey: null,
  deliveryEnabled: false,
  siteMapUrl: null,
  calcom: { username: null, eventType: null },
};
const NO_SOURCES: PartsSources = { component: () => null, listItems: () => [], siteValue: () => undefined };

function draw(root: unknown, data: PartsData = DATA): string {
  const tree = resolvePartTree(Part.parse(root), NO_SOURCES);
  return inIntl(createElement(PartsSection, { tree, as: "h2", data }), "en");
}

const box = (style: object, children: unknown[] = [{ id: "t", kind: "text", props: { text: "Hi" } }]) => ({ id: "b", kind: "box", style, children });
const image = (style: object) => ({ id: "i", kind: "image", props: { src: "content/media/a.jpg", alt: "A" }, style });
const link = { type: "link", href: "/contact" };
const button = (style?: object, icon?: string) => ({ id: "btn", kind: "button", props: { label: "Call", target: link, ...(icon ? { icon } : {}) }, ...(style ? { style } : {}) });

test("5.3 identity: a box and an image drawn from an old preset or from the mapped animation are the same HTML (hover lift and glow, the box's fade-in)", () => {
  for (const hover of ["lift", "glow"] as const) {
    const mapped = fromLegacy("box", { hover });
    assert.equal(draw(box({ animation: mapped })), draw(box({ hover })), `box ${hover}`);
    assert.notEqual(draw(box({ hover })), draw(box({})), `box ${hover}: the class really is there`);
    assert.equal(draw(image({ animation: fromLegacy("image", { hover }) })), draw(image({ hover })), `image ${hover}`);
  }
  const reveal = fromLegacy("box", { reveal: "fade-in" });
  assert.equal(draw(box({ animation: reveal })), draw(box({ reveal: "fade-in" })), "the box's fade-in is the same Reveal");
  assert.notEqual(draw(box({ reveal: "fade-in" })), draw(box({})));
  assert.equal(draw(box({ animation: fromLegacy("box", { hover: "lift", reveal: "fade-in" }) })), draw(box({ hover: "lift", reveal: "fade-in" })));
  // the image's fade-in, stored but never drawn before RS-ANIM-03 (design 0.18), is drawn like a box's: a Reveal around the picture
  assert.equal(draw(image({ animation: fromLegacy("image", { reveal: "fade-in" }) })), draw(image({ reveal: "fade-in" })));
  assert.equal(draw(image({ reveal: "fade-in" })), `<div>${draw(image({}))}</div>`, "the picture inside a Reveal");
  assert.equal(draw(image({ reveal: "none" })), draw(image({})), "«none» draws no Reveal");
});

test("L6: a picture with a fade-in in a row hands the row item place to the block around it", () => {
  const row = (child: object) => ({ id: "row", kind: "box", props: { layout: "stack-h" }, children: [child] });
  const html = draw(row(image({ reveal: "fade-in" })));
  assert.ok(html.includes(`<div class="${ROW_ITEM_CLASS}"><img`), "the Reveal carries the row item class");
  assert.ok(!draw(row(image({}))).includes(`<div class="${ROW_ITEM_CLASS}"><img`), "without a fade-in nothing is wrapped");
});

test("a value that is not an old preset is drawn with attributes, and the old keys beside it are ignored (4.2)", () => {
  const lift = { effect: HOVER_LIFT, distance: 8 };
  const html = draw(box({ hover: "glow", reveal: "fade-in", animation: { hover: lift } }));
  assert.match(html, /<section class="flex flex-col"[^>]* data-ra-hover="lift" style="--ra-hover-y:-8px">/);
  assert.ok(!html.includes(classWord("ring", "gold/45")), "the old glow is not drawn beside the animation");
  assert.ok(!html.includes("reveal"), "the old fade-in is not drawn beside the animation");
  const image404 = draw(image({ hover: "lift", animation: { hover: { effect: HOVER_SCALE_UP } } }));
  assert.match(image404, /<img [^>]*data-ra-hover="scaleUp"/);
  assert.ok(!image404.includes(classWord("shadow", "lg")));
});

test("own animation reaches the element of every visible kind that draws a plain element: text, rich, list, form, divider, box; button, image and icon through their drawing", () => {
  const animation: Animation = { play: { effect: PLAY_PULSE, trigger: "click" } };
  const attributes = ' data-ra-play="pulse" data-ra-play-on="click"';
  const drawn = (part: object) => draw(box({}, [part]));
  assert.ok(drawn({ id: "t", kind: "text", props: { text: "Hi" }, style: { animation } }).includes(`<p class="`) && drawn({ id: "t", kind: "text", props: { text: "Hi" }, style: { animation } }).includes(attributes));
  assert.ok(drawn({ id: "r", kind: "rich", props: { text: "Hi" }, style: { animation } }).includes(attributes));
  assert.ok(drawn({ id: "d", kind: "divider", style: { animation } }).includes(`<hr`) && drawn({ id: "d", kind: "divider", style: { animation } }).includes(attributes));
  assert.ok(drawn(button({ animation })).includes(attributes), "button");
  assert.match(drawn(image({ animation })), /<img [^>]*data-ra-play="pulse"/);
  assert.match(drawn({ id: "ic", kind: "icon", props: { icon: "lucide:star" }, style: { animation } }), /<span class="inline-flex"[^>]*data-ra-play="pulse"/);
  assert.match(drawn({ id: "l", kind: "list", props: { source: "own", items: [{ title: "a" }] }, children: [{ id: "x", kind: "text", props: { text: "x" } }], style: { animation } }), /<ul [^>]*data-ra-play="pulse"/);
  assert.match(drawn(box({ animation }, [])), /data-ra-play="pulse"/, "a nested box");
  const unset = draw(box({}, [{ id: "t", kind: "text", props: { text: "Hi" } }, button(), image({}), { id: "d", kind: "divider" }]));
  assert.ok(!unset.includes("data-ra"));
});

test("the section's stillOn reaches a part that equals an old preset: it is drawn with attributes, not the old class (4.2 rule 5)", () => {
  const legacyEqual = box({ animation: fromLegacy("box", { hover: "lift" }) });
  const inherits = { ...DATA, section: { stillOn: { phone: true } as const, reducedMotion: "fade" as const } };
  const html = draw(legacyEqual, inherits);
  assert.match(html, /data-ra-hover="lift" data-ra-hover-shadow="on" data-ra-still="phone" data-ra-rm="fade"/);
  assert.ok(!html.includes(classWord("shadow", "lg")), "the old class is not drawn: the section's rule must reach it");
  const off = draw(legacyEqual, { ...DATA, section: { off: true } });
  assert.equal(off, draw(legacyEqual), "inside an off section the old preset still draws as it did (the off scope's own rules cover it)");
  assert.equal(draw(box({ animation: { hover: { effect: HOVER_SCALE_UP } } }), { ...DATA, section: { off: true } }), draw(box({})), "an off section writes nothing for any other value");
  // a site kind that would reach the element does not push an equal old preset onto attributes inside an off section
  const kinds = { ...DATA, section: { off: true as const }, components: { image: { follow: { effect: FOLLOW_FADE } } } };
  assert.equal(draw(image({ animation: fromLegacy("image", { hover: "lift" }) }), kinds), draw(image({ hover: "lift" })));
});

test("the site's kinds: a button, its icon inside as a host, an image, a card link (4.3)", () => {
  const components = {
    button: { hover: { effect: HOVER_LIFT, distance: 6 } },
    icon: { play: { effect: PLAY_PULSE, trigger: "hover" } },
    image: { hover: { effect: HOVER_SCALE_UP }, follow: { effect: FOLLOW_FADE } },
  } as const;
  const kinds = { ...DATA, components };
  const html = draw(box({}, [button(undefined, "lucide:phone"), image({}), { id: "ic", kind: "icon", props: { icon: "lucide:star" } }]), kinds);
  const anchor = tagAt(html, "a", 0);
  assert.match(anchor, /data-ra-host=""/, "a button that holds an icon is its host");
  assert.match(anchor, /data-ra-hover="lift"/);
  assert.match(anchor, /style="--ra-hover-y:-6px"/);
  assert.match(tagAt(html, "svg", 0), /data-ra-play="pulse" data-ra-play-on="hover" data-ra-trigger="host"/, "the icon inside the button moves when the button is hovered");
  assert.ok(!tagAt(html, "svg", 1).includes("data-ra"), "an icon with no host gets no hover or play");
  const img = tagAt(html, "img", 0);
  assert.match(img, /data-ra-follow="fade"/, "an unhosted lazy image still follows the scroll");
  assert.ok(!img.includes("data-ra-hover"), "an unhosted image gets no hover");
  // an own group replaces the kind's, `none` included
  const own = draw(box({}, [button({ animation: { hover: { effect: "none" } } })]), kinds);
  assert.match(tagAt(own, "a", 0), /data-ra-hover="none"/);
  assert.ok(!tagAt(own, "a", 0).includes("data-ra-hover=\"lift\""));
  // inside an off section nothing is written
  assert.ok(!draw(box({}, [button(undefined, "lucide:phone"), image({})]), { ...kinds, section: { off: true } }).includes("data-ra"));
  // a clickable box is the host of the picture inside it, and the button inside a clickable box is a host of its own icon (4.3 step 2)
  const clickable = draw(box({}, []), kinds);
  assert.ok(!clickable.includes("data-ra-host"));
  const boxLink = { id: "cb", kind: "box", props: { link }, children: [{ id: "tt", kind: "text", props: { text: "Title" } }, image({}), { id: "ic2", kind: "icon", props: { icon: "lucide:star" } }] };
  const linked = draw(boxLink, kinds);
  assert.match(tagAt(linked, "section", 0), /data-ra-host=""/);
  assert.match(tagAt(linked, "img", 0), /data-ra-hover="scaleUp" data-ra-trigger="host"/);
  assert.match(tagAt(linked, "svg", 0), /data-ra-trigger="host"/);
  // the host that already moves the picture leaves it no hover of its own
  const moving = draw({ ...boxLink, style: { animation: { hover: { effect: HOVER_SCALE_UP, target: "image" } } } }, kinds);
  assert.ok(!tagAt(moving, "img", 0).includes("data-ra-hover"));
  assert.match(tagAt(moving, "section", 0), /data-ra-hover-target="image"/);
});

test("the site's kinds on a coverage page: buttons, links cards and pictures carry them; the designed `.group` cards and the unlinked cards carry none (4.3, rule 36)", () => {
  const withKinds = changed(COVERAGE, (copy) => {
    copy.theme.motion = {
      components: {
        button: { hover: { effect: HOVER_LIFT } },
        card: { hover: { effect: HOVER_SCALE_UP } },
        image: { follow: { effect: FOLLOW_FADE } },
        icon: { play: { effect: PLAY_PULSE, trigger: "hover" } },
      },
    };
  });
  const visit = renderPage(withKinds, "visit");
  const buttons = tagsOf(visit, "a").filter((tag) => hasClass(tag, "m-button"));
  assert.ok(buttons.length > 0, "the cta bands draw m-button links");
  for (const tag of buttons) assert.match(tag, /data-ra-hover="lift"/, tag);
  const social = renderPage(withKinds, "social-links");
  const cards = tagsOf(social, "a").filter((tag) => hasClass(tag, "m-card"));
  assert.ok(cards.length > 0);
  for (const tag of cards) assert.match(tag, /data-ra-hover="scaleUp"/, "a social card is a card");
  assert.match(social, /<svg [^>]*class="size-6"/, "the icons are drawn");
  const gallery = renderPage(withKinds, "slideshow");
  const photos = tagsOf(gallery, "img");
  assert.ok(photos.length > 0);
  for (const tag of photos) assert.equal(tag.includes('data-ra-follow="fade"'), tag.includes('loading="lazy"'), `only a lazy photo follows (the level's photo fade is lazy-only too): ${tag}`);
  const services = renderPage(withKinds, "accordion");
  for (const tag of [...tagsOf(services, "a"), ...tagsOf(services, "div")].filter((candidate) => hasClass(candidate, "group") && hasClass(candidate, "m-card"))) {
    assert.ok(!tag.includes("data-ra-hover"), `a .group card keeps its own designed lift: ${tag}`);
  }
});

test("the service page and the blog grid carry the site's kinds: the call to action is a button, the picture of a post card sits in its card link's host (4.3, rule 36)", () => {
  const components = { button: { hover: { effect: HOVER_LIFT } }, image: { hover: { effect: HOVER_SCALE_UP } } } as const;
  const service = {
    slug: "a",
    path: "/services/a",
    name: "Α",
    description: "",
    paragraphs: [],
    duration: null,
    image: null,
    imageUrl: "/hero.jpg",
    imageWidth: null,
    imageHeight: null,
    imageAlt: "",
    placeholderUrl: null,
    seo: { title: undefined, description: undefined },
  };
  const detail = (extra: object) =>
    inIntl(
      createElement(ServiceDetail, {
        service,
        related: [],
        homeLabel: "Αρχική",
        indexLabel: "Υπηρεσίες",
        indexHref: "/services",
        durationLabel: null,
        cta: { label: "Κλείστε", href: "/contact" },
        phone: { display: "210", href: "tel:210" },
        labels: { breadcrumb: "Διαδρομή", other: "Άλλες", bookTitle: "Κλείστε" },
        ...extra,
      }),
    );
  const withKinds = detail({ components });
  const buttons = tagsOf(withKinds, "a").filter((tag) => tag.includes("tel:210") || tag.includes("/contact"));
  assert.equal(buttons.length, 2);
  for (const tag of buttons) assert.match(tag, /data-ra-hover="lift"/, "both calls to action are buttons of the site's kind");
  assert.ok(!tagAt(withKinds, "img").includes("data-ra"), "the hero photo loads at once and has no host: nothing applies");
  assert.ok(!detail({}).includes("data-ra-"), "a site that sets nothing draws as before");
  const post: BlogIndexEntry = { slug: "first", title: { el: "Πρώτο", en: "First" }, excerpt: { el: "α", en: "a" }, coverImage: null, tags: [], categories: [], status: "published", publishedAt: "2026-01-02", updatedAt: "2026-01-02" };
  const grid = (extra: object) => inIntl(createElement(PostGrid, { posts: [post], covers: { first: { url: "/c.jpg", width: 800, height: 500 } }, locale: "el", emptyMessage: "-", readMoreLabel: "+", ...extra }));
  const cards = grid({ components });
  assert.match(tagAt(cards, "a"), /data-ra-host=""/);
  assert.match(tagAt(cards, "img"), /data-ra-hover="scaleUp" data-ra-trigger="host"/);
  assert.ok(!grid({}).includes("data-ra-"));
});

test("the site's kinds: the icon of a link card is moved by the card when the site sets an icon hover", () => {
  const withIcons = changed(COVERAGE, (copy) => {
    copy.theme.motion = { components: { icon: { play: { effect: PLAY_PULSE, trigger: "hover" } } } };
  });
  const social = renderPage(withIcons, "social-links");
  const cards = tagsOf(social, "a").filter((tag) => hasClass(tag, "m-card"));
  assert.ok(cards.length > 0 && cards.every((tag) => tag.includes('data-ra-host=""')), "the card link is the host");
  const icons = tagsOf(social, "svg").filter((tag) => tag.includes("data-ra-play"));
  assert.ok(icons.length >= cards.length * 2, "the platform glyph and the external-link glyph of each card");
  assert.ok(icons.every((tag) => tag.includes('data-ra-trigger="host"')));
});

test("the section's stillOn reaches the elements inside a section on a coverage page; an off section writes none, and an element's own value wins (rule 37)", () => {
  const doc = changed(COVERAGE, (copy) => {
    copy.theme.motion = { components: { button: { hover: { effect: HOVER_LIFT } } } };
    const sections = page(copy, "visit").sections as { type: string; animation?: unknown; motion?: "off" }[];
    const ctaIndexes = sections.flatMap((section, index) => (section.type === "cta-band" ? [index] : []));
    sections[ctaIndexes[0]].animation = { stillOn: { phone: true } };
    sections[ctaIndexes[1]].motion = "off";
  });
  const html = renderPage(doc, "visit");
  const stills = tagsOf(html, "a").filter((tag) => hasClass(tag, "m-button") && tag.includes('data-ra-still="phone"'));
  assert.ok(stills.length > 0, "the first cta band's buttons carry the section's devices");
  const rest = tagsOf(html, "a").filter((tag) => hasClass(tag, "m-button"));
  assert.ok(rest.length > stills.length, "the other bands' buttons do not");
  assert.ok(rest.some((tag) => !tag.includes("data-ra-hover")), "the off band's buttons carry nothing");
});

// ---- freeform ----------------------------------------------------------------------------------------------------------------

const FREEFORM_MEDIA = { mediaUrl: (path: unknown) => (typeof path === "string" && path ? `/media/${path}` : null) };

function freeform(elements: unknown[], site: Parameters<typeof withSiteMotion>[1] = {}): string {
  const motion = withSiteMotion(NO_SITE_DATA, site);
  return inIntl(drawPreset(freeformPreset(elements, FREEFORM_MEDIA, "s", motion), "h2", motion));
}

const element = (layout: object, extra: object = {}) => ({ id: "a", type: "text", props: { text: "Hello" }, layout, ...extra });

test("5.3 identity: a freeform element drawn from its old animations or from the mapped animation is the same HTML, all 18 old choices", () => {
  for (const hover of ["none", "lift", "glow"] as const) {
    for (const entrance of ["none", "fade", "slide-up"] as const) {
      for (const scroll of ["none", "fade-in"] as const) {
        const old = { hover, entrance, scroll };
        const mapped = fromLegacy("freeform", old);
        // a combination of an entrance and a scroll fade-in draws both in the old markup and only the scroll one when mapped (an intended change, 5.3)
        if (entrance !== "none" && scroll === "fade-in") continue;
        const html = freeform([element({ animations: old })]);
        assert.equal(freeform([element(mapped ? { animation: mapped } : {})]), html, JSON.stringify(old));
      }
    }
  }
  assert.notEqual(freeform([element({ animations: { hover: "lift", entrance: "none", scroll: "none" } })]), freeform([element({})]));
});

test("a freeform element with an animation that is not an old preset: the entrance on the cell, hover and play on its only child; the old keys are ignored", () => {
  const animation = { enter: { effect: ENTER_SLIDE, distance: 40 }, hover: { effect: HOVER_LIFT }, stillOn: { tablet: true } };
  const html = freeform([element({ animations: { hover: "glow", entrance: "fade", scroll: "none" }, animation }, { type: "divider", props: {} })]);
  assert.match(html, /<div data-el="s-a" data-ra-enter="slide" data-ra-still="tablet" class="freeform-el" style="--ra-enter-y:40px"><hr [^>]*data-ra-hover="lift" data-ra-still="tablet"/);
  assert.ok(!html.includes("ff-hover-glow") && !html.includes("ff-enter-fade"));
  // a text element has no element of its own to carry its hover: its whole animation sits on the cell
  const text = freeform([element({ animation })]);
  assert.match(text, /<div data-el="s-a" data-ra-enter="slide" data-ra-hover="lift" data-ra-still="tablet"/);
  const offHtml = freeform([element({ animation: { enter: { effect: ENTER_SLIDE }, hover: { effect: HOVER_LIFT } } })], { section: { off: true } });
  assert.ok(!offHtml.includes("data-ra-"), "an off section writes none");
  const inherits = freeform([element({ animation: fromLegacy("freeform", { hover: "lift", entrance: "none", scroll: "none" }) })], { section: { stillOn: { phone: true } } });
  assert.match(inherits, /data-ra-hover="lift" data-ra-hover-shadow="on" data-ra-still="phone"/, "an equal old preset inside a section that sets stillOn is drawn with attributes");
  assert.ok(!inherits.includes("ff-hover-lift"));
});

test("normalizeFreeformElement passes layout.animation through when it parses, and drops an invalid one", () => {
  const good = { effect: ENTER_FADE };
  assert.deepEqual(normalizeFreeformElement({ id: "a", type: "text", layout: { animation: { enter: good } } }).layout.animation, { enter: good });
  assert.equal(Object.hasOwn(normalizeFreeformElement({ id: "a", type: "text", layout: { animation: { enter: { effect: "wiggle" } } } }).layout, "animation"), false);
  assert.equal(Object.hasOwn(normalizeFreeformElement({ id: "a", type: "text", layout: {} }).layout, "animation"), false, "an element that sets none keeps today's shape");
  assert.equal(Object.hasOwn(normalizeFreeformElement({}).layout, "animation"), false);
});

test("freeform elements that set nothing draw as before (no attribute) even inside a section with a context that sets nothing for them", () => {
  const html = freeform([element({}), element({ animations: { hover: "lift", entrance: "none", scroll: "none" } }, { id: "b" })], { section: { stillOn: { phone: true } } });
  assert.ok(!html.includes("data-ra-still"), "the old preset is outside stillOn unless restyled (4.2 rule 5)");
  assert.ok(html.includes("ff-hover-lift"));
});

test("RS-ANIM-04: the editor run's fixture draws the marks its steps look for, and a site kind reaches its buttons (scripts/e2e-steps/anim-runtime.mjs)", async () => {
  const steps = (await import(pathToFileURL(join(HERE, "..", "..", "scripts", "e2e-steps", "anim-runtime.mjs")).href)) as { FIXTURE_SECTION: { props: { root: unknown } }; KIND_CLICK: { button: object }; KIND_NONE: { button: object }; PART_ANIMATIONS: Record<string, unknown> };
  const root = steps.FIXTURE_SECTION.props.root;
  const plain = draw(root);
  assert.ok(plain.includes('data-ra-hover="scaleUp"'), "the own hover button");
  assert.match(plain, /<[^>]*data-ra-play="bob"[^>]*data-ra-play-on="load"[^>]*data-ra-follow="parallax"|<[^>]*data-ra-follow="parallax"[^>]*data-ra-play="bob"/, "one element holds the automatic play and the scroll-linked effect");
  assert.ok(plain.includes('data-ra-play-on="hover"') && plain.includes('data-ra-play="pulse"'), "the hover loop");
  assert.ok(plain.includes('data-ra-play="flash"'), "the flash");
  assert.match(plain, /--ra-play-n:6/, "the automatic play is cut to 6 x 800 ms, within 5 s");
  assert.match(plain, /--ra-play-n:infinite/, "the hover loop repeats for ever");
  assert.ok(!plain.includes('data-ra-play-on="click"'), "no click play without the site's kind");
  // The kinds the run writes into the draft are schema-valid: the editor's draft route refuses anything else (review 1, finding 7).
  assert.deepEqual(ComponentAnimations.parse(steps.KIND_CLICK), steps.KIND_CLICK, "the click kind parses, unchanged");
  assert.deepEqual(ComponentAnimations.parse(steps.KIND_NONE), steps.KIND_NONE, "the none kind parses, unchanged");
  const clicked = draw(root, withSiteMotion(DATA, { components: { button: steps.KIND_CLICK.button } as never }));
  const buttons = clicked.match(/<a [^>]*>/g)?.filter((tag) => tag.includes('data-ra-play-on="click"')) ?? [];
  assert.ok(buttons.length >= 3, `the site's click play reaches the fixture's buttons (${buttons.length})`);
  assert.ok(clicked.includes(`>Click<`), "the button the click step looks for");
  const none = draw(root, withSiteMotion(DATA, { components: { button: steps.KIND_NONE.button } as never }));
  assert.ok(none.includes('data-ra-hover="scaleUp"'), "an own hover replaces the kind's none");
  assert.ok((none.match(/data-ra-hover="none"/g) ?? []).length >= 2, "the other buttons carry the kind's none");
});

test("the service page draws the play script where its call to action (a button of the site's kind) may hold a click play: the site's route and the editor's preview (RS-ANIM-04 review 1, finding 3)", () => {
  for (const file of ["src/app/[locale]/services/[service]/page.tsx", "src/app/admin/preview/service-preview.tsx"]) {
    const source = readFileSync(join(HERE, "..", "..", file), "utf8");
    assert.equal(source.match(/<AnimationPlays \/>/g)?.length, 1, `${file}: the play script, once`);
    assert.match(source, /needsAnimationPlays\(\[\], \{\}, (builtReaders|readers)\.getContent\(\)\.theme\) \?/, `${file}: only where a site kind has a play the script starts`);
    assert.ok(source.indexOf("<ServiceDetail") < source.indexOf("<AnimationPlays />"), `${file}: after the page`);
    // The site's route keeps its children exactly as they were (NFR-003) when no play needs the script: no extra `null` child in the page's payload.
    if (file.includes("[service]")) assert.match(source, /\) : \(\s*<ServiceDetail \{\.\.\.detail\} \/>\s*\)\}/, "the plain page is the same children");
  }
  const withKind = (play: object) => changed(DOCTOR, (copy) => { copy.theme.motion = { components: { button: { play } } } as never; });
  assert.equal(needsAnimationPlays([], {}, readersOf(withKind({ effect: PLAY_PULSE, trigger: "click" })).getContent().theme), true, "a page with no section of its own, only a site kind's click play");
  assert.equal(needsAnimationPlays([], {}, readersOf(withKind({ effect: PLAY_PULSE, trigger: "hover", repeat: "infinite" })).getContent().theme), false, "a hover play needs no script");
  assert.equal(needsAnimationPlays([], {}, readersOf(DOCTOR).getContent().theme), false, "a site with no animation draws nothing more (NFR-003)");
});

test("a round hover fill is not drawn on a box with a button or a link inside it, from the site's card kind or the box's own animation; with none inside it is (RS-ANIM-04 review 1, finding 5)", () => {
  const round = { hover: { effect: "fill", variant: "round" } };
  assert.ok(!draw(box({ animation: round }, [button()])).includes("data-ra-hover"), "the box's own round fill, a button inside");
  assert.ok(draw(box({ animation: round })).includes('data-ra-hover="fill"'), "the same box with only text inside");
  assert.ok(draw(box({ animation: { hover: { effect: "fill", variant: "sweepRight" } } }, [button()])).includes('data-ra-hover-variant="sweepRight"'), "a sweep stays inside, so it is drawn");
  assert.ok(!draw(box({ animation: round }, [box({}, [button()])])).includes("data-ra-hover"), "a button deeper inside counts");
});

test("a site kind's click play alone draws the play script on a section-built page, and a site with no animation does not (RS-ANIM-04 review 1, finding 10)", () => {
  const withKind = changed(COVERAGE, (copy) => { copy.theme.motion = { components: { button: { play: { effect: PLAY_PULSE, trigger: "click" } } } } as never; });
  const plain = renderPage(COVERAGE, "extras");
  const kind = renderPage(withKind, "extras");
  assert.notEqual(kind.slice(kind.indexOf("_R_")), plain.slice(plain.indexOf("_R_")), "the page's fragment holds the play script, which renumbers its generated ids");
  assert.ok(needsAnimationPlays(page(withKind, "extras").sections, withKind.blocks, readersOf(withKind).getContent().theme));
  assert.ok(!needsAnimationPlays(page(COVERAGE, "extras").sections, COVERAGE.blocks, readersOf(COVERAGE).getContent().theme));
});
