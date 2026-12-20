import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import RootRedirectLayout from "@/app/(root-redirect)/layout";
import RootRedirect, { metadata } from "@/app/(root-redirect)/page";
import { routing } from "@/i18n/routing";
import { builtReaders, getBrand, getIdentity, getSeoSiteName } from "@/lib/content";
import { resolveShareImage } from "@/lib/share-image";

/**
 * The bare domain ("/") is a static meta-refresh to the default locale. Its metadata is what a chat app or a
 * social network reads when someone pastes the domain itself: it used to be a robots tag and nothing else, so
 * the preview was an empty card. It says what the default locale's home says (title, description, share image),
 * stays noindex, and has no canonical. The expectations are read from the document under test, so they hold
 * for whichever document the working tree holds.
 */

const locale = routing.defaultLocale;
const home = builtReaders.getPage("home", locale)?.seo;
const brand = getBrand(locale);

test("the root page has the default locale home's title and description", () => {
  assert.equal(metadata.title, home?.title || [brand.name, brand.brandLine].filter(Boolean).join(" | "));
  assert.equal(metadata.description, home?.description);
  assert.ok(typeof metadata.title === "string" && metadata.title.length > 0);
});

test("the root page shares that home's card: og title, description, url, site name, both locales, the image with its alt", () => {
  const image = resolveShareImage(builtReaders, locale);
  assert.ok(image, "the example document has a share card");
  assert.deepEqual(metadata.openGraph, {
    title: metadata.title,
    ...(metadata.description ? { description: metadata.description } : {}),
    url: `/${locale}`,
    siteName: getSeoSiteName(locale) || brand.name,
    type: "website",
    locale: "el_GR",
    alternateLocale: ["en_US"],
    images: [
      {
        url: image.url,
        ...(image.width && image.height ? { width: image.width, height: image.height } : {}),
        ...(image.type ? { type: image.type } : {}),
        alt: [brand.name, brand.brandLine].filter(Boolean).join(" — "),
      },
    ],
  });
  assert.ok(!/\.svgz?$/i.test(image.url), "never an SVG");
  assert.equal(String(metadata.metadataBase).endsWith("/"), true, "og:image and og:url resolve against the site URL");
});

test("the root page stays out of the index but lets a crawler follow the refresh; no canonical", () => {
  // A noindex site says "noindex, nofollow" here too, like every page and _headers (live test 2026-10-07).
  const follow = !getIdentity().noindex;
  assert.deepEqual(metadata.robots, { index: false, follow });
  assert.equal("alternates" in metadata, false);
});

test("the root page is still a zero-JS meta refresh to the default locale", () => {
  // The document is the route group's root layout (Next 16.4 requires one); the page is its child.
  const html = renderToStaticMarkup(createElement(RootRedirectLayout, null, createElement(RootRedirect)));
  assert.match(html, new RegExp(`<html lang="${locale}">`));
  assert.match(html, new RegExp(`<meta http-equiv="refresh" content="0; url=/${locale}"/>`));
  assert.match(html, new RegExp(`<a href="/${locale}"`));
});
