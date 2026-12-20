import assert from "node:assert/strict";
import { test } from "node:test";
import {
  NO_NUMBER_DRAFT,
  changeNumberBox,
  leavingNumber,
  settleNumberBox,
  shownNumberNote,
  shownNumberText,
  typingNumber,
  type NumberBoxSetup,
  type NumberDraftOptions,
  type NumberDraftState,
} from "@/lib/number-draft";

/**
 * UXF-35 review M1: every number box of the editor types the same way. A small stand-in for a box (a document value, the box's state and the
 * keystrokes) drives the same pure functions `useNumberDraft` calls, so a call-site mode is tested by the sequence an owner types.
 */

interface Box {
  value: number | undefined;
  state: NumberDraftState;
  stores: number[];
  emptied: number;
}

interface Mode extends NumberDraftOptions {
  emptiable?: boolean;
  commitOnLeave?: boolean;
}

function openBox(value: number | undefined): Box {
  return { value, state: NO_NUMBER_DRAFT, stores: [], emptied: 0 };
}

function setupOf(box: Box, mode: Mode): NumberBoxSetup {
  return { ...mode, value: box.value, emptiable: mode.emptiable ?? false, commitOnLeave: mode.commitOnLeave ?? false };
}

function apply(box: Box, effect: ReturnType<typeof changeNumberBox>) {
  box.state = effect.state;
  if (effect.store !== null && effect.store !== box.value) {
    box.stores.push(effect.store);
    box.value = effect.store;
  }
  if (effect.emptied && box.value !== undefined) {
    box.emptied += 1;
    box.value = undefined;
  }
}

function type(box: Box, mode: Mode, ...texts: string[]) {
  for (const text of texts) apply(box, changeNumberBox(setupOf(box, mode), text, false));
}

function leave(box: Box, mode: Mode) {
  const text = shownNumberText(box.state, box.value, "");
  apply(box, settleNumberBox(setupOf(box, mode), text, false));
}

const VEIL: Mode = { min: 50, max: 95, step: 1, emptiable: true };

test("UXF-35 M1: a «6» on the way to «62» in a 50–95 box stores nothing, and «62» is stored", () => {
  const box = openBox(70);
  type(box, VEIL, "6");
  assert.deepEqual(box.stores, []);
  assert.equal(shownNumberText(box.state, box.value, "70"), "6", "the typed text stays on screen");
  type(box, VEIL, "62");
  assert.deepEqual(box.stores, [62]);
});

test("UXF-35 M1: typing a number outside the range waits and names the allowed range; leaving moves it inside and says which number was kept", () => {
  const box = openBox(70);
  type(box, VEIL, "100");
  assert.deepEqual(box.stores, []);
  assert.match(shownNumberNote(box.state, box.value) ?? "", /από 50 έως 95/);
  leave(box, VEIL);
  assert.deepEqual(box.stores, [95]);
  const kept = shownNumberNote(box.state, box.value) ?? "";
  assert.match(kept, /από 50 έως 95/);
  assert.match(kept, /κρατήθηκε το 95/);
});

test("UXF-35 M1 (required number, rating mode): «12» in a 0–5 box is not stored while typing, leaving keeps 5; the rating's decimal comma is read", () => {
  const rating: Mode = { min: 0, max: 5, step: 0.1, decimal: true, emptiable: true };
  const box = openBox(4);
  type(box, rating, "12");
  assert.deepEqual(box.stores, [], "no longer clamped on every keystroke");
  leave(box, rating);
  assert.deepEqual(box.stores, [5]);
  type(box, rating, "4,7");
  assert.deepEqual(box.stores, [5, 4.7]);
  type(box, rating, "abc");
  assert.match(shownNumberNote(box.state, box.value) ?? "", /Γράψτε έναν αριθμό/);
});

test("UXF-35 M1 (rating mode): an emptied box means «not filled in» and is reported once", () => {
  const rating: Mode = { min: 0, max: 5, step: 0.1, decimal: true, emptiable: true };
  const box = openBox(4.2);
  type(box, rating, "");
  assert.equal(box.emptied, 1);
});

test("UXF-35 M1 (advisory mode, a year or a duration): a number outside the range is kept and nothing moves it; an empty box clears the field", () => {
  const year: Mode = { min: 1900, max: 2100, step: 1, advisory: true, emptiable: true };
  const box = openBox(2015);
  type(box, year, "3000");
  assert.deepEqual(box.stores, [3000], "the site still accepts it: it is kept");
  leave(box, year);
  assert.deepEqual(box.stores, [3000], "leaving does not move it");
  type(box, year, "");
  assert.equal(box.emptied, 1);
  assert.equal(typingNumber("", true, year).kind, "wait", "text the browser cannot read only waits");
  assert.deepEqual(typingNumber("30.9", false, year), { kind: "store", value: 30 }, "a whole number");
});

