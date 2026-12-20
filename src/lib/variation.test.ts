import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { validateThemeContrast } from "@/lib/contrast";
import { findDroppedKeys } from "@/lib/dropped-keys";
import type { SectionSpec } from "@/lib/field-spec";
import { isFieldShown, variantOf } from "@/lib/field-spec-helpers";
import { FIELD_SPECS, specFor } from "@/lib/field-specs";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { applyKit, kitOf, SEEDED_THEME_KITS, THEME_KITS } from "@/lib/theme-kits";
import {
  canVary,
  createRng,
  DEFAULT_SITE_CHOICES,
  isLegalPage,
  NO_H1_VARIANTS,
  parseSeed,
  pickThemeKit,
  randomizeSection,
  randomizeSite,
  randomizeTheme,
  randomSeed,
  rerollSeed,
  sameDocument,
  SEED_MAX,
  SEED_MIN,
  seedLabel,
  seedProblem,
  TAIL_TYPES,
} from "@/lib/variation";
import messages from "@/messages/el.json";
import { freeFrameUses } from "@/lib/image-frame";

/*
 * Site variation (plan 34, DESIGN §10 "Operator addition 2026-09-30 (3)"): seeded and deterministic, chooses only
 * values the field specs declare, and — for 200 seeds on the doctor example — keeps the document valid, drops no
 * key, leaves every text, photo and fact as it was, keeps an <h1> on every page's first section and passes the
 * contrast gate.
 */

type Bag = Record<string, unknown>;
const doc = parseContent(doctorExample);
const ALL_ON = { theme: true, layouts: true, order: true };
const SEEDS = Array.from({ length: 200 }, (_, index) => index + 1);

/** The prop names a spec lets variation change: its variant and its «Εμφάνιση» choices. */
function variedKeys(spec: SectionSpec): Set<string> {
  const keys = new Set(spec.fields.filter((field) => field.kind === "choice" && field.group === "style").map((field) => field.name));
  if (spec.variant) keys.add(spec.variant.name);
  return keys;
}

/** A section entry without the props variation may change — what must stay byte for byte. */
function fixedPart(entry: Content["pages"][number]["sections"][number]): string {
  if (!("type" in entry)) return JSON.stringify(entry);
  const spec = specFor(entry.type);
  const props = { ...(entry.props as Bag) };
  if (spec) for (const key of variedKeys(spec)) delete props[key];
  return JSON.stringify({ ...entry, props });
}

test("the generator is deterministic and stays in [0, 1)", () => {
  const first = createRng(42);
  const second = createRng(42);
  const other = createRng(43);
  const a = Array.from({ length: 50 }, first);
  assert.deepEqual(a, Array.from({ length: 50 }, second));
  assert.notDeepEqual(a, Array.from({ length: 50 }, other));
  for (const value of a) assert.ok(value >= 0 && value < 1);
  for (let seed = 0; seed < 100; seed += 1) {
    const drawn = randomSeed(createRng(seed));
    assert.ok(Number.isInteger(drawn) && drawn >= SEED_MIN && drawn <= SEED_MAX, String(drawn));
  }
});

test("a seed is shown as «Παραλλαγή #n» and can be typed back in", () => {
  assert.equal(seedLabel(1234), "Παραλλαγή #1234");
  assert.equal(parseSeed(seedLabel(1234)), 1234);
  assert.equal(parseSeed("#7"), 7);
  assert.equal(parseSeed(" 9999 "), 9999);
  for (const bad of ["", "0", "10000", "12a", "-3", "1.5"]) assert.equal(parseSeed(bad), null, bad);
  assert.equal(seedProblem("abc"), "Γράψτε έναν αριθμό από 1 έως 9999.");
  assert.equal(seedProblem("12"), null);
});

