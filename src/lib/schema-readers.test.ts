import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionRenderer } from "@/components/sections";
import { announcementTone, hasStarted } from "@/lib/announcement";
import {
  mediaUrlWith,
  resolveSectionEntry,
  resolveSections,
  visibleSectionIndices,
  type SectionEntry,
} from "@/lib/content-resolve";
import { findDroppedKeys } from "@/lib/dropped-keys";
import { editorLabels } from "@/lib/editor-labels.el";
import { mapVideoPosters, mapVideoSources } from "@/lib/intro-video";
import { dynamicRouteSlugs, isSectionBuiltPage, resolvedPages, routablePages } from "@/lib/page-rules";
import { createReaders, type ReaderOptions } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * Plan 34 package A3 (DESIGN §3.6, §3.7): the additive schema fields, hidden sections, the local editor's
 * media bases and the announcement's new defaults. Every document here is a fixed file (the doctor example, the
 * golden coverage document), so the suite passes whatever `content/content.json` holds.
 */

const raw = (path: string): Record<string, unknown> => JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8"));
const DOCS = {
  doctor: "content/examples/doctor.content.json",
  coverage: "src/lib/test-fixtures/golden/coverage.content.json",
} as const;
const IGNORE = { ignore: ["contact.hours[].times"] };
const doc = (name: keyof typeof DOCS): Content => parseContent(raw(DOCS[name]));
const deterministic: ReaderOptions = { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} };
const BASES = { mediaBase: "/restoria/sites/dr-test/media/", publicBase: "/restoria/sites/dr-test/public/" } as const;

/** A raw document under test, walked and mutated freely before it is parsed. */
type Json = Record<string, any>;

// --- schema: additive and optional -----------------------------------------------------------------

test("schema: both real documents parse with nothing dropped, and the parse writes none of the new keys (no save churn)", () => {
  for (const name of Object.keys(DOCS) as (keyof typeof DOCS)[]) {
    const input = raw(DOCS[name]);
    const parsed = parseContent(input);
    assert.deepEqual(findDroppedKeys(input, parsed, IGNORE), [], name);
    const entries = [...parsed.pages.flatMap((p) => p.sections), ...parsed.unassigned];
    assert.ok(entries.every((entry) => !("hidden" in entry)), `${name}: no section gains "hidden"`);
    assert.ok(!("mobileBar" in parsed.site), `${name}: site gains no "mobileBar"`);
    if (parsed.announcement) {
      assert.ok(!("tone" in parsed.announcement) && !("showFrom" in parsed.announcement), `${name}: announcement gains no key`);
    }
    if (parsed.vertical === "doctor") {
      assert.ok(parsed.practice.services.every((s) => !("group" in s)), `${name}: services gain no "group"`);
    }
  }
});

test("schema: a document that uses every new field parses and keeps every key (findDroppedKeys empty)", () => {
  const doctor = raw(DOCS.coverage) as Json;
  doctor.pages[0].sections[1].hidden = true;
  const extras = doctor.pages.find((p: Json) => p.slug === "extras");
  const ref = extras.sections.find((s: Json) => "$ref" in s);
  ref.hidden = true;
  doctor.unassigned = [{ type: "prose", props: {}, hidden: true }];
  doctor.announcement = {
    enabled: true,
    message: { el: "Κλειστά", en: "Closed" },
    link: null,
    showUntil: null,
    tone: "warning",
    showFrom: "2026-10-01",
  };
  doctor.site.mobileBar = { enabled: true, items: ["call", "directions"] };
  doctor.practice.services[0].group = { el: "Παθήσεις", en: "Conditions" };
  doctor.practice.services[1].group = null;

  // The opposite values on a second document: shown again, the default tone, the bar off.
  const plain = raw(DOCS.doctor) as Json;
  plain.pages[0].sections[2].hidden = false;
  plain.announcement = { enabled: false, message: null, link: null, showUntil: null, tone: "info", showFrom: null };
  plain.site.mobileBar = { enabled: false, items: [] };

  for (const [name, input] of [["coverage", doctor], ["doctor", plain]] as const) {
    const parsed = parseContent(input);
    assert.deepEqual(findDroppedKeys(input, parsed, IGNORE), [], name);
  }
  const parsed = parseContent(doctor);
  assert.equal(parsed.pages[0].sections[1].hidden, true);
  assert.deepEqual(parsed.site.mobileBar, { enabled: true, items: ["call", "directions"] });
  assert.equal(parsed.announcement?.tone, "warning");
  assert.equal(parsed.announcement?.showFrom, "2026-10-01");
  assert.ok(parsed.vertical === "doctor");
  assert.deepEqual(parsed.practice.services[0].group, { el: "Παθήσεις", en: "Conditions" });
  assert.equal(parsed.practice.services[1].group, null);
});

