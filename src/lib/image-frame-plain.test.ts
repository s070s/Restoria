import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AboutDoctor } from "@/components/sections/about-doctor";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { doctorHeroInput } from "@/components/sections/registry/people";
import { Services, type ServiceCard } from "@/components/sections/services";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { ServiceDetail } from "@/components/services/service-detail";
import { audiobookCover } from "@/lib/audiobook";
import { ENTER_EFFECTS } from "@/lib/animation/vocabulary";
import { galleryPicture } from "@/lib/freeform-values";
import { isPlainFrame, withoutFrameBackground } from "@/lib/image-frame";
import { mapPhotoGalleryItems, type PhotoGalleryItem } from "@/lib/photo-gallery";
import { imageClassName } from "@/lib/parts/part-classes";
import { heroPortraitRecipe } from "@/lib/parts/presets/doctor-hero";
import {
  ABOUT_PORTRAIT_FRAME_CLASS,
  ABOUT_STACKED_FRAME_CLASS,
  GALLERY_FRAME_CLASS,
  GALLERY_OWN_SHAPE_FRAME_CLASS,
  HERO_PORTRAIT_BOX_CLASS,
  HERO_PORTRAIT_BOX_LARGE_CLASS,
  SERVICE_ACCORDION_IMAGE_FRAME_CLASS,
  SERVICE_ICON_CLASS,
  SERVICE_ICON_LINKED_CLASS,
  SERVICE_IMAGE_WRAP_CLASS,
} from "@/lib/parts/recipes";
import { Part } from "@/lib/parts/schema";
import type { ServicePage } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent } from "@/lib/test-fixtures/spec-harness";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";

/*
 * The «Χωρίς φόντο» frame (`"plain"`, IMAGE-FRAME-DESIGN §13): the framed box exactly, minus its background fill. The tests read the
 * constants of the framed recipes and never spell a class-like word of their own (the Tailwind scanner reads test files).
 */

const words = (classes: string) => classes.split(/\s+/).filter(Boolean);
const isBackground = (token: string) => token.startsWith("bg-");
const withoutBackground = (classes: string) => words(classes).filter((token) => !isBackground(token));
const backgrounds = (classes: string[]) => classes.filter(isBackground);

const INTL = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const inIntl = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, INTL, node));

/** The `<img>` whose src is `url`, and the box around it (the element that wraps its `<picture>` or `<img>`). */
function drawn(markup: string, url: string): { image: string[]; parent: string[] } {
  const found = new RegExp(`<(?:div|span)(?: class="([^"]*)")?[^>]*>(?:<picture[^>]*>(?:<source[^>]*>)*)?<img ([^>]*src="${url}"[^>]*?)/>`).exec(markup);
  assert.ok(found, `${url} is drawn`);
  return { parent: words(found[1] ?? ""), image: words(/class="([^"]*)"/.exec(found[2])?.[1] ?? "") };
}

test("withoutFrameBackground drops only the background tokens, in order; isPlainFrame is true only for the exact string", () => {
  assert.equal(withoutFrameBackground(HERO_PORTRAIT_BOX_CLASS), withoutBackground(HERO_PORTRAIT_BOX_CLASS).join(" "));
  assert.ok(backgrounds(words(HERO_PORTRAIT_BOX_CLASS)).length === 1, "the framed hero box has a background");
  assert.equal(withoutFrameBackground("a  b"), "a b");
  assert.equal(withoutFrameBackground(""), "");
  assert.equal(isPlainFrame("plain"), true);
  for (const value of [undefined, null, "", "framed", "free", "Plain", " plain", true, 1, {}, ["plain"]]) assert.equal(isPlainFrame(value), false, JSON.stringify(value));
});

test("the doctor-hero portrait box with «plain» is the framed box minus its background, at both sizes, sized or not", () => {
  for (const [size, framed] of [
    [undefined, HERO_PORTRAIT_BOX_CLASS],
    ["large", HERO_PORTRAIT_BOX_LARGE_CLASS],
  ] as const) {
    for (const sized of [true, false]) {
      const plain = heroPortraitRecipe(size, false, sized, true);
      const normal = heroPortraitRecipe(size, false, sized);
      assert.deepEqual(words(plain.box), withoutBackground(framed));
      assert.deepEqual(backgrounds(words(plain.box)), []);
      assert.deepEqual({ ...plain, box: "" }, { ...normal, box: "" }, "image, fill and sizes stay as framed");
      assert.equal(normal.box, framed, "no flag: today's box");
    }
  }
});

