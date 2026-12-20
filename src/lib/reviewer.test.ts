import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { SectionRenderer } from "@/components/sections";
import { builtReaders } from "@/lib/content";
import { createReaders } from "@/lib/readers";
import { reviewerInitials, withReviewerInitials } from "@/lib/reviewer";
import { parseContent } from "@/lib/schema";
import messages from "@/messages/el.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/**
 * Reviewer names are shown as initials only: the first letter of every name part, dotted
 * (`src/lib/reviewer.ts`). The getters apply it, so no full name reaches the rendered HTML.
 */
const CASES: [string, string][] = [
  ["Maria Example", "M. E."],
  ["Giovanni Rossi", "G. R."],
  ["Alexandros Papas", "A. P."],
  ["ΠΑΝΑΓΙΩΤΗΣ", "Π."],
  ["Κωσταντίνος", "Κ."],
  ["Βασίλειος", "Β."],
  ["Dritan", "D."],
  ["GEORGIOS", "G."],
];

test("reviewerInitials: the first letter of every name part, upper-cased, dotted and space-joined", () => {
  for (const [name, expected] of CASES) assert.equal(reviewerInitials(name), expected, name);
});

// Greek capitals that look like Latin ones: named by code point so the test reads unambiguously.
const ALPHA = "\u{391}";
const EPSILON = "\u{395}";
const ETA = "\u{397}";
const IOTA = "\u{399}";
const IOTA_DIALYTIKA = "\u{3AA}";
const ACUTE = "\u{301}"; // the combining tonos

test("reviewerInitials: the Greek locale drops the tonos («Άννα» -> «Α.»), the default casing would keep it", () => {
  assert.equal(reviewerInitials("Άννα"), `${ALPHA}.`);
  assert.equal(reviewerInitials("άννα"), `${ALPHA}.`);
  assert.equal(reviewerInitials("ίων"), `${IOTA}.`);
  assert.equal(reviewerInitials("Έλενα Ήρα"), `${EPSILON}. ${ETA}.`);
  // ICU keeps the accent of a LONE «ή» (the word «or»): an initial typed with a tonos must still lose it
  assert.equal(reviewerInitials("Ή."), `${ETA}.`);
  assert.equal(reviewerInitials("ήρα"), `${ETA}.`);
  assert.equal(reviewerInitials("Ϊωάννης"), `${IOTA_DIALYTIKA}.`, "the dialytika is not a tonos and stays");
  assert.equal(reviewerInitials("Émile"), "É.", "Latin accents stay");
  assert.notEqual("ά".toUpperCase(), ALPHA, "sanity: the root locale keeps the accent, so the helper must pass «el»");
  // a decomposed tonos (alpha + combining acute) gives the same initial
  assert.equal(reviewerInitials(`α${ACUTE}ννα`), `${ALPHA}.`);
});

test("reviewerInitials: hyphenated names count each part, extra whitespace collapses", () => {
  assert.equal(reviewerInitials("Άννα-Μαρία"), "Α. Μ.");
  assert.equal(reviewerInitials("Jean-Luc Picard"), "J. L. P.");
  assert.equal(reviewerInitials("  Maria \t\n  Example  "), "M. E.");
  assert.equal(reviewerInitials("O'Brien"), "O.", "an apostrophe does not split a part");
});

test("reviewerInitials: input that already is initials is normalised to «Γ. Κ.» and stays put", () => {
  assert.equal(reviewerInitials("Γ. Κ."), "Γ. Κ.");
  assert.equal(reviewerInitials("G.K."), "G. K.");
  assert.equal(reviewerInitials("g.k"), "G. K.");
  assert.equal(reviewerInitials("Γ."), "Γ.");
  assert.equal(reviewerInitials("Γ.Κ."), "Γ. Κ.");
});

test("reviewerInitials: idempotent — applying it twice equals applying it once", () => {
  const inputs = [...CASES.map(([name]) => name), "Άννα-Μαρία", "Γ. Κ.", "G.K.", "Γ.", "", "   ", "𐐨𐐭", "Ünal Ökten", "12 34", "Ή."];
  for (const name of inputs) {
    const once = reviewerInitials(name);
    assert.equal(reviewerInitials(once), once, JSON.stringify(name));
  }
});

test("reviewerInitials: no letter, no initials", () => {
  for (const name of ["", " ", " \t\n ", "123", "-", ".", "🙂", "12 - 34"]) assert.equal(reviewerInitials(name), "", JSON.stringify(name));
});

