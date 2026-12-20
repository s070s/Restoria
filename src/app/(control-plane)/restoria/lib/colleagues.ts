/**
 * «Συνεργάτες» stored in the control-plane SQLite (`db.ts`, table `colleagues`), never in the secrets file: names,
 * addresses and GitHub logins are not secrets, and they belong to this computer's editor only. The settings dialog
 * replaces the whole list at once (`saveColleagues`); provisioning and «Πρόσκληση συνεργατών…» read the addresses
 * (`colleagueEmails`). Every function takes the database, so a test can hand in `new DatabaseSync(":memory:")`.
 */
import type { DatabaseSync } from "node:sqlite";
import { ui } from "@/lib/ui-text";
import { isRecord } from "./is-record";
import { SiteError } from "./site-error";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import { cleanColleague, colleagueProblemSentence, colleaguesProblem, MAX_COLLEAGUES, tooManyColleaguesSentence, type Colleague } from "./colleague-rules";

interface ColleagueRow {
  name: string;
  email: string;
  github_login: string;
}

const NOT_A_LIST = "Η λίστα συνεργατών δεν στάλθηκε σωστά. Ανοίξτε ξανά τις «Ρυθμίσεις δημοσίευσης…» και δοκιμάστε πάλι.";

/** Every colleague, in the order they were added. */
export function listColleagues(database: DatabaseSync = getControlPlaneDb()): Colleague[] {
  migrateControlPlaneDb(database);
  const rows = database.prepare(`SELECT name, email, github_login FROM colleagues ORDER BY id`).all() as unknown as ColleagueRow[];
  return rows.map((row) => ({ name: row.name, email: row.email, githubLogin: row.github_login }));
}

/** The colleagues' addresses (lower case), for the Cloudflare invitations. */
export function colleagueEmails(database: DatabaseSync = getControlPlaneDb()): string[] {
  return listColleagues(database).map((colleague) => colleague.email);
}

/**
 * The request body `{colleagues: [...]}` as a cleaned list; `invalid_request` with the row's sentence and
 * `details.index` / `details.field` when a row is wrong.
 */
export function parseColleagues(body: unknown): Colleague[] {
  const raw = isRecord(body) && Array.isArray(body.colleagues) ? body.colleagues : null;
  if (!raw) throw new SiteError("invalid_request", 400, ui(NOT_A_LIST), { field: "colleagues" });
  if (raw.length > MAX_COLLEAGUES) throw new SiteError("invalid_request", 400, tooManyColleaguesSentence(), { field: "colleagues" });
  const list = raw.map((row) => cleanColleague(isRecord(row) ? row : {}));
  const problem = colleaguesProblem(list);
  if (problem) {
    const sentence = colleagueProblemSentence(problem, list.length);
    throw new SiteError("invalid_request", 400, sentence, { field: problem.field, index: problem.index });
  }
  return list;
}

/** Replace the stored list with `list` (already checked by `parseColleagues`), in one transaction. */
export function saveColleagues(list: readonly Colleague[], database: DatabaseSync = getControlPlaneDb()): Colleague[] {
  migrateControlPlaneDb(database);
  const now = new Date().toISOString();
  const insert = database.prepare(`INSERT INTO colleagues (name, email, github_login, created_at) VALUES (?, ?, ?, ?)`);
  database.exec("BEGIN");
  try {
    database.exec("DELETE FROM colleagues");
    for (const colleague of list) insert.run(colleague.name, colleague.email, colleague.githubLogin, now);
    database.exec("COMMIT");
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
  return listColleagues(database);
}