test("AUD-09-e-003 (Greek thousands in a whole-number box): «1.234» and «12 500» are read as their digits with no note; «1.23» waits as before; a decimal box keeps «4.7»", () => {
  const count: Mode = { min: 0, step: 1, emptiable: true };
  assert.deepEqual(typingNumber("1.234", false, count), { kind: "store", value: 1234 });
  assert.deepEqual(typingNumber("12 500", false, count), { kind: "store", value: 12500 });
  assert.deepEqual(typingNumber("1.23", false, count), { kind: "wait", note: null }, "the same as before the change");
  assert.deepEqual(typingNumber("4.7", false, { min: 0, max: 5, step: 0.1, decimal: true }), { kind: "store", value: 4.7 });
  assert.deepEqual(leavingNumber("1.234", false, count), { store: null, note: null });
});

test("UXF-35 M1 (commit-on-leave mode, the crop boxes): typing «50» stores nothing until the box is left, and the 5 on the way is never stored", () => {
  const crop: Mode = { min: 5, max: 100, step: 1, commitOnLeave: true };
  const box = openBox(20);
  type(box, crop, "5");
  assert.deepEqual(box.stores, []);
  type(box, crop, "50");
  assert.deepEqual(box.stores, [], "nothing while typing");
  leave(box, crop);
  assert.deepEqual(box.stores, [50]);
});

test("UXF-35 M1 (commit-on-leave mode): a number outside the range is moved inside when the box is left, with a line naming the range", () => {
  const crop: Mode = { min: 5, max: 100, step: 1, commitOnLeave: true };
  const box = openBox(20);
  type(box, crop, "400");
  leave(box, crop);
  assert.deepEqual(box.stores, [100]);
  assert.match(shownNumberNote(box.state, box.value) ?? "", /από 5 έως 100/);
});

test("UXF-35 M1 (optional mode, the spacer height and position boxes): an emptied box stores nothing unless it means «not set»", () => {
  const spacer: Mode = { min: 0, step: 1 };
  const box = openBox(32);
  type(box, spacer, "");
  assert.deepEqual(box.stores, [], "no 0 written for an emptied box");
  assert.equal(box.emptied, 0);
  leave(box, spacer);
  assert.equal(shownNumberText(box.state, box.value, "32"), "32", "the stored value comes back on leaving");
  const position: Mode = { min: 0, max: 11, step: 1, emptiable: true };
  const placed = openBox(3);
  type(placed, position, "");
  assert.equal(placed.emptied, 1, "a position field becomes «not set»");
  type(placed, position, "50");
  assert.deepEqual(placed.stores, [], "50 columns is not stored; leaving moves it to 11");
  leave(placed, position);
  assert.deepEqual(placed.stores, [11]);
});

test("UXF-35 M1 (curve boxes, a decimal step): 0.5 is stored, 3 in a −1…2 box waits and leaving keeps 2", () => {
  const curve: Mode = { min: -1, max: 2, step: 0.01 };
  const box = openBox(0.25);
  type(box, curve, "0.5");
  assert.deepEqual(box.stores, [0.5]);
  type(box, curve, "3");
  assert.deepEqual(box.stores, [0.5]);
  leave(box, curve);
  assert.deepEqual(box.stores, [0.5, 2]);
});

test("UXF-35 M1: an undo (the document moves under the typed text) shows the document again, and the old line goes with it", () => {
  const box = openBox(70);
  type(box, VEIL, "100");
  assert.equal(shownNumberText(box.state, 70, "70"), "100");
  assert.equal(shownNumberText(box.state, 71, "71"), "71", "the document moved: the typed text is not trusted");
  assert.equal(shownNumberNote(box.state, 71), null);
});

test("UXF-35 L2: a number between two steps is not said to be out of range: leaving says it goes in steps, and a half-typed «35» waits without a warning", () => {
  const extra = { min: 0, max: 1000, step: 50 };
  assert.deepEqual(typingNumber("350", false, extra), { kind: "store", value: 350 });
  assert.deepEqual(typingNumber("35", false, extra), { kind: "wait", note: null });
  const outside = typingNumber("1050", false, extra);
  assert.equal(outside.kind, "wait");
  assert.match(outside.kind === "wait" ? (outside.note ?? "") : "", /από 0 έως 1000/);
  const snapped = leavingNumber("375", false, extra);
  assert.equal(snapped.store, 400);
  assert.equal(snapped.note, "Η τιμή 375 μπαίνει ανά 50· κρατήθηκε το 400.");
  assert.doesNotMatch(snapped.note ?? "", /εκτός ορίων|πρέπει/);
  const small = leavingNumber("3", false, extra);
  assert.equal(small.store, 0);
  assert.match(small.note ?? "", /ανά 50/);
  const clamped = leavingNumber("5000", false, extra);
  assert.equal(clamped.store, 1000);
  assert.match(clamped.note ?? "", /από 0 έως 1000/, "a number outside the range is told apart from one between steps");
  assert.deepEqual(leavingNumber("350", false, extra), { store: null, note: null });
});
