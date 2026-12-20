/**
 * «Ρυθμίσεις επεξεργαστή…» (RS-EDITOR-EN): the editor's own settings, kept with the editor in the control-plane
 * SQLite (`editor_settings`, one key/value row per setting) so they are the same in every browser on this computer.
 * Today there is one: the interface language (`ui-text/index.ts`), English until it is chosen. Every function takes
 * the database like `mail-settings.ts`.
 *
 * The server's own `ui()` follows the setting: `applyStoredUiLanguage` reads it and sets the process-wide language
 * (every layout and every API request calls it; saving the setting calls it too), which is how a page or an error
 * sentence built on the server is already in the chosen language.
 */
import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_UI_LANGUAGE, isUiLanguage, setUiLanguage, ui, type UiLanguage } from "@/lib/ui-text";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import { isRecord } from "./is-record";
import { SiteError } from "./site-error";

/** The key of the interface language in `editor_settings`. */
const UI_LANGUAGE_KEY = "ui_language";

/** What the browser may know: the language in force, and whether it was ever stored (else it is the default). */
interface EditorSettings {
  readonly uiLanguage: UiLanguage;
  readonly stored: boolean;
}

/**
 * What a layout uses when the store cannot be read or the request is refused: the default language, marked stored so
 * a browser's old choice is never adopted over a setting that may exist.
 */
export const UNREADABLE_SETTINGS: EditorSettings = { uiLanguage: DEFAULT_UI_LANGUAGE, stored: true };

function database(given?: DatabaseSync): DatabaseSync {
  // `getControlPlaneDb` migrates once when it opens the file; migrating again on every read would write on every
  // request (`schema_meta` is an INSERT), so only a database handed in (a test's) is migrated here.
  const db = given ?? getControlPlaneDb();
  if (given) migrateControlPlaneDb(given);
  return db;
}

/** The request body as the language to store; `invalid_request` otherwise. */
export function parseUiLanguageSetting(body: unknown): UiLanguage {
  if (!isRecord(body) || !isUiLanguage(body.uiLanguage)) {
    throw new SiteError("invalid_request", 400, ui("Η γλώσσα επεξεργαστή δεν στάλθηκε σωστά· διαλέξτε ξανά Ελληνικά ή English."), { field: "uiLanguage" });
  }
  return body.uiLanguage;
}

export function readEditorSettings(given?: DatabaseSync): EditorSettings {
  const row = database(given).prepare(`SELECT value FROM editor_settings WHERE key = ?`).get(UI_LANGUAGE_KEY) as { value: string } | undefined;
  return isUiLanguage(row?.value) ? { uiLanguage: row.value, stored: true } : { uiLanguage: DEFAULT_UI_LANGUAGE, stored: false };
}

/** Stores the interface language (the one row for its key). */
export function saveUiLanguageSetting(language: UiLanguage, given?: DatabaseSync): EditorSettings {
  const db = database(given);
  db.prepare(
    `INSERT INTO editor_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(UI_LANGUAGE_KEY, language, new Date().toISOString());
  return readEditorSettings(db);
}

/** Reads the setting and makes the server's `ui()` speak it; returns the settings read. */
export async function applyStoredUiLanguage(given?: DatabaseSync): Promise<EditorSettings> {
  const settings = readEditorSettings(given);
  await setUiLanguage(settings.uiLanguage);
  return settings;
}
