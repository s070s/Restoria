import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement, isValidElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { RESPONSIVE_WIDTHS } from "@/lib/media-optimize";
import { isSectionBuiltPage } from "@/lib/page-rules";
import {
  GALLERY_ASPECTS,
  GALLERY_EAGER,
  GALLERY_SIZES,
  galleryCellClass,
  galleryLoading,
  mapPhotoGalleryItems,
  resolveGalleryAspect,
  SWIPE_MIN_DISTANCE,
  swipeStep,
  viewerKeyAction,
  type PhotoGalleryItem,
  type PhotoGalleryMedia,
} from "@/lib/photo-gallery";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { SECTION_TYPE_SET, SECTION_TYPES } from "@/lib/section-types";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import elMessages from "../messages/el.json";
import enMessages from "../messages/en.json";

// The carousel layouts sit in their own chunk (`carousel-lazy.tsx`): load it before they are rendered.
await loadLazyComponents();

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast (the same recipe as src/lib/cv.test.ts).
const intl = (locale: "el" | "en") =>
  ({ locale, messages: locale === "el" ? elMessages : enMessages, timeZone: "Europe/Athens", onError() {} }) as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

const item = (n: number, over: Partial<PhotoGalleryItem> = {}): PhotoGalleryItem => ({
  path: `content/media/gallery/p${n}.jpg`,
  url: `/media/gallery/p${n}.jpg`,
  width: 1600,
  height: 1200,
  alt: `Photo ${n}`,
  caption: null,
  ...over,
});
const render = (props: Partial<ComponentProps<typeof PhotoGallery>> = {}, locale: "el" | "en" = "el") =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, intl(locale), createElement(PhotoGallery, { photos: [1, 2, 3, 4].map((n) => item(n)), as: "h1", ...props })),
  );

// ---- pure decisions
test("photo-gallery: aspect is square unless the content says exactly 'landscape' or 'portrait'", () => {
  assert.deepEqual([...GALLERY_ASPECTS], ["square", "landscape", "portrait"]); // plan 34 D3 adds portrait (3:4)
  assert.equal(resolveGalleryAspect("landscape"), "landscape");
  for (const v of [undefined, null, "", "square", "Landscape", "4:3", 1, {}]) assert.equal(resolveGalleryAspect(v), "square");
  assert.equal(resolveGalleryAspect("portrait"), "portrait");
  assert.equal(galleryCellClass("portrait"), "aspect-3/4");
  assert.equal(galleryCellClass("square"), "aspect-square");
  assert.equal(galleryCellClass("landscape"), "aspect-4/3");
});

const media: PhotoGalleryMedia = {
  mediaUrl: (path) => (typeof path === "string" && path.length > 0 && !path.includes("unresolvable") ? `/media/${path.replace(/^content\/media\//, "")}` : null),
  mediaDimensions: (path) => (path === "content/media/gallery/a.jpg" ? { width: 1600, height: 1200 } : null),
};
test("photo-gallery mapping: drops a photo with no path or no resolvable URL; alt and caption are strings", () => {
  const items = mapPhotoGalleryItems(
    [
      { photo: "content/media/gallery/a.jpg", alt: "Waiting room", caption: "Our waiting room" },
      { photo: null, alt: "no path", caption: null },
      { photo: "", alt: "empty path", caption: null },
      { alt: "no photo key" },
      { photo: 42, alt: "not a string" },
      { photo: "content/media/gallery/unresolvable.jpg", alt: "no url" },
      "a string", null, 7, [],
      { photo: "content/media/gallery/b.svg", alt: { el: "half a pair" }, caption: "   " },
      { photo: "content/media/gallery/c.jpg", alt: "", caption: "" },
    ],
    media,
  );
  assert.deepEqual(
    items.map((i) => i.path),
    ["content/media/gallery/a.jpg", "content/media/gallery/b.svg", "content/media/gallery/c.jpg"],
  );
  assert.deepEqual(items[0], {
    path: "content/media/gallery/a.jpg",
    url: "/media/gallery/a.jpg",
    width: 1600,
    height: 1200,
    alt: "Waiting room",
    caption: "Our waiting room",
  });
  assert.deepEqual([items[1].width, items[1].height], [null, null], "no decoded size: a plain <img>, never an error");
  assert.equal(items[1].alt, "", "an unresolved {el,en} pair is decorative, never '[object Object]'");
  assert.equal(items[1].caption, null, "a blank caption is no caption");
  assert.equal(items[2].alt, "");
  assert.equal(items[2].caption, null);
});
test("photo-gallery mapping: text is trimmed - a whitespace path is no path, a blank alt is decorative", () => {
  const [only, ...rest] = mapPhotoGalleryItems(
    [
      { photo: "   ", alt: "whitespace path" },
      { photo: "  content/media/gallery/a.jpg  ", alt: "  Waiting room  ", caption: "  Our waiting room  " },
      { photo: "content/media/gallery/b.jpg", alt: "   " },
    ],
    media,
  );
  assert.equal(only.path, "content/media/gallery/a.jpg", "the path is trimmed before the URL and the variants are built from it");
  assert.equal(only.url, "/media/gallery/a.jpg");
  assert.equal(only.alt, "Waiting room");
  assert.equal(only.caption, "Our waiting room");
  assert.equal(rest.length, 1);
  assert.equal(rest[0].alt, "", "a blank alt is the empty string (decorative), never a lone space");
});
test("photo-gallery mapping: anything that is not an array is an empty gallery", () => {
  for (const v of [undefined, null, "photos", 3, {}, { length: 2 }]) assert.deepEqual(mapPhotoGalleryItems(v, media), []);
});