test("schema: the new fields refuse values outside their shape", () => {
  const cases: [string, (d: Json) => void][] = [
    ["hidden not a boolean", (d) => (d.pages[0].sections[0].hidden = "yes")],
    ["unknown tone", (d) => (d.announcement = { enabled: true, message: null, link: null, showUntil: null, tone: "danger" })],
    ["showFrom not a string", (d) => (d.announcement = { enabled: true, message: null, link: null, showUntil: null, showFrom: 5 })],
    ["unknown mobile bar item", (d) => (d.site.mobileBar = { enabled: true, items: ["fax"] })],
    ["group not a pair", (d) => (d.practice.services[0].group = "Παθήσεις")],
  ];
  for (const [what, mutate] of cases) {
    const input = raw(DOCS.doctor) as Json;
    mutate(input);
    assert.throws(() => parseContent(input), Error, what);
  }
});

test("schema: every new leaf has a Greek label and a full-sentence description", () => {
  for (const path of [
    "pages.sections.hidden",
    "unassigned.hidden",
    "announcement.tone",
    "announcement.showFrom",
    "site.mobileBar.enabled",
    "site.mobileBar.items",
    "practice.services.group.el",
    "practice.services.group.en",
  ]) {
    const label = editorLabels[path];
    assert.ok(label, `${path}: labelled`);
    assert.match(label.label, /[α-ωά-ώ]/i, `${path}: the label is Greek`);
    assert.match(label.description, /^\p{Lu}.*\.$/u, `${path}: the description is a sentence`);
  }
});

// --- hidden sections ------------------------------------------------------------------------------

test("hidden: getPage leaves out a hidden inline section and a hidden $ref, the others keep their order", () => {
  const content = doc("coverage");
  const extras = content.pages.find((p) => p.slug === "extras");
  assert.ok(extras);
  const before = createReaders(content, deterministic).getPage("extras", "el")?.sections.map((s) => s.type);
  const lastRef = extras.sections.findLastIndex((s) => "$ref" in s);
  extras.sections[1] = { ...extras.sections[1], hidden: true };
  extras.sections[lastRef] = { ...extras.sections[lastRef], hidden: true };
  const after = createReaders(content, deterministic).getPage("extras", "el")?.sections.map((s) => s.type);
  const expected = before?.filter((_, i) => i !== 1 && i !== lastRef);
  assert.deepEqual(after, expected);
  assert.equal(after?.length, (before?.length ?? 0) - 2);
});

test("hidden: hidden: false (or no key) renders like before; the editor deletes the key on unhide", () => {
  const content = doc("doctor");
  const plain = createReaders(content, deterministic).getPage("home", "el");
  content.pages[0].sections = content.pages[0].sections.map((s) => ({ ...s, hidden: false }));
  assert.deepEqual(createReaders(content, deterministic).getPage("home", "el"), plain);
});

