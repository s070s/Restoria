/**
 * Where the control-plane database lives (plan 39 task 7): `RESTORIA_DATA_DIR` moves it out of the program folder,
 * so a packaged copy can be replaced by a newer zip without touching it. The database itself is never opened here.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, it, mock } from "node:test";
import {
  BUSY_TIMEOUT_MS,
  configureConnection,
  controlPlaneDataDir,
  controlPlaneDbPath,
  FAILED_OPEN_MEMORY_MS,
  getControlPlaneDb,
  migrateControlPlaneDb,
  setDatabaseOpenerForTests,
  startedEmptyAt,
} from "./db";

const previous = process.env.RESTORIA_DATA_DIR;

afterEach(() => {
  if (previous === undefined) delete process.env.RESTORIA_DATA_DIR;
  else process.env.RESTORIA_DATA_DIR = previous;
});

describe("control-plane data folder", () => {
  it("defaults to data/ under the working directory", () => {
    delete process.env.RESTORIA_DATA_DIR;
    assert.equal(controlPlaneDataDir(), join(process.cwd(), "data"));
    assert.equal(controlPlaneDbPath(), join(process.cwd(), "data", "control-plane.db"));
  });

  it("follows RESTORIA_DATA_DIR, read on every call", () => {
    process.env.RESTORIA_DATA_DIR = join("elsewhere", "restoria-data");
    assert.equal(controlPlaneDataDir(), resolve("elsewhere", "restoria-data"));
    assert.equal(controlPlaneDbPath(), join(resolve("elsewhere", "restoria-data"), "control-plane.db"));
  });

  it("treats an empty value as not set", () => {
    process.env.RESTORIA_DATA_DIR = "";
    assert.equal(controlPlaneDataDir(), join(process.cwd(), "data"));
  });
});

describe("control-plane migrations", () => {
  it("bring a new database to the newest version, «Αναβάθμιση όλων…»'s tables included (plan 40), and change nothing twice", () => {
    const database = new DatabaseSync(":memory:");
    try {
      migrateControlPlaneDb(database);
      const tables = (database.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]).map((row) => row.name);
      for (const table of ["colleagues", "clients", "upgrade_runs", "upgrade_run_sites"]) assert.ok(tables.includes(table), table);
      const version = () => Number((database.prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`).get() as { value: string }).value);
      const first = version();
      assert.ok(first >= 3);
      migrateControlPlaneDb(database);
      assert.equal(version(), first);
    } finally {
      database.close();
    }
  });

  it("RS-SCALE-13: the first site of a run in a state is one index lookup, not a walk past the sites already done", () => {
    const database = new DatabaseSync(":memory:");
    try {
      migrateControlPlaneDb(database);
      const plan = database.prepare(`EXPLAIN QUERY PLAN SELECT * FROM upgrade_run_sites WHERE run_id = ? AND state = ? ORDER BY position LIMIT 1`).all(1, "pending") as { detail: string }[];
      const text = plan.map((row) => row.detail).join(" | ");
      assert.match(text, /USING (COVERING )?INDEX upgrade_run_sites_by_state/);
      assert.doesNotMatch(text, /TEMP B-TREE/);
    } finally {
      database.close();
    }
  });
});

describe("control-plane migration 10 (the clients' site facts, RS-SCALE-14)", () => {
  it("adds the empty table `client_site_facts` to a database at version 9, keeps its clients, and changes nothing twice", () => {
    const database = new DatabaseSync(":memory:");
    try {
      migrateControlPlaneDb(database);
      database.exec(`INSERT INTO clients (name, status, created_at, updated_at) VALUES ('Δρ. Α', 'client', 'now', 'now')`);
      database.exec(`DROP TABLE client_site_facts`);
      // Back to what version 9 held: the columns of migrations 11 (RS-SCALE-03) and 12 (UXF-19) are not there yet, or their ALTERs would run twice.
      database.exec(`ALTER TABLE upgrade_run_sites DROP COLUMN local_build`);
      database.exec(`ALTER TABLE mail_settings DROP COLUMN login`);
      database.exec(`UPDATE schema_meta SET value = '9' WHERE key = 'schema_version'`);

      migrateControlPlaneDb(database);
      const count = (table: string) => (database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
      assert.equal(count("client_site_facts"), 0, "the table is there and empty; the first open of «Πελάτες» fills it");
      assert.equal(count("clients"), 1);
      const version = () => (database.prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`).get() as { value: string }).value;
      assert.ok(Number(version()) >= 10, "migration 10 ran (later migrations may follow)");
      const tables = (database.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]).map((row) => row.name);
      assert.ok(tables.includes("client_site_facts"));

      const afterTen = version();
      database.exec(`INSERT INTO client_site_facts (site_slug, stamp, version, facts) VALUES ('dr-a', 's', '1:2', 'null')`);
      migrateControlPlaneDb(database);
      assert.equal(count("client_site_facts"), 1);
      assert.equal(version(), afterTen, "nothing is applied twice");
    } finally {
      database.close();
    }
  });

  it("a database an earlier build left at version 9 (this table, no index of the upgrade queue) gets the index too", () => {
    const database = new DatabaseSync(":memory:");
    try {
      migrateControlPlaneDb(database);
      database.exec(`DROP INDEX upgrade_run_sites_by_state`);
      // Back to what version 9 held: the columns of migrations 11 (RS-SCALE-03) and 12 (UXF-19) are not there yet, or their ALTERs would run twice.
      database.exec(`ALTER TABLE upgrade_run_sites DROP COLUMN local_build`);
      database.exec(`ALTER TABLE mail_settings DROP COLUMN login`);
      database.exec(`UPDATE schema_meta SET value = '9' WHERE key = 'schema_version'`);

      migrateControlPlaneDb(database);
      const named = (type: string, name: string) => (database.prepare(`SELECT COUNT(*) AS count FROM sqlite_master WHERE type = ? AND name = ?`).get(type, name) as { count: number }).count;
      assert.equal(named("index", "upgrade_run_sites_by_state"), 1, "the upgrade queue's index is back");
      assert.equal(named("table", "client_site_facts"), 1);
    } finally {
      database.close();
    }
  });

  it("RS-SCALE-03: migration 11 adds the build flag to a run's sites; a site of an older run keeps building on this PC", () => {
    const database = new DatabaseSync(":memory:");
    try {
      migrateControlPlaneDb(database);
      database.exec(`ALTER TABLE upgrade_run_sites DROP COLUMN local_build`);
      database.exec(`ALTER TABLE mail_settings DROP COLUMN login`); // migration 12 (UXF-19) would otherwise add it twice
      database.exec(`UPDATE schema_meta SET value = '10' WHERE key = 'schema_version'`);
      database.exec(`INSERT INTO upgrade_runs (phase, created_at, updated_at) VALUES ('upgrading', 'now', 'now')`);
      database.exec(`INSERT INTO upgrade_run_sites (run_id, position, slug, display_name, state) VALUES (1, 0, 'dr-a', 'Δρ. Α', 'ready')`);

      migrateControlPlaneDb(database);
      const row = database.prepare(`SELECT local_build FROM upgrade_run_sites WHERE slug = 'dr-a'`).get() as { local_build: number };
      assert.equal(row.local_build, 1, "built on this PC, as before");
      migrateControlPlaneDb(database);
      assert.equal((database.prepare(`SELECT COUNT(*) AS count FROM upgrade_run_sites`).get() as { count: number }).count, 1, "nothing is applied twice");
    } finally {
      database.close();
    }
  });
});

describe("control-plane migrations from two windows", () => {
  it("DATA-009: a second window that migrates the same older file at the same moment skips the steps the first applied", () => {
    const folder = mkdtempSync(join(tmpdir(), "restoria-db-"));
    const file = join(folder, "control-plane.db");
    const first = new DatabaseSync(file);
    const second = new DatabaseSync(file);
    try {
      configureConnection(first);
      configureConnection(second);
      // The second window's transaction starts just after the first window has migrated everything.
      let raced = false;
      const racing = new Proxy(second, {
        get(target, name) {
          const value = Reflect.get(target, name, target) as unknown;
          if (name !== "exec" || typeof value !== "function") return typeof value === "function" ? value.bind(target) : value;
          return (sql: string) => {
            if (!raced && sql.startsWith("BEGIN")) {
              raced = true;
              migrateControlPlaneDb(first);
            }
            return target.exec(sql);
          };
        },
      });
      assert.doesNotThrow(() => migrateControlPlaneDb(racing));
      assert.ok(raced);
      const columns = (second.prepare("PRAGMA table_info(upgrade_runs)").all() as { name: string }[]).map((row) => row.name);
      assert.ok(columns.includes("backoff_until"));
    } finally {
      first.close();
      second.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe("control-plane database connection", () => {
  it("waits for another window's write and uses the write-ahead log (L13)", () => {
    const folder = mkdtempSync(join(tmpdir(), "restoria-db-"));
    const database = new DatabaseSync(join(folder, "control-plane.db"));
    try {
      configureConnection(database);
      assert.equal((database.prepare("PRAGMA journal_mode").get() as { journal_mode: string }).journal_mode, "wal");
      assert.equal((database.prepare("PRAGMA busy_timeout").get() as { timeout: number }).timeout, BUSY_TIMEOUT_MS);
      const NORMAL = 1;
      assert.equal((database.prepare("PRAGMA synchronous").get() as { synchronous: number }).synchronous, NORMAL);
    } finally {
      database.close();
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe("control-plane database open", () => {
  /** A database whose setup fails after it opened, counting how often it was opened and closed. */
  function failingOpener() {
    const state = { opened: 0, closed: 0 };
    const opener = () => {
      state.opened += 1;
      return {
        exec: () => {
          throw new Error("database is locked");
        },
        close: () => {
          state.closed += 1;
        },
      } as unknown as DatabaseSync;
    };
    return { state, opener };
  }

  afterEach(() => {
    mock.timers.reset();
    setDatabaseOpenerForTests(null);
  });

  it("closes the handle when its setup fails, and does not try again within the remembered window", () => {
    mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
    const { state, opener } = failingOpener();
    setDatabaseOpenerForTests(opener);
    assert.throws(() => getControlPlaneDb(), /database is locked/);
    assert.deepEqual(state, { opened: 1, closed: 1 }, "the half-opened handle was closed, not leaked");
    mock.timers.tick(FAILED_OPEN_MEMORY_MS - 1);
    assert.throws(() => getControlPlaneDb(), /database is locked/);
    assert.equal(state.opened, 1, "inside the window the failure is answered without opening the file again");
    mock.timers.tick(2);
    assert.throws(() => getControlPlaneDb(), /database is locked/);
    assert.equal(state.opened, 2, "after the window it tries again");
    assert.equal(state.closed, 2);
  });

  it("writes the scaffolded_by marker once: a database that has it is not written to again on open", () => {
    const real = new DatabaseSync(":memory:");
    const statements: string[] = [];
    const watched = {
      exec: (sql: string) => real.exec(sql),
      prepare: (sql: string) => {
        statements.push(sql);
        return real.prepare(sql);
      },
    } as unknown as DatabaseSync;
    try {
      migrateControlPlaneDb(watched);
      const inserts = () => statements.filter((sql) => sql.includes("INSERT INTO schema_meta") && sql.includes("scaffolded_by")).length;
      assert.equal(inserts(), 1, "the first open writes it");
      migrateControlPlaneDb(watched);
      assert.equal(inserts(), 1, "the second open finds it and writes nothing");
    } finally {
      real.close();
    }
  });
});

