import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { dateProblem, emptyRating, RatingForm, ratingRemovalConfirm } from "@/app/admin/content-forms";
import { localDateString } from "@/lib/editor-values";
import { RATING_PROBLEM, ratingProblem, ratingRemovalMessage, storedReviewCount } from "@/lib/rating-check";
import { parseContent, type Content } from "@/lib/schema";
import { DOCTOR_EXAMPLE, loadContent, sourceText } from "@/lib/test-fixtures/spec-harness";

/**
 * The rating form (plan 34, DESIGN §4.6; p33-37 #1, package C2): ticking «Εμφάνιση βαθμολογίας» used to invent a
 * 5.0 from one review dated today. It now starts empty and says what is missing. `RatingForm` calls no hook, so
 * its element tree is read by calling the function inside the memo; its figure inputs hold their own typing
 * state, so what they show is read from server-rendered markup.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

/** The first element in a tree that `matches` (hook-free trees only: `props.children`). */
function findElement(node: ReactNode, matches: (props: Record<string, unknown>, type: unknown) => boolean): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findElement(child, matches);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (matches(node.props, node.type)) return node.props;
  return findElement(node.props.children as ReactNode, matches);
}

test("the rating form starts empty: ticking «Εμφάνιση βαθμολογίας» invents no figure", () => {
  const written: Content["rating"][] = [];
  const tree = RatingForm.type({ value: null, onChange: (next) => written.push(next) });
  const box = findElement(tree, (props, type) => type === "input" && props.type === "checkbox");
  assert.ok(box);
  (box.onChange as (event: unknown) => void)({ target: { checked: true } });
  assert.deepEqual(written[0], { average: 0, count: 0, asOf: "", featuredReviews: [], candidates: [] });
  assert.deepEqual(written[0], emptyRating());
  parseContent(JSON.parse(JSON.stringify({ ...DOCTOR, rating: written[0] })));

  // Unticking withdraws the rating.
  const on = RatingForm.type({ value: emptyRating(), onChange: (next) => written.push(next) });
  const ticked = findElement(on, (props, type) => type === "input" && props.type === "checkbox");
  assert.ok(ticked);
  (ticked.onChange as (event: unknown) => void)({ target: { checked: false } });
  assert.equal(written[1], null);
});