test("a section changes only its variant and look settings, to values its spec declares", () => {
  for (const spec of Object.values(FIELD_SPECS)) {
    if (!canVary(spec)) continue;
    const keys = variedKeys(spec);
    for (let seed = 1; seed <= 30; seed += 1) {
      const before = structuredClone(spec.defaults);
      const after = randomizeSection(before, spec, createRng(seed));
      for (const key of Object.keys(after)) {
        if (keys.has(key) && after[key] !== before[key]) continue;
        assert.deepEqual(after[key], before[key], `${spec.type}.${key} changed`);
      }
      if (spec.variant) assert.ok(spec.variant.options.some((option) => option.value === variantOf(spec, after)), spec.type);
      for (const field of spec.fields) {
        if (field.kind !== "choice" || after[field.name] === undefined) continue;
        assert.ok(field.options.some((option) => option.value === after[field.name]), `${spec.type}.${field.name}`);
      }
      assert.deepEqual(randomizeSection(before, spec, createRng(seed)), after, `${spec.type}: same seed, same props`);
    }
  }
});

test("the section dice always shows another variant when there is one", () => {
  for (const spec of Object.values(FIELD_SPECS)) {
    if (!spec.variant || spec.variant.options.length < 2) continue;
    for (let seed = 1; seed <= 20; seed += 1) {
      const before = structuredClone(spec.defaults);
      const after = randomizeSection(before, spec, createRng(seed), { change: true });
      assert.notEqual(variantOf(spec, after), variantOf(spec, before), spec.type);
    }
  }
});

test("the section dice always changes something, also for a section with look settings only (audit 38 SECTB-03)", () => {
  const lookOnly = Object.values(FIELD_SPECS).filter((spec) => canVary(spec) && (spec.variant?.options.length ?? 0) < 2);
  assert.ok(lookOnly.some((spec) => spec.type === "map-embed"));
  for (const spec of lookOnly) {
    let props: Record<string, unknown> = structuredClone(spec.defaults);
    const rng = createRng(11);
    for (let click = 0; click < 12; click += 1) {
      const next = randomizeSection(props, spec, rng, { change: true });
      assert.notDeepEqual(next, props, `${spec.type} click ${click}`);
      props = next;
    }
  }
});

test("a spec with nothing to vary is not varied", () => {
  assert.equal(canVary(undefined), false);
  assert.equal(canVary(FIELD_SPECS["contact-form"]), false);
  assert.equal(canVary(FIELD_SPECS["doctor-hero"]), true);
});

// Changed in plan 39 (audit 38 THEME-08): the seeded theme no longer leaves out the current kit — that made a seed
// depend on the site's current look. Only the Στυλ tab's unseeded «Τυχαία εμφάνιση» (`pickThemeKit`) still avoids it.
test("«Τυχαία εμφάνιση» is always another kit than the one the theme shows", () => {
  let theme = doc.theme;
  const rng = createRng(5);
  for (let round = 0; round < 30; round += 1) {
    const before = kitOf(theme);
    const kit = pickThemeKit(theme, THEME_KITS, rng);
    assert.ok(kit, "a kit is chosen");
    assert.notEqual(kit, before);
    theme = applyKit(theme, kit);
  }
  assert.equal(pickThemeKit(doc.theme, [], createRng(1)), undefined);
});

test("«Τυχαία εμφάνιση» reaches all seventy-nine kits, the seeded theme only the original seven", () => {
  const rng = createRng(11);
  const drawn = new Set<string>();
  for (let round = 0; round < 2000; round += 1) drawn.add(pickThemeKit(doc.theme, THEME_KITS, rng)?.id ?? "");
  assert.equal(drawn.size, THEME_KITS.length);
  const seeded = new Set<string>();
  for (let seed = 1; seed <= 300; seed += 1) seeded.add(kitOf(randomizeTheme(doc.theme, SEEDED_THEME_KITS, createRng(seed)))?.id ?? "");
  assert.deepEqual([...seeded].sort(), SEEDED_THEME_KITS.map((kit) => kit.id).sort());
});

