/**
 * The browser's Back button while the open client has unsaved changes (UXF-03). A history entry the page pushed itself
 * takes the Back press, so the page stays and asks the question first. The entry copies the current history state:
 * Next.js reads its own markers from it and reloads the page when they are missing.
 */

export const BACK_GUARD_KEY = "restoriaLeaveGuard";

/** The parts of `window` used here, so a test can pass a fake. */
export interface GuardWindow {
  history: { state: unknown; pushState(state: unknown, unused: string, url?: string | URL | null): void };
  location: { href: string };
  addEventListener(type: "popstate", listener: () => void): void;
  removeEventListener(type: "popstate", listener: () => void): void;
}

function isGuardEntry(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as Record<string, unknown>)[BACK_GUARD_KEY] === true;
}

/** Puts the guard entry on top of the history unless it already is there. Returns whether it pushed one. */
export function armBackGuard(win: GuardWindow): boolean {
  if (isGuardEntry(win.history.state)) return false;
  const current = typeof win.history.state === "object" && win.history.state !== null ? win.history.state : {};
  win.history.pushState({ ...current, [BACK_GUARD_KEY]: true }, "", win.location.href);
  return true;
}

/** Calls `onBack` when Back took the guard entry away; returns the unsubscribe. */
export function watchBack(win: GuardWindow, onBack: () => void): () => void {
  const listener = () => {
    if (isGuardEntry(win.history.state)) return;
    onBack();
  };
  win.addEventListener("popstate", listener);
  return () => win.removeEventListener("popstate", listener);
}