test("an empty rating shows empty inputs and says what is missing; a complete one shows its figures and no warning", () => {
  const render = (value: Content["rating"]) => renderToStaticMarkup(createElement(RatingForm, { value, onChange: () => undefined }));
  const inputs = (html: string) => [...html.matchAll(/<input id="[^"]+"[^>]*type="(number|text|date)"[^>]*value="([^"]*)"/g)].map((m) => `${m[1]}=${m[2]}`);

  const empty = render(emptyRating());
  assert.deepEqual(inputs(empty), ["text=", "number=", "date="], "no «0» that reads like a real figure (the average is typed as text, for a decimal comma)");
  assert.equal(ratingProblem(emptyRating()), RATING_PROBLEM);
  assert.ok(empty.includes(`<p role="status" class="save-status save-status-warn">${RATING_PROBLEM}</p>`));

  const full = render({ average: 4.8, count: 37, asOf: "2026-09-01", featuredReviews: [], candidates: [] });
  // The average shows with the Greek decimal comma, as it is typed (plan 41).
  assert.deepEqual(inputs(full), ["text=4,8", "number=37", "date=2026-09-01"]);
  assert.ok(!full.includes(RATING_PROBLEM));
  assert.ok(!render(null).includes(RATING_PROBLEM), "no rating, nothing to complete");
});

/** Unticks «Εμφάνιση βαθμολογίας» on `value` and answers what the form wrote, once every pending answer settled. */
async function untick(value: Content["rating"], confirmRemoval?: (reviews: number) => Promise<boolean>): Promise<Content["rating"][]> {
  const written: Content["rating"][] = [];
  const tree = RatingForm.type({ value, onChange: (next) => written.push(next), confirmRemoval });
  const box = findElement(tree, (props, type) => type === "input" && props.type === "checkbox");
  assert.ok(box);
  (box.onChange as (event: unknown) => void)({ target: { checked: false } });
  await new Promise((done) => setImmediate(done));
  return written;
}

test("unticking a rating that carries review texts asks first, with their number, and «Άκυρο» keeps everything", async () => {
  // Review round 1 of wave C: the switch wrote `null` at once, and the reviews — which no form can type back —
  // went with the three figures, also from a reviews section's settings, where it reads like a display switch.
  const rating = DOCTOR.rating;
  assert.ok(rating && rating.featuredReviews.length >= 2, "the example's rating has review texts");
  const stored = storedReviewCount(rating);
  assert.equal(stored, rating.featuredReviews.length + rating.candidates.length);

  const asked: number[] = [];
  const kept = await untick(rating, async (reviews) => {
    asked.push(reviews);
    return false;
  });
  assert.deepEqual(asked, [stored], "asked once, with the number of reviews that would go");
  assert.deepEqual(kept, [], "nothing is written: the rating and its reviews stay");
  assert.deepEqual(await untick(rating, async () => true), [null], "confirmed: the rating is withdrawn");

  // Nothing but the three figures to lose: no question (they are retyped in a moment).
  const figures = { ...rating, featuredReviews: [], candidates: [] };
  assert.equal(storedReviewCount(figures), 0);
  assert.deepEqual(await untick(figures, async () => assert.fail("not asked")), [null]);
  assert.equal(storedReviewCount(null), 0);
});

test("the question says what goes and how it comes back; the switch says it is the whole site's rating", async () => {
  assert.equal(
    ratingRemovalMessage(1),
    "Μαζί με τη βαθμολογία θα αφαιρεθεί από τον ιστότοπο και η 1 κριτική που είναι αποθηκευμένη με αυτήν. Ο επεξεργαστής δεν έχει πεδία για να την ξαναγράψετε: επιστρέφει μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.",
  );
  assert.match(ratingRemovalMessage(3), /^Μαζί με τη βαθμολογία θα αφαιρεθούν από τον ιστότοπο και οι 3 κριτικές που είναι αποθηκευμένες με αυτήν\. .+ επιστρέφουν μόνο με «Αναίρεση», .+\.$/);

  // The frame's dialog: a destructive confirm, so «Άκυρο» has the initial focus.
  const shown: unknown[] = [];
  const confirm = ratingRemovalConfirm({
    confirm: async (options) => {
      shown.push(options);
      return true;
    },
  });
  assert.ok(confirm);
  assert.equal(await confirm(2), true);
  assert.deepEqual(shown, [{ title: "Αφαίρεση βαθμολογίας", message: ratingRemovalMessage(2), confirmLabel: "Αφαίρεση", destructive: true }]);
  assert.equal(ratingRemovalConfirm(undefined), undefined, "outside the editor frame there is no dialog to ask with");
  // Both places that draw the form — the Ιστότοπος tab and a reviews section's settings — ask through it.
  const source = sourceText;
  assert.match(source("src/app/admin/tab-site.tsx"), /<RatingForm value=\{content\.rating\} onChange=\{onRating\} confirmRemoval=\{confirmRating\} \/>/);
  assert.match(source("src/app/admin/data-source-form.tsx"), /<RatingForm [^>]*confirmRemoval=\{confirmRatingRemoval\} \/>/);
  assert.match(source("src/app/admin/data-source-form.tsx"), /const confirmRatingRemoval = useMemo\(\(\) => ratingRemovalConfirm\(dialogs\), \[dialogs\]\);/);

  const html = renderToStaticMarkup(createElement(RatingForm, { value: DOCTOR.rating, onChange: () => undefined }));
  assert.match(html, /<span class="field-label">Εμφάνιση βαθμολογίας<\/span><span class="field-desc"> — η βαθμολογία είναι μία για όλο τον ιστότοπο/);
  assert.ok(html.includes("αφαιρούνται μαζί της και οι κριτικές που είναι αποθηκευμένες με αυτήν."));
});

test("EDITOR-PANELS-07: the future-date warning compares with the owner's own day, not the UTC day", () => {
  const before = process.env.TZ;
  process.env.TZ = "Europe/Athens";
  try {
    // 00:30 in Athens on 13 November is still 12 November in UTC.
    const afterMidnight = new Date(2026, 10, 13, 0, 30);
    assert.equal(afterMidnight.toISOString().slice(0, 10), "2026-11-12", "the test clock is the one the bug needs");
    assert.equal(localDateString(afterMidnight), "2026-11-13");
    assert.equal(dateProblem("2026-11-13", afterMidnight), null, "today's date does not warn");
    assert.ok(dateProblem("2026-11-14", afterMidnight), "tomorrow's does");
    assert.equal(dateProblem("2026-11-12", afterMidnight), null);
    // Late evening: the local day is not the next UTC day either way.
    assert.equal(dateProblem("2026-11-13", new Date(2026, 10, 13, 23, 30)), null);
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