test("the seeded theme is chosen by the seed alone, whatever kit the theme shows now", () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const fromExample = kitOf(randomizeTheme(doc.theme, THEME_KITS, createRng(seed)));
    for (const start of THEME_KITS) {
      assert.equal(kitOf(randomizeTheme(applyKit(doc.theme, start), THEME_KITS, createRng(seed))), fromExample, `seed ${seed} from ${start.id}`);
    }
  }
  assert.equal(randomizeTheme(doc.theme, [], createRng(1)), doc.theme);
});

// Every first section of the example's pages, in every one of its variants, drawn as the page's first section.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
/** The number of <h1>s the page's first section draws once `page` holds `props` there (read the way the routes read it). */
function h1Count(pageIndex: number, props: Bag): number {
  const pages = doc.pages.map((page, index) => (index === pageIndex ? { ...page, sections: [{ ...page.sections[0], props }, ...page.sections.slice(1)] } : page));
  const readers = createReaders({ ...doc, pages } as Content, { generatedMediaDimensions: {}, mediaIndex: {}, assertSample: false });
  const section = readers.getPage(doc.pages[pageIndex].slug, "el")?.sections[0];
  assert.ok(section, doc.pages[pageIndex].slug);
  const node = registry[section.type]({ props: section.props, locale: "el", as: "h1", readers });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node)).match(/<h1[\s>]/g)?.length ?? 0;
}

test("every variant variation may give a page's first section draws one <h1>", () => {
  doc.pages.forEach((page, pageIndex) => {
    const first = page.sections[0];
    if (!first || !("type" in first)) return;
    const spec = specFor(first.type);
    if (!spec?.variant) return;
    for (const option of spec.variant.options) {
      if (NO_H1_VARIANTS[first.type]?.includes(option.value)) continue;
      const props: Bag = { ...(first.props as Bag), [spec.variant.name]: option.value };
      assert.equal(h1Count(pageIndex, props), 1, `${page.slug}: ${first.type} ${option.value}`);
    }
  });
});

test("200 seeds on the doctor example: valid, nothing dropped, texts/photos/facts unchanged, h1 kept, contrast passes", () => {
  for (const seed of SEEDS) {
    const varied = randomizeSite(doc, seed, ALL_ON, THEME_KITS, specFor);
    const plain = JSON.parse(JSON.stringify(varied)) as unknown;
    const reparsed = parseContent(plain);
    assert.deepEqual(findDroppedKeys(plain, reparsed, { ignore: ["contact.hours[].times"] }), [], `seed ${seed}`);
    assert.deepEqual(validateThemeContrast(varied.theme.tokens), [], `seed ${seed}`);

    // Everything outside the theme and the pages' sections is the same document.
    const { theme: _vt, pages: variedPages, ...variedRest } = varied;
    const { theme: _ot, pages: originalPages, ...originalRest } = doc;
    assert.deepEqual(variedRest, originalRest, `seed ${seed}`);
    assert.deepEqual(varied.theme.textStyles, doc.theme.textStyles);
    assert.equal(varied.theme.baseFontSize, doc.theme.baseFontSize);

    variedPages.forEach((page, index) => {
      const original = originalPages[index];
      const { sections: variedSections, ...pageRest } = page;
      const { sections: originalSections, ...originalPageRest } = original;
      assert.deepEqual(pageRest, originalPageRest, `seed ${seed}: ${page.slug}`);
      if (isLegalPage(original)) assert.equal(page, original, `seed ${seed}: legal page ${page.slug} untouched`);
      // Same sections (by everything but their varied props), the first and the tail in place.
      assert.deepEqual(variedSections.map(fixedPart).sort(), originalSections.map(fixedPart).sort(), `seed ${seed}: ${page.slug}`);
      assert.equal(fixedPart(variedSections[0]), fixedPart(originalSections[0]), `seed ${seed}: ${page.slug} first section`);
      originalSections.forEach((entry, at) => {
        if ("type" in entry && TAIL_TYPES.has(entry.type) && at > 0) {
          const tailIsTrailing = originalSections.slice(at).every((later) => "type" in later && TAIL_TYPES.has(later.type));
          if (tailIsTrailing) assert.equal(fixedPart(variedSections[at]), fixedPart(entry), `seed ${seed}: ${page.slug} tail`);
        }
      });
      const first = variedSections[0];
      if (first && "type" in first) {
        const spec = specFor(first.type);
        const variant = spec ? variantOf(spec, first.props as Bag) : undefined;
        assert.ok(!variant || !NO_H1_VARIANTS[first.type]?.includes(variant), `seed ${seed}: ${page.slug} first section keeps its <h1>`);
      }
    });
    assert.deepEqual(randomizeSite(doc, seed, ALL_ON, THEME_KITS, specFor), varied, `seed ${seed}: same seed, same document`);
  }
});

