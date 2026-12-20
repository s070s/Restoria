import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { UndoHistory, type UndoTimers } from "@/app/admin/undo-stack";
import { SectionRenderer } from "@/components/sections";
import { HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT } from "@/lib/doctor-hero";
import type { FieldSpec } from "@/lib/field-spec";
import { FIELD_SPECS } from "@/lib/field-specs";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { applySiteStyle, resolveSiteStyle, SITE_STYLE_LABELS, SITE_STYLE_TABLE, SITE_STYLES, STORED_SITE_STYLES } from "@/lib/site-style";
import drDeigmatias from "@/lib/test-fixtures/dr-deigmatias/content.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

/** 2026-09-29 12:00 UTC, as the goldens pin it: announcement expiry is never read against the clock. */
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

/** The doctor example with `theme.siteStyle` set to `style`. */
const exampleWith = (style: unknown) => {
  const document = structuredClone(doctorExample) as unknown as { theme: Record<string, unknown> };
  document.theme.siteStyle = style;
  return document;
};

test("a theme stores «strong», «soft», «photo» or no style; «classic» and anything else is refused", () => {
  assert.equal(parseContent(structuredClone(doctorExample)).theme.siteStyle, undefined);
  for (const style of ["strong", "soft", "photo"]) assert.equal(parseContent(exampleWith(style)).theme.siteStyle, style);
  for (const refused of ["classic", "Strong", "", null, 1]) assert.throws(() => parseContent(exampleWith(refused)), String(refused));
});

test("the four styles and their names; an absent or unknown value is «Κλασικό»", () => {
  assert.deepEqual([...SITE_STYLES], ["classic", "strong", "soft", "photo"]);
  assert.deepEqual(SITE_STYLES.map((style) => SITE_STYLE_LABELS[style]), ["Κλασικό", "Έντονο χρώμα", "Απαλή απόχρωση", "Φωτογραφία"]);
  assert.equal(resolveSiteStyle(undefined), "classic");
  assert.equal(resolveSiteStyle("soft"), "soft");
  assert.equal(resolveSiteStyle("bold"), "classic");
});

// --- applying a style -------------------------------------------------------------------------------------------------

type Bag = Record<string, unknown>;

/** The doctor example with its hero also in a shared block, a synced and a copied placement of it, and one without a page. */
function everyPlacement(heroProps: Bag = {}): Content {
  const document = structuredClone(doctorExample) as unknown as { blocks: Bag; unassigned: unknown[]; pages: { sections: unknown[] }[] };
  const hero = () => ({ type: "doctor-hero", props: { doctorName: "Δρ. Δοκιμή", ...heroProps } });
  document.blocks = { shared: hero() };
  // The example's own hero makes way for one with exactly these props.
  for (const page of document.pages) page.sections = page.sections.filter((section) => (section as Bag).type !== "doctor-hero");
  document.pages[0].sections.push(hero(), { $ref: "shared", mode: "synced" }, { $ref: "shared", mode: "copy", props: hero().props }, { $ref: "shared", mode: "copy" });
  document.unassigned = [hero()];
  return parseContent(document);
}

/** The props of every stored hero: inline, in the block, in a copy with its own props, and without a page. */
function heroPropsOf(content: Content): Bag[] {
  const entries = [...content.pages.flatMap((page) => page.sections), ...content.unassigned];
  const placed = entries.flatMap((entry) => {
    if (!("$ref" in entry)) return entry.type === "doctor-hero" ? [entry.props as Bag] : [];
    return entry.mode === "copy" && entry.props !== null ? [entry.props as Bag] : [];
  });
  return [...placed, content.blocks.shared.props as Bag];
}

/** What a style sets on a hero, and nothing else of these four. */
const lookOf = (props: Bag) => [props.layout, props.colorFill, props.photoCard, props.grain];
const LOOKS = {
  strong: [HERO_COLOR_LAYOUT, "strong", "rating", true],
  soft: [HERO_COLOR_LAYOUT, "tint", undefined, undefined],
  photo: [HERO_PHOTO_LAYOUT, undefined, undefined, undefined],
} as const;

