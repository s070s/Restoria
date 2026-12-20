import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import type { CarouselLabels } from "@/components/shared/carousel";
import { isWebUrl } from "@/lib/parts/presets/reviews-strip";
import type { RatingInfo } from "@/lib/readers";
import type { Presence } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import elMessages from "@/messages/el.json";

await loadLazyComponents();

/**
 * The reviews strip's carousel as the server renders it (`renderToStaticMarkup`, like `map-embed.test.ts`): every slide is in
 * the HTML with its roles, labels, initials, date and source link, and none of the client-only controls is (they exist
 * only after hydration, when the track measures as scrollable). The scrolling, autoplay and keyboard rules are pure
 * and pinned in `carousel.test.ts`; the strip that feeds it is covered in `section-registry.test.ts`.
 */
/** The carousel's words: the strip reads them from the `home.reviews` messages. */
const LABELS: CarouselLabels = {
  region: "Κριτικές",
  previous: "Προηγούμενες κριτικές",
  next: "Επόμενες κριτικές",
  pause: "Παύση αυτόματης εναλλαγής",
  play: "Εκκίνηση αυτόματης εναλλαγής",
  dots: ["Μετάβαση στη σελίδα 1", "Μετάβαση στη σελίδα 2", "Μετάβαση στη σελίδα 3", "Μετάβαση στη σελίδα 4"],
};
const GOOGLE = "https://www.google.com/maps/place/x";
const DOCTORANYTIME = "https://www.doctoranytime.gr/d/x";
const QUOTES = [
  { quote: "Εξαιρετικός γιατρός.", author: "Μ. Ε.", stars: 5, date: "04/2026", source: "Google", sourceUrl: GOOGLE },
  { quote: "Άνθρωπος πρώτα.", author: "Β.", stars: 5, date: "18/07/2026", source: "DoctorAnytime", sourceUrl: DOCTORANYTIME },
  { quote: "Καλός.", author: "Γ. Κ.", stars: 4, source: "Google", sourceUrl: "javascript:alert(1)" },
  { quote: "Χωρίς όνομα.", author: "", stars: 5, date: "01/2026" },
];
/** The quotes as the featured reviews of the site's rating (a missing date or platform is an empty one). */
const RATING: RatingInfo = {
  average: 4.8,
  count: 40,
  asOf: "2026-07-01",
  featuredReviews: QUOTES.map((quote) => ({
    author: quote.author,
    stars: quote.stars,
    text: quote.quote,
    originalDate: quote.date ?? "",
    source: quote.source ?? null,
    sourceUrl: quote.sourceUrl ?? "",
  })),
};
const NO_PRESENCE = { doctoranytime: null, google: null, googleMaps: null, xrysosOdigos: null, vrisko: null } as unknown as Presence;
const intl = { locale: "el", messages: elMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
/** The strip's carousel (from its region's box on): the featured reviews of a strip in the classic rhythm. */
const render = () => {
  const strip = createElement(ReviewsStrip, { locale: "el", rating: RATING, testimonials: [], presence: NO_PRESENCE, reviewsRoutable: false, limit: QUOTES.length });
  const out = renderToStaticMarkup(createElement(NextIntlClientProvider, intl, strip));
  const start = out.indexOf('<div class="mt-10"><div role="region"');
  assert.ok(start >= 0, "the strip draws its carousel");
  return out.slice(start);
};

test("carousel: a focusable, labelled carousel region that holds one labelled slide per review", () => {
  const out = render();
  assert.ok(out.startsWith('<div class="mt-10"><div role="region"'), "the rhythm's gap is the carousel's own top margin");
  const region = /<div [^>]*role="region"[^>]*>/.exec(out)?.[0] ?? "";
  assert.ok(region.includes('aria-roledescription="καρουζέλ"'));
  assert.ok(region.includes('aria-label="Κριτικές"'));
  assert.ok(region.includes('tabindex="0"'), "focusable, so the keyboard can page it");

  const slides = out.match(/<div [^>]*role="group"[^>]*>/g) ?? [];
  assert.equal(slides.length, QUOTES.length);
  slides.forEach((slide, i) => {
    assert.ok(slide.includes('aria-roledescription="διαφάνεια"'), slide);
    assert.ok(slide.includes(`aria-label="${i + 1} / ${QUOTES.length}"`), slide);
  });
});

test("carousel: every review is in the server HTML — stars, quote, initials, date", () => {
  const out = render();
  for (const q of QUOTES) assert.ok(out.includes(q.quote), q.quote);
  for (const initials of ["Μ. Ε.", "Β.", "Γ. Κ."]) assert.ok(out.includes(`>${initials}</span>`), `the author line ${initials}`);
  // UXF2-B6-D (B6-11): the dates are written with a month name, each in a <time> element (was «04/2026», «18/07/2026»).
  assert.ok(out.includes('<time dateTime="2026-04">Απρ 2026</time>') && out.includes('<time dateTime="2026-07-18">18 Ιουλ 2026</time>'));
  assert.equal((out.match(/<figure /g) ?? []).length, QUOTES.length);
  assert.equal((out.match(/<blockquote /g) ?? []).length, QUOTES.length);
  // a review without an author renders no author line at all (no empty span)
  assert.ok(!out.includes('<span class="min-w-0 break-words"></span>'));
});

test("carousel: the source is named and links to the listing — https only, new tab, noopener", () => {
  const out = render();
  const links = out.match(/<a [^>]*>[^<]*<\/a>/g) ?? [];
  const dots = out.match(/· <a /g) ?? [];
  assert.equal(links.length, 2, "Google + DoctorAnytime; the javascript: URL is not a link");
  assert.ok(links.some((l) => l.includes(`href="${GOOGLE}"`) && l.includes(">Google<")));
  assert.ok(links.some((l) => l.includes(`href="${DOCTORANYTIME}"`) && l.includes(">DoctorAnytime<")));
  for (const link of links) assert.ok(link.includes('target="_blank"') && link.includes('rel="noopener noreferrer"'), link);
  assert.equal(dots.length, 2, "the dot sits before each link, outside it (UXF-37)");
  assert.ok(!out.includes("javascript:"), "an unsafe URL never reaches the HTML");
  assert.ok(out.includes("<span>· Google</span>"), "the source of the unsafe URL stays as a plain label");
});

test("isWebUrl: http(s) only", () => {
  assert.ok(isWebUrl("https://www.google.com/maps/place/x") && isWebUrl("  http://example.com/a "));
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//example.com", "ftp://example.com", "", "  "]) assert.equal(isWebUrl(bad), false, bad);
});

test("carousel: no control is in the server HTML (arrows, dots and the toggle appear after hydration, when the track scrolls)", () => {
  const out = render();
  assert.ok(!out.includes("<button"), "no buttons before hydration");
  for (const label of [LABELS.previous, LABELS.next, LABELS.pause, LABELS.play, LABELS.dots[0]]) {
    assert.ok(!out.includes(label), `${label} is not rendered yet`);
  }
  assert.ok(out.includes("min-h-9"), "the controls' row keeps its height, so they appear without shifting the page");
});

test("carousel arrows: outlined in the theme's colours in every mode, as before the drag came (a site's colours must not change)", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/shared/carousel.tsx"), "utf8");
  const arrows = [...source.matchAll(/<Button type="button" variant="([^"]+)" size="icon" className=\{arrowClass\}/g)].map((m) => m[1]);
  assert.deepEqual(arrows, ["outline", "outline"]);
  const classes = source.match(/const arrowClass = focus\s*\?\s*"([^"]*)"\s*:\s*"([^"]*)"/);
  assert.ok(classes, "the arrow classes are where the test expects them");
  for (const value of [classes[1], classes[2]]) assert.ok(!/\btext-muted-foreground\b/.test(value), `no muted icon colour: ${value}`);
});

/* ---- the labels the strip resolves ---- */
const root = process.cwd();
const messages = {
  el: JSON.parse(readFileSync(resolve(root, "src/messages/el.json"), "utf8")),
  en: JSON.parse(readFileSync(resolve(root, "src/messages/en.json"), "utf8")),
} as Record<"el" | "en", { home: { reviews: Record<string, string> } }>;

test("messages: the carousel labels exist in Greek and English, and the dot label takes the page number", () => {
  for (const locale of ["el", "en"] as const) {
    const reviews = messages[locale].home.reviews;
    for (const key of ["carouselLabel", "previous", "next", "pause", "play", "goToPage"]) {
      assert.ok(reviews[key]?.trim(), `${locale}: home.reviews.${key}`);
    }
    assert.ok(reviews.goToPage.includes("{n}"), `${locale}: goToPage carries {n}`);
    // the four buttons of the row must be told apart by name
    const names = [reviews.previous, reviews.next, reviews.pause, reviews.play];
    assert.equal(new Set(names).size, names.length, `${locale}: distinct control names`);
  }
});
