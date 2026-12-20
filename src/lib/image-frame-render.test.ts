import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AboutDoctor } from "@/components/sections/about-doctor";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { doctorHeroInput } from "@/components/sections/registry/people";
import { Services, type ServiceCard } from "@/components/sections/services";
import { ServiceDetail } from "@/components/services/service-detail";
import type { ServicePage } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent } from "@/lib/test-fixtures/spec-harness";
import {
  ABOUT_PORTRAIT_FRAME_CLASS,
  ABOUT_PORTRAIT_FREE_UNSIZED_FRAME_CLASS,
  ABOUT_PORTRAIT_CLASS,
  ABOUT_STACKED_FRAME_CLASS,
  ABOUT_STACKED_FREE_UNSIZED_FRAME_CLASS,
  AUDIOBOOK_COVER_CLASS,
  AUDIOBOOK_COVER_FREE_UNSIZED_CLASS,
  FREEFORM_GALLERY_IMAGE_CLASS,
  FREEFORM_GALLERY_IMAGE_FREE_CLASS,
  FREEFORM_IMAGE_CLASS,
  FREEFORM_IMAGE_FREE_CLASS,
  FREE_PHOTO_CLASS,
  GALLERY_OWN_SHAPE_PHOTO_CLASS,
  FREE_PHOTO_FILL_CLASS,
  HERO_PORTRAIT_BOX_CLASS,
  HERO_PORTRAIT_BOX_LARGE_CLASS,
  HERO_PORTRAIT_CLASS,
  HERO_PORTRAIT_FREE_BOX_CLASS,
  HERO_PORTRAIT_FREE_LARGE_BOX_CLASS,
  HERO_PORTRAIT_FREE_SIZES,
  HERO_PORTRAIT_FREE_SIZES_LARGE,
  HERO_PORTRAIT_FREE_UNSIZED_BOX_CLASS,
  HERO_PORTRAIT_FREE_UNSIZED_LARGE_BOX_CLASS,
  HERO_PORTRAIT_SIZES,
  HERO_PORTRAIT_SIZES_LARGE,
  SERVICE_ACCORDION_IMAGE_CLASS,
  SERVICE_ACCORDION_IMAGE_FREE_CLASS,
  SERVICE_BADGE_GLYPH_FREE_CLASS,
  SERVICE_ICON_CLASS,
  SERVICE_ICON_FREE_CLASS,
  SERVICE_ICON_LINKED_CLASS,
  SERVICE_ICON_LINKED_FREE_CLASS,
  SERVICE_IMAGE_CLASS,
  SERVICE_IMAGE_FREE_FILL_CLASS,
  SERVICE_IMAGE_LINKED_CLASS,
  SERVICE_IMAGE_WRAP_CLASS,
  SERVICE_IMAGE_WRAP_FREE_CLASS,
  SERVICE_IMAGE_WRAP_FREE_FILL_CLASS,
  SERVICE_PAGE_PHOTO_FREE_CLASS,
  SERVICE_PAGE_PHOTO_FREE_FILL_CLASS,
  SERVICE_PHOTO_CARD_CLASS,
  SERVICE_PHOTO_CARD_LINKED_CLASS,
  SERVICE_ROWS_FREE_PHOTO_CLASS,
  SERVICE_ROWS_FREE_WRAP_CLASS,
  SERVICE_ROWS_ICON_CLASS,
  SERVICE_ROWS_IMAGE_WRAP_CLASS,
} from "@/lib/parts/recipes";
import { heroPortraitRecipe } from "@/lib/parts/presets/doctor-hero";
import { FreeformSection } from "@/components/sections/freeform";
import { PartsSection } from "@/components/parts/parts-section";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { audiobookCover, type AudiobookCover } from "@/lib/audiobook";
import { galleryCellClass, mapPhotoGalleryItems, type PhotoGalleryItem } from "@/lib/photo-gallery";
import { imageClassName } from "@/lib/parts/part-classes";
import type { PartsData } from "@/lib/parts/parts-data";
import { audiobookPreset } from "@/lib/parts/presets/audiobook";
import { resolvePartTree, type PartsSources } from "@/lib/parts/resolve";
import { Part } from "@/lib/parts/schema";
import { BORDER, HOVER, IMAGE_ASPECT, IMAGE_BASE_CLASS, IMAGE_FIT, RADIUS, SHADOW } from "@/lib/parts/style-classes";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

/*
 * The «free» frame at the doctor-hero and about-doctor portraits (IMAGE-FRAME-DESIGN §4.2, §7 rules 1, 4, 5, 6).
 * Pure: the sections are rendered with react-dom/server and the portrait's box and image are read back. The tests
 * import the class constants and never spell a class-like word of their own (the Tailwind scanner reads test files).
 */

const SIZED = { portraitWidth: 800, portraitHeight: 1000 };
const UNSIZED = { portraitWidth: null, portraitHeight: null };

const heroBase: ComponentProps<typeof DoctorHero> = {
  layout: "split",
  doctorName: "Ιωάννης Παπαδόπουλος",
  specialty: "Ουρολόγος",
  doctorAnytimeUrl: null,
  hasCalcom: false,
  portraitSrc: "content/media/portrait.png",
  portraitUrl: "/media/portrait.png",
  ...SIZED,
};
const aboutBase: ComponentProps<typeof AboutDoctor> = {
  portraitSrc: "content/media/portrait.png",
  portraitUrl: "/media/portrait.png",
  ...SIZED,
};

const hero = (over: Partial<ComponentProps<typeof DoctorHero>> = {}) => renderToStaticMarkup(createElement(DoctorHero, { ...heroBase, ...over }));
const about = (over: Partial<ComponentProps<typeof AboutDoctor>> = {}) => renderToStaticMarkup(createElement(AboutDoctor, { ...aboutBase, ...over }));

interface Portrait {
  box: string[];
  image: string[];
  imageTag: string;
}

