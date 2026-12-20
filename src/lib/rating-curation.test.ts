import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyRating, RatingForm } from "@/app/admin/content-forms";
import { listInsert } from "@/lib/list-rows";
import { discardCandidate, featureCandidate, neighbourKey, reviewFocusTarget, unfeatureReview } from "@/lib/rating-curation";
import { parseContent, type Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * Curating scraped reviews (plan 04 §3 task 5, p04-05): «Ανάδειξη» moves a candidate into the featured reviews,
 * «Απόρριψη» drops it, «Αφαίρεση» takes a featured one back into the pool — and the rating form lists both.
 */

type ShownRating = NonNullable<Content["rating"]>;

function review(author: string): ShownRating["candidates"][number] {
  return { author, stars: 5, text: `Text by ${author}`, originalDate: "2026-09-01", sourceUrl: "https://example.com/r", source: "Google" };
}

function ratingWith(candidates: string[], featured: string[]): ShownRating {
  return { ...emptyRating(), average: 4.8, count: 12, asOf: "2026-09-01", candidates: candidates.map(review), featuredReviews: featured.map(review) };
}

const authors = (list: readonly { author: string }[]) => list.map((entry) => entry.author);

test("«Ανάδειξη» moves the chosen candidate to the end of the featured reviews", () => {
  const before = ratingWith(["A", "B", "C"], ["X"]);
  const after = featureCandidate(before, 1);
  assert.deepEqual(authors(after.candidates), ["A", "C"]);
  assert.deepEqual(authors(after.featuredReviews), ["X", "B"]);
  assert.equal(after.average, 4.8, "the figures stay as they were");
  assert.deepEqual(authors(before.candidates), ["A", "B", "C"], "the input is not changed in place");
});

test("«Απόρριψη» drops the candidate and leaves the featured reviews alone", () => {
  const after = discardCandidate(ratingWith(["A", "B"], ["X"]), 0);
  assert.deepEqual(authors(after.candidates), ["B"]);
  assert.deepEqual(authors(after.featuredReviews), ["X"]);
});

test("«Αφαίρεση» takes a featured review back into the pool", () => {
  const after = unfeatureReview(ratingWith(["A"], ["X", "Y"]), 0);
  assert.deepEqual(authors(after.featuredReviews), ["Y"]);
  assert.deepEqual(authors(after.candidates), ["A", "X"]);
});

test("an index that names no entry changes nothing (a stale click after an undo)", () => {
  const before = ratingWith(["A"], ["X"]);
  for (const index of [-1, 1, 5, 0.5, Number.NaN]) {
    assert.equal(featureCandidate(before, index), before);
    assert.equal(discardCandidate(before, index), before);
    assert.equal(unfeatureReview(before, index), before);
  }
});

test("the result is still a valid document", () => {
  const doctor = loadContent(DOCTOR_EXAMPLE);
  const curated = featureCandidate(ratingWith(["A", "B"], []), 0);
  parseContent(JSON.parse(JSON.stringify({ ...doctor, rating: curated })));
});

test("the rating form lists both pools with their buttons, and nothing extra while both are empty", () => {
  const render = (value: Content["rating"]) => renderToStaticMarkup(createElement(RatingForm, { value, onChange: () => undefined }));

  const empty = render(ratingWith([], []));
  assert.equal(empty.includes("Νέες κριτικές"), false);
  assert.equal(empty.includes("Αναδεδειγμένες κριτικές"), false);

  const html = render(ratingWith(["Anna"], ["Maria"]));
  assert.ok(html.includes("Νέες κριτικές"));
  assert.ok(html.includes("Αναδεδειγμένες κριτικές"));
  assert.ok(html.includes('aria-label="Ανάδειξη: Anna"'));
  assert.ok(html.includes('aria-label="Απόρριψη: Anna"'));
  assert.ok(html.includes('aria-label="Αφαίρεση: Maria"'));
  assert.ok(html.includes("5 αστέρια · 2026-09-01 · Google"));
  assert.ok(html.includes("Text by Anna"));
});

/** The rows of the form's lists as drawn: each row's key (`data-row-key`) and the author it shows. */
function drawnRows(value: ShownRating): Array<{ key: string; author: string }> {
  const html = renderToStaticMarkup(createElement(RatingForm, { value, onChange: () => undefined }));
  return [...html.matchAll(/<li class="history-row" data-row-key="([^"]+)"[^>]*>.*?<span class="history-date">([^<]+)<\/span>/g)].map((match) => ({
    key: match[1],
    author: match[2],
  }));
}

