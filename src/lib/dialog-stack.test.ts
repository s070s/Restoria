import assert from "node:assert/strict";
import { test } from "node:test";
import { DialogStack, openDialogElement, type EscapeKeyEvent, type EscapeLayer } from "./dialog-stack";

/** A layer that records that it was closed. */
function layer(name: string, closed: string[]): EscapeLayer {
  return { close: () => closed.push(name) };
}

/** An Esc key press: `prevented` says whether an inner control already handled it. */
function escapeKey(prevented = false): EscapeKeyEvent & { prevented: boolean } {
  const event = {
    key: "Escape",
    defaultPrevented: prevented,
    prevented,
    preventDefault() {
      event.prevented = true;
    },
  };
  return event;
}

test("Esc closes only the top layer: a dialog over the settings sheet, then the sheet", () => {
  const closed: string[] = [];
  const stack = new DialogStack();
  stack.push(layer("sheet", closed));
  const removeDialog = stack.push(layer("dialog", closed));

  const first = escapeKey();
  stack.onKeyDown(first);
  assert.deepEqual(closed, ["dialog"]);
  // The browser default is prevented, or the <dialog> under the top one would also fire `cancel` and close.
  assert.equal(first.prevented, true);

  removeDialog();
  stack.onKeyDown(escapeKey());
  assert.deepEqual(closed, ["dialog", "sheet"]);
});

test("an inline image picker is not a layer: an Esc it handled itself (preventDefault) leaves the sheet open", () => {
  const closed: string[] = [];
  const stack = new DialogStack();
  stack.push(layer("sheet", closed));
  // The picker's own keydown handler closes it and prevents the Esc, so the stack's document listener ignores it.
  stack.onKeyDown(escapeKey(true));
  assert.deepEqual(closed, []);
  // An Esc elsewhere reaches the sheet, never the picker.
  stack.onKeyDown(escapeKey());
  assert.deepEqual(closed, ["sheet"]);
});

test("a dialog opened over the outline popover takes the Esc; the popover answers the next one", () => {
  const closed: string[] = [];
  const stack = new DialogStack();
  stack.push(layer("popover", closed));
  const removeSearch = stack.push(layer("command search", closed));

  stack.onKeyDown(escapeKey());
  assert.deepEqual(closed, ["command search"], "the first Esc closes the search at once");

  removeSearch();
  stack.onKeyDown(escapeKey());
  assert.deepEqual(closed, ["command search", "popover"]);
});

test("an Esc an inner control already handled (the search's «empty the text first», an open menu) closes nothing", () => {
  const closed: string[] = [];
  const stack = new DialogStack();
  stack.push(layer("popover", closed));
  stack.onKeyDown(escapeKey(true));
  assert.deepEqual(closed, []);
});

test("keys other than Esc, and Esc with no layer open, are left alone", () => {
  const closed: string[] = [];
  const stack = new DialogStack();
  const enter = { ...escapeKey(), key: "Enter" };
  stack.push(layer("dialog", closed));
  stack.onKeyDown(enter);
  assert.deepEqual(closed, []);
  assert.equal(enter.prevented, false);

  const empty = new DialogStack();
  const press = escapeKey();
  empty.onKeyDown(press);
  assert.equal(press.prevented, false, "no layer: the default is not prevented");
  assert.equal(empty.escapeTop(), false);
});

test("a layer taken off from the middle leaves the others in order; taking it off twice is harmless", () => {
  const closed: string[] = [];
  const stack = new DialogStack();
  const removeBottom = stack.push(layer("bottom", closed));
  stack.push(layer("top", closed));
  removeBottom();
  removeBottom();
  assert.equal(stack.size, 1);
  stack.escapeTop();
  assert.deepEqual(closed, ["top"]);
});

test("isTop follows the order the layers opened in", () => {
  const stack = new DialogStack();
  const popover = layer("popover", []);
  const dialog = layer("dialog", []);
  stack.push(popover);
  assert.equal(stack.isTop(popover), true);
  const removeDialog = stack.push(dialog);
  assert.equal(stack.isTop(popover), false, "a press inside the dialog is not a press outside the popover");
  removeDialog();
  assert.equal(stack.isTop(popover), true);
});

test("the key listener is added with the first layer and removed with the last", () => {
  const calls: string[] = [];
  const stack = new DialogStack({ onFirst: () => calls.push("first"), onEmpty: () => calls.push("empty") });
  const removeA = stack.push(layer("a", []));
  const removeB = stack.push(layer("b", []));
  removeA();
  assert.deepEqual(calls, ["first"]);
  removeB();
  assert.deepEqual(calls, ["first", "empty"]);
});

/** A `<dialog>` that records how it was opened. */
function fakeDialog(): { calls: string[]; show(): void; showModal(): void } {
  const calls: string[] = [];
  return { calls, show: () => calls.push("show"), showModal: () => calls.push("showModal") };
}

test("UXF-14: a non-modal sheet is opened with show(), so the preview beside it is not made inert", () => {
  const sheet = fakeDialog();
  openDialogElement(sheet, false);
  assert.deepEqual(sheet.calls, ["show"], "never showModal(): that would inert the page and dim it");
});

test("UXF-14: every other dialog stays modal", () => {
  const dialog = fakeDialog();
  openDialogElement(dialog, true);
  assert.deepEqual(dialog.calls, ["showModal"]);
});