/** The portrait's box (the div that wraps the picture) and its `<img>`, as class lists. */
function portraitOf(markup: string): Portrait {
  const found = /<div(?: class="([^"]*)")?><picture[^>]*>(?:<source[^>]*>)*<img ([^>]*?)\/>|<div(?: class="([^"]*)")?><img ([^>]*?)\/>/.exec(markup);
  assert.ok(found, "the portrait is drawn");
  const boxClass = found[1] ?? found[3] ?? "";
  const imageTag = found[2] ?? found[4] ?? "";
  const imageClass = /class="([^"]*)"/.exec(imageTag)?.[1] ?? "";
  return { box: boxClass.split(/\s+/).filter(Boolean), image: imageClass.split(/\s+/).filter(Boolean), imageTag };
}

const words = (classes: string) => classes.split(/\s+/).filter(Boolean);
/** The two fits, read from the constants: «free» contains, a frame covers. */
const CONTAIN = words(FREE_PHOTO_FILL_CLASS)[0];
const COVER = words(HERO_PORTRAIT_CLASS)[0];
const FRAME_TOKEN =/^(?:bg-|rounded|overflow-|border|shadow)/;
const frameTokens = (classes: string[]) => classes.filter((token) => FRAME_TOKEN.test(token));
const isFilled = (imageTag: string) => /style="[^"]*position:absolute/.test(imageTag);
const hasSize = (imageTag: string) => /\swidth="\d+"/.test(imageTag) && /\sheight="\d+"/.test(imageTag);

test("an image without a frame key draws exactly as before: absent, framed and any other value are the same markup", () => {
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const input = (portraitFrame?: unknown) => doctorHeroInput({ layout: "split", ...(portraitFrame === undefined ? {} : { portraitFrame }) }, "el", "h1", readers);
  for (const value of [undefined, "framed", "", "Free", "FREE", true, 1, null, {}]) {
    assert.equal("portraitFree" in input(value), false, `the hero input has no portraitFree key for ${JSON.stringify(value)}`);
  }
  assert.equal(input("free").portraitFree, true, "only the exact string \"free\" is free");
  // The component given no key and the component given the framed look draw the same bytes (every old golden stays).
  assert.equal(hero(), hero({ portraitFree: undefined }));
  assert.equal(about(), about({ portraitFree: undefined }));
  // Framed uses today's constants at both sizes.
  const framed = portraitOf(hero());
  assert.deepEqual(framed.box, words(HERO_PORTRAIT_BOX_CLASS));
  assert.deepEqual(framed.image, words(HERO_PORTRAIT_CLASS));
  assert.deepEqual(portraitOf(hero({ portraitSize: "large" })).box, words(HERO_PORTRAIT_BOX_LARGE_CLASS));
  assert.ok(hero().includes(HERO_PORTRAIT_SIZES) && hero({ portraitSize: "large" }).includes(HERO_PORTRAIT_SIZES_LARGE));
  assert.deepEqual(portraitOf(about()).box, words(ABOUT_PORTRAIT_FRAME_CLASS));
  assert.deepEqual(portraitOf(about()).image, words(ABOUT_PORTRAIT_CLASS));
  assert.deepEqual(portraitOf(about({ layout: "stacked" })).box, words(ABOUT_STACKED_FRAME_CLASS));
});

test("the free hero portrait shows the whole picture with no frame (A1, both sizes)", () => {
  for (const portraitSize of [undefined, "large"] as const) {
    for (const size of [SIZED, UNSIZED]) {
      const { box, image } = portraitOf(hero({ portraitFree: true, portraitSize, ...size }));
      assert.deepEqual(frameTokens(box), [], `box ${portraitSize} ${JSON.stringify(size)}`);
      assert.deepEqual(frameTokens(image), [], `image ${portraitSize} ${JSON.stringify(size)}`);
      assert.ok(image.includes(CONTAIN), "the whole picture is visible");
      assert.ok(!image.includes(COVER));
    }
  }
});

test("free portrait grows one width step in both portrait sizes (the four rows of 4.2)", () => {
  const rows = [
    // [portraitSize, sized, box, image, fill, sizes]
    [undefined, true, HERO_PORTRAIT_FREE_BOX_CLASS, FREE_PHOTO_CLASS, false, HERO_PORTRAIT_FREE_SIZES],
    ["large", true, HERO_PORTRAIT_FREE_LARGE_BOX_CLASS, FREE_PHOTO_CLASS, false, HERO_PORTRAIT_FREE_SIZES_LARGE],
    [undefined, false, HERO_PORTRAIT_FREE_UNSIZED_BOX_CLASS, FREE_PHOTO_FILL_CLASS, true, HERO_PORTRAIT_FREE_SIZES],
    ["large", false, HERO_PORTRAIT_FREE_UNSIZED_LARGE_BOX_CLASS, FREE_PHOTO_FILL_CLASS, true, HERO_PORTRAIT_FREE_SIZES_LARGE],
  ] as const;
  for (const [portraitSize, sized, box, image, fill, sizes] of rows) {
    const label = `${portraitSize ?? "normal"} ${sized ? "sized" : "unsized"}`;
    assert.deepEqual(heroPortraitRecipe(portraitSize, true, sized), { box, image, fill, sizes }, label);
    const markup = hero({ portraitFree: true, portraitSize, ...(sized ? SIZED : UNSIZED) });
    const drawn = portraitOf(markup);
    assert.deepEqual(drawn.box, words(box), `${label}: box`);
    assert.deepEqual(drawn.image, words(image), `${label}: image`);
    // An unsized picture has no variants to choose from, so it carries no `sizes`; the recipe still says which.
    if (sized) assert.ok(markup.includes(sizes), `${label}: sizes`);
  }
  // The widths the box is capped at: 448 px and 512 px against the framed 384 px and 440 px.
  assert.ok(HERO_PORTRAIT_FREE_SIZES.endsWith("448px") && HERO_PORTRAIT_FREE_SIZES_LARGE.endsWith("512px"));
  const [boxCap] = words(HERO_PORTRAIT_FREE_BOX_CLASS).slice(-1);
  assert.notEqual(boxCap, words(HERO_PORTRAIT_FREE_LARGE_BOX_CLASS).slice(-1)[0], "large is one step wider than normal");
  // A photo of known size is never upscaled: no width class stretches it, `max-w-full` only shrinks it to the box.
  assert.ok(!words(FREE_PHOTO_CLASS).includes("w-full"), "the image is never stretched to the box's width");
  assert.ok(words(FREE_PHOTO_CLASS).includes("max-w-full"), "the image only shrinks to the box");
});

