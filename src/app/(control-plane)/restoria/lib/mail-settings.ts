/**
 * «Ρυθμίσεις email» of «Πελάτες» (plan 39 task 6): the Owner's mailbox Restoria sends through, in the control-plane
 * SQLite (`mail_settings`, one row; rules in `mail-settings-rules.ts`). The app password he types goes to the secrets
 * file only (`writeMailPassword`), never into this table or back to the browser. Every function takes the database.
 */
import type { DatabaseSync } from "node:sqlite";
import { readMailPassword, writeMailPassword } from "../publish/secrets";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import { ui } from "@/lib/ui-text";
import { isRecord } from "./is-record";
import { loadNodemailer, verifyMailConnection, type ConnectionTestResult, type MailerLoader } from "./mail-send";
import { PASSWORD_FOR_OTHER_SERVER } from "./mail-send-copy";
import { cleanMailSettings, mailSettingsProblem, storedPasswordFits, type MailSettings, type MailSettingsInput, type MailSettingsStatus } from "./mail-settings-rules";
import { SiteError } from "./site-error";

const NOT_SETTINGS = "Οι ρυθμίσεις email δεν στάλθηκαν σωστά· ανοίξτε τις ξανά και δοκιμάστε πάλι.";

/** The request body as checked settings; `invalid_request` naming the field otherwise. */
export function parseMailSettings(body: unknown): MailSettingsInput {
  if (!isRecord(body)) throw new SiteError("invalid_request", 400, NOT_SETTINGS);
  const input = cleanMailSettings(body);
  const problem = mailSettingsProblem(input);
  if (problem) throw new SiteError("invalid_request", 400, problem.message, { field: problem.field });
  return input;
}

function database(given?: DatabaseSync): DatabaseSync {
  const db = given ?? getControlPlaneDb();
  migrateControlPlaneDb(db);
  return db;
}

export function readMailSettings(given?: DatabaseSync): MailSettings | null {
  const row = database(given).prepare(`SELECT host, port, user, login, sender_name FROM mail_settings WHERE id = 1`).get() as
    | { host: string; port: number; user: string; login: string; sender_name: string }
    | undefined;
  return row ? { host: row.host, port: row.port, user: row.user, login: row.login, senderName: row.sender_name } : null;
}

export async function mailSettingsStatus(given?: DatabaseSync): Promise<MailSettingsStatus> {
  return { settings: readMailSettings(given), passwordSet: await readMailPassword() !== null };
}

/**
 * The password to log in with: the typed one, else the stored one, but only for the server it was stored with (another
 * server must not receive it). `null` when there is none.
 */
async function passwordFor(input: MailSettingsInput, given?: DatabaseSync): Promise<string | null> {
  if (input.password) return input.password;
  if (!storedPasswordFits(readMailSettings(given), input.host)) return null;
  return await readMailPassword();
}

/** Store the settings (the one row), and the password when one was typed; a changed server needs it typed again. */
export async function saveMailSettings(input: MailSettingsInput, given?: DatabaseSync): Promise<MailSettingsStatus> {
  const db = database(given);
  const stored = readMailSettings(db);
  if (!input.password && stored && !storedPasswordFits(stored, input.host) && (await readMailPassword()) !== null) {
    throw new SiteError("invalid_request", 400, ui(PASSWORD_FOR_OTHER_SERVER), { field: "password" });
  }
  db.prepare(
    `INSERT INTO mail_settings (id, host, port, user, login, sender_name, updated_at) VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET host = excluded.host, port = excluded.port, user = excluded.user, login = excluded.login, sender_name = excluded.sender_name, updated_at = excluded.updated_at`,
  ).run(input.host, input.port, input.user, input.login, input.senderName, new Date().toISOString());
  if (input.password) await writeMailPassword(input.password);
  return await mailSettingsStatus(db);
}

/**
 * «Δοκιμή σύνδεσης»: check the form's values like a save, then log in with the typed password (or the stored one when
 * the box is empty). Nothing is saved and nothing is sent; the password is never part of the answer.
 */
export async function testMailConnection(body: unknown, loader: MailerLoader = loadNodemailer, given?: DatabaseSync): Promise<ConnectionTestResult> {
  const input = parseMailSettings(body);
  const password = await passwordFor(input, given);
  return verifyMailConnection({ host: input.host, port: input.port, user: input.user, login: input.login, senderName: input.senderName }, password, loader);
}
