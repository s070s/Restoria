import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DRAG_THRESHOLD_PX,
  dragThreshold,
  insertionIndex,
  insertionLineY,
  isDrag,
  TOUCH_DRAG_THRESHOLD_PX,
  moveAnnouncement,
  moveTarget,
  sectionAnnouncement,
  stepTarget,
  type RowBox,
  visibleStepTarget,
} from "./outline-dnd";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { visibleSectionIndices } from "./content-resolve";
import { parseContent } from "./schema";
import { sectionKey } from "./section-keys";
import { moveSection } from "./section-ops";

/** Three 40 px rows starting at y = 100, 4 px apart: middles at 120, 164, 208. */
const ROWS: RowBox[] = [
  { top: 100, height: 40 },
  { top: 144, height: 40 },
  { top: 188, height: 40 },
];

test("a press becomes a drag only past the threshold, on either axis", () => {
  assert.equal(DRAG_THRESHOLD_PX, 4);
  assert.equal(isDrag(0, 0), false);
  assert.equal(isDrag(3, -3), false);
  assert.equal(isDrag(0, 4), true);
  assert.equal(isDrag(-4, 0), true);
});

test("a finger or a pen needs 10 px: an unsteady tap on the handle still opens its menu", () => {
  assert.equal(TOUCH_DRAG_THRESHOLD_PX, 10);
  assert.equal(dragThreshold("mouse"), DRAG_THRESHOLD_PX);
  assert.equal(dragThreshold(""), DRAG_THRESHOLD_PX, "an unknown pointer type is treated as a mouse");
  assert.equal(dragThreshold("touch"), TOUCH_DRAG_THRESHOLD_PX);
  assert.equal(dragThreshold("pen"), TOUCH_DRAG_THRESHOLD_PX);
  assert.equal(isDrag(6, -9, dragThreshold("touch")), false, "a 5–9 px drift is a tap");
  assert.equal(isDrag(0, 10, dragThreshold("touch")), true);
  assert.equal(isDrag(-10, 0, dragThreshold("pen")), true);
});

test("insertionIndex: the gap above the first row whose middle is below the pointer", () => {
  assert.equal(insertionIndex(0, ROWS), 0, "above everything");
  assert.equal(insertionIndex(119, ROWS), 0);
  assert.equal(insertionIndex(120, ROWS), 1, "exactly on a middle goes below it");
  assert.equal(insertionIndex(163, ROWS), 1);
  assert.equal(insertionIndex(165, ROWS), 2);
  assert.equal(insertionIndex(208, ROWS), 3);
  assert.equal(insertionIndex(10_000, ROWS), 3, "below everything");
  assert.equal(insertionIndex(50, []), 0);
});

test("insertionLineY: the top of the row below the gap, or the bottom of the last row", () => {
  assert.equal(insertionLineY(0, ROWS), 100);
  assert.equal(insertionLineY(2, ROWS), 188);
  assert.equal(insertionLineY(3, ROWS), 228);
  assert.equal(insertionLineY(0, []), 0);
});

test("moveTarget: the gaps next to the dragged row are no move; the others land where the line was", () => {
  // Row 1 of 4 (gaps 0..4).
  assert.equal(moveTarget(1, 1), null);
  assert.equal(moveTarget(1, 2), null);
  assert.equal(moveTarget(1, 0), 0);
  assert.equal(moveTarget(1, 3), 2);
  assert.equal(moveTarget(1, 4), 3);
  assert.equal(moveTarget(0, 4), 3);
  assert.equal(moveTarget(3, 0), 0);
});

test("dropping into a gap and moving to moveTarget puts the row exactly at that gap", () => {
  const types = ["a", "b", "c", "d"];
  const page = {
    slug: "home",
    enabled: true,
    seo: null,
    nav: null,
    sections: types.map((type) => ({ type, props: {} })),
  };
  for (let from = 0; from < types.length; from++) {
    for (let gap = 0; gap <= types.length; gap++) {
      const to = moveTarget(from, gap);
      const expected = types.slice();
      expected.splice(gap, 0, types[from]);
      expected.splice(gap <= from ? from + 1 : from, 1);
      const moved = to === null ? page : moveSection(page, from, to);
      assert.deepEqual(
        moved.sections.map((entry) => ("type" in entry ? entry.type : "")),
        expected,
        `from ${from} into gap ${gap}`,
      );
    }
  }
});

test("stepTarget: up, down, to the start and to the end, null at that end already", () => {
  assert.equal(stepTarget(1, 4, "up"), 0);
  assert.equal(stepTarget(0, 4, "up"), null);
  assert.equal(stepTarget(2, 4, "down"), 3);
  assert.equal(stepTarget(3, 4, "down"), null);
  assert.equal(stepTarget(2, 4, "start"), 0);
  assert.equal(stepTarget(0, 4, "start"), null);
  assert.equal(stepTarget(1, 4, "end"), 3);
  assert.equal(stepTarget(3, 4, "end"), null);
  assert.equal(stepTarget(5, 4, "up"), null, "out of range");
  assert.equal(stepTarget(0, 1, "down"), null);
});