test("a free photo smaller than its box keeps its own size (200 × 250 in both portrait sizes)", () => {
  for (const portraitSize of [undefined, "large"] as const) {
    const markup = hero({ portraitFree: true, portraitSize, portraitWidth: 200, portraitHeight: 250 });
    const { image } = portraitOf(markup);
    assert.ok(!image.includes("w-full"), `${portraitSize ?? "normal"}: the 200 px photo is not stretched`);
    assert.ok(image.includes("max-w-full"), `${portraitSize ?? "normal"}: it only shrinks`);
    assert.match(markup, /<img[^>]*width="200"/, `${portraitSize ?? "normal"}: its own width is drawn`);
  }
});

test("free with neither key set returns today's values", () => {
  assert.deepEqual(heroPortraitRecipe(undefined, false, true), {
    box: HERO_PORTRAIT_BOX_CLASS,
    image: HERO_PORTRAIT_CLASS,
    fill: true,
    sizes: HERO_PORTRAIT_SIZES,
  });
  assert.equal(heroPortraitRecipe("normal", false, false).box, HERO_PORTRAIT_BOX_CLASS);
  assert.equal(heroPortraitRecipe("large", false, true).box, HERO_PORTRAIT_BOX_LARGE_CLASS);
});

test("the free about-doctor portrait shows the whole picture with no frame (A2 side by side, A3 stacked)", () => {
  for (const layout of ["photo-left", "photo-right", "stacked"] as const) {
    for (const size of [SIZED, UNSIZED]) {
      const { box, image } = portraitOf(about({ layout, portraitFree: true, ...size }));
      assert.deepEqual(frameTokens(box), [], `box ${layout} ${JSON.stringify(size)}`);
      assert.deepEqual(frameTokens(image), [], `image ${layout} ${JSON.stringify(size)}`);
      assert.ok(image.includes(CONTAIN) && !image.includes(COVER), layout);
    }
  }
});

test("a free picture of known size keeps its own shape; of unknown size it keeps a transparent box", () => {
  // Sized: width and height attributes reserve the box, no `fill` (no absolutely positioned image), A1, A2, A3.
  const sized = [hero({ portraitFree: true }), about({ portraitFree: true }), about({ layout: "stacked", portraitFree: true })];
  for (const markup of sized) {
    const { imageTag, image } = portraitOf(markup);
    assert.ok(hasSize(imageTag) && !isFilled(imageTag), imageTag);
    assert.deepEqual(image, words(FREE_PHOTO_CLASS));
  }
  assert.deepEqual(portraitOf(about({ portraitFree: true })).box, [], "the frame box keeps its div and loses every class");
  // Unsized: the shape box stays (without its frame tokens) and the image fills it.
  const unsized = [
    [hero({ portraitFree: true, ...UNSIZED }), words(HERO_PORTRAIT_FREE_UNSIZED_BOX_CLASS)],
    [about({ portraitFree: true, ...UNSIZED }), words(ABOUT_PORTRAIT_FREE_UNSIZED_FRAME_CLASS)],
    [about({ layout: "stacked", portraitFree: true, ...UNSIZED }), words(ABOUT_STACKED_FREE_UNSIZED_FRAME_CLASS)],
  ] as const;
  for (const [markup, shape] of unsized) {
    const { box, imageTag } = portraitOf(markup);
    assert.deepEqual(box, shape);
    assert.ok(isFilled(imageTag), imageTag);
    assert.deepEqual(portraitOf(markup).image, words(FREE_PHOTO_FILL_CLASS));
  }
});

/*
 * The «free» frame at the service pictures (§4.3 A4-A7, §7 rules 4, 5, 7, 8 and the readers of rule 10): the services
 * section's photo cards, accordion photo and icon badge, and the service page's hero photo, rendered as the site draws them.
 */

const SERVICES_INTL = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const inIntl = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, SERVICES_INTL, node));

const PHOTO = { src: "content/media/services/a.png", url: "/media/services/a.png", width: 800, height: 600, alt: "Φωτογραφία" };
const UNSIZED_PHOTO = { ...PHOTO, src: "content/media/services/b.png", url: "/media/services/b.png", width: null, height: null };
const SMALL_PHOTO = { ...PHOTO, src: "content/media/services/c.png", url: "/media/services/c.png", width: 200, height: 150 };
const TALL_PHOTO = { ...PHOTO, src: "content/media/services/d.png", url: "/media/services/d.png", width: 600, height: 900 };
const ICON_PATH = "content/media/services/i.svg";
const DEFAULT_ICON_URL = "/media/services/default.svg";
const OWN_ICON_URL = "/media/services/i.svg";

const card = (over: Partial<ServiceCard> = {}): ServiceCard => ({ slug: "a", name: "Υπηρεσία", description: "Περιγραφή", duration: null, iconSrc: null, ...over });
const services = (list: ServiceCard[], over: Partial<ComponentProps<typeof Services>> = {}) => inIntl(createElement(Services, { services: list, ...over }));

interface Drawn {
  /** The class list of the `<img>`, its whole tag, and the class list of the element that wraps its `<picture>`/`<img>`. */
  image: string[];
  imageTag: string;
  parent: string[];
}