const heroBase: ComponentProps<typeof DoctorHero> = {
  layout: "split",
  doctorName: "Ιωάννης Παπαδόπουλος",
  specialty: "Ουρολόγος",
  doctorAnytimeUrl: null,
  hasCalcom: false,
  portraitSrc: "content/media/portrait.png",
  portraitUrl: "/media/portrait.png",
  portraitWidth: 800,
  portraitHeight: 1000,
};
const hero = (over: Partial<ComponentProps<typeof DoctorHero>> = {}) => renderToStaticMarkup(createElement(DoctorHero, { ...heroBase, ...over }));
const about = (over: Partial<ComponentProps<typeof AboutDoctor>> = {}) =>
  renderToStaticMarkup(createElement(AboutDoctor, { portraitSrc: heroBase.portraitSrc, portraitUrl: heroBase.portraitUrl, portraitWidth: 800, portraitHeight: 1000, ...over }));

test("the hero and about-doctor sections draw the framed markup minus the background class, and nothing else changes", () => {
  const framedHero = hero();
  const plainHero = hero({ portraitPlain: true });
  assert.notEqual(plainHero, framedHero);
  assert.equal(plainHero, framedHero.replace(HERO_PORTRAIT_BOX_CLASS, withoutBackground(HERO_PORTRAIT_BOX_CLASS).join(" ")), "only the box classes differ");
  assert.equal(hero({ portraitPlain: undefined }), framedHero);
  for (const layout of [undefined, "stacked"] as const) {
    const framed = about({ layout });
    const plain = about({ layout, portraitPlain: true });
    const expectedBox = layout === "stacked" ? ABOUT_STACKED_FRAME_CLASS : ABOUT_PORTRAIT_FRAME_CLASS;
    assert.equal(plain, framed.replace(expectedBox, withoutBackground(expectedBox).join(" ")));
  }
  assert.ok(!hero({ portraitPlain: true }).includes(words(HERO_PORTRAIT_BOX_CLASS).find(isBackground) ?? "?"), "no background class in the plain hero");
  // «free» wins over «plain» when both are somehow given: nothing of the framed box is left.
  assert.equal(hero({ portraitFree: true, portraitPlain: true }), hero({ portraitFree: true }));
});

test("the large hero portrait with an entrance animation: «plain» changes only the box classes, the animation wrapper is identical", () => {
  const options = { portraitSize: "large", portraitAnimation: { enter: { effect: ENTER_EFFECTS[2] } } } as const;
  const framed = hero(options);
  assert.ok(framed.includes("data-ra-enter="), "the entrance is drawn");
  assert.ok(framed.includes(HERO_PORTRAIT_BOX_LARGE_CLASS), "the large framed box is drawn");
  const plain = hero({ ...options, portraitPlain: true });
  assert.equal(plain, framed.replace(HERO_PORTRAIT_BOX_LARGE_CLASS, withoutBackground(HERO_PORTRAIT_BOX_LARGE_CLASS).join(" ")));
  assert.deepEqual(plain.match(/<div[^>]*data-ra-enter=[^>]*>/g), framed.match(/<div[^>]*data-ra-enter=[^>]*>/g), "the animation wrapper is identical");
});

test("the hero input carries portraitPlain only for the exact string \"plain\"", () => {
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const input = (portraitFrame?: unknown) => doctorHeroInput({ layout: "split", ...(portraitFrame === undefined ? {} : { portraitFrame }) }, "el", "h1", readers);
  for (const value of [undefined, "framed", "", "Plain", true, 1, null, {}, "free"]) assert.equal("portraitPlain" in input(value), false, JSON.stringify(value));
  assert.equal(input("plain").portraitPlain, true);
  assert.equal("portraitFree" in input("plain"), false, "plain is not free");
});

const PHOTO = { src: "content/media/services/a.png", url: "/media/services/a.png", width: 800, height: 600, alt: "Φωτογραφία" };
const ICON_URL = "/media/services/i.svg";
const DEFAULT_ICON_URL = "/media/services/default.svg";
const card = (over: Partial<ServiceCard> = {}): ServiceCard => ({ slug: "a", name: "Υπηρεσία", description: "Περιγραφή", duration: null, iconSrc: null, ...over });
const services = (list: ServiceCard[], over: Partial<ComponentProps<typeof Services>> = {}) => inIntl(createElement(Services, { services: list, ...over }));

