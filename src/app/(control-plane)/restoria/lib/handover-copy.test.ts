import assert from "node:assert/strict";
import { test } from "node:test";
import type { HandoverGroup, HandoverState, HandoverStep } from "./handover";
import { groupButtonLabel, groupCounts, ringHeadline, ringShare, startingGroup } from "./handover-copy";

/** «Οδηγός παράδοσης…» as a side sheet (plan 62 Phase 5, D4): the ring, the group counts, the group it opens on. */

const step = (id: string, group: HandoverGroup, state: HandoverState): HandoverStep => ({
  id,
  group,
  title: id,
  actor: "you",
  state,
  checked: false,
  detail: "",
  minutes: 0,
});

const STEPS = [
  step("a", "now", "done"),
  step("b", "now", "done"),
  step("c", "afterDomain", "done"),
  step("d", "afterDomain", "needs_you"),
  step("e", "later", "automatic"),
];

test("each group counts its done steps; the buttons read «Τώρα 2/2»", () => {
  assert.deepEqual(groupCounts(STEPS), [
    { group: "now", done: 2, total: 2 },
    { group: "afterDomain", done: 1, total: 2 },
    { group: "later", done: 0, total: 1 },
  ]);
  assert.equal(groupButtonLabel(groupCounts(STEPS)[0]), "Τώρα 2/2");
  assert.deepEqual(
    groupCounts(STEPS.filter((item) => item.group !== "later")).map((count) => count.group),
    ["now", "afterDomain"],
    "a group without steps has no button",
  );
});

test("the sheet opens on the first group with a step still open", () => {
  assert.equal(startingGroup(STEPS), "afterDomain");
  assert.equal(startingGroup(STEPS.map((item) => ({ ...item, state: "done" as const }))), "now", "all done: the first group");
  assert.equal(startingGroup([]), "now");
});

test("the ring: «Έγιναν 3 από 5», filled as far", () => {
  assert.equal(ringHeadline(STEPS), "Έγιναν 3 από 5");
  assert.equal(ringShare(STEPS), 3 / 5);
  assert.equal(ringShare([]), 0);
});