/** The `<img>` whose src is `url`, and the box around it. */
function drawnPicture(markup: string, url: string): Drawn {
  const found = new RegExp(`<(?:div|span)(?: class="([^"]*)")?[^>]*>(?:<picture[^>]*>(?:<source[^>]*>)*)?<img ([^>]*src="${url}"[^>]*?)/>`).exec(markup);
  assert.ok(found, `${url} is drawn`);
  const imageTag = found[2];
  return { parent: words(found[1] ?? ""), imageTag, image: words(/class="([^"]*)"/.exec(imageTag)?.[1] ?? "") };
}
const drawnWidth = (tag: string) => /\swidth="(\d+)"/.exec(tag)?.[1];
/** Every `class` word of the markup, to ask whether a token is drawn at all. */
const everyClassWord = (markup: string) => new Set([...markup.matchAll(/class="([^"]*)"/g)].flatMap((match) => words(match[1])));
const GROWS = /(?:^|:)scale-/;

test("a service picture without a frame key draws exactly as before: no key, `undefined` and every layout are the same markup", () => {
  for (const layout of ["icon-cards", "photo-cards", "accordion"] as const) {
    const list = [card({ photo: PHOTO, iconSrc: OWN_ICON_URL, href: "/services/a" }), card({ slug: "b", photo: null })];
    assert.equal(services(list, { layout }), services(list.map((entry) => ({ ...entry, photoFree: undefined, iconFree: undefined })), { layout, defaultIconFree: undefined }), layout);
  }
  const framed = drawnPicture(services([card({ photo: PHOTO })], { layout: "photo-cards" }), PHOTO.url);
  assert.deepEqual(framed.image, words(SERVICE_IMAGE_CLASS));
  assert.deepEqual(framed.parent, words(SERVICE_IMAGE_WRAP_CLASS));
});

test("the free photo card shows the whole picture with no frame and no zoom, and the card is unchanged (A4)", () => {
  for (const href of [null, "/services/a"]) {
    for (const photo of [PHOTO, UNSIZED_PHOTO]) {
      const markup = services([card({ photo, photoFree: true, href })], { layout: "photo-cards" });
      const { image, parent } = drawnPicture(markup, photo.url);
      const label = `${href ?? "unlinked"} ${photo.width ? "sized" : "unsized"}`;
      assert.deepEqual(frameTokens(parent), [], `${label}: panel`);
      assert.deepEqual(frameTokens(image), [], `${label}: image`);
      assert.ok(image.includes(CONTAIN) && !image.includes(COVER), label);
      assert.ok(!image.some((token) => GROWS.test(token)), `${label}: no zoom`);
    }
    // The card keeps its own classes (its border, background and corners are the card's, not the image's frame).
    const framedMarkup = services([card({ photo: PHOTO, href })], { layout: "photo-cards" });
    const freeMarkup = services([card({ photo: PHOTO, photoFree: true, href })], { layout: "photo-cards" });
    const cardClass = href ? SERVICE_PHOTO_CARD_LINKED_CLASS : SERVICE_PHOTO_CARD_CLASS;
    for (const markup of [framedMarkup, freeMarkup]) assert.ok(markup.includes(`class="${cardClass}"`), `the ${href ?? "unlinked"} card keeps its classes`);
    assert.equal(everyClassWord(framedMarkup).has(words(SERVICE_IMAGE_LINKED_CLASS).find((token) => GROWS.test(token)) ?? ""), href !== null, "only a framed linked photo zooms");
  }
});

test("a free service photo of known size keeps its own shape, never larger than its own size; of unknown size, a transparent shape box (A4, A5)", () => {
  const sized = drawnPicture(services([card({ photo: PHOTO, photoFree: true })], { layout: "photo-cards" }), PHOTO.url);
  assert.ok(hasSize(sized.imageTag) && !isFilled(sized.imageTag), sized.imageTag);
  assert.deepEqual(sized.image, words(FREE_PHOTO_CLASS));
  assert.deepEqual(sized.parent, words(SERVICE_IMAGE_WRAP_FREE_CLASS));
  const small = drawnPicture(services([card({ photo: SMALL_PHOTO, photoFree: true })], { layout: "photo-cards" }), SMALL_PHOTO.url);
  assert.equal(drawnWidth(small.imageTag), "200", "its own width is drawn");
  assert.ok(!small.image.includes("w-full") && !small.image.includes("size-full") && small.image.includes("max-w-full"), "a 200 px photo is never stretched");
  const unsized = drawnPicture(services([card({ photo: UNSIZED_PHOTO, photoFree: true })], { layout: "photo-cards" }), UNSIZED_PHOTO.url);
  assert.ok(isFilled(unsized.imageTag), unsized.imageTag);
  assert.deepEqual(unsized.image, words(SERVICE_IMAGE_FREE_FILL_CLASS));
  assert.deepEqual(unsized.parent, words(SERVICE_IMAGE_WRAP_FREE_FILL_CLASS));
  // «Γραμμές» only changes phones: a photo of known size keeps its own size on a tablet and a computer; on a phone the image
  // is a square of the row's width with the whole photo inside, so a tall photo never makes the row taller.
  for (const photo of [PHOTO, TALL_PHOTO]) {
    const rows = drawnPicture(services([card({ photo, photoFree: true })], { layout: "photo-cards", phoneLayout: "rows" }), photo.url);
    assert.ok(!isFilled(rows.imageTag), `${photo.width}×${photo.height}: a row's photo of known size is not filled`);
    assert.deepEqual(rows.parent, [...words(SERVICE_IMAGE_WRAP_FREE_CLASS), ...words(SERVICE_ROWS_FREE_WRAP_CLASS), ...words(SERVICE_ROWS_IMAGE_WRAP_CLASS)]);
    assert.deepEqual(rows.image, [...words(FREE_PHOTO_CLASS), ...words(SERVICE_ROWS_FREE_PHOTO_CLASS)], `${photo.width}×${photo.height}: the phone square`);
  }
  const plain = drawnPicture(services([card({ photo: TALL_PHOTO, photoFree: true })], { layout: "photo-cards" }), TALL_PHOTO.url);
  assert.deepEqual(plain.image, words(FREE_PHOTO_CLASS), "without «Γραμμές» no phone square is added");
  const smallRow = drawnPicture(services([card({ photo: SMALL_PHOTO, photoFree: true })], { layout: "photo-cards", phoneLayout: "rows" }), SMALL_PHOTO.url);
  assert.equal(drawnWidth(smallRow.imageTag), "200", "a row's 200 px photo keeps its own width");
  assert.ok(!smallRow.image.includes("w-full") && !smallRow.image.includes("size-full"), "a row's 200 px photo is never stretched on a tablet or desktop");
});

test("the free accordion photo loses its clip, rounding and border, linked or not (A5)", () => {
  for (const href of [null, "/services/a"]) {
    for (const photo of [PHOTO, UNSIZED_PHOTO]) {
      const markup = services([card({ photo, photoFree: true, href })], { layout: "accordion" });
      const { image, parent, imageTag } = drawnPicture(markup, photo.url);
      assert.deepEqual(frameTokens(parent), [], "frame");
      assert.deepEqual(frameTokens(image), [], "image");
      assert.ok(image.includes(CONTAIN) && !image.includes(COVER));
      assert.equal(isFilled(imageTag), photo.width === null, "a photo of known size is not filled");
      // The outer box (the link, or a div) holds the frame: it carries no frame token either.
      const outer = /<(?:a|div)[^>]*?class="([^"]*)"[^>]*><span class="/.exec(markup);
      assert.ok(outer, "the accordion image box");
      assert.deepEqual(words(outer[1]), words(SERVICE_ACCORDION_IMAGE_FREE_CLASS));
    }
  }
  const framed = services([card({ photo: PHOTO })], { layout: "accordion" });
  assert.ok(framed.includes(`class="${SERVICE_ACCORDION_IMAGE_CLASS}"`), "framed keeps today's box");
});

