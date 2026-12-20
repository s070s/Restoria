import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { registry, SectionRenderer } from "@/components/sections";
import { DOCTOR_HERO_LAYOUTS } from "@/lib/doctor-hero";
import { findDroppedKeys } from "@/lib/dropped-keys";
import { FIELD_SPECS } from "@/lib/field-specs";
import { LEGAL_SLUGS } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";
import { serializeSeededContent } from "../provisioning/content-seed";
import { SiteError } from "./site-error";
import {
  blankContent,
  DROPPED_KEYS_IGNORE,
  exampleSeed,
  seedBase,
  seedSection,
  seedSite,
  STOCK_MEDIA_PREFIX,
  stockMedia,
  stockNote,
} from "./site-seeds";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";

/** The engine's template library (`templates/`) is not shipped to a site repository (`RESTORIA_ONLY_PATHS`). */
const TEMPLATES_SKIP = skipInSiteRepository("templates/ is engine-only and not shipped (RESTORIA_ONLY_PATHS)");

await loadLazyComponents();

/**
 * The documents a new local site starts from (plan 34, DESIGN §3.2 "Seeds"), built from the committed doctor
 * example.
 */

const ROOT = process.cwd();
const CATALOGUES = { el, en } as const;

function render(node: ReactNode, locale: Locale): string {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

/** Page `slug` of `content` as the site renders it, per locale. */
function renderPage(content: Content, slug: string, locale: Locale): string {
  const readers = createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const page = readers.getPage(slug, locale);
  assert.ok(page, `the seed has a ${slug} page`);
  return render(createElement(SectionRenderer, { sections: page.sections, locale, readers }), locale);
}

const renderHome = (content: Content, locale: Locale) => renderPage(content, "home", locale);

/** Sections the starter seeds whose component a later package registers (plan 34 D5); they render nothing until then. */
const PENDING_D5_TYPES = new Set(["steps", "faq", "cta-band"]);

/** Every section type `content`'s pages use. */
function usedTypes(content: Content): string[] {
  return [...new Set(content.pages.flatMap((page) => page.sections.flatMap((section) => ("type" in section ? [section.type] : []))))];
}

/** The seeded doctor-hero layouts the renderer does not draw yet (it falls back to «split»): D1 adds them. */
function pendingHeroLayouts(...contents: Content[]): string[] {
  const layouts = contents.flatMap((content) =>
    content.pages.flatMap((page) =>
      page.sections.flatMap((section) => ("type" in section && section.type === "doctor-hero" ? [String(section.props.layout)] : [])),
    ),
  );
  return layouts.filter((layout) => !(DOCTOR_HERO_LAYOUTS as readonly string[]).includes(layout));
}

/** A document survives a save round trip: it re-parses to itself and loses no key. */
function assertStable(content: Content) {
  const raw: unknown = JSON.parse(serializeSeededContent(content));
  const reparsed = parseContent(raw);
  assert.deepEqual(findDroppedKeys(raw, reparsed, { ignore: DROPPED_KEYS_IGNORE }), []);
  assert.deepEqual(reparsed, content);
}

/** Every `content/media/…` string anywhere in a document. */
function mediaRefs(value: unknown, into: string[] = []): string[] {
  if (typeof value === "string" && value.startsWith("content/media/")) into.push(value);
  else if (Array.isArray(value)) value.forEach((item) => mediaRefs(item, into));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => mediaRefs(item, into));
  return into;
}

test("the doctor example seed parses with no dropped key and brings its media folder", () => {
  const { content, mediaDir } = exampleSeed("doctor", ROOT);
  assert.equal(content.vertical, "doctor");
  assertStable(content);
  assert.ok(mediaDir && existsSync(join(mediaDir, "logo.svg")));
});

test("an unknown example is refused with a Greek invalid_request", () => {
  assert.throws(
    () => exampleSeed("nope", ROOT),
    (err: unknown) => err instanceof SiteError && err.code === "invalid_request" && err.status === 400 && /παράδειγμα/.test(err.message),
  );
});

