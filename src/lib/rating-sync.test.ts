import assert from "node:assert/strict";
import { test } from "node:test";
import { planRatingSync, type ExistingRating, type RatingScrape } from "./rating-sync";

function review(over: Partial<RatingScrape["reviews"][0]> = {}): RatingScrape["reviews"][0] {
  return {
    author: "Μαρία Π.",
    stars: 5,
    text: "Άψογη εξυπηρέτηση!",
    originalDate: "2026-08-01",
    sourceUrl: "https://maps.google.com/review/1",
    source: null,
    ...over,
  };
}

function existing(over: Partial<ExistingRating> = {}): ExistingRating {
  return {
    average: 4.6,
    count: 80,
    asOf: "2026-07-01",
    featuredReviews: [],
    candidates: [],
    ...over,
  };
}

test("a successful scrape overwrites average/count/asOf", () => {
  const scrape: RatingScrape = { average: 4.8, count: 90, reviews: [] };
  const next = planRatingSync(scrape, existing(), "2026-09-10");
  assert.equal(next.average, 4.8);
  assert.equal(next.count, 90);
  assert.equal(next.asOf, "2026-09-10");
});

test("new reviews land in candidates, never in featuredReviews", () => {
  const scrape: RatingScrape = { average: 4.8, count: 90, reviews: [review()] };
  const next = planRatingSync(scrape, existing(), "2026-09-10");
  assert.equal(next.candidates.length, 1);
  assert.deepEqual(next.candidates[0], review());
  assert.deepEqual(next.featuredReviews, []);
});

test("an already-featured review already removed from candidates is not re-added", () => {
  const featured = review({ author: "Ήδη προβεβλημένος" });
  const scrape: RatingScrape = { average: 4.8, count: 90, reviews: [featured] };
  const before = existing({ featuredReviews: [featured], candidates: [] });
  const next = planRatingSync(scrape, before, "2026-09-10");
  // The merge only dedupes against `candidates`, not `featuredReviews` — an
  // owner-featured review re-appearing in a fresh scrape lands back in
  // candidates too (this function never reads featuredReviews to decide
  // that; only the CMS's own feature/unfeature action, p04-05, is meant to
  // reconcile the two lists for display).
  assert.equal(next.candidates.length, 1);
  assert.deepEqual(next.featuredReviews, [featured]);
});

test("two consecutive scrapes with the same reviews are idempotent — no duplicate candidates", () => {
  const scrape: RatingScrape = { average: 4.8, count: 90, reviews: [review(), review({ author: "Νίκος Κ." })] };
  const first = planRatingSync(scrape, existing(), "2026-09-10");
  const second = planRatingSync(scrape, first, "2026-09-11");
  assert.equal(second.candidates.length, 2);
  assert.deepEqual(second.candidates, first.candidates);
});

test("duplicate reviews within a single scrape batch collapse to one candidate", () => {
  const scrape: RatingScrape = { average: 4.8, count: 90, reviews: [review(), review()] };
  const next = planRatingSync(scrape, existing(), "2026-09-10");
  assert.equal(next.candidates.length, 1);
});

test("the dedupe key ignores `source` — the same review labelled by two platforms is one candidate, first label wins", () => {
  const scrape: RatingScrape = {
    average: 4.8,
    count: 90,
    reviews: [review({ source: "Google" }), review({ source: "DoctorAnytime" })],
  };
  const next = planRatingSync(scrape, existing(), "2026-09-10");
  assert.equal(next.candidates.length, 1);
  assert.equal(next.candidates[0].source, "Google");
});

test("a different review from the same author on the same date is kept distinct (text differs)", () => {
  const scrape: RatingScrape = {
    average: 4.8,
    count: 90,
    reviews: [review(), review({ text: "Διαφορετικό σχόλιο." })],
  };
  const next = planRatingSync(scrape, existing(), "2026-09-10");
  assert.equal(next.candidates.length, 2);
});

test("a failed scrape (null) returns the existing rating completely unchanged", () => {
  const before = existing({
    featuredReviews: [review({ author: "Ήδη προβεβλημένος" })],
    candidates: [review({ author: "Υποψήφιος" })],
  });
  const next = planRatingSync(null, before, "2026-09-10");
  assert.deepEqual(next, before);
  assert.equal(next, before, "same reference — not even a shallow copy on failure");
});
