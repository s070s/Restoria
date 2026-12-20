import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

/**
 * The two message catalogues must carry the same keys.
 *
 * next-intl does not fall back across locales and `src/i18n/request.ts` sets
 * no `getMessageFallback`, so a key present in one file and missing from the
 * other renders as its raw dotted path to a real visitor. Drift is invisible
 * to every other gate here: a missing key on a client-side error path never
 * appears in `out/`, so the build, the tests and the out/ diff all stay green
 * while an English visitor sees "validation.consentRequired" on screen.
 */
const load = (locale: string) =>
  JSON.parse(
    fs.readFileSync(path.resolve("src/messages", `${locale}.json`), "utf8"),
  ) as Record<string, unknown>;

function flatten(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) =>
    flatten(v, prefix ? `${prefix}.${k}` : k),
  );
}

test("el and en message catalogues carry exactly the same keys", () => {
  const el = new Set(flatten(load("el")));
  const en = new Set(flatten(load("en")));
  assert.deepEqual(
    [...el].filter((k) => !en.has(k)).sort(),
    [],
    "keys present in el.json but missing from en.json",
  );
  assert.deepEqual(
    [...en].filter((k) => !el.has(k)).sort(),
    [],
    "keys present in en.json but missing from el.json",
  );
});

test("no message value is left empty", () => {
  for (const locale of ["el", "en"]) {
    const messages = load(locale);
    const empty = flatten(messages).filter((key) => {
      const value = key
        .split(".")
        .reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], messages);
      return typeof value === "string" && value.trim() === "";
    });
    assert.deepEqual(empty, [], `empty strings in ${locale}.json`);
  }
});

// UXF2-B8-G (B8-34): the public site's English is US English, as the editor's (UXF-42, R-184).
const BRITISH_FORMS = /\b(?:colour\w*|organis\w*|centre\w*|centred|behaviour\w*|favour\w*|licence|catalogue)\b/i;

test("no English message uses a British spelling (Organizations, color, center)", () => {
  const messages = load("en");
  const british = flatten(messages).filter((key) => {
    const value = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], messages);
    return typeof value === "string" && BRITISH_FORMS.test(value);
  });
  assert.deepEqual(british, [], "British spellings in en.json");
});

const at = (obj: Record<string, unknown>, path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (value, key) => (value as Record<string, unknown>)?.[key],
      obj,
    );

/**
 * The home page's caption is content, not a message: the `basedOn` template of its `reviews-strip` section.
 */
const liveDocument = JSON.parse(
  fs.readFileSync(path.resolve("content", "content.json"), "utf8"),
) as { vertical?: string; pages?: { slug: string; sections?: { type?: string; props?: Record<string, unknown> }[] }[] };

test("the home's reviews strip keeps its {count} caption in both languages", () => {
  // A reworded caption that dropped {count} would print a sentence with no number under the average.
  const strip = liveDocument.pages
    ?.find((page) => page.slug === "home")
    ?.sections?.find((section) => section.type === "reviews-strip");
  assert.ok(strip, "the home page has no reviews-strip section");
  for (const locale of ["el", "en"]) {
    const template = at(strip.props ?? {}, "basedOn." + locale);
    assert.equal(typeof template, "string", locale + " has no basedOn caption");
    assert.ok((template as string).includes("{count}"), "reviews-strip basedOn." + locale + " lost {count}: " + template);
  }
});

test("UXF3-C5-G (C5-08, C5-10, C5-13): the public defaults speak the office's words, the gallery title is Greek, and the newsletter success says to confirm by email", () => {
  const el = load("el");
  const en = load("en");
  assert.equal(at(el, "ctaBand.call"), "Καλέστε μας");
  assert.equal(at(el, "ctaBand.book"), "Κάντε κράτηση");
  assert.equal(at(en, "ctaBand.book"), "Book now");
  assert.equal(at(el, "mobileBar.book"), "Ραντεβού", "the phone bar speaks to a doctor's patients (Owner 2026-12-01: shops are obsolete)");
  assert.doesNotMatch(String(at(el, "meta.gallery.title")), /[A-Za-z]/, "the Greek gallery title has no Latin letters");
  for (const catalogue of [el, en]) assert.match(String(at(catalogue, "footer.newsletterSuccess")), /email/, "the success message points to the confirmation email");
});

test("AUD-23-v-002: a Greek page draws a review in «…» and an English page in “…”; the site speaks of patients", () => {
  const el = load("el");
  const en = load("en");
  assert.equal(at(el, "home.reviews.quoteOpen"), "«");
  assert.equal(at(el, "home.reviews.quoteClose"), "»");
  assert.equal(at(en, "home.reviews.quoteOpen"), "“");
  assert.equal(at(en, "home.reviews.quoteClose"), "”");
  assert.equal(at(el, "home.reviews.title"), "Τι λένε οι ασθενείς μας");
  assert.equal(at(en, "home.reviews.title"), "What our patients say");
  assert.equal(at(el, "consent.mapLabel"), "Χάρτες Google");
});
