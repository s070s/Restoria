import assert from "node:assert/strict";
import { test } from "node:test";
import { closedMenu, isMenuOpen, menuKey, openMenu, type MenuModel, type MenuState } from "./menu-nav";

/** The editor's menubar, trimmed: Αρχείο, Επεξεργασία (section items disabled), Προβολή (radios + a checkbox), and an empty menu. */
const BAR: MenuModel = {
  bar: true,
  tops: ["Αρχείο", "Επεξεργασία", "Προβολή", "Κενό"],
  menus: [
    [{ label: "Νέος ιστότοπος…" }, { label: "Άνοιγμα…" }, { label: "Αποθήκευση" }, { label: "Κλείσιμο" }],
    [
      { label: "Αναίρεση" },
      { label: "Επανάληψη" },
      { label: "Δημιουργία αντιγράφου ενότητας", disabled: true },
      { label: "Διαγραφή ενότητας", disabled: true },
    ],
    [
      { label: "Υπολογιστής", kind: "radio" },
      { label: "Tablet", kind: "radio" },
      { label: "Κινητό", kind: "radio" },
      { label: "Περιγράμματα ενοτήτων", kind: "checkbox" },
    ],
    [],
  ],
};

/** An outline row's handle: a lone menu button. */
const HANDLE: MenuModel = {
  bar: false,
  tops: ["Ενέργειες ενότητας 1: Υπηρεσίες"],
  menus: [[{ label: "Μετακίνηση πάνω", disabled: true }, { label: "Μετακίνηση κάτω" }, { label: "Διαγραφή" }]],
};

/** The result of pressing `keys` one after the other from `state`. */
function press(state: MenuState, keys: string[], model = BAR) {
  let result = menuKey(state, keys[0], model);
  for (const key of keys.slice(1)) result = menuKey(result.state, key, model);
  return result;
}

test("closed menubar: ←/→ move the roving tab stop between top items, wrapping; Home/End", () => {
  assert.deepEqual(menuKey(closedMenu(0), "ArrowRight", BAR), { state: closedMenu(1), activate: null, focus: "top", handled: true });
  assert.deepEqual(menuKey(closedMenu(0), "ArrowLeft", BAR).state, closedMenu(3));
  assert.deepEqual(menuKey(closedMenu(3), "ArrowRight", BAR).state, closedMenu(0));
  assert.deepEqual(menuKey(closedMenu(2), "Home", BAR).state, closedMenu(0));
  assert.deepEqual(menuKey(closedMenu(0), "End", BAR).state, closedMenu(3));
});

test("closed: ↓, Enter and Space open on the first item, ↑ on the last; an empty menu stays closed", () => {
  for (const key of ["ArrowDown", "Enter", " "]) {
    const opened = menuKey(closedMenu(1), key, BAR);
    assert.deepEqual(opened.state, { top: 1, item: 0 }, key);
    assert.equal(opened.focus, "item");
    assert.equal(opened.handled, true);
  }
  assert.deepEqual(menuKey(closedMenu(1), "ArrowUp", BAR).state, { top: 1, item: 3 });
  const empty = menuKey(closedMenu(3), "ArrowDown", BAR);
  assert.deepEqual(empty.state, closedMenu(3));
  assert.equal(empty.focus, "top");
  assert.equal(isMenuOpen(openMenu(BAR, 3)), false);
});

test("closed: a letter jumps to the next top item starting with it (accents and case ignored); other keys pass", () => {
  assert.deepEqual(menuKey(closedMenu(0), "π", BAR).state, closedMenu(2));
  assert.deepEqual(menuKey(closedMenu(0), "Ε", BAR).state, closedMenu(1));
  assert.deepEqual(menuKey(closedMenu(1), "ε", BAR).state, closedMenu(1), "wraps back to itself when it is the only match");
  assert.equal(menuKey(closedMenu(0), "ω", BAR).handled, true, "no match: consumed, nothing moves");
  assert.equal(menuKey(closedMenu(0), "Tab", BAR).handled, false);
  assert.equal(menuKey(closedMenu(0), "Escape", BAR).handled, false);
});

test("open: ↑/↓ wrap, Home/End, and disabled items stay focusable", () => {
  const open = { top: 1, item: 0 };
  assert.deepEqual(menuKey(open, "ArrowDown", BAR).state, { top: 1, item: 1 });
  assert.deepEqual(menuKey(open, "ArrowUp", BAR).state, { top: 1, item: 3 }, "wraps to the last");
  assert.deepEqual(menuKey({ top: 1, item: 3 }, "ArrowDown", BAR).state, { top: 1, item: 0 }, "wraps to the first");
  assert.deepEqual(press(open, ["ArrowDown", "ArrowDown"]).state, { top: 1, item: 2 }, "onto a disabled item");
  assert.deepEqual(menuKey({ top: 1, item: 2 }, "Home", BAR).state, { top: 1, item: 0 });
  assert.deepEqual(menuKey(open, "End", BAR).state, { top: 1, item: 3 });
});

