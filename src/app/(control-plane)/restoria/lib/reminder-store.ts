/**
 * What the reminders remember (RS-AUTO-01-i): the dismissals and the days the Owner confirmed a task, kept in the
 * editor's own `editor_settings` rows (one key/value row each, `editor-settings.ts`) under the prefix `reminder:`:
 * `reminder:dismiss:<id>` holds the ISO moment the dismissal lasts until, `reminder:confirm:<id>` the ISO moment of the
 * last confirm. No table of its own, so no migration. Every function takes the database like `editor-settings.ts`.
 */
import type { DatabaseSync } from "node:sqlite";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import type { ReminderDismissal } from "./reminders";

const DISMISS_PREFIX = "reminder:dismiss:";
const CONFIRM_PREFIX = "reminder:confirm:";

function database(given?: DatabaseSync): DatabaseSync {
  const db = given ?? getControlPlaneDb();
  if (given) migrateControlPlaneDb(given);
  return db;
}

function save(db: DatabaseSync, key: string, value: string, now: Date): void {
  db.prepare(
    `INSERT INTO editor_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value, now.toISOString());
}

/** Every row under `prefix` as `{id, value}` (the id is the key without the prefix). */
function readPrefixed(db: DatabaseSync, prefix: string): { id: string; value: string }[] {
  // `substr` compares the prefix literally, so `%` or `_` in it could never act as a wildcard.
  const rows = db.prepare(`SELECT key, value FROM editor_settings WHERE substr(key, 1, ?) = ?`).all(prefix.length, prefix) as { key: string; value: string }[];
  return rows.map((row) => ({ id: row.key.slice(prefix.length), value: row.value }));
}

export function readDismissals(given?: DatabaseSync): ReminderDismissal[] {
  return readPrefixed(database(given), DISMISS_PREFIX).map(({ id, value }) => ({ id, until: value }));
}

export function saveDismissal(id: string, until: string, now: Date, given?: DatabaseSync): void {
  save(database(given), `${DISMISS_PREFIX}${id}`, until, now);
}

/** The last confirm of each reminder id (ISO). */
export function readConfirmations(given?: DatabaseSync): ReadonlyMap<string, string> {
  return new Map(readPrefixed(database(given), CONFIRM_PREFIX).map(({ id, value }) => [id, value]));
}

export function saveConfirmation(id: string, at: Date, given?: DatabaseSync): void {
  save(database(given), `${CONFIRM_PREFIX}${id}`, at.toISOString(), at);
}
