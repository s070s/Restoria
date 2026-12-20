import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import el from "../messages/el.json";
import { renderSection } from "@/components/sections";
import { compositeOver, contrastRatio } from "@/lib/contrast";
import type { ResolvedSection } from "@/lib/content-resolve";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { GRAIN_IMAGE, GRAIN_OPACITY, grainStyleSheet, usesGrain } from "@/lib/section-grain";
import { kitTokens, THEME_KITS } from "@/lib/theme-kits";
import { siteTextNeeds, toneStops } from "@/lib/tone-colors";

/*
 * RS-UI-GRAIN: the fabric grain over a flat color background. The stylesheet is written only for a site that stores a
 * grain, stays tiny, gives the flat color back in print and reduced-data mode, and leaves every theme kit's text readable.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
const TEXT_MINIMUM = 4.5;

/** The example's pages with one more section `props` on the first one, and the example's blocks replaced by `blocks`. */
function withSection(section: unknown, blocks: unknown = DOCTOR.blocks): Pick<Content, "pages" | "blocks"> {
  const pages = structuredClone(DOCTOR.pages);
  (pages[0].sections as unknown[]).push(section);
  return { pages, blocks: blocks as Content["blocks"] };
}

const READERS_OPTIONS = { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => Date.UTC(2026, 8, 29, 12, 0, 0) };
const READERS = createReaders(DOCTOR, READERS_OPTIONS);
/** The server HTML of one drawn section (`renderSection`, what the site and the preview both draw). */
const drawn = (props: Record<string, unknown>) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>,
      renderSection({ type: "cta-band", props } as unknown as ResolvedSection, 1, "el", READERS),
    ),
  );

test("only a section with the exact grain: true is wrapped, and a section the engine does not know draws nothing", () => {
  const props = { title: "Τίτλος", tone: "surface" };
  const plain = drawn(props);
  assert.ok(plain.includes("<section") && !plain.includes("data-section-grain"));
  assert.equal(drawn({ ...props, grain: true }), `<div data-section-grain="">${plain}</div>`);
  for (const grain of [false, "true", 1]) assert.equal(drawn({ ...props, grain }), plain, String(grain));
  assert.equal(renderSection({ type: "unknown", props: { grain: true } } as unknown as ResolvedSection, 1, "el", READERS), null);
});

test("the theme stylesheet holds the grain only for a site that stores one", () => {
  assert.ok(!READERS.getThemeStyleSheet().includes("data-section-grain"));
  const content = parseContent({ ...DOCTOR, ...withSection({ type: "cta-band", props: { tone: "surface", grain: true } }) });
  assert.ok(createReaders(content, READERS_OPTIONS).getThemeStyleSheet().includes(grainStyleSheet(true)));
});

test("a site without a grain gets no CSS for it", () => {
  assert.equal(grainStyleSheet(false), "");
  assert.equal(usesGrain(DOCTOR), false);
});

test("the grain is found in a page section, a shared block and a block copy's own props; only the exact true counts", () => {
  assert.equal(usesGrain(withSection({ type: "faq", props: { tone: "surface", grain: true } })), true);
  const sharedBlock = { note: { type: "faq", props: { grain: true } } };
  assert.equal(usesGrain(withSection({ $ref: "note" }, sharedBlock)), true);
  assert.equal(usesGrain(withSection({ $ref: "note", mode: "copy", props: { grain: true } }, {})), true);
  for (const grain of [false, "true", 1, undefined]) assert.equal(usesGrain(withSection({ type: "faq", props: { grain } })), false, String(grain));
});

test("the sheet and its image are tiny, and print and reduced data show the flat color", () => {
  const sheet = grainStyleSheet(true);
  assert.ok(sheet.length < 3000, String(sheet.length));
  assert.ok(GRAIN_IMAGE.length < 1500, String(GRAIN_IMAGE.length));
  assert.ok(!GRAIN_IMAGE.includes("#") && GRAIN_IMAGE.includes("filter='url(%23g)'"));
  for (const media of ["print", "(prefers-reduced-data: reduce)"]) {
    assert.match(sheet, new RegExp(`@media ${media.replace(/[()]/g, "\\$&")}\\{\\[data-section-grain\\]>:is\\(.*?\\)::after\\{content:none\\}\\}`), media);
  }
});

test("text stays readable on every theme kit's flat colors under the darkest speck (light) and the lightest (dark)", () => {
  const needs = siteTextNeeds({ textStyles: {} });
  let checked = 0;
  for (const kit of THEME_KITS) {
    const tokens = kitTokens(kit);
    for (const [mode, speck] of [["light", "#000000"], ["dark", "#ffffff"]] as const) {
      const foreground = tokens["--foreground"][mode];
      const flats = { surface: tokens["--surface"][mode], tint: toneStops(tokens, "tint", mode, needs)?.[0] };
      for (const [name, flat] of Object.entries(flats)) {
        const where = `${kit.id} ${mode} ${name}`;
        assert.ok(flat, where);
        if (contrastRatio(foreground, flat) < TEXT_MINIMUM) continue;
        const ratio = contrastRatio(foreground, compositeOver(speck, GRAIN_OPACITY * 100, flat));
        assert.ok(ratio >= TEXT_MINIMUM, `${where}: ${ratio.toFixed(2)}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked >= THEME_KITS.length * 4, String(checked));
});
