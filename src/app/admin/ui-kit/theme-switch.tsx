"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { ADMIN_THEME_KEY, applyAdminTheme, nextAdminTheme, readAdminTheme, storeAdminTheme, type AdminTheme } from "@/lib/admin-theme";
import { ui } from "@/lib/ui-text";
import { Tooltip } from "./tooltip";

const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

/** Switches on this page, told when one of them chooses a theme. */
const listeners = new Set<() => void>();

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(SYSTEM_DARK_QUERY).matches;
}

/**
 * Follows a choice made on this page, in another tab (the `storage` event, which also re-applies it here) and a
 * change of the system setting.
 */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== ADMIN_THEME_KEY) return;
    applyAdminTheme(readAdminTheme());
    listener();
  };
  const query = typeof window.matchMedia === "function" ? window.matchMedia(SYSTEM_DARK_QUERY) : null;
  window.addEventListener("storage", onStorage);
  query?.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    query?.removeEventListener("change", listener);
  };
}

/** Whether the dark theme shows now: the remembered choice, else the system setting. One string, so React compares it. */
function shownDarkSnapshot(): string {
  const theme = readAdminTheme();
  const dark = theme === "system" ? systemPrefersDark() : theme === "dark";
  return dark ? "dark" : "light";
}

/** The server and the hydrating render know no choice (the boot script already set the page's colours). */
const serverSnapshot = (): string => "light";

function chooseTheme(theme: AdminTheme) {
  storeAdminTheme(theme);
  applyAdminTheme(theme);
  for (const listener of listeners) listener();
}

/** Whether the dark theme shows now, followed live (the switch below and «Περισσότερα» on a narrow task bar). */
export function useShownDarkTheme(): boolean {
  return useSyncExternalStore(subscribe, shownDarkSnapshot, serverSnapshot) === "dark";
}

/** Switches to the other theme than the one shown (`shownDark`). */
export function switchShownTheme(shownDark: boolean) {
  chooseTheme(nextAdminTheme(shownDark, systemPrefersDark()));
}

/**
 * One button that switches between the light and the dark theme (plan 62 Phase 5). It is pressed while the dark
 * theme shows; its tooltip says what a press does. A choice equal to the system's is remembered as «system», so a
 * later change of the system setting is followed again.
 */
export function ThemeSwitch({ className }: { className?: string }) {
  const shownDark = useShownDarkTheme();
  return (
    <Tooltip label={ui(shownDark ? "Φωτεινό θέμα" : "Σκούρο θέμα")}>
      <button
        type="button"
        className={className ? `kit-icon-button ${className}` : "kit-icon-button"}
        aria-label={ui("Σκούρο θέμα")}
        aria-pressed={shownDark}
        data-theme-switch=""
        onClick={() => switchShownTheme(shownDark)}
      >
        {shownDark ? <Sun aria-hidden="true" size={18} /> : <Moon aria-hidden="true" size={18} />}
      </button>
    </Tooltip>
  );
}