test("a blank doctor site: renamed identity, no business facts, home page whose only section is the hero, and the three legal pages", () => {
  const blankSite = seedSite("blank", "doctor", "Ιατρείο Δοκιμής", ROOT);
  const content = blankSite.content;
  assert.deepEqual(blankSite.media, [], "a blank site has no media, not even the stock photos' note");
  assertStable(content);
  assert.equal(content.vertical, "doctor");
  assert.deepEqual(content.identity.name, { el: "Ιατρείο Δοκιμής", en: "Ιατρείο Δοκιμής" });
  assert.equal(content.identity.noindex, true);
  assert.equal(content.identity.domain, null);
  assert.equal(content.rating, null);
  assert.equal(content.contact.phone, "");
  assert.deepEqual(content.contact.hours, []);
  assert.deepEqual(Object.values(content.presence).filter(Boolean), []);
  assert.equal(content.site.header.cta, null);
  assert.deepEqual(content.blocks, {});
  assert.deepEqual(content.unassigned, []);
  if (content.vertical !== "doctor") throw new Error("unreachable");
  assert.deepEqual(content.practice.services, []);
  assert.deepEqual(content.practice.credentials, []);
  assert.deepEqual(content.practice.expertise, []);
  assert.deepEqual(content.practice.cv.education, []);
  assert.deepEqual(mediaRefs(content), [], "a blank site references no media it does not have");
  assert.deepEqual(
    content.pages.map((page) => [page.slug, page.sections.map((section) => ("type" in section ? section.type : section.$ref))]),
    [
      ["home", ["doctor-hero"]],
      ["privacy", ["legal"]],
      ["terms", ["legal"]],
      ["cookies", ["legal"]],
    ],
  );
});

test("blank and starter sites start with the three legal pages in the footer's legal row (AUD-24-d-001)", () => {
  for (const kind of ["blank", "starter"] as const) {
    const { content } = seedSite(kind, "doctor", "Ιατρείο Δοκιμής", ROOT);
    const legal = content.pages.filter((page) => LEGAL_SLUGS.has(page.slug));
    assert.deepEqual(legal.map((page) => [page.slug, page.nav?.area, page.nav?.order]), [["privacy", "legal", 1], ["terms", "legal", 2], ["cookies", "legal", 3]], kind);
    assert.ok(legal.every((page) => page.enabled && page.sections.length === 1), kind);
  }
});

test("the blank doctor home renders exactly one <h1>, the site's name, in both locales", () => {
  const content = seedSite("blank", "doctor", "Ιατρείο Δοκιμής", ROOT).content;
  for (const locale of ["el", "en"] as const) {
    const html = renderHome(content, locale);
    assert.equal(html.match(/<h1[\s>]/g)?.length, 1, locale);
    assert.match(html, /Ιατρείο Δοκιμής/);
  }
});

test("a doctor starter: the basic pages from spec defaults, three placeholder services and only stock media", { skip: TEMPLATES_SKIP }, () => {
  const { content, media } = seedSite("starter", "doctor", "Ιατρείο Δοκιμής", ROOT);
  assertStable(content);
  if (content.vertical !== "doctor") throw new Error("unreachable");
  assert.deepEqual(
    content.pages.map((page) => [page.slug, page.sections.map((section) => ("type" in section ? section.type : section.$ref))]),
    [
      ["home", ["doctor-hero", "services", "steps", "faq", "cta-band", "map-embed"]],
      ["about", ["about-doctor", "cv"]],
      ["contact", ["contact-details", "map-embed", "contact-form"]],
      ["privacy", ["legal"]],
      ["terms", ["legal"]],
      ["cookies", ["legal"]],
    ],
  );
  assert.deepEqual(
    content.practice.services.map((service) => service.name.el),
    [1, 2, 3].map((n) => `Υπηρεσία ${n} — γράψτε εδώ τον τίτλο`),
  );
  const hero = content.pages[0].sections[0];
  assert.ok("type" in hero);
  assert.equal(hero.props.layout, "full-bleed");
  assert.equal(hero.props.background, `${STOCK_MEDIA_PREFIX}doctor-01-waiting-room.jpg`);

  assert.equal(media.length, 4, "three photos and their source note");
  for (const file of media) {
    assert.ok(file.path.startsWith(STOCK_MEDIA_PREFIX) && existsSync(file.source), file.path);
  }
  assert.ok(media.some((file) => file.path === `${STOCK_MEDIA_PREFIX}LICENSE-NOTE.md`), "the note travels beside the photos");
  assert.match(String(hero.props.background), /.jpg$/, "the hero is still a photo");
  const refs = mediaRefs(content);
  assert.ok(refs.length > 0, "the starter shows a stock photo");
  for (const ref of refs) assert.ok(media.some((file) => file.path === ref), `${ref} is copied into the site`);
  const form = content.pages[2].sections[2];
  assert.ok("type" in form && content.forms.some((definition) => definition.id === form.props.formId), "the contact form points at a form");
});

