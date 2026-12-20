import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  asLocalized,
  asPath,
  boundedNumber,
  boundsNote,
  futureDateWarning,
  dateInputValue,
  localizedOrNull,
  moveItem,
  outsideRangeWarning,
  parseDecimalText,
  withoutBlankPracticeRows,
} from "@/lib/editor-values";
import { emptyLocales } from "@/lib/field-labels";
import { typingNumber } from "@/lib/number-draft";
import { parseContent, type Content } from "@/lib/schema";

test("moveItem moves an item down and up, returning a new array", () => {
  const list = ["a", "b", "c"];
  assert.deepEqual(moveItem(list, 0, 1), ["b", "a", "c"]);
  assert.deepEqual(moveItem(list, 2, 1), ["a", "c", "b"]);
  assert.deepEqual(moveItem(list, 0, 2), ["b", "c", "a"]);
  assert.deepEqual(list, ["a", "b", "c"], "the input list is never mutated");
});

test("moveItem is an unchanged copy when the move is a no-op or out of range", () => {
  const list = ["a", "b", "c"];
  for (const [from, to] of [
    [1, 1],
    [0, -1],
    [2, 3],
    [-1, 0],
    [3, 0],
  ]) {
    const next = moveItem(list, from, to);
    assert.deepEqual(next, list, `moveItem(${from} -> ${to}) must not reorder anything`);
    assert.notEqual(next, list, "still a fresh array, safe to hand to setState");
  }
});

test("localizedOrNull is null only when both locales are empty", () => {
  assert.equal(localizedOrNull({ el: "", en: "" }), null);
  assert.deepEqual(localizedOrNull({ el: "Αθήνα", en: "" }), { el: "Αθήνα", en: "" });
  assert.deepEqual(localizedOrNull({ el: "", en: "Athens" }), { el: "", en: "Athens" });
});

test("localizedOrNull treats whitespace as empty, exactly as the «κενό» dot on the ΕΛ/EN tabs does", () => {
  assert.equal(localizedOrNull({ el: " ", en: "" }), null);
  assert.equal(localizedOrNull({ el: "  \n ", en: "\t" }), null);
  // Text stays exactly as typed: nothing is trimmed on its way through.
  const typed = { el: " Αθήνα ", en: "" };
  assert.equal(localizedOrNull(typed), typed);
  // One definition of «empty»: null precisely when the tab dots say both halves are.
  for (const el of ["", " ", "x", " x "]) {
    for (const en of ["", "\t", "y"]) {
      const both = emptyLocales({ el, en });
      assert.equal(localizedOrNull({ el, en }) === null, both.el && both.en, JSON.stringify({ el, en }));
    }
  }
});

test("asLocalized reads a stored {el, en} pair, a plain string, or nothing", () => {
  assert.deepEqual(asLocalized({ el: "Ιατρός", en: "Doctor" }), { el: "Ιατρός", en: "Doctor" });
  assert.deepEqual(asLocalized("Ιατρός"), { el: "Ιατρός", en: "Ιατρός" }, "a plain string seeds both locales");
  for (const missing of [undefined, null, 5, true, [], {}, { el: "only greek" }, { el: "a", en: "b", extra: "c" }, { el: 1, en: 2 }]) {
    assert.deepEqual(asLocalized(missing), { el: "", en: "" }, `${JSON.stringify(missing)} is not a value to show`);
  }
});

test("asPath is a non-empty string or null", () => {
  assert.equal(asPath("content/media/portrait.jpg"), "content/media/portrait.jpg");
  for (const none of ["", undefined, null, 5, {}, ["content/media/a.jpg"]]) {
    assert.equal(asPath(none), null, `${JSON.stringify(none)} is no path`);
  }
});