test("a plain service photo panel keeps the framed panel minus its background, in every layout; the image is untouched", () => {
  for (const href of [null, "/services/a"]) {
    const framed = drawn(services([card({ photo: PHOTO, href })], { layout: "photo-cards" }), PHOTO.url);
    const plain = drawn(services([card({ photo: PHOTO, photoPlain: true, href })], { layout: "photo-cards" }), PHOTO.url);
    assert.deepEqual(plain.parent, withoutBackground(SERVICE_IMAGE_WRAP_CLASS));
    assert.deepEqual(plain.image, framed.image, "the cropped, zooming image stays as framed");
    assert.equal(drawn(services([card({ photo: PHOTO, href })], { layout: "photo-cards" }), PHOTO.url).parent.join(" "), SERVICE_IMAGE_WRAP_CLASS);
  }
  const accordion = drawn(services([card({ photo: PHOTO, photoPlain: true })], { layout: "accordion" }), PHOTO.url);
  assert.deepEqual(accordion.parent, withoutBackground(SERVICE_ACCORDION_IMAGE_FRAME_CLASS));
  // A photo stored as the icon follows iconPlain, not photoPlain.
  const iconPhoto = { ...PHOTO, alt: "" };
  const asIcon = (over: Partial<ServiceCard>) => drawn(services([card({ iconSrc: PHOTO.url, icon: iconPhoto, ...over })], { layout: "icon-cards" }), PHOTO.url).parent;
  assert.deepEqual(asIcon({ iconPlain: true }), withoutBackground(SERVICE_IMAGE_WRAP_CLASS));
  assert.deepEqual(asIcon({ photoPlain: true }), words(SERVICE_IMAGE_WRAP_CLASS));
  // The tinted stand-in of a card with no photo is not the photo's frame: it keeps its background.
  const standIn = services([card({ photoPlain: true })], { layout: "photo-cards" });
  assert.equal(standIn, services([card()], { layout: "photo-cards" }));
});

test("a plain icon badge is the framed circle minus its colour; the own icon wins over defaultIconPlain", () => {
  const badgeOf = (markup: string, url: string) => words(new RegExp(`<span class="([^"]*)"><img [^>]*src="${url}"`).exec(markup)?.[1] ?? "");
  for (const href of [null, "/services/a"]) {
    const framedClass = href ? SERVICE_ICON_LINKED_CLASS : SERVICE_ICON_CLASS;
    const plain = badgeOf(services([card({ iconSrc: ICON_URL, iconPlain: true, href })], { layout: "icon-cards" }), ICON_URL);
    assert.deepEqual(plain, withoutBackground(framedClass));
    assert.deepEqual(badgeOf(services([card({ iconSrc: ICON_URL, href })], { layout: "icon-cards" }), ICON_URL), words(framedClass));
  }
  const base = { layout: "icon-cards", defaultIcon: DEFAULT_ICON_URL } as const;
  assert.deepEqual(badgeOf(services([card({ iconSrc: ICON_URL })], { ...base, defaultIconPlain: true }), ICON_URL), words(SERVICE_ICON_CLASS), "own icon stays framed");
  assert.deepEqual(badgeOf(services([card()], { ...base, defaultIconPlain: true }), DEFAULT_ICON_URL), withoutBackground(SERVICE_ICON_CLASS));
  assert.deepEqual(badgeOf(services([card()], base), DEFAULT_ICON_URL), words(SERVICE_ICON_CLASS));
});

test("the service page hero photo with «plain» keeps its box minus the background", () => {
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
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
  const hero = (over: Partial<ServicePage>) => drawn(inIntl(createElement(ServiceDetail, props(over))), "/media/services/a.png");
  const framed = hero({});
  const plain = hero({ imageFrame: "plain" });
  assert.equal(backgrounds(framed.parent).length, 1);
  assert.deepEqual(plain.parent, framed.parent.filter((token) => !isBackground(token)));
  assert.deepEqual(plain.image, framed.image);
  // The same size-less photo keeps the framed look too.
  assert.deepEqual(hero({ imageFrame: "plain", imageWidth: null, imageHeight: null }).parent, hero({ imageWidth: null, imageHeight: null }).parent.filter((token) => !isBackground(token)));
});

