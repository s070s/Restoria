import { useSyncExternalStore } from "react";
import { subscribeUiLanguage, uiLanguage, type UiLanguage } from "./index";

/**
 * The interface language, for a client component: it renders again when the language changes. The first render
 * already reads the language `UiLanguageProvider` set from the server's setting, on the server and in the browser
 * alike (`ui-text/index.ts`), so the hydrating render matches the server's.
 *
 * Kept apart from `index.ts` because a React hook may not be imported by a server component, while `ui()` may.
 */
export function useUiLanguage(): UiLanguage {
  return useSyncExternalStore(subscribeUiLanguage, uiLanguage, uiLanguage);
}
