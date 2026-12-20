import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import doctorExample from "../../content/examples/doctor.content.json";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import { registry } from "@/components/sections";
import { MapEmbed } from "@/components/sections/map-embed";
import { photoGalleryPreset, type PhotoGalleryInput } from "@/lib/parts/presets/photo-gallery";
import {
  GALLERY_SECTION_CLASS,
  GALLERY_MOSAIC_CLASS,
  GALLERY_MOSAIC_LARGE_CLASS,
  GALLERY_MOSAIC_LARGE_SIZES,
  GALLERY_MOSAIC_LINK_BOX_CLASS,
  GALLERY_MOSAIC_LINK_CLASS,
  GALLERY_MOSAIC_SMALL_CLASS,
  GALLERY_MOSAIC_SMALL_SIZES,
} from "@/lib/parts/recipes";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { PhotoGalleryViewer } from "@/components/sections/photo-gallery-viewer";
import { PresenceLinks } from "@/components/sections/presence-links";
import {
  GRID_PAGER_CLASS,
  GRID_THUMB_ACTIVE_CLASS,
  GRID_THUMB_CLASS,
  GRID_THUMB_SINGLE_ACTIVE_CLASS,
  GRID_THUMB_SINGLE_CLASS,
} from "@/components/shared/carousel";
import { Carousel } from "@/components/shared/carousel-lazy";
import { CAROUSEL_SLIDE_CLASS, CAROUSEL_TRACK_CLASS, FOCUS_ACTIVE_SLIDE_CLASS, FOCUS_IDLE_SLIDE_CLASS } from "@/lib/carousel";
import { readManual } from "@/lib/test-fixtures/docs-check";
import { FIELD_SPECS } from "@/lib/field-specs";
import { GALLERY_SINGLE_SLIDE_CLASS } from "@/lib/parts/recipes";
import { reviewsStripPreset, stripQuotes, type ReviewsStripInput, type ReviewsStripWords } from "@/lib/parts/presets/reviews-strip";
import { HEADLINE_GRID_CLASS, HEADLINE_TEXT_CLASS, QUOTE_CARD_CLASS, SINGLE_QUOTE_CARD_CLASS, SINGLE_QUOTE_TEXT_CLASS, type CarouselRecipe } from "@/lib/parts/recipes";
import { MAP_HEIGHTS, PRESENCE_STYLES, REVIEWS_LAYOUTS, mapHeightClass, resolveMapHeight, resolvePresenceStyle, resolveReviewsLayout } from "@/lib/media-layouts";
import {
  closeViewerThen,
  GALLERY_CAROUSEL_LAYOUTS,
  GALLERY_FOCUS_SIZES,
  GALLERY_SINGLE_SIZES,
  galleryPerView,
  resolveGalleryAutoplay,
  GALLERY_GRID_THUMB_SIZES,
  GALLERY_LAYOUTS,
  GALLERY_MASONRY_SIZES,
  GALLERY_SIZES,
  galleryPager,
  gallerySizes,
  galleryTileSubject,
  resolveGalleryLayout,
  resolveGalleryLightbox,
  viewerKeyAction,
  type PhotoGalleryItem,
} from "@/lib/photo-gallery";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import elMessages from "../messages/el.json";
import enMessages from "../messages/en.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/*
 * Plan 34, package D3: the media variants (photo-gallery masonry / carousel / stage + lightbox, reviews-strip
 * layouts and tone, presence-links styles, map-embed heights). Every default must draw today's markup; the pinned
 * default tests stay in photo-gallery.test.ts, map-embed.test.ts, reviews-carousel.test.ts and the goldens.
 */

// NextIntlClientProvider types `children` as required (react/no-children-prop forbids it in a props literal), so the
// children go in as createElement's third argument and the props are cast (the recipe of src/lib/cv.test.ts).
const intl = (locale: "el" | "en") =>
  ({ locale, messages: locale === "el" ? elMessages : enMessages, timeZone: "Europe/Athens", onError() {} }) as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
const html = (node: ReactNode, locale: "el" | "en" = "el") => renderToStaticMarkup(createElement(NextIntlClientProvider, intl(locale), node));
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
const occurrences = (text: string, part: string) => text.split(part).length - 1;
/** React escapes `&` in attribute values (the focus slide classes hold `[&_img]`). */
const escapeHtml = (text: string) => text.replace(/&/g, "&amp;");

const photo = (n: number, over: Partial<PhotoGalleryItem> = {}): PhotoGalleryItem => ({
  path: `content/media/gallery/p${n}.jpg`,
  url: `/media/gallery/p${n}.jpg`,
  width: 1600,
  height: 1200,
  alt: `Photo ${n}`,
  caption: null,
  ...over,
});
const PHOTOS = [1, 2, 3, 4].map((n) => photo(n));
const gallery = (props: Partial<ComponentProps<typeof PhotoGallery>> = {}, locale: "el" | "en" = "el") =>
  html(createElement(PhotoGallery, { photos: PHOTOS, as: "h2", title: "Το ιατρείο", ...props }), locale);

// ---- photo-gallery: keywords and pure helpers

test("photo-gallery layout: grid unless the content names another layout exactly; the lightbox only for a literal true", () => {
  assert.deepEqual([...GALLERY_LAYOUTS], ["grid", "masonry", "carousel", "stage", "slideshow", "mosaic"]);
  for (const value of GALLERY_LAYOUTS) assert.equal(resolveGalleryLayout(value), value);
  for (const value of [undefined, null, "", "Masonry", "slider", 1, {}]) assert.equal(resolveGalleryLayout(value), "grid", String(value));
  assert.equal(resolveGalleryLightbox(true), true);
  for (const value of [undefined, false, "true", 1, null]) assert.equal(resolveGalleryLightbox(value), false, String(value));
});

type GalleryNode = { id: string; kind: string; children?: GalleryNode[] };
const galleryNode = (node: GalleryNode, id: string): GalleryNode | undefined => (node.id === id ? node : node.children?.map((child) => galleryNode(child, id)).find(Boolean));
const mosaicPreset = (over: Partial<PhotoGalleryInput> = {}) =>
  photoGalleryPreset({
    heading: "Ο χώρος",
    aspect: "square",
    layout: "mosaic",
    lightbox: false,
    autoplay: false,
    photos: [1, 2, 3, 4, 5, 6].map((n) => photo(n, { caption: "Λεζάντα" })),
    size: null,
    opensPage: false,
    words: { viewer: { label: "", close: "", previous: "", next: "" }, open: () => "", photoOf: () => "", pause: "", play: "", goTo: () => "" },
    ...over,
  });
const cellClasses = (preset: ReturnType<typeof mosaicPreset>) =>
  (galleryNode(preset.tree as GalleryNode, "gallery-mosaic")?.children ?? []).map((cell) => (preset.recipes[cell.id] as { className: string }).className);

