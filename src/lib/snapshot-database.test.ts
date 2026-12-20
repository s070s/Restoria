/**
 * `scripts/snapshot-database.mjs` (plan 53, OPS-005): the backup's copy of the WAL-mode database holds what is still
 * only in the `-wal` file, is one file, and the restore test opens it and counts the clients.
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { describeDatabase, snapshotDatabase } from "../../scripts/snapshot-database.mjs";

/**
 * A temp folder with a database like the editor's: WAL mode, the newest rows still only in the `-wal` file, the
 * connection left open (closed before the folder is removed).
 */
function liveDatabase(t: TestContext): { folder: string; source: string } {
  const folder = mkdtempSync(join(tmpdir(), "restoria-snapshot-"));
  const source = join(folder, "control-plane.db");
  const database = new DatabaseSync(source);
  t.after(() => {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  });
  database.exec("PRAGMA journal_mode = WAL");
  database.exec("PRAGMA wal_autocheckpoint = 0");
  database.exec("CREATE TABLE clients (id INTEGER PRIMARY KEY, name TEXT)");
  database.exec("INSERT INTO clients (name) VALUES ('Α'), ('Β'), ('Γ')");
  return { folder, source };
}

test("the copy holds the rows still in the -wal file, as one file the restore test can open", (t) => {
  const { folder, source } = liveDatabase(t);
  assert.ok(existsSync(`${source}-wal`), "the newest rows are in the -wal file");

  // The backup script writes the copy into a staging folder of its own.
  const copyFile = join(mkdtempSync(join(folder, "staging-")), "control-plane.db");
  snapshotDatabase(source, copyFile);
  assert.ok(!existsSync(`${copyFile}-wal`), "the copy is one file");
  assert.deepEqual(describeDatabase(copyFile), { integrity: "ok", counts: { clients: 3 } });
});

test("the copy is never written over a file, and a missing database is a plain error", (t) => {
  const { folder, source } = liveDatabase(t);
  const copyFile = join(folder, "copy.db");
  snapshotDatabase(source, copyFile);
  assert.throws(() => snapshotDatabase(source, copyFile), /already exists/);
  assert.throws(() => snapshotDatabase(join(folder, "missing.db"), join(folder, "other.db")), /does not exist/);
  assert.throws(() => describeDatabase(join(folder, "missing.db")), /does not exist/);
});