test("open: Enter activates and closes onto the top item; a disabled item does nothing", () => {
  const run = menuKey({ top: 0, item: 2 }, "Enter", BAR);
  assert.deepEqual(run, { state: closedMenu(0), activate: { top: 0, item: 2 }, focus: "top", handled: true });
  const space = menuKey({ top: 0, item: 1 }, " ", BAR);
  assert.deepEqual(space.activate, { top: 0, item: 1 });
  assert.deepEqual(space.state, closedMenu(0));
  for (const key of ["Enter", " "]) {
    const disabled = menuKey({ top: 1, item: 2 }, key, BAR);
    assert.deepEqual(disabled, { state: { top: 1, item: 2 }, activate: null, focus: "item", handled: true }, key);
  }
});

test("open: Space toggles a radio or checkbox item and leaves the menu open; Enter closes it", () => {
  const toggle = menuKey({ top: 2, item: 3 }, " ", BAR);
  assert.deepEqual(toggle, { state: { top: 2, item: 3 }, activate: { top: 2, item: 3 }, focus: "item", handled: true });
  const radio = menuKey({ top: 2, item: 1 }, " ", BAR);
  assert.deepEqual(radio.state, { top: 2, item: 1 });
  assert.deepEqual(radio.activate, { top: 2, item: 1 });
  assert.deepEqual(menuKey({ top: 2, item: 1 }, "Enter", BAR).state, closedMenu(2));
});

test("open: Esc closes onto the top item; Tab closes and lets the browser move focus", () => {
  assert.deepEqual(menuKey({ top: 2, item: 1 }, "Escape", BAR), { state: closedMenu(2), activate: null, focus: "top", handled: true });
  assert.deepEqual(menuKey({ top: 2, item: 1 }, "Tab", BAR), { state: closedMenu(2), activate: null, focus: "none", handled: false });
});

test("open menubar: ←/→ close it and open the neighbour on its first item (wrapping); an empty neighbour stays closed", () => {
  assert.deepEqual(menuKey({ top: 0, item: 2 }, "ArrowRight", BAR).state, { top: 1, item: 0 });
  assert.deepEqual(menuKey({ top: 0, item: 2 }, "ArrowLeft", BAR).state, closedMenu(3));
  assert.equal(menuKey({ top: 0, item: 2 }, "ArrowLeft", BAR).focus, "top");
  assert.deepEqual(menuKey({ top: 2, item: 0 }, "ArrowRight", BAR).state, closedMenu(3));
  assert.deepEqual(menuKey({ top: 1, item: 1 }, "ArrowLeft", BAR).state, { top: 0, item: 0 });
});

test("open: a letter jumps to the next item starting with it, from the current one", () => {
  assert.deepEqual(menuKey({ top: 0, item: 0 }, "α", BAR).state, { top: 0, item: 1 });
  assert.deepEqual(menuKey({ top: 0, item: 1 }, "α", BAR).state, { top: 0, item: 2 });
  assert.deepEqual(menuKey({ top: 0, item: 2 }, "Α", BAR).state, { top: 0, item: 1 }, "wraps");
  assert.deepEqual(menuKey({ top: 1, item: 0 }, "δ", BAR).state, { top: 1, item: 2 }, "disabled items are reachable");
  assert.deepEqual(menuKey({ top: 2, item: 0 }, "t", BAR).state, { top: 2, item: 1 });
  assert.equal(menuKey({ top: 0, item: 0 }, "Shift", BAR).handled, false);
});

test("a lone menu button: ↓/Enter/Space open on the first item, ↑ on the last; ←/→ do nothing", () => {
  assert.deepEqual(menuKey(closedMenu(), "Enter", HANDLE).state, { top: 0, item: 0 });
  assert.deepEqual(menuKey(closedMenu(), "ArrowUp", HANDLE).state, { top: 0, item: 2 });
  assert.equal(menuKey(closedMenu(), "ArrowRight", HANDLE).handled, false);
  assert.equal(menuKey(closedMenu(), "Home", HANDLE).handled, false);
  assert.equal(menuKey(closedMenu(), "μ", HANDLE).handled, false, "no typeahead on the button itself");
  const open = { top: 0, item: 1 };
  assert.deepEqual(menuKey(open, "ArrowRight", HANDLE), { state: open, activate: null, focus: "item", handled: false });
  assert.deepEqual(menuKey(open, "Enter", HANDLE).activate, { top: 0, item: 1 });
  assert.deepEqual(menuKey(open, "Escape", HANDLE).state, closedMenu());
  assert.equal(menuKey({ top: 0, item: 0 }, "Enter", HANDLE).activate, null, "«Μετακίνηση πάνω» on the first row is disabled");
});