test("photo-gallery mosaic (RS-UI-S19): the first four photos, one large and three small, filled, with no caption", () => {
  assert.equal(resolveGalleryLayout(undefined), "grid");
  const preset = mosaicPreset();
  assert.equal((preset.recipes["gallery-mosaic"] as { className: string }).className, GALLERY_MOSAIC_CLASS);
  assert.deepEqual(cellClasses(preset), [GALLERY_MOSAIC_LARGE_CLASS, GALLERY_MOSAIC_SMALL_CLASS, GALLERY_MOSAIC_SMALL_CLASS, GALLERY_MOSAIC_SMALL_CLASS]);
  for (let index = 0; index < 4; index += 1) {
    const picture = preset.recipes[`gallery-mosaic-${index}-photo`] as { className: string; sizes: string; picture: { fill: boolean } };
    assert.deepEqual([picture.className, picture.picture.fill], ["object-cover", true]);
    assert.equal(picture.sizes, index === 0 ? GALLERY_MOSAIC_LARGE_SIZES : GALLERY_MOSAIC_SMALL_SIZES);
    assert.equal(galleryNode(preset.tree as GalleryNode, `gallery-mosaic-${index}-caption`), undefined);
  }
  const html = gallery({ layout: "mosaic", photos: [1, 2, 3, 4, 5].map((n) => photo(n, { caption: "Λεζάντα" })) });
  assert.equal(html.split("<figure").length - 1, 4);
  assert.ok(!html.includes("<figcaption"));
});

test("photo-gallery: the box is GALLERY_SECTION_CLASS whether or not it opens the page (AUD-11-a-001)", () => {
  for (const opensPage of [false, true]) assert.equal(mosaicPreset({ opensPage }).recipes.gallery, GALLERY_SECTION_CLASS, String(opensPage));
});

test("photo-gallery mosaic: no viewer even with the lightbox on; with fewer photos the first is the large one", () => {
  const preset = mosaicPreset({ lightbox: true });
  assert.ok(!("gallery-lightbox" in preset.recipes));
  assert.ok(Object.values(preset.recipes).every((recipe) => typeof recipe === "string" || !("opens" in recipe)));
  for (const count of [1, 2, 3]) {
    const few = mosaicPreset({ photos: [1, 2, 3].slice(0, count).map((n) => photo(n)) });
    assert.deepEqual(cellClasses(few), [GALLERY_MOSAIC_LARGE_CLASS, ...Array<string>(count - 1).fill(GALLERY_MOSAIC_SMALL_CLASS)], String(count));
  }
});

test("photo-gallery mosaic link: an outline button under the photos, only with both its text and its address", () => {
  const preset = mosaicPreset({ linkLabel: "Όλες οι φωτογραφίες", linkHref: "/gallery" });
  assert.equal((preset.recipes["gallery-link-box"] as { className: string }).className, GALLERY_MOSAIC_LINK_BOX_CLASS);
  assert.equal(preset.recipes["gallery-link"], GALLERY_MOSAIC_LINK_CLASS);
  assert.equal((preset.tree as GalleryNode).children?.at(-1)?.id, "gallery-link-box");
  for (const half of [{ linkLabel: "Όλες" }, { linkHref: "/gallery" }, {}]) assert.ok(!("gallery-link-box" in mosaicPreset(half).recipes), JSON.stringify(half));
  assert.ok(!("gallery-link-box" in mosaicPreset({ layout: "grid", linkLabel: "Όλες", linkHref: "/gallery" }).recipes));
});

test("photo-gallery registry: the mosaic alone is handed the link, its address gated", () => {
  const propsFor = (layout: string, linkHref: string) =>
    (registry["photo-gallery"]({ props: { layout, linkLabel: "Όλες", linkHref }, locale: "el", as: "h2", readers }) as ReactElement<Record<string, unknown>>).props;
  assert.deepEqual([propsFor("mosaic", "/gallery").linkLabel, propsFor("mosaic", "/gallery").linkHref], ["Όλες", "/gallery"]);
  assert.equal(propsFor("mosaic", "javascript:alert(1)").linkHref, undefined);
  const grid = propsFor("grid", "/gallery");
  assert.ok(!("linkLabel" in grid) && !("linkHref" in grid));
});

test("photo-gallery mosaic: switching back draws byte for byte the gallery that never had it, its stored link ignored", () => {
  const stored = { title: "Ο χώρος", photos: [{ photo: "content/media/portrait.png", alt: "Α" }], linkLabel: "Όλες", linkHref: "/gallery" };
  const draw = (props: Record<string, unknown>) => html(registry["photo-gallery"]({ props, locale: "el", as: "h2", readers }));
  assert.notEqual(draw({ ...stored, layout: "mosaic" }), draw(stored));
  assert.equal(draw(stored), draw({ title: stored.title, photos: stored.photos }));
});

test("photo-gallery sizes: the grid keeps GALLERY_SIZES, masonry and the focus layouts have their own hint", () => {
  assert.equal(gallerySizes("grid"), GALLERY_SIZES);
  assert.equal(gallerySizes("masonry"), GALLERY_MASONRY_SIZES);
  assert.equal(gallerySizes("carousel"), GALLERY_FOCUS_SIZES);
  assert.equal(gallerySizes("stage"), GALLERY_FOCUS_SIZES);
  // 3 masonry columns at the 1224 px cap: (72rem - 2 x 1.5rem - 2 x 1rem) / 3 at a 17 px root
  assert.ok(GALLERY_MASONRY_SIZES.startsWith(`(min-width: 1224px) ${Math.round((1224 - 51 - 34) / 3)}px`));
  // one focus slide is 60 % of the track at the cap
  assert.ok(GALLERY_FOCUS_SIZES.startsWith(`(min-width: 1224px) ${Math.round((1224 - 51) * 0.6)}px`));
});

test("photo viewer keys: Esc closes, arrows step and wrap, Home and End jump, every other key is the browser's", () => {
  assert.deepEqual(viewerKeyAction("Escape", 2, 4), { kind: "close" });
  assert.deepEqual(viewerKeyAction("ArrowRight", 2, 4), { kind: "show", index: 3 });
  assert.deepEqual(viewerKeyAction("ArrowRight", 3, 4), { kind: "show", index: 0 }, "wraps to the first");
  assert.deepEqual(viewerKeyAction("ArrowLeft", 0, 4), { kind: "show", index: 3 }, "wraps to the last");
  assert.deepEqual(viewerKeyAction("Home", 2, 4), { kind: "show", index: 0 });
  assert.deepEqual(viewerKeyAction("End", 0, 4), { kind: "show", index: 3 });
  for (const key of ["Tab", "Enter", " ", "a", "ArrowUp"]) assert.equal(viewerKeyAction(key, 1, 4), null, key);
  assert.equal(viewerKeyAction("ArrowRight", 0, 0), null, "no photos: nothing to show");
  assert.deepEqual(viewerKeyAction("Escape", 0, 0), { kind: "close" });
});