test("the readers carry a service's «plain» frame keys; «free» stays free", () => {
  const content = loadContent(DOCTOR_EXAMPLE);
  if (content.vertical !== "doctor") throw new Error("the example is a doctor site");
  const withFrames = (imageFrame: string, iconFrame: string) => {
    const [first, ...rest] = content.practice.services;
    const edited = { ...content, practice: { ...content.practice, services: [{ ...first, image: "content/media/x.png", imageFrame, iconFrame }, ...rest] } };
    return fixedReaders(parseContent(JSON.parse(JSON.stringify(edited))));
  };
  const plain = withFrames("plain", "plain");
  assert.equal(plain.getPractice("el").services[0].imageFrame, "plain");
  assert.equal(plain.getPractice("el").services[0].iconFrame, "plain");
  assert.equal(plain.getServicePages("el")[0].imageFrame, "plain");
  assert.equal(withFrames("free", "plain").getPractice("el").services[0].imageFrame, "free");
});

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
const gallery = (photos: PhotoGalleryItem[], over: Partial<ComponentProps<typeof PhotoGallery>> = {}) => inIntl(createElement(PhotoGallery, { photos, as: "h2", ...over }));

/** Each photo's frame box classes (the element right under the figure). */
function frameBoxes(markup: string): string[][] {
  return [...markup.matchAll(/<figure>([\s\S]*?)<\/figure>/g)].map((figure) => words(/<(?:div|span)(?: class="([^"]*)")?>/.exec(figure[1])?.[1] ?? ""));
}

test("a plain gallery photo keeps its framed box minus the background in every layout; its neighbour is untouched; the item flag is set only for \"plain\"", () => {
  const media = { mediaUrl: (path: unknown) => `/media/${String(path)}`, mediaDimensions: () => ({ width: 1600, height: 1200 }) };
  for (const value of [undefined, "framed", "", "Plain", true, 1, null, {}, "free"]) {
    assert.equal("plain" in mapPhotoGalleryItems([{ photo: "content/media/a.png", alt: "x", photoFrame: value }], media)[0], false, JSON.stringify(value));
  }
  assert.equal(mapPhotoGalleryItems([{ photo: "content/media/a.png", photoFrame: "plain" }], media)[0].plain, true);
  for (const layout of ["grid", "masonry", "carousel", "stage", "slideshow"] as const) {
    for (const lightbox of [false, true]) {
      const framed = frameBoxes(gallery([galleryItem(1), galleryItem(2)], { layout, lightbox }));
      const mixed = frameBoxes(gallery([galleryItem(1, { plain: true }), galleryItem(2)], { layout, lightbox }));
      assert.deepEqual(mixed[0], framed[0].filter((token) => !isBackground(token)), `${layout} ${lightbox}: the box minus the background`);
      assert.ok(backgrounds(framed[0]).length === 1, `${layout}: the framed box has a background`);
      assert.deepEqual(mixed[1], framed[1], `${layout} ${lightbox}: the neighbour is untouched`);
    }
  }
  assert.ok(backgrounds(words(GALLERY_FRAME_CLASS)).length === 1 && backgrounds(words(GALLERY_OWN_SHAPE_FRAME_CLASS)).length === 1);
});

test("where the framed box has no background, «plain» draws exactly as framed: audiobook cover, parts image, freeform picture", () => {
  const media = { mediaUrl: (path: unknown) => `/media/${String(path)}`, mediaDimensions: () => ({ width: 600, height: 900 }) };
  // The audiobook cover reads only the exact "free": «plain» gives the very same cover object (and so the same classes) as no key.
  assert.deepEqual(audiobookCover("content/media/book.png", media, "plain"), audiobookCover("content/media/book.png", media, undefined));
  assert.deepEqual(audiobookCover("content/media/book.png", media, "plain"), audiobookCover("content/media/book.png", media, "framed"));
  // The parts image: the same classes as framed, sized or not (and the stored shape tokens still apply).
  const image = (srcFrame?: string) => {
    const part = Part.parse({ id: "p", kind: "image", props: { src: "content/media/a.png", decorative: true, aspect: "16:9", ...(srcFrame ? { srcFrame } : {}) }, style: { radius: "l" } });
    if (part.kind !== "image") throw new Error("an image part");
    return [imageClassName(part), imageClassName(part, undefined, true)];
  };
  assert.deepEqual(image("plain"), image());
  assert.notDeepEqual(image("free"), image());
  // The freeform picture and gallery row: «plain» is not «free», so no free look is chosen.
  assert.equal(galleryPicture({ src: "content/media/a.png", srcFrame: "plain" })?.free, undefined);
});