test("reviewerInitials: iterates by code point, so an astral letter is never cut in half", () => {
  const out = reviewerInitials("𐐨𐐭"); // two Deseret small letters (U+10428, U+1042D): one astral code point each
  assert.equal(out, "\u{10400}.");
  assert.equal(Array.from(out).length, 2, "one code point + the dot");
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(out), "no lone surrogate");
  assert.equal(reviewerInitials("𝒜nna 🙂 Bob"), "𝒜. B.", "an emoji between the parts is not a part");
});

test("reviewerInitials: upper-casing that expands one letter keeps a single initial", () => {
  assert.equal(reviewerInitials("ßeta"), "S.");
});

test("withReviewerInitials: swaps only the author and keeps the order", () => {
  const reviews = [
    { author: "Maria Example", stars: 5, text: "Εξαιρετικός." },
    { author: "Γ. Κ.", stars: 4, text: "Καλός." },
  ];
  const out = withReviewerInitials(reviews);
  assert.deepEqual(out, [
    { author: "M. E.", stars: 5, text: "Εξαιρετικός." },
    { author: "Γ. Κ.", stars: 4, text: "Καλός." },
  ]);
  assert.equal(reviews[0].author, "Maria Example", "the input is not mutated");
});

/* ---- the readers: no full name leaves them, and none reaches the rendered page ---- */
const INITIALS_ONLY = /^(\p{L}\.)( \p{L}\.)*$/u;

/** The doctor example with FULL reviewer names in both places the site reads authors from. */
function documentWithFullNames() {
  const doc = structuredClone(doctorExample) as Record<string, any>;
  doc.rating.featuredReviews = [
    { author: "Maria Example", stars: 5, text: "Εξαιρετικός γιατρός.", originalDate: "04/2026", source: "Google", sourceUrl: "https://www.google.com/maps/place/x" },
    { author: "Γιώργος Ξενάκης", stars: 5, text: "Άνθρωπος πρώτα.", originalDate: "18/07/2026", source: "DoctorAnytime", sourceUrl: "https://www.doctoranytime.gr/d/x" },
  ];
  doc.pages.push({
    slug: "reviews",
    enabled: true,
    sections: [{ type: "reviews", props: { testimonials: [{ quote: { el: "Ωραία εμπειρία", en: "A nice experience" }, author: "Έλενα Χριστοδούλου" }] } }],
  });
  return doc;
}

test("readers: getRating() and getTestimonials() hand out initials, whatever the document holds", () => {
  const readers = createReaders(parseContent(documentWithFullNames()), { assertSample: false });
  assert.deepEqual(readers.getRating()!.featuredReviews.map((r) => r.author), ["M. E.", "Γ. Ξ."]);
  assert.deepEqual(readers.getTestimonials("el").map((t) => t.author), ["Ε. Χ."]);
  assert.deepEqual(readers.getTestimonials("en").map((t) => t.author), ["Ε. Χ."]);
  // only the author changes
  const [first] = readers.getRating()!.featuredReviews;
  assert.deepEqual([first.stars, first.text, first.originalDate, first.source, first.sourceUrl], [5, "Εξαιρετικός γιατρός.", "04/2026", "Google", "https://www.google.com/maps/place/x"]);
  // the document itself is not rewritten (the editor still shows what the owner typed)
  assert.equal(readers.content.rating!.featuredReviews[0].author, "Maria Example");
});

test("the home page HTML carries the initials and none of the full names", () => {
  const readers = createReaders(parseContent(documentWithFullNames()), { assertSample: false });
  const home = readers.getPage("home", "el");
  assert.ok(home);
  const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const out = renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: home.sections, locale: "el", readers })));
  assert.ok(out.includes("Εξαιρετικός γιατρός."), "the featured reviews are on the page");
  assert.ok(out.includes(">M. E.</span>") && out.includes(">Γ. Ξ.</span>"), "as initials");
  for (const full of ["Maria Example", "Example", "Γιώργος", "Ξενάκης"]) assert.ok(!out.includes(full), `${full} must not reach the HTML`);
});

test("the checked-in document's reviewers reach the pages as initials", () => {
  const featured = builtReaders.getRating()?.featuredReviews ?? [];
  const testimonials = builtReaders.getTestimonials("el");
  for (const { author } of [...featured, ...testimonials]) {
    assert.match(author, INITIALS_ONLY, author);
    assert.equal(reviewerInitials(author), author, "already normalised");
  }
});