test("photo tile name: the description, else the caption, else nothing (the caller says «photo i of n»)", () => {
  assert.equal(galleryTileSubject({ alt: "Η αίθουσα αναμονής", caption: "Αναμονή" }), "Η αίθουσα αναμονής");
  assert.equal(galleryTileSubject({ alt: "", caption: "Αναμονή" }), "Αναμονή");
  assert.equal(galleryTileSubject({ alt: "", caption: null }), null);
});

// ---- photo-gallery: markup per layout

test("photo-gallery grid: the default layout without the lightbox is exactly the markup it always had", () => {
  const out = gallery();
  assert.equal(out, gallery({ layout: "grid", lightbox: false }));
  assert.ok(out.includes('<ul role="list" class="mt-8 grid grid-cols-2 gap-3 md:mt-10 md:gap-4 lg:grid-cols-4">'));
  assert.ok(out.includes('<li><figure><div class="relative overflow-hidden rounded-lg bg-muted/40 aspect-square">'));
  assert.ok(!/<button|data-gallery-index|cursor-zoom-in/.test(out), "no lightbox: the photos are no buttons");
});

test("photo-gallery portrait: 3:4 cells", () => {
  assert.ok(gallery({ aspect: "portrait" }).includes("aspect-3/4"));
});

test("photo-gallery masonry: CSS columns, 2 then 3 from lg, every photo at its own shape and kept whole", () => {
  const out = gallery({ layout: "masonry" });
  assert.ok(out.includes('<ul role="list" class="mt-8 columns-2 gap-3 md:mt-10 md:gap-4 lg:columns-3">'));
  assert.equal(count(out, /class="mb-3 break-inside-avoid md:mb-4"/g), 4);
  assert.ok(!/aspect-(square|4\/3|3\/4|video)/.test(out), "no fixed shape");
  assert.ok(!out.includes("position:absolute"), "the image is in flow (no fill)");
  assert.ok(out.includes('width="1600"') && out.includes('height="1200"'), "intrinsic size reserves the space");
  assert.ok(out.includes(`sizes="${GALLERY_MASONRY_SIZES}"`));
});

test("photo-gallery carousel: the shared focus carousel, named by the gallery's title, the first photo current and ringed", () => {
  const out = gallery({ layout: "carousel", aspect: "landscape" });
  assert.equal(count(out, /aria-roledescription="καρουζέλ"/g), 1);
  assert.ok(out.includes('aria-label="Το ιατρείο"'), "the region is named by the gallery's title");
  assert.equal(count(out, /aria-roledescription="διαφάνεια"/g), 4);
  assert.equal(count(out, /aria-current="true"/g), 1, "one current slide");
  assert.equal(occurrences(out, `class="${escapeHtml(FOCUS_ACTIVE_SLIDE_CLASS)}"`), 1, "the light ring on the current photo");
  assert.equal(occurrences(out, `class="${escapeHtml(FOCUS_IDLE_SLIDE_CLASS)}"`), 3, "the others dimmed");
  assert.equal(count(out, /aspect-4\/3/g), 4, "the chosen shape");
  assert.ok(out.includes(`sizes="${GALLERY_FOCUS_SIZES}"`));
  assert.ok(!out.includes("<ul"), "no grid");
});

test("photo-gallery stage: the same carousel with a wide 16:9 photo and room reserved for the thumbnail row", () => {
  const out = gallery({ layout: "stage", aspect: "portrait" });
  assert.equal(count(out, /aria-roledescription="καρουζέλ"/g), 1);
  assert.equal(count(out, /aspect-video/g), 4, "16:9 whatever the stored shape");
  assert.ok(!out.includes("aspect-3/4"));
  assert.ok(out.includes('class="min-h-30"'), "the thumbnail row's height is kept until the carousel is measured");
});

test("photo-gallery slideshow: the 16:9 carousel plus a grid of every photo's thumbnail, named by its photo, the first one current", () => {
  const out = gallery({ layout: "slideshow", aspect: "portrait", photos: [photo(1), photo(2, { alt: "", caption: "Η αίθουσα" }), photo(3, { alt: "" })] });
  assert.equal(count(out, /aria-roledescription="καρουζέλ"/g), 1);
  assert.ok(out.includes('aria-label="Το ιατρείο"'), "the region is named by the gallery's title");
  assert.equal(count(out, /aria-roledescription="διαφάνεια"/g), 3);
  assert.equal(count(out, /aspect-video/g), 3, "16:9 whatever the stored shape");
  assert.ok(!out.includes("aspect-3/4"));
  assert.ok(out.includes(`class="${escapeHtml(GRID_PAGER_CLASS)}"`), "the thumbnail grid is in the server HTML");
  const buttons = out.match(/<button [^>]*>/g) ?? [];
  assert.equal(buttons.length, 3, "one thumbnail button per photo (no lightbox, no arrow before hydration)");
  assert.deepEqual(
    buttons.map((button) => /aria-label="([^"]*)"/.exec(button)?.[1]),
    ["Photo 1", "Η αίθουσα", "φωτογραφία 3 από 3"],
    "the description, else the caption, else its place",
  );
  assert.deepEqual(
    buttons.map((button) => button.includes('aria-current="true"')),
    [true, false, false],
  );
  assert.equal(occurrences(out, `class="${escapeHtml(GRID_THUMB_ACTIVE_CLASS)}"`), 1, "the current thumbnail is ringed and lifted");
  assert.equal(occurrences(out, `class="${escapeHtml(GRID_THUMB_CLASS)}"`), 2);
  assert.ok(out.includes(`sizes="${GALLERY_GRID_THUMB_SIZES}"`), "the thumbnails' own sizes hint");
  assert.ok(!/<button[^>]*>\s*<div/.test(out), "a button holds phrasing content only");
  assert.equal(galleryPager("slideshow"), "grid");
  assert.equal(galleryPager("stage"), "thumbs");
  assert.equal(galleryPager("carousel"), "dots");
  assert.equal(gallerySizes("slideshow"), GALLERY_FOCUS_SIZES);
});

test("photo-gallery slideshow: the layout chooser offers «Προβολή διαφανειών» and the description explains it", () => {
  const variant = FIELD_SPECS["photo-gallery"].variant;
  const option = variant?.options.find((entry) => entry.value === "slideshow");
  assert.equal(option?.label, "Προβολή διαφανειών");
  assert.ok((option?.schematic.length ?? 0) > 4, "a picture in the chooser");
  // Since V3-9 the per-layout explanation is the description's rest, behind «Περισσότερα».
  assert.ok(variant?.more?.includes("Προβολή διαφανειών:"), "the layout description names it");
  assert.deepEqual(variant?.options.map((entry) => entry.value), [...GALLERY_LAYOUTS], "every layout, in order");
  assert.ok(readManual(process.cwd(), "sectionProps").includes("| `slideshow` | Προβολή διαφανειών |"), "the generated catalogue lists it");
});

