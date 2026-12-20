import assert from "node:assert/strict";
import { test } from "node:test";
import { builtReaders } from "@/lib/content";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createReaders } from "@/lib/readers";
import { isVectorImage, ogImageForLocale, parseContent, resolveOgImage } from "@/lib/schema";
import {
  articleOpenGraph,
  fallbackPageTitle,
  localeMetadata,
  ogImageDescriptor,
  ogLocales,
  pageAlternates,
  rootMetadata,
  titleTemplate,
  type ShareImage,
} from "@/lib/seo";
import { mediaShareImage, resolveLogoImage, resolveShareImage } from "@/lib/share-image";

/**
 * What the site publishes for a link preview (og:image, og:locale and its alternate, the bare domain's own
 * tags) and where the share image comes from. Pure builders, so nothing here needs a Next render.
 */

const BASE = "https://example.test";
const CARD: ShareImage = { url: "/media/og-el.png", width: 1200, height: 630, type: "image/png" };

test("isVectorImage: .svg and .svgz in any case, a query or a fragment aside; nothing else", () => {
  for (const url of ["/media/logo.svg", "/media/LOGO.SVG", "logo.svgz", "/media/logo.svg?v=2", "/media/logo.svg#a"]) {
    assert.equal(isVectorImage(url), true, url);
  }
  for (const url of ["/media/logo.png", "/media/svg/logo.png", "/og.jpg", "/media/logo.svg.png", ""]) {
    assert.equal(isVectorImage(url), false, url);
  }
});

test("resolveOgImage never returns an SVG: such a candidate is skipped and the chain falls through", () => {
  // page.ogImage -> identity.logo -> none, first RASTER truthy wins
  assert.equal(resolveOgImage("/media/card.svg", "/media/logo.png"), "/media/logo.png");
  assert.equal(resolveOgImage("/media/card.svg", "/media/logo.svg"), null);
  assert.equal(resolveOgImage(null, "/media/logo.svg"), null);
  assert.equal(resolveOgImage("/media/card.png", "/media/logo.svg"), "/media/card.png");
  assert.equal(resolveOgImage("/media/card.SVGZ", "/media/logo.jpg"), "/media/logo.jpg");
});

test("ogLocales: og:locale for the page, the other locale as og:locale:alternate", () => {
  assert.deepEqual(ogLocales("el"), { locale: "el_GR", alternateLocale: ["en_US"] });
  assert.deepEqual(ogLocales("en"), { locale: "en_US", alternateLocale: ["el_GR"] });
});

test("ogImageDescriptor: url and alt always; type when known; width and height only as a known pair", () => {
  assert.deepEqual(ogImageDescriptor(CARD, "Name — Line"), {
    url: "/media/og-el.png",
    width: 1200,
    height: 630,
    type: "image/png",
    alt: "Name — Line",
  });
  assert.deepEqual(ogImageDescriptor({ url: "/og.jpg", width: null, height: null, type: "image/jpeg" }, ""), {
    url: "/og.jpg",
    type: "image/jpeg",
  });
  assert.deepEqual(ogImageDescriptor({ url: "/x", width: 100, height: null, type: null }, "a"), { url: "/x", alt: "a" });
});

const LAYOUT = {
  serverUrl: BASE,
  locale: "en",
  titleSuffix: "Suffix",
  siteName: "Site Name",
  title: "Default title",
  description: "Default description.",
  image: CARD,
  imageAlt: "Name — Line",
  noindex: false,
} as const;

test("localeMetadata: title template, og:site_name, both og:locale values, the share image with its alt", () => {
  const meta = localeMetadata(LAYOUT);
  assert.equal(String(meta.metadataBase), `${BASE}/`);
  assert.deepEqual(meta.title, { default: "Default title", template: "%s | Suffix" });
  assert.equal(meta.description, "Default description.");
  assert.deepEqual(meta.alternates, pageAlternates("en", "home"));
  assert.deepEqual(meta.openGraph, {
    url: "./",
    siteName: "Site Name",
    type: "website",
    locale: "en_US",
    alternateLocale: ["el_GR"],
    images: [{ url: "/media/og-el.png", width: 1200, height: 630, type: "image/png", alt: "Name — Line" }],
  });
});

test("localeMetadata and rootMetadata: a site with no share image publishes no og:image", () => {
  assert.equal("images" in (localeMetadata({ ...LAYOUT, image: null }).openGraph ?? {}), false);
  const root = rootMetadata({ serverUrl: BASE, locale: "el", siteName: "S", title: "T", image: null, imageAlt: "" });
  assert.equal("images" in (root.openGraph ?? {}), false);
});

test("localeMetadata: robots only when the site is noindex", () => {
  assert.equal("robots" in localeMetadata(LAYOUT), false);
  assert.deepEqual(localeMetadata({ ...LAYOUT, noindex: true }).robots, { index: false, follow: false });
});