test("the doctor starter renders what it claims: one <h1> per page, the site's name, the three placeholder services and its contact form's place", () => {
  const { content } = seedSite("starter", "doctor", "Ιατρείο Δοκιμής", ROOT);
  for (const type of usedTypes(content)) {
    assert.ok(registry[type] || PENDING_D5_TYPES.has(type), `${type}: seeded, but no component renders it`);
  }
  for (const locale of ["el", "en"] as const) {
    for (const page of content.pages) {
      const html = renderPage(content, page.slug, locale);
      assert.equal(html.match(/<h1[\s>]/g)?.length, 1, `${locale} ${page.slug}: one <h1>`);
    }
    const home = renderPage(content, "home", locale);
    assert.match(home, /Ιατρείο Δοκιμής/);
    for (const n of [1, 2, 3]) {
      const name = locale === "el" ? `Υπηρεσία ${n} — γράψτε εδώ τον τίτλο` : `Service ${n} — write the title here`;
      assert.ok(home.includes(name), `${locale}: placeholder service ${n} is visible`);
    }
    // A new site starts with sending off: the public page says so instead of drawing a form that cannot send (UXF-09).
    const contact = renderPage(content, "contact", locale);
    const notice = locale === "el" ? "Η φόρμα θα ενεργοποιηθεί σύντομα." : "This form will be enabled soon.";
    assert.ok(contact.includes(notice), `${locale}: the contact page says its form is not on yet`);
    assert.doesNotMatch(contact, /<form[\s>]/, `${locale}: no form that cannot send`);
  }
});

test(
  "the doctor seeds' hero layouts render as seeded: the starter over its stock photo, the blank one text only",
  { skip: TEMPLATES_SKIP || (pendingHeroLayouts(seedSite("starter", "doctor", "Δ", ROOT).content, seedSite("blank", "doctor", "Δ", ROOT).content).length > 0 ? "the full-bleed and text-only doctor-hero layouts arrive with plan 34 D1" : false) },
  () => {
    const starter = renderHome(seedSite("starter", "doctor", "Ιατρείο Δοκιμής", ROOT).content, "el");
    assert.match(starter, /\/media\/stock\/doctor-01-waiting-room/, "the full-bleed hero draws the stock photo");
    const blank = renderHome(seedSite("blank", "doctor", "Ιατρείο Δοκιμής", ROOT).content, "el");
    assert.doesNotMatch(blank, /<img[\s>]/, "a text-only hero draws no image");
  },
);

test("a seeded section takes its spec's defaults (a copy) under the seed's own overrides", () => {
  for (const type of ["doctor-hero", "services", "prose", "faq", "legal"]) {
    const section = seedSection(type);
    assert.equal(section.type, type);
    assert.deepEqual(section.props, FIELD_SPECS[type]?.defaults ?? {});
    if (FIELD_SPECS[type]) assert.notEqual(section.props, FIELD_SPECS[type].defaults, "a clone, never the spec's own object");
  }
  assert.equal(seedSection("doctor-hero", { layout: "text-only" }).props.layout, "text-only");
});

test("the vertical's stock photos are the jpgs of templates/_shared-media, never the licence note", { skip: TEMPLATES_SKIP }, () => {
  const files = stockMedia("doctor", ROOT);
  assert.equal(files.length, 3);
  for (const file of files) assert.match(file.path, /^content\/media\/stock\/[a-z0-9-]+\.jpg$/);
});

test("the stock photos' source note is its own file, beside the photos and never one of them", { skip: TEMPLATES_SKIP }, () => {
  const note = stockNote("doctor", ROOT);
  assert.equal(note?.path, "content/media/stock/LICENSE-NOTE.md");
  assert.ok(note && existsSync(note.source));
  assert.equal(stockNote("no-such-vertical" as never, ROOT), null);
});

test("the doctor seeds read the committed example, never the engine's own content/content.json", (t) => {
  const engine = mkdtempSync(join(tmpdir(), "restoria-seed-engine-"));
  t.after(() => rmSync(engine, { recursive: true, force: true }));
  mkdirSync(join(engine, "content", "examples"), { recursive: true });
  copyFileSync(join(ROOT, "content", "examples", "doctor.content.json"), join(engine, "content", "examples", "doctor.content.json"));
  assert.equal(existsSync(join(engine, "content", "content.json")), false, "the engine has no document of its own");
  assert.equal(seedBase("doctor", engine).vertical, "doctor");
  assert.equal(blankContent(seedBase("doctor", engine), "Δ").pages.length, 4, "home and the three legal pages");
});