test("the free icon badge draws only the icon at the circle's size, linked or not (A6)", () => {
  for (const href of [null, "/services/a"]) {
    const framed = services([card({ iconSrc: OWN_ICON_URL, href })], { layout: "icon-cards" });
    const free = services([card({ iconSrc: OWN_ICON_URL, iconFree: true, href })], { layout: "icon-cards" });
    const badge = (markup: string) => words(new RegExp(`<span class="([^"]*)"><img [^>]*src="${OWN_ICON_URL}"`).exec(markup)?.[1] ?? "");
    assert.deepEqual(badge(framed), words(href ? SERVICE_ICON_LINKED_CLASS : SERVICE_ICON_CLASS));
    assert.deepEqual(badge(free), words(href ? SERVICE_ICON_LINKED_FREE_CLASS : SERVICE_ICON_FREE_CLASS));
    assert.deepEqual(frameTokens(badge(free)), [], "no circle, no background");
    const glyph = drawnPicture(free, OWN_ICON_URL);
    assert.deepEqual(glyph.image, words(SERVICE_BADGE_GLYPH_FREE_CLASS));
    assert.equal(drawnWidth(glyph.imageTag), "56", "drawn at the footprint of the 56 px circle");
    assert.equal(drawnWidth(drawnPicture(framed, OWN_ICON_URL).imageTag), "28");
  }
  // The phone row tokens still wrap the free badge.
  const rows = services([card({ iconSrc: OWN_ICON_URL, iconFree: true })], { layout: "icon-cards", phoneLayout: "rows" });
  assert.ok(rows.includes(`class="${SERVICE_ICON_FREE_CLASS} ${SERVICE_ROWS_ICON_CLASS}"`));
});

test("icon frame: the service's own iconFrame wins; only a service with no icon follows defaultIconFrame; a photo stored as the icon follows iconFrame", () => {
  const badgeOf = (markup: string, url: string) => new RegExp(`<span class="([^"]*)"><img [^>]*src="${url}"`).exec(markup)?.[1];
  const base = { layout: "icon-cards", defaultIcon: DEFAULT_ICON_URL } as const;
  // Own icon, framed (no key), with a FREE default: the own icon stays framed.
  const ownFramed = services([card({ iconSrc: OWN_ICON_URL })], { ...base, defaultIconFree: true });
  assert.equal(badgeOf(ownFramed, OWN_ICON_URL), SERVICE_ICON_CLASS);
  // Own icon free, with a framed default: free.
  const ownFree = services([card({ iconSrc: OWN_ICON_URL, iconFree: true })], base);
  assert.equal(badgeOf(ownFree, OWN_ICON_URL), SERVICE_ICON_FREE_CLASS);
  // No icon of its own: the default's choice.
  assert.equal(badgeOf(services([card()], { ...base, defaultIconFree: true }), DEFAULT_ICON_URL), SERVICE_ICON_FREE_CLASS);
  assert.equal(badgeOf(services([card()], base), DEFAULT_ICON_URL), SERVICE_ICON_CLASS);
  // A free default is not applied to a service that has its own free-less icon, nor does iconFree touch the default of another service.
  const mixed = services([card({ iconSrc: OWN_ICON_URL, iconFree: true }), card({ slug: "b" })], base);
  assert.equal(badgeOf(mixed, OWN_ICON_URL), SERVICE_ICON_FREE_CLASS);
  assert.equal(badgeOf(mixed, DEFAULT_ICON_URL), SERVICE_ICON_CLASS);
  // A photo stored as the icon is drawn as the photo card, and follows `iconFrame` (not `imageFrame`).
  const iconPhoto = { ...PHOTO, alt: "" };
  const photoIcon = (over: Partial<ServiceCard>) => services([card({ iconSrc: PHOTO.url, icon: iconPhoto, ...over })], { layout: "icon-cards" });
  assert.deepEqual(drawnPicture(photoIcon({ iconFree: true }), PHOTO.url).image, words(FREE_PHOTO_CLASS), "iconFrame free -> a free photo");
  assert.deepEqual(drawnPicture(photoIcon({ photoFree: true }), PHOTO.url).image, words(SERVICE_IMAGE_CLASS), "imageFrame does not reach the icon photo");
  assert.deepEqual(drawnPicture(photoIcon({}), PHOTO.url).image, words(SERVICE_IMAGE_CLASS));
  const accordion = services([card({ iconSrc: PHOTO.url, icon: iconPhoto, iconFree: true })], { layout: "accordion" });
  assert.deepEqual(drawnPicture(accordion, PHOTO.url).image, words(FREE_PHOTO_CLASS), "the accordion follows iconFrame too");
});

