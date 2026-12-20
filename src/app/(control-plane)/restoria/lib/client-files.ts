/**
 * The client files «Νέος πελάτης…» writes (plan 39 task 2a): kept in the editor's own data, next to the sites
 * (`<data>/clients/<folder>.json`, beside `<data>/sites/`), never in the tracked `templates/` folder — so a zipped or
 * updated copy of the editor keeps them with the sites, and «Επιλογή αρχείου…» of «Νέος πελάτης…» can make the site
 * again from one. A file that exists is never overwritten: the next free name is taken (`<folder>-2.json`). The file is
 * written to a temp name, flushed and renamed, so a stop never leaves a truncated `<folder>.json` (AUD-17-a-004).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { sitesRoot, validateSiteSlug, writeFileAtomic } from "./sites";

const CLIENTS_FOLDER = "clients";

/** `<data>/clients`: the folder that holds `sites/` (`RESTORIA_SITES_DIR`'s parent), then `clients`. */
export function clientFilesDir(): string {
  return join(dirname(sitesRoot()), CLIENTS_FOLDER);
}

/** The first free `<slug>.json`, `<slug>-2.json`, … in `dir`. */
function freeFileName(dir: string, slug: string): string {
  let name = `${slug}.json`;
  for (let n = 2; existsSync(join(dir, name)); n++) name = `${slug}-${n}.json`;
  return name;
}

/** Write `file` (the client file, as JSON would hold it) for site `slug`; answers the file's full path. */
export function saveClientFile(slug: string, file: Record<string, unknown>): string {
  validateSiteSlug(slug);
  const dir = clientFilesDir();
  mkdirSync(dir, { recursive: true });
  const path = join(dir, freeFileName(dir, slug));
  // The free-name check and the write are one synchronous run, so nothing in this process can take the name in between.
  writeFileAtomic(path, `${JSON.stringify(file, null, 2)}\n`);
  return path;
}

// ---------------------------------------------------------------------------------------------------------
// Whose file it is (CP-SITES-03). A file holds the prospect's name, phone, e-mail and accounts, and its name comes from the
// site's folder (`<folder>.json`, then `<folder>-2.json`), so a folder name used twice makes two files. Each written file is
// noted against its site (`recordKeptClientFile`), then assigned to the client record the creation flow made or linked,
// for exactly that file name (`assignKeptClientFile`, as many files as he has); deleting a client removes only the files
// assigned to him (`removeKeptClientFiles`). Files written before this was kept are noted once by `backfillClientFiles`.

/** Notes the file `path` (as `saveClientFile` answered it) as site `siteSlug`'s, not yet any client's. */
export function recordKeptClientFile(db: DatabaseSync, siteSlug: string, path: string): void {
  db.prepare(`INSERT OR REPLACE INTO client_files (file_name, site_slug, client_id, created_at) VALUES (?, ?, NULL, ?)`).run(basename(path), siteSlug, new Date().toISOString());
}

/**
 * The file `path` (the one the site's creation answered as `clientFile`) becomes client `clientId`'s. Only a file noted for
 * site `siteSlug` that nobody owns yet is assigned, so a made-up or foreign name changes nothing; a client may own several.
 */
export function assignKeptClientFile(db: DatabaseSync, clientId: number, siteSlug: string, path: unknown): void {
  if (typeof path !== "string" || path === "" || siteSlug === "") return;
  db.prepare(`UPDATE client_files SET client_id = ? WHERE file_name = ? AND site_slug = ? AND client_id IS NULL`).run(clientId, basename(path), siteSlug);
}

/** The folder a client file says it is for (its own `slug` field), `null` when the file cannot be read or has none. */
function slugOfFile(path: string): string | null {
  try {
    const slug = (JSON.parse(readFileSync(path, "utf8")) as { slug?: unknown } | null)?.slug;
    return typeof slug === "string" && slug !== "" ? slug : null;
  } catch {
    return null;
  }
}

const BACKFILL_KEY = "client_files_backfilled";
const backfilled = new WeakSet<DatabaseSync>();

/** Notes every unknown file and writes the marker; the caller wraps it in one transaction. */
function noteOldClientFiles(db: DatabaseSync): void {
  const dir = clientFilesDir();
  const names = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".json")) : [];
  const known = new Set((db.prepare(`SELECT file_name FROM client_files`).all() as unknown as { file_name: string }[]).map((row) => row.file_name));
  const clients = db.prepare(`SELECT id, site_slug FROM clients WHERE site_slug <> ''`).all() as unknown as { id: number; site_slug: string }[];
  const insert = db.prepare(`INSERT OR IGNORE INTO client_files (file_name, site_slug, client_id, created_at) VALUES (?, ?, ?, ?)`);
  const now = new Date().toISOString();
  for (const name of names.filter((candidate) => !known.has(candidate))) {
    const slug = slugOfFile(join(dir, name));
    const linked = clients.filter((client) => client.site_slug === slug);
    const owner = linked.length === 1 ? linked[0] : null;
    insert.run(name, slug ?? name.replace(/\.json$/, ""), owner?.id ?? null, now);
  }
  db.prepare(`INSERT OR IGNORE INTO schema_meta (key, value) VALUES (?, ?)`).run(BACKFILL_KEY, now);
}

/**
 * Once per database (CP-SITES-03): notes every `data/clients/*.json` written before migration 8, and assigns one to a client
 * only when the file's own `slug` names a folder that exactly one client links. A file with no readable `slug`, or that fits none
 * or several clients, stays unowned (it is listed in the guide as a file to remove by hand). Safe to call on every open: a marker
 * in `schema_meta` makes it run once. The notes and the marker go in one transaction and the database is remembered only after
 * it committed, so a failure (logged, never thrown) leaves no marker and the next request tries again.
 */
export function backfillClientFiles(db: DatabaseSync): void {
  if (backfilled.has(db)) return;
  try {
    if (db.prepare(`SELECT 1 FROM schema_meta WHERE key = ?`).get(BACKFILL_KEY)) {
      backfilled.add(db);
      return;
    }
    db.exec("BEGIN IMMEDIATE");
    try {
      noteOldClientFiles(db);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    backfilled.add(db);
  } catch (err) {
    console.error("[restoria/clients] the old client files could not be noted; the next request tries again", err);
  }
}

/**
 * Removes the files client `clientId` claimed from the disk (one already gone counts as removed). A file that cannot be
 * removed stays noted, so a later try finds it; the first such failure is thrown after the others were removed.
 */
export function removeKeptClientFiles(db: DatabaseSync, clientId: number): void {
  const rows = db.prepare(`SELECT file_name FROM client_files WHERE client_id = ?`).all(clientId) as unknown as { file_name: string }[];
  let failure: unknown = null;
  for (const { file_name: fileName } of rows) {
    try {
      rmSync(join(clientFilesDir(), basename(fileName)), { force: true });
      db.prepare(`DELETE FROM client_files WHERE file_name = ?`).run(fileName);
    } catch (err) {
      failure ??= err;
    }
  }
  if (failure) throw failure;
}