test("the seeds give different sites, and the choices switch their parts off", () => {
  const looks = new Set(SEEDS.map((seed) => kitOf(randomizeSite(doc, seed, ALL_ON, THEME_KITS, specFor).theme)?.id));
  assert.ok(looks.size >= 5, `${looks.size} kits used`);
  const homeLayouts = new Set(SEEDS.map((seed) => JSON.stringify(randomizeSite(doc, seed, ALL_ON, THEME_KITS, specFor).pages[0].sections.map((s) => ("props" in s ? s.props : null)))));
  assert.ok(homeLayouts.size > 100, `${homeLayouts.size} home layouts`);

  const layoutsOnly = randomizeSite(doc, 77, { theme: false, layouts: true, order: false }, THEME_KITS, specFor);
  assert.equal(layoutsOnly.theme, doc.theme);
  layoutsOnly.pages.forEach((page, index) =>
    assert.deepEqual(page.sections.map((entry) => ("type" in entry ? entry.type : entry.$ref)), doc.pages[index].sections.map((entry) => ("type" in entry ? entry.type : entry.$ref))),
  );

  const themeOnly = randomizeSite(doc, 77, { theme: true, layouts: false, order: false }, THEME_KITS, specFor);
  assert.deepEqual(themeOnly.pages, doc.pages);
  assert.notDeepEqual(themeOnly.theme, doc.theme);
  assert.deepEqual(DEFAULT_SITE_CHOICES, { theme: true, layouts: true, order: false });
});

test("the order varies only between the first section and the contact/map tail", () => {
  const home = doc.pages[0].sections.map((entry) => ("type" in entry ? entry.type : ""));
  const orders = new Set<string>();
  for (const seed of SEEDS) {
    const types = randomizeSite(doc, seed, { theme: false, layouts: false, order: true }, THEME_KITS, specFor).pages[0].sections.map((entry) =>
      "type" in entry ? entry.type : "",
    );
    assert.equal(types[0], home[0]);
    assert.deepEqual(types.slice(-2), home.slice(-2), "map and presence links stay last");
    orders.add(types.join());
  }
  assert.ok(orders.size > 50, `${orders.size} orders`);
});

type ChoiceField = Extract<SectionSpec["fields"][number], { kind: "choice" }>;

/** What a visitor sees of a site: the theme, and per page each section's identity, variant and shown look settings. */
function lookOf(content: Content): unknown {
  const pages = content.pages.map((page) =>
    page.sections.map((entry) => {
      if (!("type" in entry)) return entry;
      const spec = specFor(entry.type);
      const props = entry.props as Bag;
      if (!spec) return { fixed: fixedPart(entry) };
      const variant = variantOf(spec, props);
      const looks = spec.fields
        // A setting the variant hides is not drawn, whatever an earlier variation left in it.
        .filter((field): field is ChoiceField => field.kind === "choice" && field.group === "style" && isFieldShown(field, props, variant))
        .map((field) => (field.options.some((option) => option.value === props[field.name]) ? props[field.name] : field.default));
      return { fixed: fixedPart(entry), variant, looks };
    }),
  );
  return { theme: content.theme, pages };
}