test("EDITOR-PANELS-03: review rows keep their key when a row before them goes, so no button is handed to another review", () => {
  const before = ratingWith(["A", "B", "C"], []);
  const rowsBefore = drawnRows(before);
  assert.deepEqual(rowsBefore.map((row) => row.author), ["A", "B", "C"]);
  assert.equal(new Set(rowsBefore.map((row) => row.key)).size, 3, "one key per review");

  const rowsAfter = drawnRows(discardCandidate(before, 0));
  assert.deepEqual(rowsAfter.map((row) => row.author), ["B", "C"]);
  // The row of B is the one that was B's, not the first row reused: «Απόρριψη: A» is not relabelled «Απόρριψη: B».
  assert.deepEqual(rowsAfter.map((row) => row.key), [rowsBefore[1].key, rowsBefore[2].key]);
  assert.ok(!rowsAfter.some((row) => row.key === rowsBefore[0].key), "the discarded review's row is gone");

  // Featuring moves the same review object, and an undone discard puts it back: the same key again.
  const featured = featureCandidate(before, 1);
  assert.deepEqual(drawnRows(featured).filter((row) => row.author !== "B").map((row) => row.key), [rowsBefore[0].key, rowsBefore[2].key]);
  const restored = { ...before, candidates: listInsert(discardCandidate(before, 0).candidates, 0, before.candidates[0]) };
  assert.deepEqual(drawnRows(restored).map((row) => row.key), rowsBefore.map((row) => row.key));
});

test("EDITOR-PANELS-03: the row that takes the keyboard is the next one, else the one before, else none", () => {
  assert.equal(neighbourKey(["a", "b", "c"], 0), "b");
  assert.equal(neighbourKey(["a", "b", "c"], 1), "c");
  assert.equal(neighbourKey(["a", "b", "c"], 2), "b", "the last row falls back to the one before");
  assert.equal(neighbourKey(["a"], 0), null, "the only row has no neighbour");
  assert.equal(neighbourKey([], 0), null);
});

test("EDITOR-PANELS-03: the keyboard goes to the button, else the list's heading, else «Αναίρεση», else the other heading, else nowhere", () => {
  const all = { button: "button", ownHeading: "own", undoButton: "undo", otherHeading: "other" };
  assert.equal(reviewFocusTarget(all), "button");
  assert.equal(reviewFocusTarget({ ...all, button: undefined }), "own");
  assert.equal(reviewFocusTarget({ ...all, button: null, ownHeading: null }), "undo");
  assert.equal(reviewFocusTarget({ ...all, button: null, ownHeading: null, undoButton: null }), "other");
  // Both lists empty and nothing to undo: no heading is drawn, so nothing takes the keyboard.
  assert.equal(reviewFocusTarget({ button: undefined, ownHeading: null, undoButton: null, otherHeading: null }), null);
});

test("EDITOR-PANELS-03: the review commands say what happened, offer «Αναίρεση» for a discard and use the focus chain", () => {
  const source = ["content-forms.tsx", "content-forms-parts.tsx"].map((file) => readFileSync(resolve(process.cwd(), "src/app/admin", file), "utf8")).join("\n");
  assert.match(source, /key=\{candidateKeys\[index\]\}/);
  assert.match(source, /key=\{featuredKeys\[index\]\}/);
  assert.ok(!/key=\{`(candidate|featured)-\$\{index\}`\}/.test(source), "no index keys");
  assert.match(source, /reviewFocusTarget\(\{/);
  assert.match(source, /key: neighbourKey\(candidateKeys, index\)/);
  assert.match(source, /announce\?\.\(ui\("Αναδείχθηκε: \{name\}\.", /);
  assert.match(source, /announce\?\.\(ui\("Αφαιρέθηκε: \{name\}\.", /);
  assert.match(source, /<RemovedRowNotice removed=\{removed\} onRestore=\{restore\} buttonRef=\{undoButton\} \/>/);
  assert.match(source, /remember\(\{ row: review, index, label: /);
});