test("each style sets its hero look in every placement and the menu bar over the first screen, and counts the sections it changed", () => {
  for (const style of STORED_SITE_STYLES) {
    const { content, changed } = applySiteStyle(everyPlacement(), style);
    const heroes = heroPropsOf(content);
    assert.equal(heroes.length, 4, style);
    for (const props of heroes) assert.deepEqual(lookOf(props), [...LOOKS[style]], style);
    assert.equal(changed, 4, style);
    assert.equal(content.site.header.overHero, true);
    assert.equal(content.theme.siteStyle, style);
    parseContent(content);
    assert.equal(applySiteStyle(content, style).changed, 0, `${style} twice`);
  }
});

test("from one style to another the first one's values go, and «Κλασικό» takes them all away", () => {
  const strong = applySiteStyle(everyPlacement(), "strong").content;
  const photo = applySiteStyle(strong, "photo");
  for (const props of heroPropsOf(photo.content)) assert.deepEqual(lookOf(props), [...LOOKS.photo]);
  assert.equal(photo.changed, 4);
  const classic = applySiteStyle(photo.content, "classic").content;
  assert.deepEqual(classic, everyPlacement());
  assert.equal("overHero" in classic.site.header, false);
  assert.equal("siteStyle" in classic.theme, false);
});

test("a look chosen by hand that no style sets stays under «Κλασικό»", () => {
  const { content, changed } = applySiteStyle(everyPlacement({ layout: "split", photoCard: "hours" }), "classic");
  for (const props of heroPropsOf(content)) assert.deepEqual(lookOf(props), ["split", undefined, "hours", undefined]);
  assert.equal(changed, 0);
});

test("a style changes no text, photo, color or font, leaves a synced placement and does not touch the given document", () => {
  const original = everyPlacement({ portrait: "content/media/doctor/portrait.svg", trustLine: "Κείμενο" });
  const untouched = structuredClone(original);
  for (const style of SITE_STYLES) {
    const { content } = applySiteStyle(original, style);
    const { siteStyle: _style, ...theme } = content.theme;
    assert.deepEqual(theme, original.theme, style);
    for (const props of heroPropsOf(content)) assert.deepEqual([props.doctorName, props.portrait, props.trustLine], ["Δρ. Δοκιμή", "content/media/doctor/portrait.svg", "Κείμενο"]);
    assert.deepEqual(content.pages[0].sections.filter((entry) => "$ref" in entry && (entry.mode === "synced" || entry.props === null)), original.pages[0].sections.filter((entry) => "$ref" in entry && (entry.mode === "synced" || entry.props === null)));
  }
  assert.deepEqual(original, untouched);
});

/** Whether the section's own form can store `value` in `prop`: its layout list's, or a field's, option. */
function offers(type: string, prop: string, value: unknown): boolean {
  const spec = FIELD_SPECS[type];
  if (spec?.variant?.name === prop) return spec.variant.options.some((option) => option.value === value);
  const field: FieldSpec | undefined = spec?.fields.find((candidate) => candidate.name === prop);
  if (field?.kind === "choice") return field.options.some((option) => option.value === value);
  return field?.kind === "toggle" && typeof value === "boolean";
}

test("every value in the table is one its section's form offers", () => {
  let checked = 0;
  for (const [style, entry] of Object.entries(SITE_STYLE_TABLE)) {
    for (const [type, line] of Object.entries(entry.sections)) {
      for (const [prop, value] of Object.entries(line)) {
        checked += 1;
        assert.ok(offers(type, prop, value), `${style}: ${type}.${prop} = ${String(value)}`);
      }
    }
  }
  assert.ok(checked > 0);
  assert.equal(offers("doctor-hero", "layout", "no-such-look"), false);
});