type CarouselElementProps = ComponentProps<typeof Carousel>;

/** The props the gallery hands its Carousel (its server render shows only a placeholder for the pager). */
function carouselPropsOf(props: Partial<ComponentProps<typeof PhotoGallery>>): CarouselElementProps | undefined {
  let found: CarouselElementProps | undefined;
  const findCarousel = (node: unknown): void => {
    if (found || !isValidElement(node)) return;
    const element = node as ReactElement<{ children?: ReactNode }>;
    if (element.type === Carousel) found = element.props as unknown as CarouselElementProps;
    else for (const child of [element.props.children].flat()) findCarousel(child);
  };
  // Called as a plain function inside a component, so its translation hooks run under the provider.
  const Probe = () => {
    findCarousel(PhotoGallery({ photos: PHOTOS, as: "h2", title: "Το ιατρείο", ...props }));
    return null;
  };
  html(createElement(Probe));
  return found;
}

/** The pager names the gallery hands its Carousel. */
function pagerNames(props: Partial<ComponentProps<typeof PhotoGallery>>): readonly string[] | undefined {
  return carouselPropsOf(props)?.labels.dots;
}

// ---- photo-gallery: «Αυτόματη εναλλαγή» (plan 46)

test("photo-gallery autoplay: only a literal true; the carousel layouts offer it, and only stage and slideshow go to one photo per frame", () => {
  assert.equal(resolveGalleryAutoplay(true), true);
  for (const value of [undefined, null, false, "true", 1]) assert.equal(resolveGalleryAutoplay(value), false, String(value));
  assert.deepEqual([...GALLERY_CAROUSEL_LAYOUTS], ["carousel", "stage", "slideshow"]);
  assert.equal(galleryPerView("slideshow", true), "single");
  assert.equal(galleryPerView("stage", true), "single");
  assert.equal(galleryPerView("carousel", true), "focus", "the dots carousel keeps its centred look");
  for (const layout of GALLERY_LAYOUTS) assert.equal(galleryPerView(layout, false), "focus", `${layout}: off = today's look`);
  assert.equal(gallerySizes("slideshow", true), GALLERY_SINGLE_SIZES);
  assert.equal(gallerySizes("carousel", true), GALLERY_FOCUS_SIZES);
  assert.equal(gallerySizes("slideshow", false), GALLERY_FOCUS_SIZES);
});

test("photo-gallery autoplay: the carousel gets autoplay and, for the slideshow, one full-width photo per frame and gliding thumbnails", () => {
  const props = carouselPropsOf({ layout: "slideshow", autoplay: true });
  assert.equal(props?.autoplay, true);
  assert.equal(props?.perView, "single");
  const plain = carouselPropsOf({ layout: "slideshow" });
  assert.equal(plain?.autoplay, undefined, "off: today's props exactly");
  assert.equal(plain?.perView, "focus");
  assert.equal(carouselPropsOf({ layout: "carousel", autoplay: true })?.perView, "focus");

  const out = gallery({ layout: "slideshow", autoplay: true, photos: [photo(1), photo(2), photo(3)] });
  assert.equal(occurrences(out, `class="${CAROUSEL_SLIDE_CLASS.single}"`), 3, "every slide fills the frame; none ringed or dimmed");
  assert.ok(out.includes(`class="${escapeHtml(CAROUSEL_TRACK_CLASS.single)}"`), "a track without the peeking spacers");
  assert.ok(!out.includes(FOCUS_IDLE_SLIDE_CLASS) && !out.includes(FOCUS_ACTIVE_SLIDE_CLASS));
  assert.equal(occurrences(out, `class="${escapeHtml(GRID_THUMB_SINGLE_ACTIVE_CLASS)}"`), 1, "the current thumbnail is ringed and lifted");
  assert.equal(occurrences(out, `class="${escapeHtml(GRID_THUMB_SINGLE_CLASS)}"`), 2, "the others are faded");
  assert.ok(out.includes(`sizes="${GALLERY_SINGLE_SIZES}"`), "the photos ask for the frame's full width");
  assert.equal(occurrences(out, GALLERY_SINGLE_SLIDE_CLASS), 3, "16:9, capped on a large screen");
  assert.ok(GRID_THUMB_SINGLE_CLASS.split(" ").includes("opacity-80"));
  assert.ok(out.includes('class="min-h-11 pointer-coarse:min-h-9"'), "the one-row controls keep their height until measured");
  assert.ok(GRID_THUMB_SINGLE_CLASS.includes("motion-reduce:transition-none"), "no glide under reduced motion");
});

test("photo-gallery autoplay: the style group offers «Αυτόματη εναλλαγή» (off) for the carousel layouts only", () => {
  const field = FIELD_SPECS["photo-gallery"].fields.find((entry) => entry.name === "autoplay");
  assert.equal(field?.kind, "toggle");
  assert.equal(field?.label, "Αυτόματη εναλλαγή");
  assert.equal(field?.group, "style");
  assert.equal(field?.default, false);
  assert.deepEqual(field?.showIf, { variants: GALLERY_CAROUSEL_LAYOUTS });
});

test("photo-gallery stage: each thumbnail button is named after its photo; the carousel's dots keep «go to n»", () => {
  // Review round 2: the round 1 fix (thumbnails named after their photo) had no test.
  assert.deepEqual(pagerNames({ layout: "stage" }), ["Photo 1", "Photo 2", "Photo 3", "Photo 4"]);
  const unnamed = pagerNames({ layout: "stage", photos: [photo(1, { alt: "" }), photo(2, { alt: "" })] });
  assert.deepEqual(unnamed, ["φωτογραφία 1 από 2", "φωτογραφία 2 από 2"], "a photo without a description is named by its place");
  assert.deepEqual(pagerNames({ layout: "carousel" })?.slice(0, 2), ["Μετάβαση στο στοιχείο 1", "Μετάβαση στο στοιχείο 2"]);
});

/** The layouts that show every photo with its caption and can open the viewer: all but the four-photo mosaic (RS-UI-S19). */
const FULL_GALLERY_LAYOUTS = GALLERY_LAYOUTS.filter((layout) => layout !== "mosaic");