test("the service page's free hero photo shows the whole picture with no frame (A7)", () => {
  const content = loadContent(DOCTOR_EXAMPLE);
  const readers = fixedReaders(content);
  const page = readers.getServicePages("el")[0];
  const props = (over: Partial<ServicePage>) => ({
    service: { ...page, image: "content/media/services/a.png", imageUrl: "/media/services/a.png", imageWidth: 800, imageHeight: 600, imageAlt: "Φωτογραφία", ...over },
    related: [],
    homeLabel: "Αρχική",
    indexLabel: "Υπηρεσίες",
    indexHref: null,
    durationLabel: null,
    cta: null,
    phone: null,
    labels: { breadcrumb: "Διαδρομή", other: "Άλλες", bookTitle: "Κράτηση" },
  });
  const hero = (over: Partial<ServicePage>) => drawnPicture(inIntl(createElement(ServiceDetail, props(over))), "/media/services/a.png");

  const framed = hero({});
  assert.ok(framed.parent.includes("overflow-hidden") && framed.parent.includes("rounded-3xl"), "no key: today's frame");
  assert.equal(inIntl(createElement(ServiceDetail, props({}))), inIntl(createElement(ServiceDetail, props({ imageFrame: undefined }))));

  const sized = hero({ imageFrame: "free" });
  assert.deepEqual(frameTokens(sized.parent), []);
  assert.deepEqual(frameTokens(sized.image), []);
  assert.deepEqual(sized.parent, words(SERVICE_PAGE_PHOTO_FREE_CLASS));
  assert.deepEqual(sized.image, words(FREE_PHOTO_CLASS));
  assert.ok(hasSize(sized.imageTag) && !isFilled(sized.imageTag), "a known size draws width and height, no fill");
  assert.ok(sized.imageTag.includes('fetchPriority="high"') || sized.imageTag.includes("fetchpriority=\"high\""), "the hero keeps its priority");

  const small = hero({ imageFrame: "free", imageWidth: 300, imageHeight: 200 });
  assert.equal(drawnWidth(small.imageTag), "300");
  assert.ok(!small.image.includes("w-full") && small.image.includes("max-w-full"), "a 300 px photo is never stretched");

  const unsized = hero({ imageFrame: "free", imageWidth: null, imageHeight: null });
  assert.deepEqual(unsized.parent, words(SERVICE_PAGE_PHOTO_FREE_FILL_CLASS));
  assert.deepEqual(unsized.image, words(FREE_PHOTO_FILL_CLASS));
  assert.ok(isFilled(unsized.imageTag));
  assert.deepEqual(frameTokens(unsized.parent), []);
});

test("the readers carry a service's frame keys only when they are «free», so a site without them gets today's objects", () => {
  const content = loadContent(DOCTOR_EXAMPLE);
  if (content.vertical !== "doctor") throw new Error("the example is a doctor site");
  const withFrames = (imageFrame?: string, iconFrame?: string) => {
    const [first, ...rest] = content.practice.services;
    const edited = { ...content, practice: { ...content.practice, services: [{ ...first, image: "content/media/x.png", ...(imageFrame ? { imageFrame } : {}), ...(iconFrame ? { iconFrame } : {}) }, ...rest] } };
    return fixedReaders(parseContent(JSON.parse(JSON.stringify(edited))));
  };
  const keys = (readers: ReturnType<typeof withFrames>) => ({ practice: Object.keys(readers.getPractice("el").services[0]), page: Object.keys(readers.getServicePages("el")[0]) });
  const today = keys(withFrames());
  assert.equal(today.practice.some((key) => key.endsWith("Frame")) || today.page.some((key) => key.endsWith("Frame")), false);
  assert.deepEqual(keys(withFrames("framed", "framed")), today, "\"framed\" is the absent case");
  const free = withFrames("free", "free");
  assert.equal(free.getPractice("el").services[0].imageFrame, "free");
  assert.equal(free.getPractice("el").services[0].iconFrame, "free");
  assert.equal(free.getServicePages("el")[0].imageFrame, "free");
  assert.equal(withFrames("free").getPractice("el").services[0].iconFrame, undefined);
});

/*
 * The «free» frame at the gallery, audiobook, parts image and freeform pictures (§4.3 A8-A14, §7 rules 1, 4, 9).
 */

// The carousel layouts sit in their own chunk: load it before they are rendered.
await loadLazyComponents();

const galleryItem = (n: number, over: Partial<PhotoGalleryItem> = {}): PhotoGalleryItem => ({
  path: `content/media/gallery/p${n}.png`,
  url: `/media/gallery/p${n}.png`,
  width: 1600,
  height: 1200,
  alt: `Φωτογραφία ${n}`,
  caption: null,
  ...over,
});
const gallery = (photos: PhotoGalleryItem[], over: Partial<ComponentProps<typeof PhotoGallery>> = {}) =>
  inIntl(createElement(PhotoGallery, { photos, as: "h2", ...over }));

interface Tile {
  frame: string[];
  image: string[];
  imageTag: string;
}

/** Each photo's frame box (the element right under the figure, or under its lightbox button) and its `<img>`. */
function tilesOf(markup: string): Tile[] {
  return [...markup.matchAll(/<figure>([\s\S]*?)<\/figure>/g)].map((figure) => {
    const frame = /<(?:div|span)(?: class="([^"]*)")?>/.exec(figure[1]);
    const imageTag = /<img ([^>]*?)\/>/.exec(figure[1])?.[1] ?? "";
    assert.ok(frame && imageTag, "a tile has its box and its picture");
    return { frame: words(frame[1] ?? ""), imageTag, image: words(/class="([^"]*)"/.exec(imageTag)?.[1] ?? "") };
  });
}

const GALLERY_LAYOUTS = ["grid", "masonry", "carousel", "stage", "slideshow"] as const;

test("a gallery photo without a frame key draws exactly as before: absent, framed and any other value are the same items and markup", () => {
  const media = { mediaUrl: (path: unknown) => `/media/${String(path)}`, mediaDimensions: () => ({ width: 1600, height: 1200 }) };
  for (const value of [undefined, "framed", "", "Free", true, 1, null, {}]) {
    const [mapped] = mapPhotoGalleryItems([{ photo: "content/media/a.png", alt: "x", photoFrame: value }], media);
    assert.equal("free" in mapped, false, `no free key for ${JSON.stringify(value)}`);
  }
  assert.equal(mapPhotoGalleryItems([{ photo: "content/media/a.png", photoFrame: "free" }], media)[0].free, true, "only the exact string \"free\" is free");
  for (const layout of GALLERY_LAYOUTS) {
    const photos = [galleryItem(1), galleryItem(2)];
    assert.equal(gallery(photos, { layout }), gallery(photos.map((photo) => ({ ...photo, free: undefined })), { layout }), layout);
  }
});

