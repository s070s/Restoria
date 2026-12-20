import { readStorage, writeStorage } from "../safe-storage";

/**
 * The editor's own interface language (plan 39 W3, audit 38 FREE-3): every menu, button, label, hint, warning and
 * dialog of the editor and the dashboard, in ΕΛ or EN. Not the site-text language — which half of a site's
 * `{el, en}` texts is edited is `admin/locale-context.tsx`, a different control («Κείμενα» / «Γλώσσα κειμένων»).
 *
 * `ui("Αποθήκευση")` returns the Greek text itself, or its English entry while the interface is in English. The
 * Greek text is the key, so no key names are invented; a text with no English entry stays Greek. Values fill
 * `{name}` placeholders in either language: `ui("Αφαιρέθηκε: {name}", { name })`.
 *
 * The choice is a setting of the editor, kept with the editor (the control plane's SQLite, `editor_settings`,
 * through `/restoria/api/editor-settings`), so it is the same in every browser on this computer; English is the
 * default (`DEFAULT_UI_LANGUAGE`). The server knows it: every page request and every API request reads the setting
 * and applies it here (`applyStoredUiLanguage`, control plane), and the layouts hand it to the browser as a prop of
 * `UiLanguageProvider`, which calls `initUiLanguage` while the first render starts — so the server's page and the
 * browser's first render are both in the chosen language, with no switch after hydration. The provider imports the
 * English entries (`english.ts`, one file per area under `en/`) up front; a Greek-only page never loads them
 * (`setUiLanguage("en")` downloads them on demand), and a client site's build never imports the editor at all.
 *
 * The state lives on `globalThis`, not in module variables: Next builds a server component and a client
 * component's server render as separate module graphs, which must still agree on the one language. In the
 * browser that is one page. Until something sets it a page is Greek (the Greek text is the key), which is what a
 * unit test or a plain script sees.
 *
 * The switch (`ui-language-setting.ts`) and «Ρυθμίσεις επεξεργαστή…» write the setting, and mirror it to
 * `localStorage` so the other tabs and the preview's frame follow at once (`followUiLanguageChanges`). A browser
 * that still holds the old per-browser choice while the setting was never stored adopts it once
 * (`legacyUiLanguageToAdopt`).
 */

export type UiLanguage = "el" | "en";

export const UI_LANGUAGES: readonly UiLanguage[] = ["el", "en"];

/** The language of an editor whose setting was never stored. */
export const DEFAULT_UI_LANGUAGE: UiLanguage = "en";

/**
 * The old per-browser choice, and now the mirror of the setting: a tab or the preview's frame that sees it change
 * follows it. (One origin: the dashboard and the editor share it.)
 */
export const UI_LANGUAGE_STORAGE_KEY = "restoria-admin:ui-language";

/** Values for a text's `{name}` placeholders. */
export type UiValues = Readonly<Record<string, string | number>>;

/** Greek text → English text. */
export type UiDictionary = Readonly<Record<string, string>>;

/** `{name}`: a placeholder's name is letters, digits and `_`. */
const PLACEHOLDER = /\{(\w+)\}/g;

interface UiLanguageState {
  language: UiLanguage;
  english: UiDictionary | null;
  /** The language asked for last: a slow English download must not undo a later «ΕΛ». */
  requested: UiLanguage;
  /** `initUiLanguage` already ran in this page (the browser takes the server's value once). */
  initialised: boolean;
  following: boolean;
  listeners: Set<() => void>;
}

const STATE_KEY = Symbol.for("restoria.ui-language");

/** The one state of this page or server process (see the module note). */
function state(): UiLanguageState {
  const holder = globalThis as unknown as Record<symbol, UiLanguageState | undefined>;
  holder[STATE_KEY] ??= { language: "el", english: null, requested: "el", initialised: false, following: false, listeners: new Set() };
  return holder[STATE_KEY];
}

/** `text` with each `{name}` that `values` has replaced by its value; an unknown one stays as written. */
export function fillPlaceholders(text: string, values: UiValues): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => (Object.hasOwn(values, name) ? String(values[name]) : whole));
}