test("photo-gallery: every layout keeps the heading and the always-visible captions; no photos = only the heading", () => {
  for (const layout of FULL_GALLERY_LAYOUTS) {
    const out = gallery({ layout, photos: [photo(1, { caption: "Η είσοδος" }), photo(2)], as: "h1" });
    assert.equal(count(out, /<h1[\s>]/g), 1, layout);
    assert.ok(out.includes('<figcaption class="mt-2 text-sm text-muted-foreground">Η είσοδος</figcaption>'), layout);
    const empty = gallery({ layout, photos: [], lightbox: true });
    assert.ok(!/<ul|carousel|<button|<figure/.test(empty), `${layout}: nothing but the heading`);
  }
});

// ---- photo-gallery: the lightbox

test("photo-gallery lightbox: every photo is a named button «Μεγέθυνση: …» (description, else caption, else «φωτογραφία i από n»)", () => {
  const photos = [photo(1), photo(2, { alt: "", caption: "Η αίθουσα" }), photo(3, { alt: "", caption: null })];
  for (const layout of FULL_GALLERY_LAYOUTS) {
    const out = gallery({ layout, photos, lightbox: true });
    assert.equal(count(out, /<button type="button" data-gallery-index="\d"/g), 3, layout);
    assert.ok(out.includes('aria-label="Μεγέθυνση: Photo 1, φωτογραφία 1 από 3"'), layout);
    assert.ok(out.includes('aria-label="Μεγέθυνση: Η αίθουσα, φωτογραφία 2 από 3"'), layout);
    assert.ok(out.includes('aria-label="Μεγέθυνση: φωτογραφία 3 από 3"'), layout);
    // a button holds phrasing content only: the image box inside it is a span
    assert.ok(!/<button[^>]*>\s*<div/.test(out), `${layout}: no div inside a button`);
  }
  assert.ok(gallery({ photos, lightbox: true }, "en").includes('aria-label="Enlarge: photo 3 of 3"'));
});

test("photo-gallery lightbox: the viewer is loaded on the first open only, never with the page", () => {
  const section = readFileSync("src/components/sections/photo-gallery.tsx", "utf8");
  const lightbox = readFileSync("src/components/sections/photo-gallery-lightbox.tsx", "utf8");
  const viewer = readFileSync("src/components/sections/photo-gallery-viewer.tsx", "utf8");
  assert.ok(!section.includes("photo-gallery-viewer"), "the section never imports the viewer");
  assert.ok(lightbox.startsWith('"use client"') && viewer.startsWith('"use client"'));
  assert.ok(/import\("\.\/photo-gallery-viewer"\)/.test(lightbox), "a dynamic import() of the viewer");
  assert.ok(!lightbox.includes('from "next/dynamic"'), "no next/dynamic loader in every public page's first load");
  assert.ok(!/^import [^;]*from "\.\/photo-gallery-viewer"/m.test(lightbox), "no static import of the viewer");
  assert.ok(/openIndex === null \|\| Viewer === null \? null :/.test(lightbox), "the viewer is rendered only while open");
  // the viewer: a native modal dialog, keys through the pure helper, focus back to the photo's button
  assert.ok(viewer.includes("<dialog") && viewer.includes("showModal()"));
  assert.ok(viewer.includes("viewerKeyAction("));
  assert.ok(lightbox.includes("?.focus()"), "focus goes back to the photo's button");
  // the gallery without the lightbox renders no client wrapper at all
  assert.ok(!gallery().includes("<div><ul"));
  assert.ok(gallery({ lightbox: true }).includes("<div><ul"), "the lightbox's click-delegating wrapper");
});

test("photo-gallery viewer: every way of closing shuts the modal dialog BEFORE the focus moves back to the photo", () => {
  // A modal dialog makes the page inert, so focusing a photo's button only works once the dialog is closed.
  const calls: string[] = [];
  const dialog = {
    open: true,
    close() {
      calls.push("close");
      this.open = false;
    },
  };
  closeViewerThen(dialog, () => calls.push(dialog.open ? "focus while modal" : "focus"));
  assert.deepEqual(calls, ["close", "focus"]);
  closeViewerThen(dialog, () => calls.push("focus again"));
  assert.deepEqual(calls, ["close", "focus", "focus again"], "an already closed dialog is not closed twice");
  closeViewerThen(null, () => calls.push("no dialog"));
  assert.equal(calls.at(-1), "no dialog");
  const viewer = readFileSync("src/components/sections/photo-gallery-viewer.tsx", "utf8");
  const calling = viewer.split("\n").filter((line) => line.includes("onClose("));
  assert.deepEqual(calling.length, 1, "one place calls onClose");
  assert.ok(calling[0].includes("closeViewerThen(dialogRef.current"), "and only after the dialog is closed");
});

test("photo-gallery viewer (RS-UI-C08): the page is locked once the dialog is open, and freed after it closes", () => {
  const viewer = readFileSync("src/components/sections/photo-gallery-viewer.tsx", "utf8").replace(/\s+/g, " ");
  assert.match(viewer, /dialog\.showModal\(\); .*?const unlock = lockPageScroll\(\); return \(\) => \{ dialog\?\.close\(\); unlock\(\); \};/);
});

test("photo-gallery viewer: the live counter announces the photo's description with «3 / 12»", () => {
  const labels = { label: "Προβολή φωτογραφιών", close: "Κλείσιμο", previous: "Προηγούμενη", next: "Επόμενη" };
  const viewer = (photos: PhotoGalleryItem[]) =>
    html(createElement(PhotoGalleryViewer, { photos, startIndex: 1, labels, onClose: () => {} }));
  const named = viewer([photo(1), photo(2, { alt: "Η αίθουσα αναμονής" })]);
  assert.match(named, /<span aria-live="polite" aria-atomic="true"[^>]*>2 \/ 2<span class="sr-only">: Η αίθουσα αναμονής<\/span><\/span>/);
  assert.ok(!viewer([photo(1), photo(2, { alt: "" })]).includes("sr-only"), "no description, the counter alone");
});

test("photo-gallery registry entry: reads layout and lightbox through the keyword resolvers", () => {
  const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false });
  const element = (props: Record<string, unknown>) => {
    const node = registry["photo-gallery"]({ props, locale: "el", as: "h2", readers });
    assert.ok(isValidElement(node));
    return node as ReactElement<ComponentProps<typeof PhotoGallery>>;
  };
  assert.deepEqual([element({}).props.layout, element({}).props.lightbox], ["grid", false]);
  assert.deepEqual([element({ layout: "stage", lightbox: true }).props.layout, element({ layout: "stage", lightbox: true }).props.lightbox], ["stage", true]);
  assert.equal(element({ layout: "slider" }).props.layout, "grid");
});

// ---- reviews-strip

const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false });
const strip = (props: Partial<ComponentProps<typeof ReviewsStrip>> = {}) =>
  html(
    createElement(ReviewsStrip, {
      locale: "el",
      rating: readers.getRating(),
      testimonials: readers.getTestimonials("el"),
      presence: readers.getPresence(),
      reviewsRoutable: false,
      basedOn: "με βάση {count} κριτικές",
      reviewSources: ["google"],
      ...props,
    }),
  );