test("rootMetadata: the home's texts and card, og:url = the default locale home, noindex but follow, no canonical", () => {
  const meta = rootMetadata({
    serverUrl: BASE,
    locale: "el",
    siteName: "Site Name",
    title: "Home title",
    description: "Home description.",
    image: CARD,
    imageAlt: "Name — Line",
  });
  assert.equal(meta.title, "Home title");
  assert.equal(meta.description, "Home description.");
  assert.deepEqual(meta.openGraph, {
    title: "Home title",
    description: "Home description.",
    url: "/el",
    siteName: "Site Name",
    type: "website",
    locale: "el_GR",
    alternateLocale: ["en_US"],
    images: [{ url: "/media/og-el.png", width: 1200, height: 630, type: "image/png", alt: "Name — Line" }],
  });
  assert.deepEqual(meta.robots, { index: false, follow: true });
  assert.equal("alternates" in meta, false);
  assert.equal("twitter" in meta, false, "Next derives the twitter card from openGraph");
  const bare = rootMetadata({ serverUrl: BASE, locale: "el", siteName: "S", title: "T", image: CARD, imageAlt: "" });
  assert.equal("description" in bare && bare.description !== undefined, false, "no description, no empty tag");
});

test("rootMetadata: a noindex site's root says 'noindex, nofollow' like every other page and _headers", () => {
  const root = rootMetadata({ serverUrl: BASE, locale: "el", siteName: "S", title: "T", image: null, imageAlt: "", noindex: true });
  assert.deepEqual(root.robots, { index: false, follow: false });
  assert.deepEqual(root.robots, localeMetadata({ ...LAYOUT, noindex: true }).robots);
});

test("resolveShareImage: no share image at all when the document sets neither a home ogImage nor a raster logo", () => {
  const doc = parseContent(JSON.parse(JSON.stringify(builtReaders.getContent())));
  doc.identity.logo = null;
  for (const page of doc.pages) if (page.slug === "home" && page.seo) page.seo.ogImage = null;
  assert.equal(resolveShareImage(createReaders(doc, { assertSample: false }), "el"), null);
});

test("resolveShareImage: an SVG logo never becomes the share image", () => {
  const doc = parseContent(JSON.parse(JSON.stringify(builtReaders.getContent())));
  doc.identity.logo = "content/media/logo.svg";
  for (const page of doc.pages) if (page.slug === "home" && page.seo) page.seo.ogImage = null;
  const readers = createReaders(doc, { assertSample: false });
  assert.equal(resolveShareImage(readers, "en"), null);
  doc.identity.logo = "content/media/logo.png";
  const png = resolveShareImage(createReaders(doc, { assertSample: false }), "en");
  assert.equal(png?.url, "/media/logo.png");
  assert.equal(png?.type, "image/png");
});

test("titleTemplate: `<topic> | <short name>`", () => {
  assert.equal(titleTemplate("Ιατρείο Παπαδόπουλος"), "%s | Ιατρείο Παπαδόπουλος");
});

test("fallbackPageTitle: a page without seo.title is titled by its menu label, else its slug as words; never blank", () => {
  assert.equal(fallbackPageTitle("our-team", "Η ομάδα μας"), "Η ομάδα μας");
  assert.equal(fallbackPageTitle("our-team", "  "), "Our team");
  assert.equal(fallbackPageTitle("our-team", null), "Our team");
  assert.equal(fallbackPageTitle("services"), "Services");
  assert.equal(fallbackPageTitle("first_aid-info"), "First aid info");
});

test("ogImageForLocale: the default locale's card names its twin for every other locale; anything else is one image", () => {
  assert.equal(ogImageForLocale("content/media/og-el.png", "el", "el"), "content/media/og-el.png");
  assert.equal(ogImageForLocale("content/media/og-el.png", "en", "el"), "content/media/og-en.png");
  assert.equal(ogImageForLocale("content/media/cards/home-el.jpg", "en", "el"), "content/media/cards/home-en.jpg");
  // not a per-locale card: untouched
  assert.equal(ogImageForLocale("content/media/hero.jpg", "en", "el"), "content/media/hero.jpg");
  assert.equal(ogImageForLocale("content/media/hotel.png", "en", "el"), "content/media/hotel.png", "`el` inside a word is not a suffix");
  assert.equal(ogImageForLocale("content/media/og-en.png", "en", "el"), "content/media/og-en.png");
  assert.equal(ogImageForLocale(null, "en", "el"), null);
  assert.equal(ogImageForLocale("", "en", "el"), null);
});

const example = () =>
  parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));