test("the table names no text, photo, color or font key", () => {
  const forbidden = ["title", "text", "body", "photo", "portrait", "image", "alt"];
  for (const [style, entry] of Object.entries(SITE_STYLE_TABLE)) {
    assert.deepEqual(Object.keys(entry).sort(), ["header", "sections"], style);
    for (const line of Object.values(entry.sections)) for (const prop of Object.keys(line)) assert.ok(!forbidden.includes(prop), `${style}: ${prop}`);
  }
});

// --- the way back (RS-UI-STYLE-f) -------------------------------------------------------------------------------------

await loadLazyComponents();

const DOCUMENTS: ReadonlyArray<{ name: string; raw: unknown }> = [
  { name: "the doctor example", raw: doctorExample },
  { name: "dr-deigmatias's test copy", raw: drDeigmatias },
];

const heroPropsOnPages = (content: Content) =>
  content.pages.flatMap((page) => page.sections).flatMap((entry) => ("type" in entry && entry.type === "doctor-hero" ? [entry.props as Bag] : []));

/** A copy with no stored first-screen layout: «Κλασικό» does not bring a chosen one back, only «Αναίρεση» does. */
function withoutHeroLayout(raw: unknown): Content {
  const content = parseContent(structuredClone(raw));
  const heroes = heroPropsOnPages(content);
  assert.equal(heroes.length, 1);
  delete heroes[0].layout;
  return content;
}

/** What a visitor gets of the home page: its markup in both languages, and the theme stylesheet. */
function homeOutput(content: Content): string[] {
  const readers = createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
  const pages = (["el", "en"] as const).map((locale) => {
    const page = readers.getPage("home", locale);
    assert.ok(page, "a home page");
    const intl = { locale, messages: locale === "el" ? elMessages : enMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
      typeof NextIntlClientProvider
    >;
    return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: page.sections, locale, readers })));
  });
  return [...pages, readers.getThemeStyleSheet()];
}

test("any style and then «Κλασικό» gives back the same document, home page and theme stylesheet", () => {
  for (const { name, raw } of DOCUMENTS) {
    const original = withoutHeroLayout(raw);
    const before = homeOutput(original);
    for (const style of STORED_SITE_STYLES) {
      const styled = applySiteStyle(original, style).content;
      assert.notDeepEqual(homeOutput(styled), before, `${name}: ${style} shows`);
      const classic = applySiteStyle(styled, "classic").content;
      assert.deepStrictEqual(classic, original, `${name}: ${style}`);
      assert.deepEqual(homeOutput(classic), before, `${name}: ${style}`);
    }
  }
});

/** A clock that never fires: each step is closed by hand, as the editor's `setContentStep` closes it. */
const STILL_CLOCK: UndoTimers = { set: () => 0, clear: () => undefined };

test("«Αναίρεση» gives back the exact document after each style, a stored first-screen layout included", () => {
  for (const { name, raw } of DOCUMENTS) {
    for (const style of STORED_SITE_STYLES) {
      const original = parseContent(structuredClone(raw));
      assert.deepEqual(heroPropsOnPages(original).map((props) => props.layout), ["centered"], `${name} stores a first-screen layout`);
      const asItWas = JSON.stringify(original);
      const history = new UndoHistory<Content>(original, () => undefined, STILL_CLOCK);
      history.set(applySiteStyle(original, style).content);
      history.settleBurst();
      assert.notEqual(JSON.stringify(history.view().content), asItWas, `${name}: ${style} changed it`);
      assert.equal(JSON.stringify(history.undo()), asItWas, `${name}: ${style}`);
    }
  }
});

test("the stored keyword itself draws nothing", () => {
  const sheet = (document: unknown) => createReaders(parseContent(document), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} }).getThemeStyleSheet();
  assert.equal(sheet(exampleWith("strong")), sheet(structuredClone(doctorExample)));
});