const WORDS: ReviewsStripWords = {
  kicker: "Κριτικές",
  carousel: { region: "Κριτικές", roleDescription: "καρουζέλ", previous: "Προηγούμενο", next: "Επόμενο", pause: "Παύση", play: "Αναπαραγωγή" } as unknown as ReviewsStripWords["carousel"],
  goToPage: (page) => `Σελίδα ${page}`,
  moreReviews: "Περισσότερες κριτικές",
  quote: { more: "Περισσότερα", less: "Λιγότερα", open: "«", close: "»" },
  platformName: (key) => key,
  starsLabel: (score) => score,
  ratingLabel: (score, count) => `${score}, ${count}`,
  sourceLink: (source, author) => `${source} ${author}`,
  sourceProfile: (source) => source,
};
const FIRST_AUTHOR = readers.getRating()?.featuredReviews[0]?.author ?? "";

test("reviews-strip layout: auto unless the content names another layout exactly", () => {
  assert.deepEqual([...REVIEWS_LAYOUTS], ["auto", "grid", "aggregate", "single", "headline", "list"]);
  assert.equal(resolveReviewsLayout("list"), "list");
  for (const value of [undefined, "", "carousel", "Grid", 2]) assert.equal(resolveReviewsLayout(value), "auto", String(value));
});

test("reviews-strip list (RS-UI-C04): every quote up to the limit, all of them without one; other looks keep their count", () => {
  const rating = readers.getRating();
  assert.ok(rating);
  const many = { ...rating, featuredReviews: Array.from({ length: 7 }, () => rating.featuredReviews[0]) };
  const count = (layout: "list" | "auto" | "grid" | "aggregate", limit?: number, from: typeof many | null = many) =>
    stripQuotes({ layout, limit, rating: from, testimonials: Array.from({ length: 6 }, () => ({ quote: "Κ", author: "Α" })) }).length;
  assert.equal(count("list"), 7);
  assert.equal(count("list", 5), 5);
  assert.equal(count("list", undefined, null), 6);
  assert.deepEqual([count("auto"), count("grid"), count("aggregate")], [3, 3, 0]);
});

test("reviews-strip list (RS-UI-C04): three quotes stacked, the rest behind «Περισσότερες κριτικές», nothing moving", () => {
  const rating = readers.getRating();
  assert.ok(rating);
  const withReviews = (count: number) => ({ ...rating, featuredReviews: Array.from({ length: count }, () => rating.featuredReviews[0]) });
  const out = strip({ layout: "list", rating: withReviews(5) });
  const [shown, rest] = out.split("<details");
  assert.match(shown, /<ul [^>]*role="list"/);
  assert.equal(shown.split("<li").length - 1, 3);
  assert.match(rest, /<summary [^>]*>Περισσότερες κριτικές<\/summary><ul [^>]*role="list"/);
  assert.equal(rest.split("<li").length - 1, 2);
  assert.ok(!out.includes('aria-roledescription="καρουζέλ"') && !out.includes("transition-delay"));
  assert.ok(out.includes(FIRST_AUTHOR));
  assert.ok(!strip({ layout: "list", rating: withReviews(3) }).includes("<details"));
});

test("reviews-strip (RS-UI-C05): the average's stars are one image read as the rating and the count, in the page's language", () => {
  const rating = readers.getRating();
  assert.ok(rating);
  const one = { ...rating, average: 5, count: 1 };
  const many = { ...rating, average: 5, count: 28 };
  assert.ok(strip({ rating: many }).includes('role="img" aria-label="5 στα 5, 28 κριτικές"'));
  assert.ok(strip({ rating: one }).includes('aria-label="5 στα 5, 1 κριτική"'));
  const english = html(createElement(ReviewsStrip, { locale: "en", rating: many, testimonials: [], presence: readers.getPresence(), reviewsRoutable: false }), "en");
  assert.ok(english.includes('aria-label="5 out of 5, 28 reviews"'));
});

test("reviews-strip: auto is today's markup (featured reviews in the carousel, on the tinted band)", () => {
  assert.ok(FIRST_AUTHOR, "the doctor example has featured reviews");
  const out = strip();
  assert.equal(out, strip({ layout: "auto", tone: "surface" }));
  assert.ok(out.startsWith('<section class="bg-surface">'));
  assert.ok(out.includes('aria-roledescription="καρουζέλ"'));
  assert.ok(out.includes(FIRST_AUTHOR));
});

test("reviews-strip grid: the featured reviews as cards, never the carousel, on a pinned single column below md", () => {
  const out = strip({ layout: "grid" });
  assert.ok(!out.includes('aria-roledescription="καρουζέλ"'));
  assert.ok(out.includes("grid grid-cols-1 gap-8 md:grid-cols-3"));
  assert.ok(out.includes(FIRST_AUTHOR));
});

test("reviews-strip aggregate: the average, its caption and the platform links — no quotes at all", () => {
  const out = strip({ layout: "aggregate" });
  assert.ok(!out.includes(FIRST_AUTHOR), "no review author");
  assert.ok(!out.includes('aria-roledescription="καρουζέλ"') && !out.includes("md:grid-cols-3"), "no quotes in any form");
  assert.ok(out.includes("με βάση"), "the caption");
  assert.ok(out.includes(`href="${readers.getPresence().google}"`), "the platform link");
  assert.equal(strip({ layout: "aggregate", rating: null }), "", "nothing to show without an average");
});

test("reviews-strip single (RS-UI-S08): featured reviews one at a time as large cards, dots and no autoplay or pause", () => {
  const html = strip({ layout: "single" });
  assert.ok(html.includes(SINGLE_QUOTE_CARD_CLASS) && html.includes(SINGLE_QUOTE_TEXT_CLASS) && html.includes(FIRST_AUTHOR));
  assert.ok(html.includes('role="region" aria-roledescription='), "the shared carousel");
  assert.ok(!html.includes(QUOTE_CARD_CLASS), "no small card");
  const figure = html.slice(html.indexOf(SINGLE_QUOTE_CARD_CLASS));
  assert.ok(figure.indexOf("lucide-star") < figure.indexOf("<blockquote"), "the stars are above the quote");
  assert.ok(figure.indexOf("<blockquote") < figure.indexOf("<figcaption"), "the initials are below it");
});

