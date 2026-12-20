import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { SectionRenderer } from "@/components/sections";
import { ResponsiveImage } from "@/components/shared/responsive-image";
import { buildSrcSet, mediaOriginalUrl } from "@/lib/media-optimize";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";

await loadLazyComponents();

/**
 * Plan 40 A18: a page has ONE image that asks for `fetchPriority="high"` — the first thing it shows. Two of them
 * (a hero's photo and its mark, a gallery's first row) take each other's turn on the network, so none is really
 * first. The component tests (`doctor-hero.test.ts`, `photo-gallery.test.ts`) pin each part; this file pins the
 * whole: the shared image, the pages of the frozen goldens, and pages made of several sections.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "test-fixtures", "golden");
const highImages = (html: string) => (html.match(/<img [^>]*fetchPriority="high"/g) ?? []).length;
const eagerImages = (html: string) => (html.match(/<img [^>]*loading="eager"/g) ?? []).length;

const image = (props: Partial<ComponentProps<typeof ResponsiveImage>> = {}) =>
  renderToStaticMarkup(createElement(ResponsiveImage, { src: "content/media/a.png", url: "/media/a.png", alt: "", ...props }));

test("the image primitive: lazy by default, `eager` loads at once, only `priority` asks for high priority", () => {
  assert.match(image(), /loading="lazy"/);
  assert.doesNotMatch(image(), /fetchPriority/);

  const eager = image({ eager: true });
  assert.match(eager, /loading="eager"/);
  assert.doesNotMatch(eager, /<img [^>]*fetchPriority/, "eager is not priority");

  const priority = image({ priority: true });
  assert.match(priority, /loading="eager"/);
  assert.match(priority, /<img [^>]*fetchPriority="high"/);

  assert.equal(highImages(image({ priority: true, eager: true })), 1, "priority wins when both are set");
});

test("the priority photo of a <picture> is preloaded from the head, in avif; no other picture is (p30-06)", () => {
  const photo = { src: "content/media/hero.jpg", url: mediaOriginalUrl("content/media/hero.jpg"), width: 1600, sizes: "100vw" };
  const preloads = (html: string) => html.match(/<link rel="preload" as="image"[^>]*>/g) ?? [];

  const [link, ...extra] = preloads(image({ ...photo, priority: true }));
  assert.equal(extra.length, 0, "one link");
  assert.match(link ?? "", /type="image\/avif"/, "a browser without avif skips it and takes the webp source");
  assert.match(link ?? "", /fetchPriority="high"/);
  assert.ok(link?.includes(`imageSrcSet="${buildSrcSet(photo.src, photo.width, "avif")}"`), "the same srcset as the avif source");
  assert.match(link ?? "", /imageSizes="100vw"/);

  assert.equal(preloads(image({ ...photo, eager: true })).length, 0, "eager is not priority");
  assert.equal(preloads(image(photo)).length, 0, "a lazy photo is not preloaded");
});

/** Every `.html` golden under `dir`, with its path. */
function goldenFiles(dir: string): { file: string; html: string }[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return goldenFiles(path);
    return entry.name.endsWith(".html") ? [{ file: path, html: readFileSync(path, "utf8") }] : [];
  });
}

test("no golden page (or hero, or service page) has two high-priority images", () => {
  const goldens = goldenFiles(GOLDEN_DIR);
  assert.ok(goldens.length > 30, "the frozen pages are there to be checked");
  for (const { file, html } of goldens) assert.ok(highImages(html) <= 1, `${file}: ${highImages(html)} high-priority images`);
  // The pages that open with a photo do have their one.
  for (const name of ["doctor-home-el.html", "doctor-gallery-el.html"]) {
    const golden = goldens.find(({ file }) => file.endsWith(name));
    assert.equal(highImages(golden?.html ?? ""), 1, name);
  }
});

/** The doctor example with an extra page made of `sections`; the page, rendered as the route renders it. */
function renderPage(sections: unknown[], locale: Locale = "el"): string {
  const document = structuredClone(doctorExample) as { pages: unknown[] };
  document.pages.push({ slug: "mix", enabled: true, sections });
  const readers = createReaders(parseContent(document), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const page = readers.getPage("mix", locale);
  assert.ok(page && page.sections.length === sections.length, "every section of the page is drawn");
  const intl = { locale, messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: page.sections, locale, readers })));
}

type ExampleSection = { type: string; props: Record<string, unknown> };
const exampleSection = (slug: string, type: string): ExampleSection =>
  structuredClone((doctorExample.pages.find((page) => page.slug === slug)?.sections.find((section) => section.type === type)) as ExampleSection);

test("a page of several sections has one high-priority image, whatever order its heroes and galleries come in", () => {
  const hero = exampleSection("home", "doctor-hero");
  const gallery = exampleSection("gallery", "photo-gallery");
  const fullBleed: ExampleSection = { ...hero, props: { ...hero.props, layout: "full-bleed" } };

  const heroFirst = renderPage([hero, gallery, fullBleed]);
  assert.equal(highImages(heroFirst), 1, "hero, gallery, hero: the first hero's photo");
  assert.equal(eagerImages(heroFirst), 2, "the photo and the mark; nothing lower down loads early");

  const galleryFirst = renderPage([gallery, hero, gallery]);
  assert.equal(highImages(galleryFirst), 1, "gallery, hero, gallery: the first photo of the first gallery");
  assert.equal(eagerImages(galleryFirst), 2, "the first row of the gallery");

  const twoHeroes = renderPage([fullBleed, hero]);
  assert.equal(highImages(twoHeroes), 1, "two heroes: only the one that opens the page");
  assert.equal(eagerImages(twoHeroes), 1);
});

test("a page that opens with the about block has its portrait as the one high-priority image", () => {
  // Live test 2026-10-07: /about opens with the portrait, not a hero, and had no high-priority image at all.
  const about = exampleSection("about", "about-doctor");
  const aboutFirst = renderPage([about]);
  assert.equal(highImages(aboutFirst), 1, "the portrait opens the page");
  assert.equal(eagerImages(aboutFirst), 1);

  const hero = exampleSection("home", "doctor-hero");
  const aboutLater = renderPage([hero, about]);
  assert.equal(highImages(aboutLater), 1, "below a hero, the hero keeps the priority");
  assert.equal(eagerImages(aboutLater), 2, "the hero's photo and mark; the portrait lower down loads lazily");
});
