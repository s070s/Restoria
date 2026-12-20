import assert from "node:assert/strict";
import { test } from "node:test";
import { CLOSE_DELAY_MS, MENU_CLOSED, menuReducer, OPEN_DELAY_MS, type MenuEvent, type MenuState } from "@/lib/nav-menu";

const run = (events: MenuEvent[], from: MenuState = MENU_CLOSED) => events.reduce(menuReducer, from);
const open = (key: string, openedBy: "hover" | "click"): MenuState => ({ openKey: key, openedBy });

test("the intent delays are the measured ones", () => {
  assert.deepEqual([OPEN_DELAY_MS, CLOSE_DELAY_MS], [90, 220]);
});

test("a click opens a group, and the next click closes it", () => {
  assert.deepEqual(run([{ type: "toggle", key: "a" }]), open("a", "click"));
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "toggle", key: "a" }]), MENU_CLOSED);
});

test("only one group is open at a time, whoever opened it", () => {
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "toggle", key: "b" }]), open("b", "click"));
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "hover-open", key: "b" }]), open("b", "hover"));
  assert.deepEqual(run([{ type: "hover-open", key: "a" }, { type: "open", key: "b" }]), open("b", "click"));
});

test("hover opens a group and hover-out closes it — but only a group that hover opened", () => {
  assert.deepEqual(run([{ type: "hover-open", key: "a" }]), open("a", "hover"));
  assert.deepEqual(run([{ type: "hover-open", key: "a" }, { type: "hover-close", key: "a" }]), MENU_CLOSED);
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "hover-close", key: "a" }]), open("a", "click"), "a click-opened group ignores hover-out");
  assert.deepEqual(run([{ type: "hover-open", key: "a" }, { type: "hover-close", key: "b" }]), open("a", "hover"), "hover-out of ANOTHER group changes nothing");
});

test("a click on a group the mouse already opened PINS it; the next click closes it, and hover-out no longer does", () => {
  const pinned = run([{ type: "hover-open", key: "a" }, { type: "toggle", key: "a" }]);
  assert.deepEqual(pinned, open("a", "click"));
  assert.deepEqual(menuReducer(pinned, { type: "hover-close", key: "a" }), pinned);
  assert.deepEqual(menuReducer(pinned, { type: "toggle", key: "a" }), MENU_CLOSED);
});

test("hover-open on the group that is already open changes nothing (a click-opened group is not demoted to hover)", () => {
  const state = open("a", "click");
  assert.equal(menuReducer(state, { type: "hover-open", key: "a" }), state);
});

test("ArrowDown opens (as a click-opened group) and is idempotent", () => {
  const state = menuReducer(MENU_CLOSED, { type: "open", key: "a" });
  assert.deepEqual(state, open("a", "click"));
  assert.equal(menuReducer(state, { type: "open", key: "a" }), state);
});

test("close: Escape / focus-left name the group and only close it if it is the open one; outside / navigation close whatever is open", () => {
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "close", key: "a" }]), MENU_CLOSED);
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "close", key: "b" }]), open("a", "click"), "group b losing focus must not close group a");
  assert.deepEqual(run([{ type: "toggle", key: "a" }, { type: "close" }]), MENU_CLOSED);
  assert.deepEqual(run([{ type: "hover-open", key: "a" }, { type: "close" }]), MENU_CLOSED);
});

test("closing a closed menu returns the same state object (no re-render)", () => {
  assert.equal(menuReducer(MENU_CLOSED, { type: "close" }), MENU_CLOSED);
  assert.equal(menuReducer(MENU_CLOSED, { type: "close", key: "a" }), MENU_CLOSED);
  assert.equal(menuReducer(MENU_CLOSED, { type: "hover-close", key: "a" }), MENU_CLOSED);
});