test("hidden: on a page built from sections findSection still skips a hidden one — the service pages' icon comes from the next section", () => {
  const content = doc("doctor");
  assert.ok(content.vertical === "doctor");
  const servicesOf = (slug: string) => {
    const entry = content.pages.find((p) => p.slug === slug)?.sections.find((s) => "type" in s && s.type === "services");
    assert.ok(entry && "type" in entry, slug);
    return entry;
  };
  servicesOf("services").props = { ...servicesOf("services").props, defaultIcon: "content/media/services/from-hub.svg" };
  servicesOf("home").props = { ...servicesOf("home").props, defaultIcon: "content/media/services/from-home.svg" };
  content.practice.services = content.practice.services.map((service) => ({ ...service, icon: null }));
  const iconOf = () => createReaders(content, deterministic).getServicePages("el")[0]?.placeholderUrl ?? "";
  assert.match(iconOf(), /from-hub\.svg$/);

  servicesOf("services").hidden = true;
  assert.match(iconOf(), /from-home\.svg$/, "the hidden hub section is skipped");
});

test("hidden: the routing rules see the page getPage renders — a page whose sections are all hidden is not routed", () => {
  const content = doc("coverage");
  const extras = content.pages.find((p) => p.slug === "extras");
  assert.ok(extras);
  assert.ok(routablePages(resolvedPages(content), SECTION_TYPE_SET).some((p) => p.slug === "extras"), "routed while visible");

  extras.sections = extras.sections.map((entry, i) => (i === 0 ? entry : { ...entry, hidden: true }));
  const rulePage = resolvedPages(content).find((p) => p.slug === "extras");
  const rendered = createReaders(content, deterministic).getPage("extras", "el")?.sections;
  assert.deepEqual(rulePage?.sections.map((s) => ({ type: s.type })), rendered?.map((s) => ({ type: s.type })), "the same sections as getPage");

  extras.sections = extras.sections.map((entry) => ({ ...entry, hidden: true }));
  assert.deepEqual(resolvedPages(content).find((p) => p.slug === "extras")?.sections, []);
  assert.ok(!routablePages(resolvedPages(content), SECTION_TYPE_SET).some((p) => p.slug === "extras"), "no route, no nav link, no sitemap entry");
  assert.ok(!dynamicRouteSlugs(resolvedPages(content), SECTION_TYPE_SET).includes("extras"));
});

test("visibleSectionIndices: the raw indices of exactly what resolveSections renders, hidden and dangling $refs skipped", () => {
  for (const name of Object.keys(DOCS) as (keyof typeof DOCS)[]) {
    const content = doc(name);
    for (const page of content.pages) {
      assert.deepEqual(visibleSectionIndices(content, page.sections), page.sections.map((_, i) => i), `${name}/${page.slug}: nothing hidden`);
      // Hide every other entry, and add a $ref to a block that does not exist (a draft mid-edit).
      const entries: SectionEntry[] = [
        ...page.sections.map((entry, i) => (i % 2 === 1 ? { ...entry, hidden: true } : entry)),
        { $ref: "no-such-block", mode: "synced", props: null },
      ];
      const indices = visibleSectionIndices(content, entries);
      assert.deepEqual(indices, page.sections.map((_, i) => i).filter((i) => i % 2 === 0), `${name}/${page.slug}`);
      for (const locale of ["el", "en"] as const) {
        const rendered = resolveSections(content, entries, locale);
        assert.equal(rendered.length, indices.length);
        assert.deepEqual(
          rendered.map((s) => s.type),
          indices.map((i) => resolveSectionEntry(content, entries[i])?.type),
          `${name}/${page.slug}/${locale}: wrapper i marks rendered section i`,
        );
      }
    }
  }
});

// --- media bases -----------------------------------------------------------------------------------

test("mediaUrlWith: without bases a content/media path maps to /media/… as today and a site-root path is used as written", () => {
  assert.equal(mediaUrlWith(undefined, "content/media/menu/gyros.jpg"), "/media/menu/gyros.jpg");
  assert.equal(mediaUrlWith(undefined, "content/media/menu/gyros.jpg", {}), "/media/menu/gyros.jpg");
  assert.equal(mediaUrlWith(undefined, "content/media/menu/gyros.jpg", { mediaBase: null, publicBase: null }), "/media/menu/gyros.jpg");
  assert.equal(mediaUrlWith(undefined, "/images/video/intro-720.mp4"), "/images/video/intro-720.mp4");
});