// ---- the section registry
function galleryElement(props: Record<string, unknown>, readers: ReturnType<typeof createReaders>, as: "h1" | "h2" = "h1") {
  const node = registry["photo-gallery"]({ props, locale: "el", as, readers });
  assert.ok(isValidElement(node), "a registry entry must return a React element");
  return node as ReactElement<ComponentProps<typeof PhotoGallery>>;
}
const example = parseContent(structuredClone(doctorExample));
const readers = createReaders(example, {
  assertSample: false,
  mediaOverrides: new Map([["content/media/gallery/staged.jpg", "blob:preview/staged"]]),
  generatedMediaDimensions: { "content/media/gallery/a.jpg": { width: 1600, height: 1200 } },
});
test("photo-gallery registry entry: photos come from the INJECTED readers (a staged file wins, dimensions from the generated map)", () => {
  const el = galleryElement(
    {
      kicker: "Kicker", title: "Title", intro: "Intro", aspect: "landscape",
      photos: [
        { photo: "content/media/gallery/a.jpg", alt: "A", caption: "cap" },
        { photo: "content/media/gallery/staged.jpg", alt: "S", caption: null },
        { photo: null, alt: "dropped", caption: null },
      ],
    },
    readers,
    "h2",
  );
  assert.equal(el.type, PhotoGallery);
  assert.equal(el.props.kicker, "Kicker");
  assert.equal(el.props.title, "Title");
  assert.equal(el.props.intro, "Intro");
  assert.equal(el.props.aspect, "landscape");
  assert.equal(el.props.as, "h2");
  const photos = el.props.photos;
  assert.equal(photos.length, 2);
  assert.deepEqual([photos[0].url, photos[0].width, photos[0].height], ["/media/gallery/a.jpg", 1600, 1200]);
  assert.equal(photos[1].url, "blob:preview/staged", "the /admin preview's staged file wins over the published mirror");
  assert.equal(photos[1].width, null);
});
test("photo-gallery registry entry: no props is an empty square gallery, and a typo'd aspect is square", () => {
  const el = galleryElement({}, readers);
  assert.equal(el.props.aspect, "square");
  assert.deepEqual(el.props.photos, []);
  assert.equal(galleryElement({ aspect: "wide" }, readers).props.aspect, "square");
});
test("'gallery' is not a registry or picker type: photo-gallery is the one", () => {
  assert.equal("gallery" in registry, false);
  assert.equal(SECTION_TYPES.some((t) => t.type === "gallery"), false);
  assert.equal(isSectionBuiltPage("gallery", [{ type: "gallery" }], SECTION_TYPE_SET), false);
  assert.ok(SECTION_TYPES.some((t) => t.type === "photo-gallery" && t.label === "Συλλογή φωτογραφιών"));
});