test("boundedNumber keeps a value inside min/max, and a whole-number step makes it an integer", () => {
  const rating = { min: 0, max: 5, step: 0.1 };
  assert.equal(boundedNumber(4.7, rating), 4.7);
  assert.equal(boundedNumber(12, rating), 5, "a rating above the top is the top");
  assert.equal(boundedNumber(-1, rating), 0, "and below the bottom is the bottom");
  assert.equal(boundedNumber(4.75, rating), 4.75, "a fractional step does not round what was typed");

  const count = { min: 0, step: 1 };
  assert.equal(boundedNumber(84, count), 84);
  assert.equal(boundedNumber(-3, count), 0, "a count is never negative");
  assert.equal(boundedNumber(3.9, count), 3, "a whole-number field is cut to an integer (z.number().int())");
  assert.equal(boundedNumber(-0.5, count), 0, "and a negative fraction ends at the minimum, not at -0");
  assert.equal(boundedNumber(1_000_000, count), 1_000_000, "no max, no ceiling");

  assert.equal(boundedNumber(7), 7, "no bounds at all is the value itself");
});

test("dateInputValue shows a stored ISO date as YYYY-MM-DD, and anything unusable as empty", () => {
  assert.equal(dateInputValue("2026-07-22"), "2026-07-22");
  assert.equal(dateInputValue(" 2026-07-22 "), "2026-07-22");
  assert.equal(dateInputValue("2026-08-01T00:30:00+03:00"), "2026-08-01", "a stamp shows its calendar date");
  assert.equal(dateInputValue(""), "", "the placeholder rating's empty asOf");
  for (const junk of ["July 2026", "2026", "22/07/2026", "not a date"]) {
    assert.equal(dateInputValue(junk), "", `${junk} is not something a date input can show`);
  }
});

/** The doctor example document, with its practice lists replaced by the given ones. */
function doctorWith(lists: { insurance?: { el: string; en: string }[]; languages?: string[]; expertise?: { el: string; en: string }[] }): Content {
  const doc = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
  assert.equal(doc.vertical, "doctor");
  return { ...doc, practice: { ...doc.practice, ...lists } } as Content;
}

test("withoutBlankPracticeRows drops the empty rows the form appends, and only those", () => {
  const doc = doctorWith({
    // `{ el, en }` since SITE-006: a row is blank when both languages are.
    insurance: [{ el: "ΕΟΠΥΥ", en: "" }, { el: "", en: "" }, { el: "  ", en: " " }, { el: "", en: "Interamerican" }],
    languages: ["", "Γερμανικά", "\t", " en "],
    expertise: [
      { el: "", en: "" },
      { el: "Ουρολιθίαση", en: "" },
      { el: " ", en: "  " },
      { el: "", en: "Andrology" },
    ],
  });
  const saved = withoutBlankPracticeRows(doc);
  assert.ok(saved.vertical === "doctor");
  assert.deepEqual(saved.practice.insurance, [{ el: "ΕΟΠΥΥ", en: "" }, { el: "", en: "Interamerican" }]);
  assert.deepEqual(saved.practice.languages, ["Γερμανικά", " en "], "a row with text keeps its text exactly as typed");
  assert.deepEqual(saved.practice.expertise, [
    { el: "Ουρολιθίαση", en: "" },
    { el: "", en: "Andrology" },
  ]);
  assert.notEqual(saved, doc);
  assert.ok(doc.vertical === "doctor");
  assert.equal(doc.practice.languages.length, 4, "the document the editor holds is not mutated");
  // Everything outside the three lists is the same objects.
  assert.equal(saved.practice.services, doc.practice.services);
  assert.equal(saved.practice.cv, doc.practice.cv);
  assert.equal(saved.identity, doc.identity);
});

test("withoutBlankPracticeRows returns the very same document when there is nothing to drop", () => {
  const clean = doctorWith({ insurance: [{ el: "ΕΟΠΥΥ", en: "" }], languages: ["el", "Γερμανικά"], expertise: [{ el: "Ουρολιθίαση", en: "" }] });
  assert.equal(withoutBlankPracticeRows(clean), clean);
});

test("SITE-05: a decimal is read with a Greek comma or a point, and half-typed text only waits", () => {
  assert.equal(parseDecimalText("4,7"), 4.7);
  assert.equal(parseDecimalText("4.7"), 4.7);
  assert.equal(parseDecimalText(" 4,7 "), 4.7);
  assert.equal(parseDecimalText("4,"), 4, "the comma was just typed");
  assert.equal(parseDecimalText(",5"), 0.5);
  assert.equal(parseDecimalText("-1"), -1);
  for (const waiting of ["", "-", ",", "abc", "4,7,1", "4;7", "1e3"]) assert.ok(Number.isNaN(parseDecimalText(waiting)), JSON.stringify(waiting));
});

