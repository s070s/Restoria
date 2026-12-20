/**
 * Local SQLite wiring for the control-plane surface (plan 06 §1: pipeline/
 * dashboard state; plan 39 added the colleagues and the small «Πελάτες» list,
 * plan 40 the progress of «Αναβάθμιση όλων…», plan 56 when a client's tasks last changed — still no billing state).
 *
 * Uses Node's built-in `node:sqlite` (`DatabaseSync`) rather than adding a
 * dependency such as `better-sqlite3`: this workspace's agents never run
 * `npm install`/`npm ci` (a past sandbox-locked `node_modules` broke things
 * badly), and `node:sqlite` needs no install at all — it ships in the Node
 * version this repo already pins (`package.json` `engines.node: ">=24"`;
 * confirmed working here on Node 24.19.0). Revisit only if a future p06-*
 * todo needs something `node:sqlite` genuinely cannot do (e.g. concurrent
 * writers across processes) — see that todo for the actual `npm install
 * better-sqlite3` command to hand to a human at that point.
 *
 * The database file lives under `<repo root>/data/` (or `RESTORIA_DATA_DIR`), created on first use
 * and gitignored (`.gitignore`: `/data/`, alongside the pre-existing blanket
 * `*.db`/`*.db-journal` rules) — this machine's pipeline state only, never
 * shipped in a build, never committed. `RESTORIA_CONTROL_PLANE_DB` names another file; a test run without it uses
 * an in-memory database. Schema changes are `MIGRATIONS`, numbered in `schema_meta.schema_version`.
 *
 * Import this only from within `(control-plane)/restoria/**`. Never import
 * it from `src/lib` or `src/app/[locale]` (the public site) — `node:sqlite`
 * is a server-only Node built-in with no meaning in a static export or a
 * browser bundle, and the whole point of the route boundary documented in
 * `../layout.tsx` is that this subtree never has to coexist with a client
 * site's export in the first place.
 */
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { controlPlaneDataDir } from "@/lib/data-dir";
import { currentRoute, timedSync } from "@/lib/slow-log";

const DATABASE_FILE_NAME = "control-plane.db";
/** SQLite's own name for a database that lives in memory only (tests). */
const IN_MEMORY = ":memory:";
/** The `schema_meta` key written when an existing file was opened with no schema (AUD-17-d-003). */
const STARTED_EMPTY_KEY = "started_empty_at";
/** How long a statement waits for another editor window's write to finish before failing «database is locked». */
export const BUSY_TIMEOUT_MS = 5000;

/**
 * How long a failed open is remembered. Every request opens the database, so without this a file that cannot be opened
 * (locked by another program, a damaged file) made each of a burst of requests repeat the whole slow attempt.
 */
export const FAILED_OPEN_MEMORY_MS = 5000;

let db: DatabaseSync | null = null;
/** The last failed open and when it happened; asked again only after `FAILED_OPEN_MEMORY_MS`. */
let failedOpen: { readonly error: unknown; readonly at: number } | null = null;
let openDatabase: (file: string) => DatabaseSync = (file) => new DatabaseSync(file);

/** `RESTORIA_DATA_DIR`, else `<cwd>/data`: the folder of the database (one rule with the slow log, `src/lib/data-dir.ts`). */
export { controlPlaneDataDir };

/** Tests only: open databases with `opener` (`null` = the real one) and forget the open database and any failed open. */
export function setDatabaseOpenerForTests(opener: ((file: string) => DatabaseSync) | null): void {
  openDatabase = opener ?? ((file) => new DatabaseSync(file));
  db = null;
  failedOpen = null;
}

function isUnderTest(): boolean {
  return process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT !== undefined;
}

/** The real file: `RESTORIA_CONTROL_PLANE_DB` when set, else `control-plane.db` in the data folder. */
function configuredDatabaseFile(): string {
  const override = process.env.RESTORIA_CONTROL_PLANE_DB;
  if (override) return override === IN_MEMORY ? IN_MEMORY : resolve(override);
  return join(controlPlaneDataDir(), DATABASE_FILE_NAME);
}

/**
 * The database file: `RESTORIA_CONTROL_PLANE_DB` when set, else `data/control-plane.db`. Under a test run without
 * that variable it is an in-memory database, so no test ever reads or changes this computer's real list of
 * colleagues (the same rule as `publish/secrets.ts`'s secrets file).
 */
/** The file `getControlPlaneDb` opens now: in memory under a test run without an override, else the configured one. */
export function databaseFile(): string {
  if (!process.env.RESTORIA_CONTROL_PLANE_DB && isUnderTest()) return IN_MEMORY;
  return configuredDatabaseFile();
}

