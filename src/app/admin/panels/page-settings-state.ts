"use client";

import { useSyncExternalStore } from "react";

/**
 * Which page's own settings the inspector shows (plan 62 Phase 5): «Ρυθμίσεις σελίδας» in a page tab's menu, the
 * command search or a «Μετάβαση» to a page field opens them; a section chosen meanwhile takes the inspector, and
 * «Κλείσιμο» closes them. One small store instead of shell state, so the page tabs, the inspector and the command
 * search reach it without a new prop on every panel. One editor per browser tab, so one value is enough.
 */
let openSlug: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The page whose settings are open right now, or null (`usePageSettingsSlug`'s value, for code that is not a component). */
export function snapshot() {
  return openSlug;
}

/** The server render has no open page settings. */
function serverSnapshot() {
  return null;
}

/** Shows page `slug`'s own settings in the inspector (the caller makes `slug` the active page). */
export function openPageSettings(slug: string) {
  if (openSlug === slug) return;
  openSlug = slug;
  emit();
}

/** Hides the page settings (the inspector closes unless a section is selected). */
export function closePageSettings() {
  if (openSlug === null) return;
  openSlug = null;
  emit();
}

/**
 * The editor now stands on page `slug` (null: on none): settings left open for another page close, so leaving a page
 * and coming back does not reopen them by themselves. Settings opened for `slug` itself stay.
 */
export function keepPageSettingsFor(slug: string | null) {
  if (openSlug !== slug) closePageSettings();
}

/** The page whose settings are open, or null. */
export function usePageSettingsSlug(): string | null {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