/** `lookOf`'s sections of each page, sorted: the looks without their order. */
function sortedLooks(content: Content): string[][] {
  const look = lookOf(content) as { pages: unknown[][] };
  return look.pages.map((sections) => sections.map((section) => JSON.stringify(section)).sort());
}

test("the same number gives the same site from two different starting sites (THEME-08)", () => {
  for (const choices of [DEFAULT_SITE_CHOICES, ALL_ON]) {
    for (const seed of [1234, 7, 9999]) {
      // Start B is another variation of the example: another kit, other layouts and (with ALL_ON) another order.
      const startB = randomizeSite(doc, seed === 7 ? 8 : 7, ALL_ON, THEME_KITS, specFor);
      assert.notDeepEqual(lookOf(startB), lookOf(doc));
      const fromA = randomizeSite(doc, seed, choices, THEME_KITS, specFor);
      const fromB = randomizeSite(startB, seed, choices, THEME_KITS, specFor);
      assert.deepEqual(fromB.theme, fromA.theme, `theme of seed ${seed}`);
      if (choices.order) {
        assert.deepEqual(lookOf(fromB), lookOf(fromA), `site of seed ${seed}`);
        continue;
      }
      // The order is not varied, so B keeps its own order; every section still gets the same look as in A.
      assert.deepEqual(sortedLooks(fromB), sortedLooks(fromA), `sections of seed ${seed}`);
    }
  }
});

test("applying the same number again changes nothing; «Άλλη παραλλαγή» avoids the kit the site shows now (THEME-15)", () => {
  const once = randomizeSite(doc, 1234, DEFAULT_SITE_CHOICES, THEME_KITS, specFor);
  assert.equal(sameDocument(randomizeSite(doc, 1234, DEFAULT_SITE_CHOICES, THEME_KITS, specFor), once), true);
  assert.equal(sameDocument(randomizeSite(doc, 4321, DEFAULT_SITE_CHOICES, THEME_KITS, specFor), once), false);
  assert.equal(sameDocument({ ...once, theme: { ...once.theme } }, once), true, "key order and copies do not matter");
  const shownKit = kitOf(once.theme);
  for (let round = 1; round <= 30; round += 1) {
    const seed = rerollSeed(doc, once, DEFAULT_SITE_CHOICES, THEME_KITS, specFor, createRng(round));
    assert.ok(seed >= SEED_MIN && seed <= SEED_MAX);
    assert.notEqual(kitOf(randomizeSite(doc, seed, DEFAULT_SITE_CHOICES, THEME_KITS, specFor).theme), shownKit, `round ${round}`);
  }
});

test("a random look never writes an image frame, and keeps the one the Owner chose", () => {
  assert.deepEqual(freeFrameUses(doc), { parts: false, other: false, free: false }, "the example sets none");
  for (const seed of SEEDS) {
    const varied = JSON.stringify(randomizeSite(doc, seed, ALL_ON, THEME_KITS, specFor));
    assert.equal(/Frame"/.test(varied), false, `seed ${seed}: no frame key`);
  }
  // A hero set to «Ελεύθερη» keeps it through every seed: the dice only touch choice fields of the «Εμφάνιση» group.
  const chosen = JSON.parse(JSON.stringify(doc)) as Content;
  const first = chosen.pages[0].sections[0];
  assert.ok("type" in first && first.type === "doctor-hero", "the example opens with the doctor hero");
  (first.props as Bag).portraitFrame = "free";
  for (const seed of SEEDS.slice(0, 40)) {
    const varied = randomizeSite(chosen, seed, ALL_ON, THEME_KITS, specFor);
    const hero = varied.pages[0].sections[0];
    assert.ok("type" in hero && (hero.props as Bag).portraitFrame === "free", `seed ${seed}: the choice stays`);
  }
});
