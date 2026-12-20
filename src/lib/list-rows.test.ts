import assert from "node:assert/strict";
import { test } from "node:test";
import { listRowKeys } from "@/lib/field-spec-helpers";
import { listInsert, listRowCommands, offeredRemoval, removedRowSentence, type RemovedRow } from "@/lib/list-rows";

/** Audit 37 B-5/B-6/B-7: row commands made once, keys that follow their row, and the «Αναίρεση» of a removal. */

type Row = { name: string };
const rows = (): Row[] => [{ name: "a" }, { name: "b" }, { name: "c" }];

/** A list held in a variable, as the editor holds it in its document. */
function heldList(start: Row[]) {
  const state = { rows: start, writes: 0 };
  const onChange = (next: Row[]) => {
    state.rows = next;
    state.writes += 1;
  };
  return { state, read: () => ({ rows: state.rows, onChange }) };
}

test("listInsert puts a row back where it was, kept inside the list", () => {
  const [a, b, c] = rows();
  assert.deepEqual(listInsert([a, c], 1, b), [a, b, c]);
  assert.deepEqual(listInsert([a, b], 0, c), [c, a, b]);
  assert.deepEqual(listInsert([a], 5, b), [a, b]);
  assert.deepEqual(listInsert([a], -2, b), [b, a]);
  const list = [a];
  listInsert(list, 0, b);
  assert.deepEqual(list, [a], "never changes the list it is given");
});

test("commands read the list as it is when they run, so one set serves every render", () => {
  const { state, read } = heldList(rows());
  const commands = listRowCommands(read);
  commands.update(0, { name: "A" });
  commands.update(1, { name: "B" });
  assert.deepEqual(state.rows.map((row) => row.name), ["A", "B", "c"], "the second edit kept the first");
  commands.move(0, 2);
  assert.deepEqual(state.rows.map((row) => row.name), ["B", "c", "A"]);
  commands.remove(0);
  assert.deepEqual(state.rows.map((row) => row.name), ["c", "A"]);
});

test("an edited, moved or removed row keeps its key, so its DOM and focus follow it (B-5)", () => {
  const { state, read } = heldList(rows());
  const before = listRowKeys(state.rows);
  const commands = listRowCommands(read);
  commands.update(1, { name: "B" });
  assert.deepEqual(listRowKeys(state.rows), before);
  commands.move(1, 0);
  assert.deepEqual(listRowKeys(state.rows), [before[1], before[0], before[2]]);
  commands.remove(1);
  assert.deepEqual(listRowKeys(state.rows), [before[1], before[2]]);
});

test("a move outside the list or a removal of a row that is gone writes nothing", () => {
  const { state, read } = heldList(rows());
  const commands = listRowCommands(read);
  commands.move(0, -1);
  commands.move(2, 3);
  commands.move(1, 1);
  commands.remove(7);
  commands.update(-1, { name: "x" });
  assert.equal(state.writes, 0);
});

test("the events hear of a move and of a removal with the row and the list it left", () => {
  const { state, read } = heldList(rows());
  const heard: unknown[] = [];
  const commands = listRowCommands(read, {
    moved: (from, to) => heard.push(["moved", from, to]),
    removed: (index, row, next) => heard.push(["removed", index, row.name, next === state.rows]),
  });
  commands.move(0, 1);
  commands.remove(2);
  assert.deepEqual(heard, [
    ["moved", 0, 1],
    ["removed", 2, "c", true],
  ]);
});

test("«Αναίρεση» is offered only while the list is the one the removal left (B-6)", () => {
  const { state, read } = heldList(rows());
  let removed: RemovedRow<Row> | null = null;
  const commands = listRowCommands(read, {
    removed: (index, row, next) => (removed = { row, index, label: `Γραμμή ${index + 1}`, after: next }),
  });
  const original = state.rows;
  commands.remove(1);
  const offer = offeredRemoval(removed, state.rows);
  assert.ok(offer);
  assert.equal(removedRowSentence(offer.label), "Αφαιρέθηκε: Γραμμή 2.");
  // «Αναίρεση»: the same object comes back in its place, with its key.
  const restored = listInsert(state.rows, offer.index, offer.row);
  assert.deepEqual(listRowKeys(restored), listRowKeys(original));
  // Any later change of the list (or the editor's own undo) withdraws the offer.
  commands.update(0, { name: "A" });
  assert.equal(offeredRemoval(removed, state.rows), null);
  assert.equal(offeredRemoval(removed, original), null);
  assert.equal(offeredRemoval(null, state.rows), null);
});

test("SITE-04: the offer stays while the list is rebuilt with the same rows, and goes once a row differs", () => {
  const removed: RemovedRow<Row> = { row: { name: "b" }, index: 1, label: "Γραμμή 2", after: [{ name: "a" }, { name: "c" }] };
  const rebuilt = [{ name: "a" }, { name: "c" }];
  assert.equal(offeredRemoval(removed, rebuilt), removed, "a copy with the same content");
  assert.equal(offeredRemoval(removed, [{ name: "a" }, { name: "C" }]), null, "one row edited");
  assert.equal(offeredRemoval(removed, [{ name: "a" }]), null, "a row gone");
  assert.equal(offeredRemoval(removed, [{ name: "a" }, { name: "c" }, { name: "d" }]), null, "a row added");
});
