#!/usr/bin/env node
/**
 * A consistent copy of the editor's SQLite database for `npm run backup` (plan 53, OPS-005), and the restore test.
 *
 * The database runs in WAL mode (`lib/db.ts`), so copying `control-plane.db` and its `-wal` file one after the other
 * while the editor writes can give a pair that does not match. `VACUUM INTO` writes one self-contained file from a
 * single read transaction instead: what the database held at one moment, with nothing left in a `-wal` file.
 *
 *   node scripts/snapshot-database.mjs <database> <copy>   writes the copy (the copy must not exist yet)
 *   node scripts/snapshot-database.mjs --check <database>  opens it, runs SQLite's integrity check, counts the rows
 *
 * Both exit 1 with one sentence when they fail. Pure enough for `src/lib/snapshot-database.test.ts`.
 */
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";

/** How long the copy waits for an editor's write to finish (the editor's own `BUSY_TIMEOUT_MS`). */
const BUSY_TIMEOUT_MS = 5000;
/** The tables the restore test counts: the ones a person would miss first. */
const COUNTED_TABLES = ["clients", "client_tasks", "client_emails", "colleagues"];
const CHECK_FLAG = "--check";

/** Writes a consistent copy of `databaseFile` to `copyFile` (which must not exist yet). */
export function snapshotDatabase(databaseFile, copyFile) {
  if (!existsSync(databaseFile)) throw new Error(`the database ${databaseFile} does not exist.`);
  if (existsSync(copyFile)) throw new Error(`${copyFile} already exists; the copy is never written over a file.`);
  const database = new DatabaseSync(databaseFile, { readOnly: true });
  try {
    database.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    database.prepare("VACUUM INTO ?").run(copyFile);
  } finally {
    database.close();
  }
}

/** Whether a table exists (an older database may not have every table yet). */
function hasTable(database, table) {
  return database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
}

/** Opens the database read-only: SQLite's integrity answer and the row count of each counted table it has. */
export function describeDatabase(databaseFile) {
  if (!existsSync(databaseFile)) throw new Error(`the database ${databaseFile} does not exist.`);
  const database = new DatabaseSync(databaseFile, { readOnly: true });
  try {
    const integrity = String(database.prepare("PRAGMA integrity_check").get()?.integrity_check ?? "");
    const counts = {};
    for (const table of COUNTED_TABLES) {
      if (!hasTable(database, table)) continue;
      counts[table] = Number(database.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get()?.total ?? 0);
    }
    return { integrity, counts };
  } finally {
    database.close();
  }
}

function main() {
  const [first, second] = process.argv.slice(2);
  if (first === CHECK_FLAG && second) {
    const { integrity, counts } = describeDatabase(resolve(second));
    const countText = Object.entries(counts).map(([table, total]) => `${table}: ${total}`).join(", ");
    console.log(`snapshot-database: integrity ${integrity}; ${countText}`);
    process.exit(integrity === "ok" ? 0 : 1);
  }
  if (!first || !second) {
    console.error("snapshot-database: usage: node scripts/snapshot-database.mjs <database> <copy> | --check <database>");
    process.exit(1);
  }
  snapshotDatabase(resolve(first), resolve(second));
  console.log(`snapshot-database: consistent copy written to ${resolve(second)}`);
}

// Run only as a command, not when a test imports the functions.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    main();
  } catch (error) {
    console.error(`snapshot-database: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