test("the free gallery tile shows the whole picture with no frame, and its neighbour keeps its frame (A8 grid, A9 masonry, A10 slides)", () => {
  const cell = words(galleryCellClass("square"))[0];
  for (const layout of GALLERY_LAYOUTS) {
    for (const lightbox of [false, true]) {
      const label = `${layout}${lightbox ? " with the lightbox" : ""}`;
      const framed = tilesOf(gallery([galleryItem(1), galleryItem(2)], { layout, lightbox }));
      const mixed = tilesOf(gallery([galleryItem(1, { free: true }), galleryItem(2)], { layout, lightbox }));
      const free = mixed[0];
      assert.deepEqual(frameTokens(free.frame), [], `${label}: the box`);
      assert.deepEqual(frameTokens(free.image), [], `${label}: the picture`);
      assert.deepEqual(mixed[1], framed[1], `${label}: the neighbouring photo is drawn as before`);
      if (layout === "masonry") {
        // A9: no box of its own, and the photo keeps its own shape, never larger than its own size.
        assert.deepEqual(free.frame.filter((token) => token !== "block"), [], `${label}: no box classes`);
        assert.deepEqual(free.image, words(FREE_PHOTO_CLASS), `${label}: its own size`);
        assert.ok(hasSize(free.imageTag) && !isFilled(free.imageTag), `${label}: sized, no fill`);
        continue;
      }
      // A8, A10: the cell or slide keeps its shape; the picture fills it whole.
      assert.ok(free.frame.includes("relative"), `${label}: the box is the cell`);
      assert.deepEqual(free.image, words(FREE_PHOTO_FILL_CLASS), `${label}: the whole picture`);
      assert.ok(isFilled(free.imageTag), `${label}: it fills the cell`);
      if (layout === "grid") assert.ok(free.frame.includes(cell), "the grid cell keeps its shape");
    }
  }
});

test("a free masonry photo of unknown size keeps today's width classes", () => {
  const [free] = tilesOf(gallery([galleryItem(1, { free: true, width: null, height: null })], { layout: "masonry" }));
  assert.deepEqual(free.image, words(GALLERY_OWN_SHAPE_PHOTO_CLASS));
  assert.deepEqual(free.frame, []);
});

const BOOK = { src: "content/media/book.png", url: "/media/book.png", width: 600, height: 900 };

/** The cover's recipe, as the audiobook section's tree gives it to the drawer. */
function coverRecipe(cover: AudiobookCover): string[] {
  const { recipes } = audiobookPreset({ tone: "plain", cover, coverAlt: "Εξώφυλλο", links: [], as: "h2" });
  const recipe = recipes["audiobook-cover"];
  assert.ok(typeof recipe === "object", "the cover has a recipe");
  return words(recipe.className);
}

test("the free audiobook cover has no rounding or shadow and never grows past its own size (A11)", () => {
  assert.deepEqual(coverRecipe(BOOK), words(AUDIOBOOK_COVER_CLASS), "without a key: today's classes");
  assert.deepEqual(coverRecipe({ ...BOOK, free: true }), words(FREE_PHOTO_CLASS), "sized: its own size");
  assert.deepEqual(coverRecipe({ ...BOOK, free: true, width: null, height: null }), words(AUDIOBOOK_COVER_FREE_UNSIZED_CLASS), "unsized: today's width, no frame");
  for (const cover of [{ ...BOOK, free: true as const }, { ...BOOK, free: true as const, width: null, height: null }]) {
    assert.deepEqual(frameTokens(coverRecipe(cover)), []);
  }
  const media = { mediaUrl: (path: unknown) => `/media/${String(path)}`, mediaDimensions: () => ({ width: 600, height: 900 }) };
  for (const value of [undefined, "framed", "Free", true, null]) assert.equal("free" in (audiobookCover("content/media/book.png", media, value) ?? {}), false);
  assert.equal(audiobookCover("content/media/book.png", media, "free")?.free, true);
});

/** A part tree drawn the way the «Σύνθεση» section draws it, with every picture's size known (or not). */
function drawParts(root: unknown, dimensions: { width: number; height: number } | null = { width: 1200, height: 800 }): string {
  const data: PartsData = {
    locale: "el",
    mediaUrl: (path) => (typeof path === "string" && path ? `/media/${path.replace("content/media/", "")}` : null),
    mediaDimensions: () => dimensions,
    actions: { book: { href: "https://book.example/", external: true, label: null }, call: { href: "tel:+302101234567", external: false } },
    formDefinition: () => null,
    turnstileSiteKey: null,
    deliveryEnabled: false,
    siteMapUrl: null,
    calcom: { username: null, eventType: null },
  };
  const sources: PartsSources = { component: () => null, listItems: () => [], siteValue: () => undefined };
  const tree = resolvePartTree(Part.parse(root), sources);
  return inIntl(createElement(PartsSection, { tree, as: "h2", data }));
}

const partsImage = (props: Record<string, unknown> = {}, style: Record<string, unknown> = {}) => ({
  id: "box1",
  kind: "box",
  children: [{ id: "pic", kind: "image", props: { src: "content/media/a.png", decorative: true, ...props }, style }],
});
const LOOK = { border: "line", radius: "l", shadow: "soft", hover: "lift" };
const SHAPE = { aspect: "16:9", fit: "cover" };
const imageClassesOf = (markup: string) => words(/<img [^>]*class="([^"]*)"/.exec(markup)?.[1] ?? "");

test("a parts image without srcFrame draws exactly as before: absent and framed are the same markup", () => {
  const today = drawParts(partsImage(SHAPE, LOOK));
  assert.equal(drawParts(partsImage({ ...SHAPE, srcFrame: "framed" }, LOOK)), today);
  const classes = imageClassesOf(today);
  for (const token of [...words(IMAGE_ASPECT["16:9"]), ...words(IMAGE_FIT.cover), ...words(BORDER.line), ...words(RADIUS.l), ...words(SHADOW.soft)]) {
    assert.ok(classes.includes(token), `${token} still draws`);
  }
});