test("the live-region sentences count from 1 and name no key", () => {
  assert.equal(
    moveAnnouncement("Ελεύθερο κείμενο — Ιατρείο", 0, 2),
    "Η ενότητα «Ελεύθερο κείμενο — Ιατρείο» μετακινήθηκε από τη θέση 1 στη θέση 3.",
  );
  assert.equal(sectionAnnouncement("duplicated", "Υπηρεσίες"), "Η ενότητα «Υπηρεσίες» αντιγράφηκε.");
  assert.equal(sectionAnnouncement("hidden", "Υπηρεσίες"), "Η ενότητα «Υπηρεσίες» κρύφτηκε.");
  assert.equal(sectionAnnouncement("shown", "Υπηρεσίες"), "Η ενότητα «Υπηρεσίες» εμφανίζεται ξανά.");
  assert.equal(sectionAnnouncement("deleted", "Υπηρεσίες"), "Η ενότητα «Υπηρεσίες» διαγράφηκε.");
  assert.equal(sectionAnnouncement("inserted", "Συχνές ερωτήσεις", 1), "Η ενότητα «Συχνές ερωτήσεις» προστέθηκε στη θέση 2.");
  assert.equal(sectionAnnouncement("inserted", "Συχνές ερωτήσεις"), "Η ενότητα «Συχνές ερωτήσεις» προστέθηκε.");
  for (const sentence of [moveAnnouncement("x", 1, 2), sectionAnnouncement("deleted", "x")]) {
    assert.doesNotMatch(sentence, /Ctrl|Shift|Delete|⌘/);
  }
  // A block row's label quotes the block's name (and its text may quote too): one pair of quotes, never nested.
  const block = "Κοινή ενότητα «cta» (συγχρονισμένη) — Ο «Γιατρός» σας";
  assert.equal(
    moveAnnouncement(block, 2, 0),
    "Η ενότητα «Κοινή ενότητα cta (συγχρονισμένη) — Ο Γιατρός σας» μετακινήθηκε από τη θέση 3 στη θέση 1.",
  );
  for (const change of ["duplicated", "hidden", "shown", "deleted", "inserted"] as const) {
    const sentence = sectionAnnouncement(change, block, 0);
    assert.equal(sentence.match(/«/g)?.length, 1, sentence);
    assert.equal(sentence.match(/»/g)?.length, 1, sentence);
  }
});

test("visibleStepTarget: a move from the preview skips the hidden neighbours, so it always shows (EDITOR2-10)", () => {
  // Raw indices 0..4; 1 and 3 are hidden, so the preview draws 0, 2 and 4.
  const visible = [0, 2, 4];
  assert.equal(visibleStepTarget(2, visible, "up"), 0);
  assert.equal(visibleStepTarget(4, visible, "up"), 2, "past the hidden section 3");
  assert.equal(visibleStepTarget(0, visible, "up"), null, "first of the visible ones");
  assert.equal(visibleStepTarget(2, visible, "down"), 4);
  assert.equal(visibleStepTarget(4, visible, "down"), null, "last of the visible ones");
  assert.equal(visibleStepTarget(1, visible, "up"), 0, "a hidden section selected in the outline still has its neighbours");
  assert.equal(visibleStepTarget(1, visible, "down"), 2);
});

test("visibleStepTarget with the real page ops: the move changes what is drawn", () => {
  const doc = parseContent(JSON.parse(readFileSync(join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
  const page = structuredClone(doc.pages.find((candidate) => candidate.slug === "home")!);
  page.sections[1] = { ...page.sections[1], hidden: true };
  const drawnBefore = visibleSectionIndices(doc, page.sections).map((index) => sectionKey(page.sections[index]));
  const to = visibleStepTarget(2, visibleSectionIndices(doc, page.sections), "up");
  assert.equal(to, 0);
  const moved = moveSection(page, 2, to!);
  const drawnAfter = visibleSectionIndices(doc, moved.sections).map((index) => sectionKey(moved.sections[index]));
  assert.notDeepEqual(drawnAfter, drawnBefore);
  assert.deepEqual(drawnAfter.slice(0, 2), [drawnBefore[1], drawnBefore[0]], "the picked section is first of the drawn ones now");
  // One raw step would only have swapped it with the hidden section.
  const oneStep = moveSection(page, 2, 1);
  assert.deepEqual(visibleSectionIndices(doc, oneStep.sections).map((index) => sectionKey(oneStep.sections[index])), drawnBefore);
});