describe("control-plane database started empty (AUD-17-d-003)", () => {
  const previousDatabase = process.env.RESTORIA_CONTROL_PLANE_DB;
  let folder = "";
  let opened: DatabaseSync | null = null;

  afterEach(() => {
    if (previousDatabase === undefined) delete process.env.RESTORIA_CONTROL_PLANE_DB;
    else process.env.RESTORIA_CONTROL_PLANE_DB = previousDatabase;
    setDatabaseOpenerForTests(null);
    // Windows cannot delete a file that is still open.
    opened?.close();
    opened = null;
    rmSync(folder, { recursive: true, force: true });
  });

  /** A fresh temp folder; the database file `name` in it is the one the editor would open. */
  function useFile(name: string): string {
    folder = mkdtempSync(join(tmpdir(), "restoria-db-empty-"));
    const file = join(folder, name);
    process.env.RESTORIA_CONTROL_PLANE_DB = file;
    setDatabaseOpenerForTests(null);
    return file;
  }

  /** The editor's cached database, kept so the test can close it. */
  function open(): DatabaseSync {
    opened = getControlPlaneDb();
    return opened;
  }

  it("says so when an existing 0-byte file is opened", () => {
    writeFileSync(useFile("control-plane.db"), "");
    assert.match(startedEmptyAt(open()) ?? "", /^\d{4}-\d{2}-\d{2}T/);
  });

  it("says nothing for a new install (no file yet)", () => {
    useFile("control-plane.db");
    assert.equal(startedEmptyAt(open()), null);
  });

  it("says nothing for a database already migrated and reopened", () => {
    useFile("control-plane.db");
    open().close();
    setDatabaseOpenerForTests(null);
    assert.equal(startedEmptyAt(open()), null);
  });
});
