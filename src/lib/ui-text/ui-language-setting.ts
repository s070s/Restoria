import { legacyUiLanguageToAdopt, mirrorUiLanguage, readMirroredUiLanguage, setUiLanguage, type UiLanguage } from "./index";

/**
 * The browser side of the interface-language setting (`ui-text/index.ts`): writing it to the editor's store and
 * adopting this browser's old choice once. Kept apart from `index.ts` so the plain libs that call `ui()` never
 * carry a `fetch`.
 */

/** The route that keeps the setting (`src/app/(control-plane)/restoria/api/editor-settings`). */
export const EDITOR_SETTINGS_PATH = "/restoria/api/editor-settings";

/** The part of `fetch` this module uses, so a test can hand in a fake. */
export type SettingsFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; cache: "no-store" }) => Promise<{ ok: boolean }>;

/** Writes the setting to the editor's store; `false` when nothing answered or the editor refused. Never throws. */
export async function storeUiLanguage(language: UiLanguage, send: SettingsFetch = fetch): Promise<boolean> {
  try {
    const response = await send(EDITOR_SETTINGS_PATH, {
      method: "POST",
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ uiLanguage: language }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * The switch's and the settings dialog's choice: shown at once, mirrored for the other tabs, then stored with the
 * editor. Resolves `false` when the store did not take it (the page keeps the choice until it is reloaded).
 */
export async function chooseUiLanguage(language: UiLanguage, send: SettingsFetch = fetch): Promise<boolean> {
  await setUiLanguage(language);
  mirrorUiLanguage(language);
  return storeUiLanguage(language, send);
}

/**
 * Once per page after hydration: when the setting was never stored and this browser remembers the old choice,
 * stores that choice and shows it. Resolves the language adopted, or `null` when there was nothing to adopt.
 */
export async function adoptLegacyUiLanguage(stored: boolean, send: SettingsFetch = fetch): Promise<UiLanguage | null> {
  const adopted = legacyUiLanguageToAdopt(stored, readMirroredUiLanguage());
  if (!adopted) return null;
  await chooseUiLanguage(adopted, send);
  return adopted;
}