/** Pure form of `ui()`: `greek` in `language`, using `dictionary` for English (falls back to the Greek text). */
export function translate(greek: string, language: UiLanguage, dictionary: UiDictionary | null, values?: UiValues): string {
  const english = language === "en" && dictionary && Object.hasOwn(dictionary, greek) ? dictionary[greek] : null;
  const chosen = english ?? greek;
  return values ? fillPlaceholders(chosen, values) : chosen;
}

/** The text in the interface language now; see the module note. Safe in client and server code and plain libs. */
export function ui(greek: string, values?: UiValues): string {
  const { language, english } = state();
  return translate(greek, language, english, values);
}

/** The interface language now. */
export function uiLanguage(): UiLanguage {
  return state().language;
}

/**
 * `name` in the interface language's quotes for a sentence: «…» in Greek, “…” in English. Any «…» or “…” inside it is
 * dropped: a name that already quotes another reads badly nested, aloud and on screen.
 */
export function quoted(name: string): string {
  const plain = name.replace(/[«»“”]/g, "");
  return uiLanguage() === "en" ? `“${plain}”` : `«${plain}»`;
}

/** The locale dates, times and numbers are written in for `language`. */
export function uiLocaleOf(language: UiLanguage): string {
  return language === "en" ? "en-GB" : "el-GR";
}

/** Calls `listener` after every language change; returns the unsubscribe. */
export function subscribeUiLanguage(listener: () => void): () => void {
  const { listeners } = state();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isUiLanguage(value: unknown): value is UiLanguage {
  return value === "el" || value === "en";
}

/**
 * Switches the interface language for this page or server (not remembered: `chooseUiLanguage` is). English waits
 * for its entries to download, so the language never reads «en» while the texts are still Greek.
 */
export async function setUiLanguage(next: UiLanguage): Promise<void> {
  const current = state();
  current.requested = next;
  if (next === "en" && !current.english) {
    const { ENGLISH } = await import("./english");
    current.english = ENGLISH;
  }
  // A later call asked for another language while the English entries downloaded: that call wins.
  if (current.requested !== next || current.language === next) return;
  current.language = next;
  for (const listener of current.listeners) listener();
}

/**
 * Starts a render in `language` with its entries already in hand (`UiLanguageProvider`, before its children draw).
 * No listener is told: nothing has drawn yet. The server applies it on every render (its setting may have changed);
 * the browser only the first time, so a later server value never undoes a choice made on this page.
 */
export function initUiLanguage(language: UiLanguage, english: UiDictionary | null): void {
  const current = state();
  if (current.initialised && typeof window !== "undefined") return;
  current.initialised = true;
  current.english = english ?? current.english;
  current.requested = language;
  current.language = language === "en" && !current.english ? "el" : language;
}

/**
 * In the browser, once per page: follows a choice made in another tab or in the preview's frame (the `storage`
 * event of the mirror). Called after hydration, never during a render.
 */
export function followUiLanguageChanges(): void {
  const current = state();
  if (current.following || typeof window === "undefined") return;
  current.following = true;
  window.addEventListener("storage", (event) => {
    if (event.key === UI_LANGUAGE_STORAGE_KEY && isUiLanguage(event.newValue)) void setUiLanguage(event.newValue);
  });
}

/**
 * The old per-browser choice to adopt once: only while the setting was never stored (`stored` false) and this
 * browser holds a valid choice. A stored setting always wins over what a browser remembers.
 */
export function legacyUiLanguageToAdopt(stored: boolean, legacy: string | null): UiLanguage | null {
  if (stored) return null;
  return isUiLanguage(legacy) ? legacy : null;
}

/** What this browser remembers from before the setting existed (and mirrors since): a language, or `null`. */
export function readMirroredUiLanguage(): string | null {
  return readStorage("local", UI_LANGUAGE_STORAGE_KEY);
}

/** Tells the other tabs and the preview's frame (their `storage` event) which language is chosen. */
export function mirrorUiLanguage(language: UiLanguage): void {
  writeStorage("local", UI_LANGUAGE_STORAGE_KEY, language);
}
