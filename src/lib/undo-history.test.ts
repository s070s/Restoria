import assert from "node:assert/strict";
import { test } from "node:test";
import { settleTyping, UndoHistory, type UndoTimers, type UndoView } from "@/app/admin/undo-stack";

/**
 * The editor's undo history (`src/app/admin/undo-stack.ts`) on a manual clock: one step per pause-separated
 * burst of edits, and an edit that changes nothing is no edit at all (audit 37, A-10).
 */

type Doc = { v: number };

function harness(initial: Doc) {
  const pending = new Map<number, () => void>();
  let nextId = 0;
  const timers: UndoTimers = {
    set: (fn) => {
      const id = nextId++;
      pending.set(id, fn);
      return id;
    },
    clear: (id) => pending.delete(id as number),
  };
  const views: UndoView<Doc>[] = [];
  const history = new UndoHistory<Doc>(initial, (view) => views.push(view), timers);
  /** The burst's pause runs out. */
  const pause = () => {
    for (const [id, fn] of [...pending]) {
      pending.delete(id);
      fn();
    }
  };
  return { history, views, pause, pending };
}

test("a burst of edits is one undo step once its pause runs out", () => {
  const { history, pause } = harness({ v: 0 });
  history.set({ v: 1 });
  history.set((prev) => ({ v: prev.v + 1 }));
  assert.deepEqual(history.view().content, { v: 2 });
  assert.equal(history.view().canUndo, true, "an edit in its pause can already be undone");
  pause();
  history.undo();
  assert.deepEqual(history.view().content, { v: 0 });
  assert.equal(history.view().canRedo, true);
  history.redo();
  assert.deepEqual(history.view().content, { v: 2 });
});

test("an edit that hands back the same document is ignored: no step, no timer, the redo list stays", () => {
  const first = { v: 1 };
  const { history, views, pause, pending } = harness({ v: 0 });
  history.set(first);
  pause();
  history.undo();
  assert.equal(history.view().canRedo, true);
  const before = views.length;
  const current = history.view().content;
  history.set(current);
  history.set((prev) => prev);
  assert.equal(views.length, before, "nothing was told to re-render");
  assert.equal(pending.size, 0, "no burst started");
  assert.equal(history.view().canRedo, true, "redo still brings the undone edit back");
  history.redo();
  assert.equal(history.view().content, first);
});

test("a command is its own step: the typing still in its pause is settled first", () => {
  const { history } = harness({ v: 0 });
  history.set({ v: 1 });
  history.settleBurst();
  history.set({ v: 2 });
  history.settleBurst();
  history.undo();
  assert.deepEqual(history.view().content, { v: 1 }, "undo takes back the command alone");
});

test("clear drops the history but keeps the document", () => {
  const { history, pending } = harness({ v: 0 });
  history.set({ v: 1 });
  history.clear();
  assert.equal(pending.size, 0);
  assert.deepEqual(history.view(), { content: { v: 1 }, canUndo: false, canRedo: false });
});

test("typing in one field is one step until the field is left, however slow (plan 41: «Unageo» undid to «Un»)", () => {
  const { history, pause } = harness({ v: 0 });
  const field = { name: "family" };
  history.set({ v: 1 }, field);
  history.set({ v: 2 }, field);
  assert.equal(history.isTypingIn(field), true);
  history.set({ v: 3 }, field);
  // The field's blur ends the step; the long idle timer is only a fallback.
  history.settleBurst();
  history.undo();
  assert.deepEqual(history.view().content, { v: 0 }, "back to before the first letter, not one letter");
  assert.equal(history.view().canUndo, false);
  pause();
  assert.equal(history.isTypingIn(field), false);
});

test("an edit from another field or a click after typing starts a step of its own", () => {
  const { history, pause } = harness({ v: 0 });
  const first = { name: "title" };
  const second = { name: "subtitle" };
  history.set({ v: 1 }, first);
  history.set({ v: 2 }, second);
  history.set({ v: 3 });
  pause();
  history.undo();
  assert.deepEqual(history.view().content, { v: 2 }, "the click");
  history.undo();
  assert.deepEqual(history.view().content, { v: 1 }, "the second field");
  history.undo();
  assert.deepEqual(history.view().content, { v: 0 }, "the first field");
});
test("a drag on the preview is one undo step, and a cancelled drag leaves none (plan 42)", () => {
  const { history } = harness({ v: 0 });
  const drag = {};
  history.set({ v: 1 }, drag);
  history.set({ v: 2 }, drag);
  history.set({ v: 3 }, drag);
  history.settleBurst();
  history.undo();
  assert.deepEqual(history.view().content, { v: 0 }, "the whole drag at once");

  const { history: second } = harness({ v: 0 });
  const cancelled = {};
  second.set({ v: 1 }, cancelled);
  second.set({ v: 2 }, cancelled);
  assert.equal(second.revertBurst({}), false, "another gesture's burst is not this one");
  assert.equal(second.revertBurst(cancelled), true);
  assert.deepEqual(second.view(), { content: { v: 0 }, canUndo: false, canRedo: false });
  assert.equal(second.revertBurst(cancelled), false, "nothing left to take back");
});

test("a rich text toolbar action is a step of its own between typing bursts (live test plan 42)", () => {
  const { history } = harness({ v: 0 });
  const field = { name: "text" };
  // `settleTyping(field)` sends an event the editor answers with exactly this: the field's typing step closes.
  const settleTyping = () => {
    if (history.isTypingIn(field)) history.settleBurst();
  };
  history.set({ v: 1 }, field);
  history.set({ v: 2 }, field);
  settleTyping();
  history.set({ v: 3 }, field); // «Έντονα»
  settleTyping();
  history.set({ v: 4 }, field);
  history.set({ v: 5 }, field);
  history.undo();
  assert.deepEqual(history.view().content, { v: 3 }, "the typing after the action");
  history.undo();
  assert.deepEqual(history.view().content, { v: 2 }, "the action alone");
  history.undo();
  assert.deepEqual(history.view().content, { v: 0 }, "the typing before it, as one step");
});

test("settleTyping announces itself on the field, so the editor's history can close that field's step", () => {
  const sent: Event[] = [];
  const field = { dispatchEvent: (event: Event) => sent.push(event) > 0 } as unknown as Element;
  settleTyping(field);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].bubbles, true);
});

test("UXF-12 L8: undo answers the document it stands at, so a caller can hand it to the saver at once", () => {
  const { history, pause } = harness({ v: 0 });
  history.set({ v: 1 });
  pause();
  assert.deepEqual(history.undo(), { v: 0 });
  // An edit still in its pause is stepped back from the same way.
  history.set({ v: 5 });
  assert.deepEqual(history.undo(), { v: 0 });
  // Nothing to take back: the document stays, and is answered.
  assert.deepEqual(history.undo(), { v: 0 });
});