// ---- the component
test("photo-gallery markup: a list of figures, 2 columns below lg and 4 from lg, square cells, one h1", () => {
  const out = render();
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.equal(count(out, /<ul[\s>]/g), 1);
  assert.equal(count(out, /<li[\s>]/g), 4);
  assert.equal(count(out, /<figure[\s>]/g), 4);
  for (const c of ["grid grid-cols-2", "lg:grid-cols-4", "aspect-square", "object-cover", "rounded-lg"]) assert.ok(out.includes(c), c);
  assert.ok(!out.includes("aspect-4/3"));
  assert.ok(out.includes(`sizes="${GALLERY_SIZES}"`), "the sizes hint is on every photo");
  assert.ok(out.includes('alt="Photo 1"') && out.includes('alt="Photo 4"'), "the per-photo alt is rendered as given");
});

/**
 * The slot width (CSS px) a `sizes` string gives at a viewport: the first entry whose `(min-width: Npx)` holds. Only the
 * two value shapes GALLERY_SIZES uses (`281px` and `calc((100vw - Apx) / N)`), so a change of shape fails loudly here.
 */
function slotWidth(sizes: string, viewport: number): number {
  for (const entry of sizes.split(", ")) {
    const [, min, value] = /^(?:\(min-width:\s*(\d+)px\)\s+)?(.+)$/.exec(entry.trim()) ?? [];
    if (min && viewport < Number(min)) continue;
    const calc = /^calc\(\(100vw - (\d+)px\) \/ (\d+)\)$/.exec(value);
    if (calc) return (viewport - Number(calc[1])) / Number(calc[2]);
    assert.match(value, /^\d+px$/, `an unknown sizes value: ${value}`);
    return Number.parseFloat(value);
  }
  throw new Error(`no sizes entry matches a ${viewport}px viewport`);
}
/** The variant a browser picks from a `w` srcset: the smallest one at least as wide as the slot times the DPR. */
const pickVariant = (widths: readonly number[], slot: number, dpr: number) => widths.find((w) => w >= slot * dpr) ?? widths[widths.length - 1];

