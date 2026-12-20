import assert from "node:assert/strict";
import { test } from "node:test";
import { editorLabels } from "@/lib/editor-labels.el";
import { applyFoundFigures, combineSources, foundFigures, localIsoDate, renderRatingNote, type RatingScanResult } from "@/lib/rating-sources";
import { parseContent } from "@/lib/schema";
import { DOCTOR_EXAMPLE, loadContent } from "@/lib/test-fixtures/spec-harness";

/**
 * The rating's per-platform figures (plan 36): how found figures become the document's rating (`asOf` today, a
 * platform not read keeps its figures), and the reviews strip's note placeholders.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
const RATING = DOCTOR.rating!;
const TODAY = "2026-10-04";

const BOTH: RatingScanResult = {
  doctorAnytime: { ok: true, figures: { count: 92, average: 4.9 } },
  google: { ok: true, figures: { count: 30, average: 4.5 } },
};
const GOOGLE_FAILED: RatingScanResult = {
  doctorAnytime: { ok: true, figures: { count: 95, average: 4.95 } },
  google: { ok: false, message: "Η σελίδα του Google Maps δεν έδειξε βαθμολογία." },
};
const NOTHING: RatingScanResult = {
  doctorAnytime: { ok: false, message: "Α." },
  google: { ok: false, message: "Β." },
};

test("the combined figure adds the counts and weights the average by them", () => {
  assert.deepEqual(combineSources({ doctorAnytime: { count: 92, average: 4.9 }, google: { count: 30, average: 4.5 } }), { count: 122, average: 4.8 });
  // Rounded down, never up (operator 2026-10-04): 4.46 shows 4.4, and DoctorAnytime's 9.9/10 (4.95) shows 4.9.
  assert.deepEqual(combineSources({ google: { count: 30, average: 4.46 } }), { count: 30, average: 4.4 });
  assert.deepEqual(combineSources({ doctorAnytime: { count: 95, average: 4.95 } }), { count: 95, average: 4.9 });
  assert.deepEqual(combineSources({ google: { count: 10, average: 4.8 } }), { count: 10, average: 4.8 });
  assert.deepEqual(combineSources({ google: { count: 0, average: 0 } }), { count: 0, average: 0 });
  assert.equal(combineSources({}), null);
  assert.equal(combineSources(undefined), null);
});

test("«Εφαρμογή»: the platforms found, the combined count and average, and asOf = today, in one write", () => {
  const next = applyFoundFigures(RATING, foundFigures(BOTH), TODAY);
  assert.ok(next);
  assert.deepEqual(next.sources, { doctorAnytime: { count: 92, average: 4.9 }, google: { count: 30, average: 4.5 } });
  assert.equal(next.count, 122);
  assert.equal(next.average, 4.8);
  assert.equal(next.asOf, TODAY);
  assert.deepEqual(next.featuredReviews, RATING.featuredReviews, "the review texts stay");
  // The result is a document the schema keeps as it is.
  const parsed = parseContent(JSON.parse(JSON.stringify({ ...DOCTOR, rating: next })));
  assert.deepEqual(parsed.rating, next);
});

test("a platform not read keeps its previous figures; nothing found changes nothing", () => {
  const before = { ...RATING, sources: { doctorAnytime: { count: 80, average: 4.8 }, google: { count: 25, average: 4.4 } } };
  const next = applyFoundFigures(before, foundFigures(GOOGLE_FAILED), TODAY);
  assert.ok(next);
  assert.deepEqual(next.sources, { doctorAnytime: { count: 95, average: 4.95 }, google: { count: 25, average: 4.4 } });
  assert.equal(next.count, 120);
  assert.equal(next.asOf, TODAY);
  assert.equal(applyFoundFigures(before, foundFigures(NOTHING), TODAY), null);
});

test("the note's {doctorAnytime} and {google} become each platform's count; a part without one is left out", () => {
  const template = "{doctorAnytime} στο DoctorAnytime · {google} στο Google";
  const both = { doctorAnytime: { count: 92, average: 4.9 }, google: { count: 30, average: 4.5 } };
  assert.equal(renderRatingNote(template, both), "92 στο DoctorAnytime · 30 στο Google");
  assert.equal(renderRatingNote(template, { doctorAnytime: both.doctorAnytime }), "92 στο DoctorAnytime");
  assert.equal(renderRatingNote(template, undefined), null);
  assert.equal(renderRatingNote("Βαθμολογία από το DoctorAnytime", undefined), "Βαθμολογία από το DoctorAnytime", "a plain note prints as it is");
  assert.equal(renderRatingNote(undefined, both), null);
  assert.equal(renderRatingNote("  ", both), null);
});

test("every new rating field has a Greek label; today is the local calendar date", () => {
  for (const path of ["rating.sources.doctorAnytime.count", "rating.sources.doctorAnytime.average", "rating.sources.google.count", "rating.sources.google.average"]) {
    assert.ok(editorLabels[path]?.label, path);
  }
  assert.match(editorLabels["presence.googleMaps"].description ?? "", /Ανάγνωση αριθμών/);
  assert.equal(localIsoDate(new Date(2026, 9, 4, 23, 30)), "2026-10-04");
  assert.equal(localIsoDate(new Date(2026, 0, 9)), "2026-01-09");
});
