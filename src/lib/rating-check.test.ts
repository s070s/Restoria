import assert from "node:assert/strict";
import { test } from "node:test";
import { RATING_PROBLEM, ratingProblem } from "./rating-check";

const COMPLETE = { average: 4.8, count: 37, asOf: "2026-09-01" };

test("no rating to show, or a complete one: nothing to fix", () => {
  assert.equal(ratingProblem(null), null);
  assert.equal(ratingProblem(undefined), null);
  assert.equal(ratingProblem(COMPLETE), null);
  assert.equal(ratingProblem({ average: 1, count: 1, asOf: "2026-09" }), null, "the lowest valid figures; a year-month date");
  assert.equal(ratingProblem({ average: 5, count: 1200, asOf: "2026-09-01T10:00:00Z" }), null);
});

test("the empty rating «Εμφάνιση βαθμολογίας» now starts with is not publishable (p33-37 #1)", () => {
  assert.equal(ratingProblem({ average: 0, count: 0, asOf: "" }), RATING_PROBLEM);
  assert.equal(RATING_PROBLEM, "Η βαθμολογία χρειάζεται μέσο όρο 1–5, αριθμό κριτικών και ημερομηνία πηγής.");
});

test("each missing or impossible figure is a problem on its own", () => {
  for (const average of [0, 0.9, 5.1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(ratingProblem({ ...COMPLETE, average }), RATING_PROBLEM, `average ${average}`);
  }
  for (const count of [0, -1, 2.5, Number.NaN]) {
    assert.equal(ratingProblem({ ...COMPLETE, count }), RATING_PROBLEM, `count ${count}`);
  }
  for (const asOf of ["", "   ", "κάποτε", "not a date"]) {
    assert.equal(ratingProblem({ ...COMPLETE, asOf }), RATING_PROBLEM, `asOf ${JSON.stringify(asOf)}`);
  }
});