test("mediaUrlWith: mediaBase for content/media paths, publicBase for site-root paths, and a staged file still wins", () => {
  assert.equal(mediaUrlWith(undefined, "content/media/doctor/portrait.jpg", BASES), "/restoria/sites/dr-test/media/doctor/portrait.jpg?w=1600", "a photo at the preview width (audit 37 E-10)");
  assert.equal(mediaUrlWith(undefined, "/images/video/intro-720.mp4", BASES), "/restoria/sites/dr-test/public/images/video/intro-720.mp4");
  const staged = new Map([["content/media/doctor/portrait.jpg", "blob:preview/1"]]);
  assert.equal(mediaUrlWith(staged, "content/media/doctor/portrait.jpg", BASES), "blob:preview/1");
  // `//host/x` is no site-root path: it never gets the public base, and stays below the media base (same origin).
  assert.equal(mediaUrlWith(undefined, "//cdn.example/x.jpg", BASES), "/restoria/sites/dr-test/media///cdn.example/x.jpg?w=1600");
  for (const missing of [null, undefined, "", 7]) assert.equal(mediaUrlWith(undefined, missing, BASES), null);
});

test("readers: mediaBase/publicBase reach media props, the service pages and the intro video", () => {
  const doctor = createReaders(doc("doctor"), { ...deterministic, ...BASES });
  assert.equal(doctor.mediaUrl("content/media/x.jpg"), "/restoria/sites/dr-test/media/x.jpg?w=1600");
  for (const page of doctor.getServicePages("el")) {
    assert.ok(page.placeholderUrl?.startsWith(BASES.mediaBase), page.slug);
  }
  const coverage = doc("coverage");
  const video = createReaders(coverage, deterministic)
    .getPage("extras", "el")
    ?.sections.find((s) => s.type === "intro-video")?.props;
  assert.ok(video, "the coverage document has an intro video");
  const plain = createReaders(coverage, deterministic);
  const based = createReaders(coverage, { ...deterministic, ...BASES });
  // The fixture names one rendition by a site-root path and the other and the poster by content/media paths.
  assert.deepEqual(
    mapVideoSources(video.sources, plain.mediaUrl).map((s) => s.src),
    ["/media/video/intro-480.mp4", "/images/video/intro-1080.mp4"],
    "the built site's URLs are unchanged",
  );
  assert.deepEqual(
    mapVideoSources(video.sources, based.mediaUrl).map((s) => s.src),
    ["/restoria/sites/dr-test/media/video/intro-480.mp4", "/restoria/sites/dr-test/public/images/video/intro-1080.mp4"],
  );
  assert.deepEqual(
    mapVideoPosters(video.posters, based.mediaUrl).map((p) => p.src),
    // A photo below the local media route is asked for at the preview width (audit 37 E-10).
    ["/restoria/sites/dr-test/media/video/intro-poster.webp?w=1600"],
  );
});

test("intro video: a non-path (another host, an absolute URL, a bare relative path) never reaches the resolver", () => {
  const asked: unknown[] = [];
  const spy = (path: unknown) => {
    asked.push(path);
    return typeof path === "string" ? path : null;
  };
  const sources = mapVideoSources(
    [
      { src: "//cdn.example.com/a.mp4", width: 1280 },
      { src: "/\\cdn.example.com/a.mp4", width: 1280 },
      { src: "https://cdn.example.com/a.mp4", width: 1280 },
      { src: "video/a.mp4", width: 1280 },
      { src: "/images/video/ok.mp4", width: 1280 },
    ],
    spy,
  );
  assert.deepEqual(asked, ["/images/video/ok.mp4"]);
  assert.deepEqual(sources, [{ src: "/images/video/ok.mp4", type: "video/mp4", width: 1280 }]);
});