test("GALLERY_SIZES is the width of a grid cell: recomputed from the classes of the grid and the doctor site's root font size", () => {
  // The column and its side padding come from the shared section container (plan 43), the grid from the section's
  // recipes (plan 42 phase 3: the gallery is drawn from its preset).
  const gallerySource = readFileSync("src/lib/parts/recipes.ts", "utf8");
  assert.ok(gallerySource.includes("sectionContainer("), "the gallery sits in the shared section container");
  const src = gallerySource + readFileSync("src/lib/section-container.ts", "utf8");
  for (const c of ["px-4", "md:px-6", "grid-cols-2", "lg:grid-cols-4", "gap-3", "md:gap-4", "max-w-6xl"]) {
    assert.ok(src.includes(c), `the grid still uses ${c} (GALLERY_SIZES depends on it)`);
  }
  // 1 rem is the root font size: theme.baseFontSize is a percentage of the browser's 16 px (106.25 % = 17 px).
  const base = example.theme.baseFontSize;
  assert.ok(base !== null && base !== undefined, "the doctor example sets theme.baseFontSize");
  const rem = (base / 100) * 16;
  assert.equal(rem, 17, "the doctor example's root font size, which the hint is written for");
  const container = 72 * rem; // max-w-6xl
  const padMd = 1.5 * rem; // md:px-6
  const gapMd = 1 * rem; // md:gap-4
  const padSm = 1 * rem; // px-4
  const gapSm = 0.75 * rem; // gap-3
  const capCell = (container - 2 * padMd - 3 * gapMd) / 4;
  const expected = [
    `(min-width: ${Math.round(container)}px) ${Math.round(capCell)}px`,
    `(min-width: 1024px) calc((100vw - ${Math.round(2 * padMd + 3 * gapMd)}px) / 4)`,
    `(min-width: 768px) calc((100vw - ${Math.round(2 * padMd + gapMd)}px) / 2)`,
    `calc((100vw - ${Math.round(2 * padSm + gapSm)}px) / 2)`,
  ].join(", ");
  assert.equal(GALLERY_SIZES, expected);
});
test("GALLERY_SIZES: a 1080p desktop and a phone at 1x or 2x fetch the 400 px variant, a 3x phone the 800 px one", () => {
  const widths = RESPONSIVE_WIDTHS;
  assert.deepEqual([...widths].slice(0, 2), [400, 800]);
  // desktop: the container stops growing at 1224 px, so every wider screen has the same 281 px cell
  for (const viewport of [1224, 1440, 1920, 2560]) assert.equal(slotWidth(GALLERY_SIZES, viewport), 281, `${viewport}px`);
  assert.equal(pickVariant(widths, slotWidth(GALLERY_SIZES, 1920), 1), 400, "1920 px wide at 1x: a blunt 25vw hint asked for 480 px and fetched the 800 px file");
  assert.equal(pickVariant(widths, slotWidth(GALLERY_SIZES, 1440), 2), 800, "a 2x laptop needs 562 px");
  // between the breakpoints the cell follows the viewport
  assert.equal(slotWidth(GALLERY_SIZES, 1100), 249.5);
  assert.equal(slotWidth(GALLERY_SIZES, 800), 366);
  assert.equal(slotWidth(GALLERY_SIZES, 375), 164);
  for (const [viewport, dpr, want] of [[1100, 1, 400], [800, 1, 400], [800, 2, 800], [375, 1, 400], [375, 2, 400], [375, 3, 800], [393, 3, 800]] as const) {
    assert.equal(pickVariant(widths, slotWidth(GALLERY_SIZES, viewport), dpr), want, `${viewport}px at ${dpr}x`);
  }
});
test("photo-gallery markup: landscape cells are 4:3", () => {
  const out = render({ aspect: "landscape" });
  assert.ok(out.includes("aspect-4/3") && !out.includes("aspect-square"));
});
test("photo-gallery markup: captions are always-visible figcaptions, and only when set", () => {
  const out = render({ photos: [item(1, { caption: "Our waiting room" }), item(2)] });
  assert.equal(count(out, /<figcaption[\s>]/g), 1);
  assert.ok(out.includes("Our waiting room"));
  assert.ok(!/opacity-0|group-hover|invisible|sr-only/.test(out), "never hover-only or hidden");
});
test("photo-gallery markup: the first two photos load eagerly only when the gallery opens its page (as h1)", () => {
  assert.equal(GALLERY_EAGER, 2);
  const first = render({ photos: [1, 2, 3, 4, 5, 6].map((n) => item(n)) });
  assert.equal(count(first, /<img [^>]*loading="eager"/g), 2);
  // Plan 40 A18: the page has ONE high-priority image, the first photo; the second of the row only loads at once.
  assert.equal(count(first, /<img [^>]*fetchPriority="high"/g), 1);
  assert.equal(count(first, /<img [^>]*loading="lazy"/g), 4);
  const later = render({ as: "h2", photos: [1, 2, 3, 4, 5, 6].map((n) => item(n)) });
  assert.equal(count(later, /<img [^>]*loading="eager"/g), 0);
  assert.equal(count(later, /<img [^>]*fetchPriority/g), 0);
  assert.equal(count(later, /<img [^>]*loading="lazy"/g), 6);
});
test("photo-gallery: only the first photo asks for high priority, the rest of the first row loads at once, the others lazily (A18)", () => {
  assert.deepEqual([0, 1, 2, 3].map((index) => galleryLoading(index, GALLERY_EAGER)), [
    { priority: true, eager: false },
    { priority: false, eager: true },
    { priority: false, eager: false },
    { priority: false, eager: false },
  ]);
  assert.deepEqual([0, 1].map((index) => galleryLoading(index, 0)), [{ priority: false, eager: false }, { priority: false, eager: false }], "a gallery further down the page");
  assert.deepEqual([0, 1].map((index) => galleryLoading(index, Math.min(GALLERY_EAGER, 1))), [{ priority: true, eager: false }, { priority: false, eager: false }], "one photo in view at a time");
  for (const layout of ["masonry", "carousel", "stage", "slideshow"] as const) {
    const out = render({ layout, photos: [1, 2, 3, 4].map((n) => item(n)) });
    assert.equal(count(out, /<img [^>]*fetchPriority="high"/g), 1, layout);
  }
});
test("photo-gallery markup: photos are ResponsiveImage pictures - an avif and a webp source, and the original as a plain img", () => {
  const out = render();
  assert.equal(count(out, /<picture[\s>]/g), 4);
  assert.equal(count(out, /<source [^>]*type="image\/avif"/g), 4);
  assert.equal(count(out, /<source [^>]*type="image\/webp"/g), 4);
  assert.ok(out.includes('srcSet="/media-optimized/gallery/p1-400.webp 400w, /media-optimized/gallery/p1-800.webp 800w'), "the webp variants of the media pipeline");
  assert.ok(!out.includes("/media-optimized/gallery/p1-1600.jpg"), "no same-format variant is generated, so none is named (p30-04)");
  assert.equal(count(out, /<img [^>]*srcSet=/g), 0, "the img carries no srcset");
  assert.ok(out.includes('<img src="/media/gallery/p1.jpg"'), "the img is the untouched original");
  // a placeholder tile (.svg) and a photo with no recorded size get a plain <img>, never an error
  const plain = render({ photos: [item(1, { path: "content/media/gallery/placeholder-1.svg", url: "/media/gallery/placeholder-1.svg", width: null, height: null })] });
  assert.equal(count(plain, /<picture[\s>]/g), 0);
  assert.equal(count(plain, /<img /g), 1);
});
test("photo-gallery markup: as h2 renders an h2, never a second h1, and pads itself like the other doctor sections", () => {
  const out = render({ as: "h2" });
  assert.equal(count(out, /<h1[\s>]/g), 0);
  assert.equal(count(out, /<h2[\s>]/g), 1);
  assert.ok(out.includes("section-y"), "further down a page it takes the doctor sections' shared vertical rhythm (--section-y)");
  assert.ok(render({ as: "h1" }).includes("section-y"), "as the page's first section it keeps the same room, like the services page (AUD-11-a-001)");
});
test("photo-gallery markup: long words wrap - break-words on the section, inherited by the heading and the captions", () => {
  for (const as of ["h1", "h2"] as const) {
    const out = render({ as, title: "Εγκαταστάσεις", photos: [item(1, { caption: "Εγκαταστάσεις" })] });
    const section = /<section class="([^"]*)"/.exec(out)?.[1] ?? "";
    assert.ok(section.split(" ").includes("break-words"), `${as}: ${section}`);
  }
});
test("photo-gallery markup: with no photos only the heading renders - and it is still the page's h1", () => {
  const out = render({ photos: [] });
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(!out.includes("<ul") && !out.includes("<figure"));
});
test("photo-gallery markup: heading props win; empty ones fall back to the neutral photoGallery messages", () => {
  const custom = render({ kicker: "Το ιατρείο", title: "Ο χώρος μας", intro: "Μια ματιά στους χώρους." });
  assert.ok(custom.includes("Ο χώρος μας") && custom.includes("Το ιατρείο") && custom.includes("Μια ματιά στους χώρους."));
  const el = render();
  assert.ok(!el.includes(elMessages.photoGallery.kicker) && el.includes(elMessages.photoGallery.title), "no kicker fallback; title still falls back");
  assert.ok(!el.includes("Gallery"), "the Greek page says it in Greek");
  const en = render({}, "en");
  assert.ok(en.includes("Photo gallery") && !en.includes(">Photos<"), "no kicker fallback; title still falls back");
});
test("photo-gallery.tsx is a server component: no client directive, no Reveal, no content import", () => {
  const src = readFileSync("src/components/sections/photo-gallery.tsx", "utf8");
  assert.ok(!/["']use client["']/.test(src));
  assert.ok(!/shared\/reveal/.test(src), "no Reveal: its server-rendered opacity:0 would hide the first photos until hydration");
  assert.ok(!/@\/lib\/content["']/.test(src), "the readers factory is the only content seam");
  assert.ok(/t\("title"\)/.test(src), 'literal t() key, so p17-39\'s unused-key sweep keeps it; kicker has no fallback, so no t("kicker")');
});

// ---- messages
test("photoGallery messages exist in both locales", () => {
  for (const m of [elMessages, enMessages]) {
    assert.ok(m.photoGallery.kicker.length > 0 && m.photoGallery.title.length > 0);
  }
});

// ---- the doctor example's gallery page
interface RawPhoto {
  photo: string;
  alt: { el: string; en: string };
  caption: { el: string; en: string } | null;
}
test("doctor example: the gallery page is section-built, sits in the about group, has alt text in both locales, and every placeholder file exists", () => {
  const page = example.pages.find((p) => p.slug === "gallery");
  assert.ok(page, "content/examples/doctor.content.json has a gallery page");
  assert.equal(page.enabled, true);
  assert.ok(page.seo?.title.el && page.seo.title.en && page.seo.description.el && page.seo.description.en);
  assert.ok(page.nav && page.nav.area === "header" && page.nav.label.el && page.nav.label.en);
  assert.equal(page.nav.group, "about", "the reference site's menu: «Σχετικά με τον Ιατρό» > Ο Ιατρός, Ο Χώρος");
  assert.equal(page.sections.length, 1);
  const section = page.sections[0] as unknown as { type: string; props: { photos: RawPhoto[] } };
  assert.equal(section.type, "photo-gallery");
  const { photos } = section.props;
  assert.ok(photos.length >= 4 && photos.length % 4 === 0, "a multiple of 4 fills whole rows at 2 and at 4 columns");
  for (const p of photos) {
    assert.match(p.photo, /^content\/media\/gallery\/placeholder-\d+\.svg$/, "the example uses hand-written placeholders, never a photo");
    assert.ok(existsSync(p.photo.replace("content/media/", "content/examples/doctor/media/")), `${p.photo} exists in the example media`);
    assert.ok(p.alt.el.trim() && p.alt.en.trim(), "alt text in both locales - no empty alt");
  }
  assert.ok(isSectionBuiltPage("gallery", page.sections as { type: string }[], SECTION_TYPE_SET));
});

test("UXF2-B6-D (B6-26): a swipe in the photo viewer steps like the arrow keys: left = next, right = previous, only when mostly sideways and long enough", () => {
  assert.equal(SWIPE_MIN_DISTANCE, 50);
  assert.equal(swipeStep(-80, 10), "next", "a finger moving left shows the next photo");
  assert.equal(swipeStep(80, -10), "previous", "a finger moving right shows the previous photo");
  assert.equal(swipeStep(-50, 0), null, "exactly 50 px is a tap with a wobble, not a swipe");
  assert.equal(swipeStep(-51, 0), "next");
  assert.equal(swipeStep(-120, 120), null, "as far up or down as sideways is a scroll");
  assert.equal(swipeStep(-60, 140), null, "mostly vertical is not a swipe");
  assert.equal(swipeStep(0, 0), null);
  // The same step as the keys: the viewer's key handler and the swipe both wrap around.
  assert.deepEqual(viewerKeyAction("ArrowRight", 2, 3), { kind: "show", index: 0 });
  assert.deepEqual(viewerKeyAction("ArrowLeft", 0, 3), { kind: "show", index: 2 });
});

test("UXF2-B6-D review (R5): the viewer's swipe keeps the visitor's pinch-zoom and follows one finger only", () => {
  const viewer = readFileSync("src/components/sections/photo-gallery-viewer.tsx", "utf8");
  const figureTag = viewer.slice(viewer.indexOf("<figure"), viewer.indexOf("<ResponsiveImage"));
  const figure = figureTag.match(/className="([^"]*)"/)?.[1] ?? "";
  // `touch-pan-y` alone would take the pinch-zoom away from the photo; Tailwind composes the two into `pan-y pinch-zoom`.
  assert.ok(figure.split(" ").includes("touch-pan-y") && figure.split(" ").includes("touch-pinch-zoom"), figure);
  assert.ok(viewer.includes("event.isPrimary ?"), "a second finger (a pinch) cancels the swipe");
});