test("reviews-strip single preset: the carousel's recipe, and a lone quote is its card without one", () => {
  const input = (testimonials: { quote: string; author: string }[]) => ({
    locale: "el" as const,
    rating: null,
    testimonials,
    presence: readers.getPresence(),
    reviewsRoutable: false,
    rhythm: "classic" as const,
    layout: "single" as const,
    tone: "surface" as const,
    size: null,
    words: WORDS,
  });
  const two = reviewsStripPreset(input([{ quote: "Α", author: "Μ." }, { quote: "Β", author: "" }]));
  assert.ok(two);
  const { carousel } = two.recipes["reviews-carousel"] as { carousel: CarouselRecipe };
  assert.deepEqual([carousel.perView, carousel.pager, carousel.autoplay, carousel.labels.dots.length], ["single", "dots", false, 2]);
  const one = reviewsStripPreset(input([{ quote: "Α", author: "Μ." }]));
  assert.ok(one);
  assert.ok(!("reviews-carousel" in one.recipes), "one quote needs no carousel");
  assert.ok("reviews-single" in one.recipes);
});

test("reviews-strip single: switching back draws byte for byte the strip that never had the layout", () => {
  assert.notEqual(strip({ layout: "single" }), strip());
  assert.equal(strip({ layout: resolveReviewsLayout(undefined) }), strip({ layout: "auto" }));
});

const headlineInput = (overrides: Partial<ReviewsStripInput> = {}): ReviewsStripInput => ({
  locale: "el",
  rating: readers.getRating(),
  testimonials: readers.getTestimonials("el"),
  presence: readers.getPresence(),
  reviewsRoutable: false,
  rhythm: "classic",
  layout: "headline",
  tone: "surface",
  size: null,
  words: WORDS,
  ...overrides,
});
const testimonialsOf = (count: number) => Array.from({ length: count }, (_, index) => ({ quote: `Κριτική ${index}`, author: "Α." }));

test("reviews-strip headline (RS-UI-S10): four quotes unless limit says otherwise, never more than five", () => {
  const pick = (limit?: number) => stripQuotes({ limit, rating: null, layout: "headline", testimonials: testimonialsOf(12) }).length;
  assert.deepEqual([pick(undefined), pick(9), pick(2), pick(0)], [4, 5, 2, 0]);
});

test("reviews-strip headline: a grid of today's quote tiles, even with featured reviews, three across with five", () => {
  const html = strip({ layout: "headline" });
  assert.ok(!html.includes('aria-roledescription='), "never the carousel");
  assert.ok(html.includes(QUOTE_CARD_CLASS) && html.includes(HEADLINE_GRID_CLASS[4]));
  for (const [count, grid] of [[1, 4], [4, 4], [5, 5]] as const) {
    const preset = reviewsStripPreset(headlineInput({ rating: null, testimonials: testimonialsOf(count), limit: 5 }));
    assert.ok(preset);
    const recipe = preset.recipes["reviews-grid"] as { className: string };
    assert.ok(recipe.className.endsWith(HEADLINE_GRID_CLASS[grid]), `${count}: ${recipe.className}`);
  }
});

const HEADLINE_WORDS: ReviewsStripWords = { ...WORDS, headline: (count, _average, stars) => `${count} κριτικές, ${stars} αστέρια` };
const storedRating = (count: number, average: number) => {
  const rating = readers.getRating();
  assert.ok(rating, "the doctor example has a rating");
  return { ...rating, count, average };
};
type RatingNode = { id: string; props?: { text?: string }; children?: RatingNode[] };
const nodeById = (node: RatingNode, id: string): RatingNode | undefined => (node.id === id ? node : node.children?.map((child) => nodeById(child, id)).find(Boolean));

test("reviews-strip headline: the stored rating as one large line over its stars and note, no average number or caption", () => {
  const preset = reviewsStripPreset(headlineInput({ rating: storedRating(28, 5), words: HEADLINE_WORDS, basedOn: "με βάση {count}", note: "βάσει Google" }));
  assert.ok(preset);
  const box = nodeById(preset.tree as RatingNode, "reviews-rating");
  assert.deepEqual(box?.children?.map((child) => child.id), ["reviews-headline", "reviews-stars", "reviews-note"]);
  assert.equal(box?.children?.[0].props?.text, "28 κριτικές, 5 αστέρια");
  assert.equal((preset.recipes["reviews-headline"] as string), HEADLINE_TEXT_CLASS);
  assert.ok(!("reviews-average" in preset.recipes) && !("reviews-caption" in preset.recipes));
});

test("reviews-strip headline: with no rating no headline stands in, and the quotes and links still draw", () => {
  const preset = reviewsStripPreset(headlineInput({ rating: null, testimonials: testimonialsOf(4), words: HEADLINE_WORDS, reviewSources: ["google"] }));
  assert.ok(preset);
  assert.equal(nodeById(preset.tree as RatingNode, "reviews-rating"), undefined);
  assert.ok(nodeById(preset.tree as RatingNode, "reviews-grid"));
  assert.ok(nodeById(preset.tree as RatingNode, "reviews-links"));
});

test("reviews-strip headline: the page's own words come from the messages, plural and all, in both languages", () => {
  const rating = storedRating(28, 5);
  assert.ok(strip({ layout: "headline", rating }).includes(">28 κριτικές, 5 αστέρια</p>"));
  assert.ok(strip({ layout: "headline", rating: storedRating(1, 1) }).includes(">1 κριτική, 1 αστέρι</p>"));
});

test("reviews-strip headline: switching back draws byte for byte the strip that never had the layout", () => {
  assert.notEqual(strip({ layout: "headline" }), strip());
  assert.equal(strip({ layout: resolveReviewsLayout(undefined) }), strip());
});

test("reviews-strip tone: plain drops the tinted band and adds no empty class", () => {
  const out = strip({ tone: "plain" });
  assert.ok(out.startsWith("<section><div"));
  assert.ok(!out.includes("bg-surface"));
});

// ---- presence-links

const links = (props: Partial<ComponentProps<typeof PresenceLinks>> = {}) =>
  html(createElement(PresenceLinks, { presence: readers.getPresence(), vertical: "doctor", ...props }));

test("presence-links style: text unless the content names another style exactly; text is today's markup", () => {
  assert.deepEqual([...PRESENCE_STYLES], ["text", "pills", "icons"]);
  for (const value of [undefined, "", "Pills", "buttons"]) assert.equal(resolvePresenceStyle(value), "text", String(value));
  const out = links();
  assert.equal(out, links({ style: "text" }));
  // `min-h-6`: a 24 px tap target (live test 2026-10-07); the look is today's.
  assert.ok(out.includes('class="inline-flex min-h-6 items-center gap-2 text-sm font-medium tracking-wide text-foreground/85 transition-colors hover:text-gold"'));
});

test("presence-links: a long name with no spaces may wrap; a normal name keeps today's classes (audit 38 SECTB-04)", () => {
  const long = "Χ".repeat(150);
  const out = links({ labels: { google: long } });
  assert.ok(out.includes("max-w-full min-w-0 [overflow-wrap:anywhere]"));
  // Only the link with the long name changes; the others keep today's markup.
  assert.equal(out.split("[overflow-wrap:anywhere]").length - 1, 1);
  assert.ok(!links({ labels: { google: "Το ιατρείο μου στο Google" } }).includes("overflow-wrap"));
});