function render(node: ReactNode, locale: Locale): string {
  const intl = { locale, messages: { el, en }[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

test("readers with bases: every section-built page loads its media and public files from the site's own routes", () => {
  for (const name of ["doctor", "coverage"] as const) {
    const content = doc(name);
    const readers = createReaders(content, { ...deterministic, ...BASES, now: () => Date.UTC(2026, 8, 29) });
    let media = 0;
    for (const { slug } of content.pages) {
      const page = readers.getPage(slug, "el");
      if (!page || !isSectionBuiltPage(slug, page.sections, SECTION_TYPE_SET)) continue;
      const html = render(createElement(SectionRenderer, { sections: page.sections, locale: "el", readers }), "el");
      assert.doesNotMatch(html, /["\s,(]\/media\//, `${name}/${slug}: no URL of the built site's /media/ mirror`);
      assert.doesNotMatch(html, /["\s,(]\/images\//, `${name}/${slug}: no site-root file outside the public base`);
      media += html.split(BASES.mediaBase).length - 1;
    }
    assert.ok(media > 0, `${name}: some media was drawn through the base`);
  }
});

// --- announcement ----------------------------------------------------------------------------------

const withAnnouncement = (announcement: Json, now = Date.UTC(2026, 8, 29)) => {
  const content = doc("doctor");
  content.announcement = parseContent({ ...raw(DOCS.doctor), announcement }).announcement;
  return createReaders(content, { ...deterministic, now: () => now });
};
const BASE_ANNOUNCEMENT = { enabled: true, message: { el: "Κλειστά", en: "Closed" }, link: null, showUntil: null };

test("getAnnouncement: tone and showFrom read as info and null when the document stores neither", () => {
  assert.deepEqual(withAnnouncement(BASE_ANNOUNCEMENT).getAnnouncement("el"), {
    message: "Κλειστά",
    link: null,
    showUntil: null,
    tone: "info",
    showFrom: null,
  });
});

test("getAnnouncement: a stored tone and start date come through, and a start still ahead does not keep the bar out of the build", () => {
  const readers = withAnnouncement({ ...BASE_ANNOUNCEMENT, tone: "warning", showFrom: "2026-12-24" });
  assert.deepEqual(readers.getAnnouncement("en"), {
    message: "Closed",
    link: null,
    showUntil: null,
    tone: "warning",
    showFrom: "2026-12-24",
  });
  assert.equal(withAnnouncement({ ...BASE_ANNOUNCEMENT, showFrom: null }).getAnnouncement("el")?.showFrom, null);
});

test("announcementTone: one of the two tones, else info", () => {
  assert.equal(announcementTone("warning"), "warning");
  assert.equal(announcementTone("info"), "info");
  for (const other of [undefined, null, "", "danger", 1]) assert.equal(announcementTone(other), "info");
});

test("hasStarted: shown from the start of the day it names in Greece (plan 53 CODE-009); no date or an unparseable one holds nothing back", () => {
  const at = (iso: string) => new Date(iso).getTime();
  for (const none of [null, undefined, ""]) assert.equal(hasStarted(none, at("2020-01-01T00:00:00Z")), true);
  // A date alone starts at midnight in Greece for every visitor, not at UTC's.
  assert.equal(hasStarted("2026-10-01", at("2026-09-30T23:59:00+03:00")), false);
  assert.equal(hasStarted("2026-10-01", at("2026-10-01T00:00:00+03:00")), true);
  assert.equal(hasStarted(" 2026-10-01 ", at("2026-10-01T00:00:00+03:00")), true);
  assert.equal(hasStarted("2026-10-01", at("2027-01-01T00:00:00Z")), true);
  // A value with a time is the instant it names.
  assert.equal(hasStarted("2026-10-01T09:00:00Z", at("2026-10-01T08:59:00Z")), false);
  assert.equal(hasStarted("2026-10-01T09:00:00Z", at("2026-10-01T09:00:00Z")), true);
  for (const junk of ["next Tuesday", "2026-13-45"]) assert.equal(hasStarted(junk, at("2020-01-01T00:00:00Z")), true, junk);
});