/** Migration 9's index of the upgrade queue's sites by state (RS-SCALE-13); migration 10 makes it again (see there). */
const UPGRADE_SITES_INDEX = `CREATE INDEX IF NOT EXISTS upgrade_run_sites_by_state ON upgrade_run_sites (run_id, state, position)`;

/** Each schema version's statements, in order; `schema_meta.schema_version` records the last one applied. */
const MIGRATIONS: readonly string[] = [
  // 1 — «Συνεργάτες» (plan 39 task 1): the colleagues Restoria invites into each Doctor's Cloudflare account.
  `CREATE TABLE IF NOT EXISTS colleagues (
     id           INTEGER PRIMARY KEY AUTOINCREMENT,
     name         TEXT NOT NULL,
     email        TEXT NOT NULL UNIQUE COLLATE NOCASE,
     github_login TEXT NOT NULL,
     created_at   TEXT NOT NULL
   )`,
  // 2 — «Πελάτες» (plan 39 task 6): prospects and clients, their tasks, the log of their emails, and the Owner's
  // mailbox settings (no password: that one lives in the secrets file).
  `CREATE TABLE IF NOT EXISTS clients (
     id               INTEGER PRIMARY KEY AUTOINCREMENT,
     name             TEXT NOT NULL,
     status           TEXT NOT NULL,
     specialty_id     TEXT NOT NULL DEFAULT '',
     city             TEXT NOT NULL DEFAULT '',
     email            TEXT NOT NULL DEFAULT '',
     phone            TEXT NOT NULL DEFAULT '',
     notes            TEXT NOT NULL DEFAULT '',
     site_slug        TEXT NOT NULL DEFAULT '',
     sample_slug      TEXT NOT NULL DEFAULT '',
     sample_seed      INTEGER,
     sample_made_at   TEXT,
     created_at       TEXT NOT NULL,
     updated_at       TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS client_tasks (
     id           INTEGER PRIMARY KEY AUTOINCREMENT,
     client_id    INTEGER NOT NULL REFERENCES clients(id),
     title        TEXT NOT NULL,
     kind         TEXT NOT NULL,
     due_date     TEXT NOT NULL DEFAULT '',
     done         INTEGER NOT NULL DEFAULT 0,
     position     INTEGER NOT NULL,
     created_at   TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS client_emails (
     id           INTEGER PRIMARY KEY AUTOINCREMENT,
     client_id    INTEGER NOT NULL REFERENCES clients(id),
     way          TEXT NOT NULL,
     recipient    TEXT NOT NULL,
     subject      TEXT NOT NULL,
     ok           INTEGER NOT NULL,
     detail       TEXT NOT NULL DEFAULT '',
     created_at   TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS mail_settings (
     id           INTEGER PRIMARY KEY CHECK (id = 1),
     host         TEXT NOT NULL,
     port         INTEGER NOT NULL,
     user         TEXT NOT NULL,
     sender_name  TEXT NOT NULL,
     updated_at   TEXT NOT NULL
   )`,
  // 3 — «Αναβάθμιση όλων…» (plan 40): the current run and each site's progress, so a stopped run continues.
  `CREATE TABLE IF NOT EXISTS upgrade_runs (
     id               INTEGER PRIMARY KEY AUTOINCREMENT,
     phase            TEXT NOT NULL,
     paused           INTEGER NOT NULL DEFAULT 0,
     stop_reason      TEXT NOT NULL DEFAULT '',
     engine_sha       TEXT NOT NULL DEFAULT '',
     first_wave       INTEGER NOT NULL DEFAULT 0,
     last_upgrade_at  TEXT,
     lease_owner      TEXT NOT NULL DEFAULT '',
     lease_until      TEXT,
     created_at       TEXT NOT NULL,
     updated_at       TEXT NOT NULL
   );
   CREATE TABLE IF NOT EXISTS upgrade_run_sites (
     run_id        INTEGER NOT NULL REFERENCES upgrade_runs(id),
     position      INTEGER NOT NULL,
     slug          TEXT NOT NULL,
     display_name  TEXT NOT NULL,
     state         TEXT NOT NULL,
     detail        TEXT NOT NULL DEFAULT '',
     plan_hash     TEXT NOT NULL DEFAULT '',
     pushed_sha    TEXT NOT NULL DEFAULT '',
     pushed_at     TEXT,
     checked_at    TEXT,
     PRIMARY KEY (run_id, position)
   )`,
  // 4 — «Αναβάθμιση όλων…» as a background job (plan 45, A-08): when GitHub asked the run to wait (a rate limit), and
  // how many times in a row, so each wait is longer.
  `ALTER TABLE upgrade_runs ADD COLUMN backoff_until TEXT;
   ALTER TABLE upgrade_runs ADD COLUMN backoff_count INTEGER NOT NULL DEFAULT 0`,
  // 5 — «Εκκαθάριση…» of old prospects (plan 56): when a client's tasks last changed (added, ticked or removed), one
  // of the facts of his last activity (`lastActivityAt`). Empty for older rows: their tasks' own dates count then.
  `ALTER TABLE clients ADD COLUMN tasks_changed_at TEXT`,
  // 6 — «Λογαριασμοί» (plan 62 Phase 3): per account of the client's site, the login and where his 2FA and recovery
  // codes are kept, as JSON (`client-accounts.ts`); never a password. Empty for older rows.
  `ALTER TABLE clients ADD COLUMN accounts TEXT NOT NULL DEFAULT ''`,
  // 7 — «Ρυθμίσεις επεξεργαστή…» (RS-EDITOR-EN): the editor's own settings as key/value rows (today the interface
  // language, key `ui_language`; `editor-settings.ts`). A key with no row was never set.
  `CREATE TABLE IF NOT EXISTS editor_settings (
     key         TEXT PRIMARY KEY,
     value       TEXT NOT NULL,
     updated_at  TEXT NOT NULL
   )`,
  // 8 — the client files «Νέος πελάτης…» and the intake demo keep in `data/clients/` (CP-SITES-03): which file belongs to
  // which client, so deleting a client removes his own file and never another's of a reused folder name (`client-files.ts`).
  `CREATE TABLE IF NOT EXISTS client_files (
     file_name   TEXT PRIMARY KEY,
     site_slug   TEXT NOT NULL,
     client_id   INTEGER,
     created_at  TEXT NOT NULL
   )`,
  // 9 — the upgrade queue asks for the first site in a state («pending» during the check, «ready» during the upgrades):
  // through this index that is one lookup at any fleet size, not a walk past every site already done (RS-SCALE-13).
  UPGRADE_SITES_INDEX,
  // 10 — «Πελάτες» opens fast with thousands of clients (RS-SCALE-14): the four facts of each client's site the page shows,
  // kept with the stamp of the site's files they were read from, so a start reads no site again (`client-site-state.ts`).
  // Only a cache: a row of another stamp or version is not used, and the first open fills the table.
  // It also makes migration 9's index again: an earlier build of RS-SCALE-14 numbered this table 9, so its databases are
  // at version 9 without the index (both statements change nothing where they already ran).
  `CREATE TABLE IF NOT EXISTS client_site_facts (
     site_slug  TEXT PRIMARY KEY,
     stamp      TEXT NOT NULL,
     version    TEXT NOT NULL,
     facts      TEXT NOT NULL
   );
   ${UPGRADE_SITES_INDEX}`,
  // 11 — «Αναβάθμιση όλων…» at thousands of sites (RS-SCALE-03): whether the PC builds a site before its push. Only the
  // sample does; every other site is checked by its own Cloudflare build. Older rows keep building (1).
  `ALTER TABLE upgrade_run_sites ADD COLUMN local_build INTEGER NOT NULL DEFAULT 1`,
  // 12 — «Ρυθμίσεις email» (UXF-19): the SMTP login when it is not the address (Brevo). Empty = the address, as before.
  `ALTER TABLE mail_settings ADD COLUMN login TEXT NOT NULL DEFAULT ''`,
  // 13 — «Λογαριασμοί και κλειδιά…» (RS-AUTO-01): each run of an account workflow, so a stopped or waiting run continues.
  // `steps` is the JSON of its `WorkflowStepRun[]`, `inputs` the JSON of the non-secret values it carries between steps
  // (`workflow-runs.ts`); never a key, a token or a password.
  `CREATE TABLE IF NOT EXISTS workflow_runs (
     id           INTEGER PRIMARY KEY AUTOINCREMENT,
     workflow_id  TEXT NOT NULL,
     account_key  TEXT NOT NULL,
     steps        TEXT NOT NULL DEFAULT '[]',
     parked       INTEGER NOT NULL DEFAULT 0,
     inputs       TEXT NOT NULL DEFAULT '{}',
     created_at   TEXT NOT NULL,
     updated_at   TEXT NOT NULL
   );
   CREATE INDEX IF NOT EXISTS workflow_runs_by_account ON workflow_runs (workflow_id, account_key)`,
];

