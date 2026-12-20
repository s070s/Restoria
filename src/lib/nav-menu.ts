/**
 * The state machine behind the desktop disclosure menu (`desktop-nav.tsx`): which group is open, and who
 * opened it. Pure, so the rules — one group at a time, a click on a hover-opened group PINS it instead of
 * closing it under the cursor, Escape / focus loss / an outside press / navigation close it — have plain
 * unit tests (`nav-menu.test.ts`); the component only turns DOM events (and two timers) into these events.
 */

/** How long a real mouse must rest on a group before it opens, and stay off it before it closes. */
export const OPEN_DELAY_MS = 90;
export const CLOSE_DELAY_MS = 220;

type MenuOpenedBy = "hover" | "click";

export interface MenuState {
  /** The open group's key, or null when every group is closed. */
  openKey: string | null;
  /** What opened it — a hover-opened menu also closes on hover-out; a click/keyboard-opened one does not. */
  openedBy: MenuOpenedBy | null;
}

export const MENU_CLOSED: MenuState = { openKey: null, openedBy: null };

export type MenuEvent =
  /** A mouse rested on the group for OPEN_DELAY_MS (touch and pen never hover). */
  | { type: "hover-open"; key: string }
  /** The mouse left the group for CLOSE_DELAY_MS. Ignored unless the group was opened by hover. */
  | { type: "hover-close"; key: string }
  /** Click / Enter / Space on the group's button: pin a hover-opened group, else open or close it. */
  | { type: "toggle"; key: string }
  /** ArrowDown on the button. */
  | { type: "open"; key: string }
  /** Escape, focus left the group (`key` given), a press outside the nav, or a route change (no `key`). */
  | { type: "close"; key?: string };

export function menuReducer(state: MenuState, event: MenuEvent): MenuState {
  switch (event.type) {
    case "hover-open":
      return state.openKey === event.key ? state : { openKey: event.key, openedBy: "hover" };
    case "hover-close":
      return state.openKey === event.key && state.openedBy === "hover" ? MENU_CLOSED : state;
    case "toggle":
      if (state.openKey !== event.key) return { openKey: event.key, openedBy: "click" };
      return state.openedBy === "hover" ? { openKey: event.key, openedBy: "click" } : MENU_CLOSED;
    case "open":
      return state.openKey === event.key && state.openedBy === "click" ? state : { openKey: event.key, openedBy: "click" };
    case "close":
      if (state.openKey === null) return state;
      return event.key === undefined || event.key === state.openKey ? MENU_CLOSED : state;
  }
}