test("presence-links: a link the gate refuses (javascript:, ftp:) draws nothing (audit 38 GAPS-04)", () => {
  const presence = { ...readers.getPresence(), google: "javascript:alert(1)", goldenGuide: "ftp://xo.gr/x" } as ReturnType<typeof readers.getPresence>;
  const out = links({ presence });
  assert.ok(!out.includes("javascript:"));
  assert.ok(!out.includes("ftp://"));
  assert.ok(out.includes("<a "), "the other platforms are still drawn");
});

test("presence-links pills: bordered rounded links of at least 44 px, the name and the external-link mark kept", () => {
  const out = links({ style: "pills" });
  const anchors = out.match(/<a [^>]*>/g) ?? [];
  assert.ok(anchors.length >= 2, "the doctor example has several platforms");
  for (const anchor of anchors) assert.ok(/class="[^"]*rounded-full border border-border px-4 py-2[^"]*min-h-11|class="[^"]*min-h-11[^"]*rounded-full border border-border px-4 py-2/.test(anchor), anchor);
  assert.ok(out.includes("Google"));
});

test("presence-links icons: DoctorAnytime's own glyph, the external-link mark elsewhere, the name always visible", () => {
  const out = links({ style: "icons" });
  const anchors = out.match(/<a [^>]*>[\s\S]*?<\/a>/g) ?? [];
  assert.ok(anchors.length >= 2);
  for (const anchor of anchors) {
    assert.ok(/^<a [^>]*><svg[^>]*aria-hidden="true"/.test(anchor), `the glyph comes first and is hidden from assistive technology: ${anchor.slice(0, 80)}`);
    assert.ok(/<\/svg>[^<]+(<span class="sr-only">[^<]*<\/span>)?<\/a>$/.test(anchor), "the visible name follows the glyph, then only the hidden new-tab notice");
  }
  const doctorAnytime = anchors.find((anchor) => anchor.includes("DoctorAnytime")) ?? "";
  assert.ok(doctorAnytime && !doctorAnytime.includes("lucide-external-link"), "DoctorAnytime has its own glyph");
  const google = anchors.find((anchor) => anchor.includes(">Google<")) ?? anchors.find((anchor) => anchor.includes("Google")) ?? "";
  assert.ok(google.includes("lucide-external-link"), "a platform without a glyph shows the external-link mark");
});

// ---- map-embed

const EMBED = "https://maps.google.com/maps?cid=100000000000000001&output=embed";
const map = (props: Partial<ComponentProps<typeof MapEmbed>> = {}) =>
  html(createElement(MapEmbed, { googleMapsUrl: null, coords: null, addressQuery: "", embedUrl: EMBED, ...props }));

test("map-embed height: md (h-96) unless the content names another height exactly; md is today's markup in both modes", () => {
  assert.deepEqual([...MAP_HEIGHTS], ["md", "sm", "lg"]);
  assert.deepEqual(MAP_HEIGHTS.map(mapHeightClass), ["h-96", "h-64", "h-[32rem]"]);
  for (const value of [undefined, "", "large", "MD"]) assert.equal(resolveMapHeight(value), "md", String(value));
  for (const requireConsent of [true, false]) assert.equal(map({ requireConsent }), map({ requireConsent, height: "md" }));
});

test("map-embed height: one class for the card, the iframe and the on-demand box, so nothing shifts", () => {
  const card = map({ height: "sm" });
  assert.ok(card.includes("h-64") && !card.includes("h-96"));
  const lazy = map({ height: "lg", requireConsent: false });
  assert.ok(lazy.includes('class="relative h-[32rem] w-full bg-muted/30"'), "the on-demand box");
  assert.ok(/<noscript><iframe [^>]*class="h-\[32rem\] w-full"/.test(lazy), "the no-JS iframe");
  assert.ok(!lazy.includes("h-96"));
});

// ---- the field specs

test("media specs: every variant offers exactly the renderer's keywords, its default is the renderer's", () => {
  const cases: Array<[string, string, readonly string[], string]> = [
    ["photo-gallery", "layout", GALLERY_LAYOUTS, resolveGalleryLayout(undefined)],
    ["reviews-strip", "layout", REVIEWS_LAYOUTS, resolveReviewsLayout(undefined)],
    ["presence-links", "style", PRESENCE_STYLES, resolvePresenceStyle(undefined)],
  ];
  for (const [type, name, values, fallback] of cases) {
    const variant = FIELD_SPECS[type].variant;
    assert.ok(variant, type);
    assert.equal(variant.name, name);
    assert.deepEqual(variant.options.map((option) => option.value), [...values], type);
    assert.equal(variant.default, fallback, type);
    for (const option of variant.options) assert.ok(option.schematic.length > 0 && option.label.trim() !== "", `${type} ${option.value}`);
  }
  assert.equal(FIELD_SPECS["reviews-strip"].variant?.options.find((option) => option.value === "auto")?.label, "Κυλιόμενες κριτικές");
  assert.match(FIELD_SPECS["reviews-strip"].variant?.description ?? "", /δεοντολογίας/, "the chooser warns about publishing patients' words");
  const height = FIELD_SPECS["map-embed"].fields.find((field) => field.name === "height");
  assert.ok(height && height.kind === "choice" && height.group === "style");
  assert.deepEqual(height.options.map((option) => option.value), [...MAP_HEIGHTS]);
  assert.equal(height.default, resolveMapHeight(undefined));
});

test("media specs: «Λίστα κριτικών» is the last reviews layout, with its sentence, and auto stays the default (RS-UI-C04)", () => {
  const variant = FIELD_SPECS["reviews-strip"].variant;
  assert.ok(variant);
  const last = variant.options.at(-1);
  assert.deepEqual([last?.value, last?.label, variant.default], ["list", "Λίστα κριτικών", "auto"]);
  assert.ok(JSON.stringify(variant).includes("Λίστα κριτικών: οι τρεις πρώτες"));
});

test("media specs: the gallery's shape is offered only where a layout uses it; the count only where quotes show", () => {
  const aspect = FIELD_SPECS["photo-gallery"].fields.find((field) => field.name === "aspect");
  assert.deepEqual(aspect?.showIf, { variants: ["grid", "carousel"] });
  const limit = FIELD_SPECS["reviews-strip"].fields.find((field) => field.name === "limit");
  assert.deepEqual(limit?.showIf, { variants: ["auto", "grid", "single", "headline", "list"] });
  const lightbox = FIELD_SPECS["photo-gallery"].fields.find((field) => field.name === "lightbox");
  assert.ok(lightbox && lightbox.kind === "toggle" && lightbox.default === false && lightbox.group === "style");
});
