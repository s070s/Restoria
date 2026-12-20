import { readStorage, writeStorage } from "./safe-storage";

/**
 * The editor's and the dashboard's light/dark choice (plan 62 Phase 5): «system» follows the computer's setting,
 * «light» and «dark» are the Owner's own choice from the theme switch. The choice is one attribute on `<html>`
 * (`data-theme`), which `ADMIN_TOKENS_CSS` (`admin-palette.ts`) reads; «system» removes it.
 *
 * Remembered in `localStorage` on this computer (the dashboard and the editor share one origin). Storage that
 * throws (blocked site data) is handled by `safe-storage.ts`, so a read never breaks a page: it answers «system».
 */

export type AdminTheme = "system" | "light" | "dark";

/** Where the choice is remembered (the same prefix as the interface language's key). */
export const ADMIN_THEME_KEY = "restoria-admin:theme";

const DEFAULT_THEME: AdminTheme = "system";

/** The `<html>` attribute the tokens' stylesheet reads. */
const THEME_ATTRIBUTE = "data-theme";

export function isAdminTheme(value: unknown): value is AdminTheme {
  return value === "system" || value === "light" || value === "dark";
}

/** The remembered choice, or «system» when none is saved, it is not a known value, or storage is unavailable. */
export function readAdminTheme(): AdminTheme {
  if (typeof window === "undefined") return DEFAULT_THEME;
  const stored = readStorage("local", ADMIN_THEME_KEY);
  return isAdminTheme(stored) ? stored : DEFAULT_THEME;
}

/** Remembers the choice on this computer (never throws). */
export function storeAdminTheme(theme: AdminTheme): void {
  if (typeof window === "undefined") return;
  writeStorage("local", ADMIN_THEME_KEY, theme);
}

/** Sets `<html data-theme>` for a manual choice, or removes it so the system setting decides. */
export function applyAdminTheme(theme: AdminTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme === DEFAULT_THEME) root.removeAttribute(THEME_ATTRIBUTE);
  else root.setAttribute(THEME_ATTRIBUTE, theme);
}

/**
 * The theme a one-button switch moves to: the opposite of what is shown now. A choice that matches the system
 * setting is stored as «system», so a later change of the system setting is followed again.
 */
export function nextAdminTheme(shownDark: boolean, systemDark: boolean): AdminTheme {
  const wantDark = !shownDark;
  if (wantDark === systemDark) return DEFAULT_THEME;
  return wantDark ? "dark" : "light";
}

/**
 * An inline script for `<head>` that applies the remembered choice before the first paint, so a dark choice never
 * flashes light. Plain ES5 in one line, wrapped in try/catch: storage may throw, and a failure leaves «system».
 */
export const ADMIN_THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(ADMIN_THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.setAttribute("${THEME_ATTRIBUTE}",t)}catch(e){}`;
