import { foldText } from "@/lib/text-fold";

/**
 * The keyboard behaviour of the editor's menus, as a pure state machine (plan 34, DESIGN §4.2), following the
 * WAI-ARIA APG «Menubar» and «Menu Button» patterns. `src/app/admin/menubar.tsx` renders the menu buttons
 * («Περισσότερα», the outline handles) from the state this returns and moves focus where it says; nothing here
 * touches the DOM. The menubar half (`bar: true`) has no screen since plan 62 Phase 5; its rules stay tested.
 *
 * - Closed, focus on a top item: ←/→ move between top items (wrapping), Home/End the first/last; ↓, Enter or
 *   Space open its menu on the first item, ↑ on the last; a letter jumps to the next top item starting with it.
 * - Open: ↑/↓ move (wrapping), Home/End; a letter jumps to the next item starting with it (accents and case
 *   ignored); Enter activates and closes; Space does too, except on a radio or checkbox item, which it
 *   toggles and leaves the menu open; Esc closes and returns focus to the top item; Tab closes and lets the
 *   browser move focus on; ←/→ (menubar only) close it and open the neighbour's menu on its first item.
 * - Disabled items (`aria-disabled="true"`) stay focusable — the APG way, so a keyboard user can still read
 *   them — and activating one does nothing.
 * - Roving tab stop: only the current top item is in the tab order (`rovingTabIndex`).
 */

export type MenuItemKind = "item" | "radio" | "checkbox";

interface MenuItemInfo {
  /** The visible name; its first letter is the typeahead target. */
  label: string;
  disabled?: boolean;
  /** `menuitem` (default), `menuitemradio` or `menuitemcheckbox`. */
  kind?: MenuItemKind;
}

export interface MenuModel {
  /** The top items' names (a lone menu button: one entry, its own name). */
  tops: readonly string[];
  /** Each top item's menu. */
  menus: readonly (readonly MenuItemInfo[])[];
  /** `true` for a menubar (←/→ between top items); `false` for a lone menu button. */
  bar: boolean;
}

export interface MenuState {
  /** The top item holding the roving tab stop (always 0 for a lone menu button). */
  top: number;
  /** The focused item of the open menu, or −1 while it is closed. */
  item: number;
}

interface MenuKeyResult {
  state: MenuState;
  /** The item to run (`menus[top][item]`), or `null`. */
  activate: { top: number; item: number } | null;
  /** Where focus goes next: the top item `state.top`, the open menu's item `state.item`, or nowhere (Tab: the browser moves it). */
  focus: "top" | "item" | "none";
  /** Whether the key was consumed (`preventDefault`). */
  handled: boolean;
}

/** A closed menubar (or menu button) whose tab stop is on top item `top`. */
export function closedMenu(top = 0): MenuState {
  return { top, item: -1 };
}

export function isMenuOpen(state: MenuState): boolean {
  return state.item >= 0;
}

/** Top item `top`'s menu opened on its first or last item; stays closed when that menu is empty. */
export function openMenu(model: MenuModel, top: number, at: "first" | "last" = "first"): MenuState {
  const count = model.menus[top]?.length ?? 0;
  if (count === 0) return closedMenu(top);
  return { top, item: at === "first" ? 0 : count - 1 };
}

function wrap(index: number, count: number): number {
  return ((index % count) + count) % count;
}

/** The next name after `from` (wrapping) whose folded text starts with the folded `char`, or −1. */
function typeahead(names: readonly string[], from: number, char: string): number {
  const wanted = foldText(char);
  if (!wanted) return -1;
  for (let step = 1; step <= names.length; step++) {
    const index = wrap(from + step, names.length);
    if (foldText(names[index]).startsWith(wanted)) return index;
  }
  return -1;
}

function isCharacter(key: string): boolean {
  return key.length === 1 && key !== " ";
}

function result(state: MenuState, focus: MenuKeyResult["focus"], handled = true, activate: MenuKeyResult["activate"] = null): MenuKeyResult {
  return { state, activate, focus, handled };
}

/** What `key` (a `KeyboardEvent.key`) does in `state` — see the file comment. */
export function menuKey(state: MenuState, key: string, model: MenuModel): MenuKeyResult {
  const tops = model.tops.length;
  if (!isMenuOpen(state)) {
    switch (key) {
      case "ArrowRight":
      case "ArrowLeft":
        if (!model.bar || tops === 0) return result(state, "top", false);
        return result(closedMenu(wrap(state.top + (key === "ArrowRight" ? 1 : -1), tops)), "top");
      case "Home":
      case "End":
        if (!model.bar || tops === 0) return result(state, "top", false);
        return result(closedMenu(key === "Home" ? 0 : tops - 1), "top");
      case "ArrowDown":
      case "Enter":
      case " ": {
        const opened = openMenu(model, state.top, "first");
        return result(opened, isMenuOpen(opened) ? "item" : "top");
      }
      case "ArrowUp": {
        const opened = openMenu(model, state.top, "last");
        return result(opened, isMenuOpen(opened) ? "item" : "top");
      }
      default: {
        if (!model.bar || !isCharacter(key)) return result(state, "top", false);
        const index = typeahead(model.tops, state.top, key);
        return index < 0 ? result(state, "top") : result(closedMenu(index), "top");
      }
    }
  }

  const items = model.menus[state.top] ?? [];
  const count = items.length;
  if (count === 0) return result(closedMenu(state.top), "top");
  const current = items[state.item];
  switch (key) {
    case "ArrowDown":
    case "ArrowUp":
      return result({ top: state.top, item: wrap(state.item + (key === "ArrowDown" ? 1 : -1), count) }, "item");
    case "Home":
    case "End":
      return result({ top: state.top, item: key === "Home" ? 0 : count - 1 }, "item");
    case "ArrowRight":
    case "ArrowLeft":
      if (!model.bar || tops === 0) return result(state, "item", false);
      {
        const opened = openMenu(model, wrap(state.top + (key === "ArrowRight" ? 1 : -1), tops), "first");
        return result(opened, isMenuOpen(opened) ? "item" : "top");
      }
    case "Escape":
      return result(closedMenu(state.top), "top");
    case "Tab":
      return result(closedMenu(state.top), "none", false);
    case "Enter":
    case " ": {
      if (!current || current.disabled) return result(state, "item");
      const target = { top: state.top, item: state.item };
      const toggles = current.kind === "radio" || current.kind === "checkbox";
      if (key === " " && toggles) return result(state, "item", true, target);
      return result(closedMenu(state.top), "top", true, target);
    }
    default: {
      if (!isCharacter(key)) return result(state, "item", false);
      const index = typeahead(
        items.map((entry) => entry.label),
        state.item,
        key,
      );
      return index < 0 ? result(state, "item") : result({ top: state.top, item: index }, "item");
    }
  }
}
