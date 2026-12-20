import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionRenderer } from "@/components/sections";
import { isSectionBuiltPage } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { SECTION_TYPE_SET } from "@/lib/section-types";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

await loadLazyComponents();

/**
 * Golden HTML of every section-built page of two FIXED documents, both locales (plan 34, DESIGN §8.2). The
 * editor work adds variants, an editor mode and new sections to the registry; each must leave today's public
 * markup byte for byte. So this renders what the routes render — `SectionRenderer` under the real message
 * catalogue — and compares with `test-fixtures/golden/<doc>-<page>-<locale>.html`.
 *
 * Deterministic on every machine: the doctor document is the committed example (never the working-tree
 * `content.json`, which client repos and Worker publishes change), the coverage one is frozen, and the readers
 * never consult the gitignored `src/generated/media-dimensions.json` or `content/media/_index.json` of this
 * machine, nor the clock.
 *
 * `coverage.content.json` is the doctor example with Cal.com set, one shared block and a single page holding
 * the section types neither real document uses (prose, intro-video, cal-booking, newsletter with `title`, with
 * the legacy `heading` and bare, freeform with every element kind, and a synced and a copied `$ref`). A test
 * below holds the goldens to every registry type, so a "goldens unchanged" acceptance can never pass vacuously
 * for a type no golden draws. A new section type gets a NEW page in that document (a new golden file, so no
 * existing golden changes), written by an approved `UPDATE_GOLDENS=1` run.
 *
 * `UPDATE_GOLDENS=1 npm test` rewrites the files — allowed only with an approved reason in the commit message.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "test-fixtures", "golden");
const DOCUMENTS = [
  { name: "doctor", path: join(HERE, "..", "..", "content", "examples", "doctor.content.json") },
  { name: "coverage", path: join(GOLDEN_DIR, "coverage.content.json") },
] as const;
const LOCALES: readonly Locale[] = ["el", "en"];
const CATALOGUES = { el, en } as const;
/** 2026-09-29 12:00 UTC: announcement expiry is read against this, never the clock. */
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);
const UPDATE = process.env.UPDATE_GOLDENS === "1";

function render(node: ReactNode, locale: Locale): string {
  // NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

/**
 * Every golden this run produces (file name → HTML), the section types those pages render and the `$ref`
 * modes their raw sections use.
 */
function renderGoldens() {
  const files = new Map<string, string>();
  const types = new Set<string>();
  const refModes = new Set<string>();
  for (const doc of DOCUMENTS) {
    const content = parseContent(JSON.parse(readFileSync(doc.path, "utf8")));
    const readers = createReaders(content, {
      assertSample: false,
      generatedMediaDimensions: {},
      mediaIndex: {},
      now: () => FIXED_NOW,
    });
    for (const { slug, sections: raw } of content.pages) {
      for (const locale of LOCALES) {
        const page = readers.getPage(slug, locale);
        if (!page || !isSectionBuiltPage(slug, page.sections, SECTION_TYPE_SET)) continue;
        files.set(`${doc.name}-${slug}-${locale}.html`, render(createElement(SectionRenderer, { sections: page.sections, locale, readers }), locale));
        for (const section of page.sections) types.add(section.type);
        for (const section of raw) if ("$ref" in section) refModes.add(section.mode);
      }
    }
  }
  return { files, types, refModes };
}

const normalise = (html: string) => html.replace(/\r\n/g, "\n");
const { files: goldens, types: goldenTypes, refModes } = renderGoldens();

/**
 * DRK1113: the doctor example moved its review links from `card` to `group`, so no golden draws the card look any more.
 * A site that stores `card` (dr-deigmatias until its next revision) must keep the markup it had: the example's home page,
 * with the review links set back to `card` and no `linksTitle`, is byte for byte the doctor home golden of f4739d22
 * (copied to `test-fixtures/card-look/`, outside the golden folder, which lists only the files this test run produces).
 * Re-recorded RS-AUD-03-x-c: only class strings (min-w-0 / wrap) changed; layout gate 0 box differences on dr-deigmatias.
 */
const CARD_LOOK_DIR = join(HERE, "test-fixtures", "card-look");

function renderCardLookHome(locale: Locale): string {
  const raw = JSON.parse(readFileSync(DOCUMENTS[0].path, "utf8"));
  const home = raw.pages.find((page: { slug: string }) => page.slug === "home");
  const strip = home.sections.find((section: { type?: string }) => section.type === "reviews-strip");
  strip.props.linkStyle = "card";
  delete strip.props.linksTitle;
  const readers = createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
  const page = readers.getPage("home", locale);
  assert.ok(page, "the doctor example has a home page");
  return render(createElement(SectionRenderer, { sections: page.sections, locale, readers }), locale);
}

for (const locale of LOCALES) {
  test(`card look: the doctor home with linkStyle card is byte-identical to its markup before the group look (${locale})`, () => {
    const expected = readFileSync(join(CARD_LOOK_DIR, `doctor-home-card-${locale}.html`), "utf8");
    assert.equal(normalise(renderCardLookHome(locale)), normalise(expected));
  });
}

if (UPDATE) {
  mkdirSync(GOLDEN_DIR, { recursive: true });
  for (const [file, html] of goldens) writeFileSync(join(GOLDEN_DIR, file), html);
}

test("goldens: both documents have section-built pages to pin, in both locales", () => {
  for (const doc of DOCUMENTS) {
    for (const locale of LOCALES) {
      const count = [...goldens.keys()].filter((file) => file.startsWith(`${doc.name}-`) && file.endsWith(`-${locale}.html`)).length;
      assert.ok(count >= 1, `${doc.name}/${locale}: at least one section-built page, or the golden proves nothing`);
    }
  }
  assert.ok(goldens.has("doctor-home-el.html"), "the doctor home page is section-built");
});

test("goldens: every registry section type is drawn by at least one golden, and a shared block by both $ref modes", () => {
  const missing = [...SECTION_TYPE_SET].filter((type) => !goldenTypes.has(type)).sort();
  assert.deepEqual(missing, [], "a section type no golden draws: add a page for it to coverage.content.json (approved UPDATE_GOLDENS=1)");
  assert.deepEqual([...refModes].sort(), ["copy", "synced"]);
});

test("goldens: every golden file on disk is still produced (a page that stopped rendering is a change too)", () => {
  const onDisk = readdirSync(GOLDEN_DIR).filter((file) => file.endsWith(".html"));
  assert.deepEqual(onDisk.filter((file) => !goldens.has(file)), []);
});

for (const [file, html] of goldens) {
  test(`golden: ${file} is byte-identical to today's markup`, () => {
    let expected: string;
    try {
      expected = readFileSync(join(GOLDEN_DIR, file), "utf8");
    } catch {
      assert.fail(`missing golden ${file}: a new section-built page needs an approved UPDATE_GOLDENS=1 run`);
    }
    assert.equal(normalise(html), normalise(expected));
  });
}