test("the free parts image ignores shape, fit, border, corners and shadow, keeps the hover effect and the stored values (A12)", () => {
  const hover = words(HOVER.lift);
  const free = (dimensions: { width: number; height: number } | null) => imageClassesOf(drawParts(partsImage({ ...SHAPE, srcFrame: "free" }, LOOK), dimensions));
  // Sized: the photo's own size, never stretched past it; the user's hover effect stays.
  assert.deepEqual(free({ width: 1200, height: 800 }), [...words(FREE_PHOTO_CLASS), ...hover]);
  // Unsized: today's width, its own height, the whole picture.
  assert.deepEqual(free(null), [...words(IMAGE_BASE_CLASS), ...words(IMAGE_ASPECT.auto), ...words(IMAGE_FIT.contain), ...hover]);
  for (const classes of [free({ width: 1200, height: 800 }), free(null)]) {
    for (const token of [...words(IMAGE_ASPECT["16:9"]), ...words(IMAGE_FIT.cover), ...words(BORDER.line), ...words(RADIUS.l), ...words(SHADOW.soft)]) {
      assert.ok(!classes.includes(token), `${token} does not apply while free`);
    }
  }
  // «Με πλαίσιο» brings the stored tokens back: they were never removed from the part.
  const part = Part.parse({ id: "pic", kind: "image", props: { src: "content/media/a.png", decorative: true, ...SHAPE, srcFrame: "free" }, style: LOOK });
  assert.ok(part.kind === "image" && part.props.aspect === "16:9" && part.props.fit === "cover" && part.style?.radius === "l");
  assert.ok(!words(imageClassName(part, undefined, true)).includes(words(RADIUS.l)[0]));
  assert.ok(words(imageClassName({ ...part, props: { ...part.props, srcFrame: undefined } })).includes(words(RADIUS.l)[0]));
});

test("a list's bound «Εικόνα» set free draws every row free, and a list row's own frame never leaks", () => {
  const list = (srcFrame?: string) => ({
    id: "list1",
    kind: "list",
    props: {
      source: "own",
      items: [
        { title: "Ένα", image: "content/media/a.png", alt: "Α" },
        { title: "Δύο", image: "content/media/b.png", alt: "Β" },
      ],
    },
    children: [{ id: "row-pic", kind: "image", props: { src: { bind: "image" }, alt: { bind: "alt" }, ...(srcFrame ? { srcFrame } : {}) } }],
  });
  const images = (markup: string) => [...markup.matchAll(/<img [^>]*class="([^"]*)"/g)].map((match) => words(match[1]));
  const framed = images(drawParts(list()));
  const free = images(drawParts(list("free")));
  assert.equal(free.length, 2);
  for (const classes of free) {
    assert.ok(classes.includes("max-w-full") && !classes.includes("w-full"), "never stretched past its own size");
    assert.deepEqual(frameTokens(classes), []);
  }
  assert.ok(framed.every((classes) => classes.includes(words(IMAGE_BASE_CLASS)[0])), "without the key the rows keep their width class");
});

/** A freeform section with the pictures of `known.png` (sized) and `other.png` (size unknown). */
const FREEFORM_SIZES: Record<string, { width: number; height: number }> = { "content/media/known.png": { width: 1600, height: 900 } };
function freeform(elements: unknown[]): string {
  const mediaUrl = (path: unknown) => (typeof path === "string" && path ? `/media/${path.replace(/^content\/media\//, "")}` : null);
  const mediaDimensions = (path: unknown) => (typeof path === "string" ? (FREEFORM_SIZES[path] ?? null) : null);
  return inIntl(createElement(FreeformSection, { props: { elements }, mediaUrl, mediaDimensions }));
}
const plainImages = (markup: string) => [...markup.matchAll(/<img ([^>]*?)\/>/g)].map((match) => ({ tag: match[1], classes: words(/class="([^"]*)"/.exec(match[1])?.[1] ?? "") }));

test("the free freeform picture is drawn whole, never larger than its own size, and a plain one is as before (A13)", () => {
  const image = (src: string, srcFrame?: unknown) => ({ id: "a", type: "image", props: { src, alt: "Α", ...(srcFrame === undefined ? {} : { srcFrame }) } });
  const framed = plainImages(freeform([image("content/media/known.png")]))[0];
  assert.deepEqual(framed.classes, words(FREEFORM_IMAGE_CLASS));
  for (const value of ["framed", "Free", true, null]) assert.deepEqual(plainImages(freeform([image("content/media/known.png", value)]))[0], framed, `${JSON.stringify(value)} is framed`);
  const sized = plainImages(freeform([image("content/media/known.png", "free")]))[0];
  assert.deepEqual(sized.classes, words(FREE_PHOTO_CLASS));
  assert.match(sized.tag, /width="1600"/);
  const unsized = plainImages(freeform([image("content/media/other.png", "free")]))[0];
  assert.deepEqual(unsized.classes, words(FREEFORM_IMAGE_FREE_CLASS));
  for (const drawn of [sized, unsized]) assert.deepEqual(frameTokens(drawn.classes), []);
});

test("a free freeform gallery picture is a square cell with the whole picture; a row without the key is as before (A14)", () => {
  const pictures = (images: unknown[]) => plainImages(freeform([{ id: "g", type: "gallery", props: { images } }]));
  const [freeSized, freeUnsized, framedRow, plainPath] = pictures([
    { src: "content/media/known.png", srcFrame: "free" },
    { src: "content/media/other.png", srcFrame: "free" },
    { src: "content/media/known.png", alt: "Α" },
    "content/media/known.png",
  ]);
  assert.deepEqual(freeSized.classes, words(FREEFORM_GALLERY_IMAGE_FREE_CLASS));
  assert.deepEqual(freeUnsized.classes, words(FREEFORM_GALLERY_IMAGE_FREE_CLASS));
  assert.deepEqual(frameTokens(freeSized.classes), []);
  assert.deepEqual(framedRow.classes, words(FREEFORM_GALLERY_IMAGE_CLASS));
  assert.deepEqual(plainPath.classes, words(FREEFORM_GALLERY_IMAGE_CLASS));
});
