import { routing } from "@/i18n/routing";
import { rootTarget } from "@/lib/root-target";
import type { Locale } from "@/lib/types";

/**
 * The locale "/" leads to. `routing` is the single source of truth for the locale set — see the note in
 * src/i18n/routing.ts for why it is code and not content.
 */
export const rootRedirectLocale = routing.defaultLocale as Locale;

/** Where "/" leads: the default locale's home, or the editor's dashboard under `npm run editor` (`rootTarget`). */
export function rootRedirectTarget(): string {
  return rootTarget(process.env, rootRedirectLocale);
}