test("resolveShareImage on the doctor example: each locale's own generated card, its size from the media pipeline, never the SVG logo", () => {
  const doc = example();
  assert.match(doc.identity.logo ?? "", /\.svg$/, "the example's logo is an SVG: it must not become the share image");
  const readers = createReaders(doc, {
    assertSample: false,
    generatedMediaDimensions: {
      "content/media/og-el.png": { width: 1200, height: 630 },
      "content/media/og-en.png": { width: 1200, height: 630 },
    },
  });
  assert.deepEqual(resolveShareImage(readers, "el"), { url: "/media/og-el.png", width: 1200, height: 630, type: "image/png" });
  assert.deepEqual(resolveShareImage(readers, "en"), { url: "/media/og-en.png", width: 1200, height: 630, type: "image/png" });
  // before any build has decoded the files, the size is simply absent (a plain og:image, no guessed width)
  const undecoded = createReaders(doc, { assertSample: false, generatedMediaDimensions: {} });
  assert.deepEqual(resolveShareImage(undecoded, "en"), { url: "/media/og-en.png", width: null, height: null, type: "image/png" });
});

test("resolveLogoImage: the first RASTER of identity.logo, the Apple icon and the icon; the doctor example's is its Apple icon", () => {
  const doc = example();
  assert.match(doc.identity.logo ?? "", /\.svg$/);
  const readers = createReaders(doc, {
    assertSample: false,
    generatedMediaDimensions: { "content/media/icons/apple-icon.png": { width: 180, height: 180 } },
  });
  assert.deepEqual(resolveLogoImage(readers), { url: "/media/icons/apple-icon.png", width: 180, height: 180 });
  // no decoded size yet: the url alone
  assert.deepEqual(resolveLogoImage(createReaders(doc, { assertSample: false, generatedMediaDimensions: {} })), {
    url: "/media/icons/apple-icon.png",
    width: null,
    height: null,
  });
  // a raster identity.logo wins over the icons
  doc.identity.logo = "content/media/logo.png";
  assert.equal(resolveLogoImage(createReaders(doc, { assertSample: false }))?.url, "/media/logo.png");
  // only SVGs and an .ico: no logo at all, never the SVG
  doc.identity.logo = "content/media/logo.svg";
  doc.identity.icons = { icon: "content/media/icons/icon.svg", appleIcon: null, favicon: "content/media/icons/favicon.ico" };
  assert.equal(resolveLogoImage(createReaders(doc, { assertSample: false })), null);
  doc.identity.icons = { icon: "content/media/icons/favicon.ico", appleIcon: null, favicon: null };
  assert.equal(resolveLogoImage(createReaders(doc, { assertSample: false })), null, "an .ico is not a logo");
});

test("resolveLogoImage: a site with no logo and no icons has none", () => {
  const doc = structuredClone(builtReaders.getContent());
  doc.identity.logo = null;
  doc.identity.icons = null;
  assert.equal(resolveLogoImage(createReaders(doc, { assertSample: false })), null);
});

test("mediaShareImage: the pipeline's size for a PNG cover; null for no path or an SVG", () => {
  const readers = createReaders(example(), {
    assertSample: false,
    generatedMediaDimensions: { "content/media/blog/cover.png": { width: 1600, height: 900 } },
  });
  assert.deepEqual(mediaShareImage(readers, "content/media/blog/cover.png"), {
    url: "/media/blog/cover.png",
    width: 1600,
    height: 900,
    type: "image/png",
  });
  assert.equal(mediaShareImage(readers, null), null);
  assert.equal(mediaShareImage(readers, "content/media/blog/cover.svg"), null);
});

test("articleOpenGraph: the layout's block as an article, with the post's dates and its cover", () => {
  const site = localeMetadata(LAYOUT).openGraph;
  const cover: ShareImage = { url: "/media/blog/cover.png", width: 1600, height: 900, type: "image/png" };
  const post = articleOpenGraph(site, {
    publishedTime: "2026-03-01",
    modifiedTime: "2026-03-05",
    image: cover,
    imageAlt: "Post title",
  });
  assert.equal(post.type, "article");
  assert.equal(post.url, "./");
  assert.equal(post.siteName, "Site Name");
  assert.equal(post.locale, "en_US");
  assert.deepEqual(post.alternateLocale, ["el_GR"]);
  assert.deepEqual(post, {
    ...site,
    type: "article",
    publishedTime: "2026-03-01",
    modifiedTime: "2026-03-05",
    images: [{ url: "/media/blog/cover.png", width: 1600, height: 900, type: "image/png", alt: "Post title" }],
  });

  // no cover: the site's card stays; no publish date: no publishedTime
  const plain = articleOpenGraph(site, { publishedTime: null, modifiedTime: "2026-03-05", image: null, imageAlt: "Post title" });
  assert.equal("publishedTime" in plain, false);
  assert.equal(plain.modifiedTime, "2026-03-05");
  assert.deepEqual(plain.images, site && "images" in site ? site.images : undefined);
  assert.equal(plain.type, "article");
});