function schemaVersion(database: DatabaseSync): number {
  const row = database.prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`).get() as { value?: string } | undefined;
  const version = Number(row?.value ?? 0);
  return Number.isInteger(version) && version > 0 ? version : 0;
}

/**
 * The next migration not applied yet, with its version, in one write transaction. The version is read inside it:
 * `BEGIN IMMEDIATE` takes the write lock first, so a second editor window opening the same file at the same moment
 * waits (`busy_timeout`) and then finds the step done, instead of running it twice and failing.
 */
function applyNextMigration(database: DatabaseSync): void {
  database.exec("BEGIN IMMEDIATE");
  try {
    const version = schemaVersion(database) + 1;
    if (version <= MIGRATIONS.length) {
      database.exec(MIGRATIONS[version - 1]);
      database
        .prepare(`INSERT INTO schema_meta (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`)
        .run(String(version));
    }
    database.exec("COMMIT");
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
}

/**
 * The bootstrap table `schema_meta`, then every migration not applied yet, each with its version in one
 * transaction. Safe to run on every open: a database already at the newest version is left as it is.
 */
export function migrateControlPlaneDb(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);
  // A write takes the file's lock (and may wait for another window's); the marker is there after the first open.
  const marked = database.prepare(`SELECT 1 FROM schema_meta WHERE key = 'scaffolded_by'`).get();
  if (!marked) database.prepare(`INSERT INTO schema_meta (key, value) VALUES ('scaffolded_by', 'p06-01') ON CONFLICT(key) DO NOTHING`).run();
  while (schemaVersion(database) < MIGRATIONS.length) applyNextMigration(database);
}

/**
 * Two editor windows (two ports) share the file: a write waits for the other's (`busy_timeout`) instead of failing
 * at once, and the write-ahead log lets one read while the other writes. A database in memory keeps its own mode.
 * `synchronous = NORMAL` is set only when WAL is really on (it is safe only there): a commit no longer waits for a
 * disk flush, which made each of the upgrade queue's steps cost milliseconds (RS-SCALE-13). The file never corrupts;
 * only a power cut or system crash can lose the last few commits (a run step done again, a client edit retyped), not a
 * crash of the editor itself.
 */
export function configureConnection(database: DatabaseSync): void {
  database.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
  const mode = (database.prepare("PRAGMA journal_mode = WAL").get() as { journal_mode: string }).journal_mode;
  if (mode === "wal") database.exec("PRAGMA synchronous = NORMAL");
}

/**
 * Opens (creating on first use) the local control-plane SQLite database and
 * brings its schema up to date (`migrateControlPlaneDb`). Cached at module scope for the
 * life of the process — `next dev` keeps one Node process per run, so this
 * matches the sqlite connection lifetime a real Node server would use.
 */
export function getControlPlaneDb(): DatabaseSync {
  if (db) return db;
  if (failedOpen && Date.now() - failedOpen.at < FAILED_OPEN_MEMORY_MS) throw failedOpen.error;
  const database = timedSync(currentRoute(), "db-open", openAndPrepare);
  db = database;
  return db;
}

/** When the open found an existing file with no schema and started it empty (an ISO time), else `null`: the clients page says it. */
export function startedEmptyAt(database: DatabaseSync): string | null {
  const row = database.prepare(`SELECT value FROM schema_meta WHERE key = ?`).get(STARTED_EMPTY_KEY) as { value?: string } | undefined;
  return row?.value ?? null;
}

/** Opens the file and sets it up; when the setup fails the handle is closed (not leaked) and the failure remembered. */
function openAndPrepare(): DatabaseSync {
  const file = databaseFile();
  let opened: DatabaseSync | null = null;
  try {
    if (file !== IN_MEMORY && !existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
    // A 0-byte file, or one whose rows were only in a lost `-wal`, opens as an empty database; a new install has no file
    // at all. Only the first is said to the Owner (AUD-17-d-003).
    const existed = file !== IN_MEMORY && existsSync(file);
    opened = openDatabase(file);
    configureConnection(opened);
    const hadSchema = opened.prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_meta'`).get() !== undefined;
    migrateControlPlaneDb(opened);
    if (existed && !hadSchema) {
      opened
        .prepare(`INSERT INTO schema_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING`)
        .run(STARTED_EMPTY_KEY, new Date().toISOString());
    }
    failedOpen = null;
    return opened;
  } catch (err) {
    try {
      opened?.close();
    } catch {
      // Already closed or never usable: nothing more to release.
    }
    failedOpen = { error: err, at: Date.now() };
    throw err;
  }
}

/** Test seam: the database file this computer uses outside tests; tests check how the data folder setting decides it. */
export function controlPlaneDbPath(): string {
  return configuredDatabaseFile();
}