test("SITE-05: a value the bounds moved is said with its range and the kept number; one that fits says nothing", () => {
  const rating = { min: 0, max: 5 };
  assert.equal(boundsNote(4.7, boundedNumber(4.7, rating), rating), null);
  assert.equal(boundsNote(6, boundedNumber(6, rating), rating), "Η τιμή πρέπει να είναι από 0 έως 5· κρατήθηκε το 5.");
  assert.equal(boundsNote(-1, boundedNumber(-1, rating), rating), "Η τιμή πρέπει να είναι από 0 έως 5· κρατήθηκε το 0.");
  assert.equal(boundsNote(47, boundedNumber(47, rating), rating), "Η τιμή πρέπει να είναι από 0 έως 5· κρατήθηκε το 5.");
  const count = { min: 0, step: 1 };
  assert.equal(boundsNote(-3, boundedNumber(-3, count), count), "Η τιμή πρέπει να είναι τουλάχιστον 0· κρατήθηκε το 0.");
  assert.equal(boundsNote(3.5, boundedNumber(3.5, count), count), "Η τιμή πρέπει να είναι ακέραιος αριθμός· κρατήθηκε το 3.");
  assert.equal(boundsNote(4.5, 4.5, { max: 5 }), null);
});

test("SITE-06, D4: a service row with no identifier yet is left out of the saved document, named or not", () => {
  const doc = doctorWith({});
  assert.ok(doc.vertical === "doctor");
  const [first] = doc.practice.services;
  const blank = { ...first, slug: "", name: { el: "", en: "" } };
  const named = { ...first, slug: "", name: { el: "Νέα υπηρεσία", en: "" } };
  const withBlank = { ...doc, practice: { ...doc.practice, services: [first, blank, named] } };
  const saved = withoutBlankPracticeRows(withBlank);
  assert.ok(saved.vertical === "doctor");
  assert.deepEqual(saved.practice.services, [first], "a row without an identifier never blocks saving the rest");
  assert.equal(withBlank.practice.services.length, 3, "the editor's own document keeps the row to type into");
});

test("SITE-12: a stored number outside its range, and a date in the future, get a gentle line; the rest say nothing", () => {
  assert.equal(outsideRangeWarning(null, { min: 1 }), null);
  assert.equal(outsideRangeWarning(30, { min: 1 }), null);
  assert.equal(outsideRangeWarning(-10, { min: 1 }), "Η τιμή πρέπει να είναι τουλάχιστον 1.");
  assert.equal(outsideRangeWarning(99999, { min: 1900, max: 2027 }), "Η τιμή πρέπει να είναι από 1900 έως 2027.");
  assert.equal(outsideRangeWarning(2027, { min: 1900, max: 2027 }), null);
  assert.ok(futureDateWarning("2030-01-01", "2026-10-06"));
  assert.equal(futureDateWarning("2026-10-06", "2026-10-06"), null);
  assert.equal(futureDateWarning("2020-01-01", "2026-10-06"), null);
  assert.equal(futureDateWarning("", "2026-10-06"), null);
  assert.equal(futureDateWarning("soon", "2026-10-06"), null);
});

test("EDITOR-PANELS-09: a whole-number field stores a number, empties only on an empty input, and waits on text it cannot read", () => {
  // The typing rules are in number-draft.test.ts (advisory mode: a number is stored as a whole number, an empty input clears the field,
  // text the browser cannot read — «2e», «-» — only waits so the stored year stays).
  assert.deepEqual(typingNumber("2015", false, { step: 1, advisory: true }), { kind: "store", value: 2015 });
  assert.deepEqual(typingNumber("30.9", false, { step: 1, advisory: true }), { kind: "store", value: 30 }, "truncated to a whole number");
  assert.deepEqual(typingNumber("", false, { step: 1, advisory: true }), { kind: "empty" }, "an empty input clears the field");
  assert.equal(typingNumber("", true, { step: 1, advisory: true }).kind, "wait");
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/field-kit.tsx"), "utf8");
  assert.match(source, /advisory: true,\s+onSet: onChange,\s+onEmpty: \(\) => onChange\(null\),/);
});
