/**
 * `scripts/client-backup.mjs` (RS-SCALE-05): the daily encrypted backup of the client list and its restore. Everything
 * runs in temp folders with fake data: a temp `control-plane.db`, temp client files, a local bare git repository as the
 * "private repository" and a fake secrets file; no real secrets, no network.
 */
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createCipheriv, createHash, randomBytes, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { gzipSync } from "node:zlib";
import {
  BackupError,
  collectBackupFiles,
  decryptArchive,
  encryptArchive,
  fetchLatestArchive,
  HEADER_BYTES,
  pushArchive,
  resolveFolders,
  restoreArchive,
  runBackup,
  secretFileName,
  writeRestoredFiles,
} from "../../scripts/client-backup.mjs";

const PASSPHRASE = "fake test passphrase, never a real one";
const FIRST_DAY = new Date("2026-11-01T03:00:00Z");
/** Text that only exists in the plaintext rows and files: it must never appear in an archive. */
const CLIENT_NAMES = ["Δρ. Ζαχαρίας Παπαδόπουλος", "Ιατρείο Αναστασίου", "Dr Marker Unique Surname"];
const FILE_MARKER = "client-file-marker-9f3a1c";

interface Fixture {
  readonly folder: string;
  readonly databaseFile: string;
  readonly clientsDir: string;
  readonly database: DatabaseSync;
}

/** A temp editor data folder: a WAL database with client rows (the newest only in the `-wal` file), client files, a stray secrets file. */
function fixture(t: TestContext): Fixture {
  const folder = mkdtempSync(join(tmpdir(), "restoria-client-backup-test-"));
  const databaseFile = join(folder, "data", "control-plane.db");
  mkdirSync(dirname(databaseFile), { recursive: true });
  const database = new DatabaseSync(databaseFile);
  database.exec("PRAGMA journal_mode = WAL");
  database.exec("PRAGMA wal_autocheckpoint = 0");
  database.exec("CREATE TABLE clients (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, notes TEXT)");
  database.exec("CREATE TABLE client_tasks (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0)");
  const addClient = database.prepare("INSERT INTO clients (name, phone, notes) VALUES (?, ?, ?)");
  CLIENT_NAMES.forEach((name, index) => addClient.run(name, `+30 210 000 000${index}`, index === 1 ? null : `notes ${index} ${FILE_MARKER}`));
  database.prepare("INSERT INTO client_tasks (client_id, title, done) VALUES (?, ?, ?)").run(1, "Στείλε το τιμολόγιο", 1);
  database.prepare("INSERT INTO client_tasks (client_id, title, done) VALUES (?, ?, ?)").run(2, "Call back", 0);

  const clientsDir = join(folder, "data", "clients");
  mkdirSync(join(clientsDir, "nested"), { recursive: true });
  writeFileSync(join(clientsDir, "dr-papadopoulos.json"), JSON.stringify({ name: CLIENT_NAMES[0], marker: FILE_MARKER }, null, 2));
  writeFileSync(join(clientsDir, "dr-papadopoulos-2.json"), "{\"second\": true}\n");
  writeFileSync(join(clientsDir, "nested", "binary.bin"), Buffer.from([0, 1, 2, 255, 254, 0, 7]));
  // Files that must never be packed, whatever folder they sit in.
  writeFileSync(join(clientsDir, "secrets.json"), JSON.stringify({ cloudflareApiToken: "fake-token-should-never-be-archived" }));
  writeFileSync(join(clientsDir, "nested", "private.key"), "-----BEGIN PRIVATE KEY-----\nfake\n-----END PRIVATE KEY-----\n");
  writeFileSync(join(clientsDir, ".env.local"), "TOKEN=fake-env-token");

  t.after(() => {
    database.close();
    rmSync(folder, { recursive: true, force: true });
  });
  return { folder, databaseFile, clientsDir, database };
}

/** Every row of every table, in a fixed order, as plain JSON text. */
function dumpRows(databaseFile: string): string {
  const database = new DatabaseSync(databaseFile, { readOnly: true });
  try {
    const tables = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all() as { name: string }[];
    return JSON.stringify(tables.map(({ name }) => ({ name, rows: database.prepare(`SELECT * FROM ${name} ORDER BY 1`).all() })));
  } finally {
    database.close();
  }
}

/** The files of a folder (relative path with `/`, bytes as hex), sorted. */
function dumpFiles(folder: string): Record<string, string> {
  const result: Record<string, string> = {};
  const walk = (current: string, prefix: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(current, entry.name), `${prefix}${entry.name}/`);
      else result[`${prefix}${entry.name}`] = readFileSync(join(current, entry.name)).toString("hex");
    }
  };
  walk(folder, "");
  return result;
}

function makeArchive(source: Fixture, now = FIRST_DAY): Promise<Buffer> {
  return encryptArchive(collectBackupFiles({ databaseFile: source.databaseFile, clientsDir: source.clientsDir }), PASSPHRASE, now);
}

function bareRemote(t: TestContext): string {
  const folder = mkdtempSync(join(tmpdir(), "restoria-client-backup-remote-"));
  const remote = join(folder, "backup.git");
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", remote]);
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return remote;
}

const gitOut = (remote: string, ...args: string[]): string => execFileSync("git", ["--git-dir", remote, ...args], { encoding: "utf8" }).trim();

test("AC-001: a restore into a clean folder returns every client row and every client file", async (t) => {
  const source = fixture(t);
  assert.ok(existsSync(`${source.databaseFile}-wal`), "the newest rows are still only in the -wal file");
  const archive = await makeArchive(source);

  const target = join(source.folder, "restored");
  mkdirSync(target);
  const result = await restoreArchive(archive, PASSPHRASE, target);

  assert.equal(dumpRows(join(target, "control-plane.db")), dumpRows(source.databaseFile), "every row of every table is back");
  const restoredClients = new DatabaseSync(join(target, "control-plane.db"), { readOnly: true });
  assert.equal((restoredClients.prepare("SELECT COUNT(*) AS total FROM clients").get() as { total: number }).total, CLIENT_NAMES.length);
  restoredClients.close();
  const expectedFiles: Record<string, string> = {};
  for (const [path, hex] of Object.entries(dumpFiles(source.clientsDir))) {
    if (!secretFileName(path.split("/").at(-1) ?? "")) expectedFiles[`clients/${path}`] = hex;
  }
  const { "control-plane.db": _database, ...restoredFiles } = dumpFiles(target);
  assert.deepEqual(restoredFiles, expectedFiles, "every client file is back, byte for byte");
  assert.deepEqual(result.files.sort(), ["control-plane.db", ...Object.keys(expectedFiles)].sort());
});

test("AC-002: the archive is encrypted; it holds no secrets or key file; a wrong passphrase fails cleanly", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);

  for (const plaintext of [...CLIENT_NAMES, FILE_MARKER, "SQLite format 3", "dr-papadopoulos", "\"second\"", "cloudflareApiToken"]) {
    assert.ok(!archive.includes(Buffer.from(plaintext, "utf8")), `the archive bytes do not contain "${plaintext}"`);
  }
  assert.ok(!archive.includes(Buffer.from(PASSPHRASE, "utf8")), "the passphrase is not in the archive");
  assert.equal(archive.subarray(0, 4).toString("ascii"), "RSCB");
  assert.equal(archive[4], 1, "versioned header");

  const { files } = await decryptArchive(archive, PASSPHRASE);
  const names = files.map((file) => file.path);
  assert.ok(!names.some((name) => /secrets|\.key$|\.env/i.test(name)), `no secrets or key file in ${names.join(", ")}`);
  assert.ok(names.includes("control-plane.db") && names.includes("clients/dr-papadopoulos.json"));
  assert.ok(!files.some((file) => file.bytes.includes(Buffer.from("fake-token-should-never-be-archived"))));

  // Wrong passphrase: a BackupError, and a restore writes nothing.
  await assert.rejects(() => decryptArchive(archive, "another passphrase entirely"), (error: unknown) => error instanceof BackupError && /passphrase is wrong or the file is damaged/.test(error.message));
  const target = join(source.folder, "never-written");
  await assert.rejects(() => restoreArchive(archive, "another passphrase entirely", target), BackupError);
  assert.ok(!existsSync(target), "a failed restore creates nothing");
});

test("any changed byte (header, body or tag) fails authentication; two archives of the same data differ", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);
  for (const position of [2, 4, 10, HEADER_BYTES + 5, archive.length - 1]) {
    const damaged = Buffer.from(archive);
    damaged[position] ^= 0x01;
    await assert.rejects(() => decryptArchive(damaged, PASSPHRASE), BackupError, `byte ${position}`);
  }
  await assert.rejects(() => decryptArchive(archive.subarray(0, 20), PASSPHRASE), /not a Restoria client backup/);
  assert.ok(!archive.equals(await makeArchive(source)), "a fresh salt and IV every time");
});

test("restore refuses a folder that is not empty, and creates a folder that does not exist", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);
  const busy = join(source.folder, "busy");
  mkdirSync(busy);
  writeFileSync(join(busy, "keep.txt"), "mine");
  await assert.rejects(() => restoreArchive(archive, PASSPHRASE, busy), /is not empty/);
  assert.deepEqual(readdirSync(busy), ["keep.txt"], "nothing was written into it");

  const fresh = join(source.folder, "does", "not", "exist");
  await restoreArchive(archive, PASSPHRASE, fresh);
  assert.ok(existsSync(join(fresh, "control-plane.db")));
});

test("a passphrase shorter than 12 characters is refused", async (t) => {
  const source = fixture(t);
  await assert.rejects(() => encryptArchive(collectBackupFiles({ databaseFile: source.databaseFile, clientsDir: source.clientsDir }), "short", FIRST_DAY), /at least 12/);
});

test("the backup is pushed to a (local bare) repository; the newest 3 daily archives stay, as one root commit; the newest restores", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  const keep = 3;

  for (let day = 1; day <= 5; day += 1) {
    // The editor keeps working between backups: one more client each day.
    source.database.prepare("INSERT INTO clients (name) VALUES (?)").run(`Day ${day} client`);
    const now = new Date(`2026-11-0${day}T03:00:00Z`);
    const result = await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, keep, now });
    assert.equal(result.archiveName, `restoria-clients-2026-11-0${day}.rcb`);
  }

  assert.deepEqual(gitOut(remote, "ls-tree", "--name-only", "main").split("\n"), ["restoria-clients-2026-11-03.rcb", "restoria-clients-2026-11-04.rcb", "restoria-clients-2026-11-05.rcb"]);
  assert.equal(gitOut(remote, "rev-list", "--count", "main"), "1", "one root commit: old archives leave the history too");
  assert.equal(gitOut(remote, "rev-list", "--max-parents=0", "main"), gitOut(remote, "rev-parse", "main"));

  const latest = fetchLatestArchive({ remote });
  assert.equal(latest.name, "restoria-clients-2026-11-05.rcb");
  const target = join(source.folder, "from-remote");
  await restoreArchive(latest.bytes, PASSPHRASE, target);
  assert.equal(dumpRows(join(target, "control-plane.db")), dumpRows(source.databaseFile), "the newest archive holds all 8 clients");
});

test("a second run on the same day replaces that day's archive; an empty repository has nothing to restore", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  assert.throws(() => fetchLatestArchive({ remote }), /holds no archive yet/);
  await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: FIRST_DAY });
  await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: FIRST_DAY });
  assert.deepEqual(gitOut(remote, "ls-tree", "--name-only", "main").split("\n"), ["restoria-clients-2026-11-01.rcb"]);
});

/** Another PC pushes `name` to `remote` (a plain commit on top of the current branch). */
function foreignPush(t: TestContext, remote: string, name: string): void {
  const other = mkdtempSync(join(tmpdir(), "restoria-client-backup-other-"));
  t.after(() => rmSync(other, { recursive: true, force: true }));
  execFileSync("git", ["clone", "-q", remote, other]);
  writeFileSync(join(other, name), "from the other pc");
  execFileSync("git", ["-C", other, "add", "-A"]);
  execFileSync("git", ["-C", other, "-c", "user.name=other", "-c", "user.email=other@localhost", "commit", "-q", "-m", "other"]);
  execFileSync("git", ["-C", other, "push", "-q", "origin", "main"]);
}

const archivesIn = (remote: string): string[] => gitOut(remote, "ls-tree", "--name-only", "main").split("\n");

test("an archive another PC pushed before this run began is kept, and this run adds its own", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: FIRST_DAY });
  foreignPush(t, remote, "restoria-clients-2026-10-30.rcb");
  const archive = await makeArchive(source, new Date("2026-11-02T03:00:00Z"));
  const names = await pushArchive({ archive, remote, now: new Date("2026-11-02T03:00:00Z") });
  assert.ok(names.includes("restoria-clients-2026-10-30.rcb") && names.includes("restoria-clients-2026-11-02.rcb"));
});

test("a push another PC makes between this run's fetch and its push is refused by the lease, and that archive stays", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: FIRST_DAY });
  const now = new Date("2026-11-02T03:00:00Z");
  const archive = await makeArchive(source, now);
  await assert.rejects(
    () => pushArchive({ archive, remote, now, beforePush: () => foreignPush(t, remote, "restoria-clients-2026-11-03.rcb") }),
    (error: unknown) => error instanceof BackupError && /stale info|rejected/.test(error.message),
  );
  assert.deepEqual(archivesIn(remote), ["restoria-clients-2026-11-01.rcb", "restoria-clients-2026-11-03.rcb"], "the other PC's archive is still there; ours was not pushed");
});

test("a PC whose clock is behind the newest backup pushes nothing", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: new Date("2026-11-05T03:00:00Z") });
  const before = gitOut(remote, "rev-parse", "main");
  await assert.rejects(
    () => runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: new Date("2026-11-02T03:00:00Z") }),
    (error: unknown) => error instanceof BackupError && /clock is behind the newest backup; nothing was pushed/.test(error.message),
  );
  assert.equal(gitOut(remote, "rev-parse", "main"), before);
});

test("a same-day archive another PC made is not replaced unless --force; the archive records its PC", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  const base = { databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: FIRST_DAY };
  await runBackup({ ...base, host: "pc-stand-in" });
  const before = gitOut(remote, "rev-parse", "main");
  await assert.rejects(() => runBackup({ ...base, host: "pc-stale" }), (error: unknown) => error instanceof BackupError && /another PC \(pc-stand-in\).*nothing was pushed/.test(error.message));
  assert.equal(gitOut(remote, "rev-parse", "main"), before, "nothing was pushed");

  await runBackup({ ...base, host: "pc-stand-in" });
  assert.deepEqual(archivesIn(remote), ["restoria-clients-2026-11-01.rcb"], "the same PC may replace its own archive");

  await runBackup({ ...base, host: "pc-stale", force: true });
  const forced = fetchLatestArchive({ remote });
  assert.equal((await decryptArchive(forced.bytes, PASSPHRASE)).host, "pc-stale", "--force replaced it and the manifest names that PC");
});

test("an empty client list does not replace a backup that held clients, unless --allow-empty", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  const base = { databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote };
  await runBackup({ ...base, now: FIRST_DAY });
  source.database.exec("DELETE FROM client_tasks; DELETE FROM clients");
  const next = new Date("2026-11-02T03:00:00Z");
  await assert.rejects(() => runBackup({ ...base, now: next }), (error: unknown) => error instanceof BackupError && /no clients.*nothing was pushed/.test(error.message));
  assert.deepEqual(archivesIn(remote), ["restoria-clients-2026-11-01.rcb"]);
  await runBackup({ ...base, now: next, allowEmpty: true });
  assert.deepEqual(archivesIn(remote), ["restoria-clients-2026-11-01.rcb", "restoria-clients-2026-11-02.rcb"]);
});

test("the very first backup may hold no clients", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  source.database.exec("DELETE FROM client_tasks; DELETE FROM clients");
  await runBackup({ databaseFile: source.databaseFile, clientsDir: source.clientsDir, passphrase: PASSPHRASE, remote, now: FIRST_DAY });
  assert.deepEqual(archivesIn(remote), ["restoria-clients-2026-11-01.rcb"]);
});

test("git and gh get the token but never the backup passphrase", async () => {
  const { gitChildEnv } = await import("../../scripts/client-backup.mjs");
  const env = gitChildEnv({ NODE_ENV: "test", PATH: "x", RESTORIA_BACKUP_PASSPHRASE: PASSPHRASE, GH_TOKEN: "old" }, "fake-token");
  assert.equal(env.GH_TOKEN, "fake-token");
  assert.equal(env.GIT_TERMINAL_PROMPT, "0");
  assert.equal(env.PATH, "x");
  assert.ok(!("RESTORIA_BACKUP_PASSPHRASE" in env), "the passphrase is not passed on");
  assert.ok(!("RESTORIA_BACKUP_PASSPHRASE" in gitChildEnv({ NODE_ENV: "test", RESTORIA_BACKUP_PASSPHRASE: PASSPHRASE })), "also without a token (a local repository)");
});

test("a secrets file that cannot be read just now is an error, not «no passphrase saved»", async () => {
  const { storedPassphrase } = await import("../../scripts/client-backup.mjs");
  const missing = Object.assign(new Error("gone"), { code: "ENOENT" });
  assert.equal(await storedPassphrase(async () => { throw missing; }), null, "a missing file: nothing saved");
  assert.equal(await storedPassphrase(async () => null), null);
  assert.equal(await storedPassphrase(async () => PASSPHRASE), PASSPHRASE);
  await assert.rejects(
    () => storedPassphrase(async () => { throw new Error("busy"); }),
    (error: unknown) => error instanceof BackupError && error.message === "The editor's secrets file could not be read just now; try again.",
  );
});

test("a packaged copy with no option or variable keeps its data, sites and client files under %USERPROFILE%\\Restoria-data", (t) => {
  const root = mkdtempSync(join(tmpdir(), "restoria-client-backup-folders-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const program = join(root, "program");
  const profile = join(root, "profile");
  mkdirSync(program);
  writeFileSync(join(program, "restoria-packaged.json"), "{}\n");

  const packaged = resolveFolders({}, { NODE_ENV: "test", USERPROFILE: profile }, program);
  assert.equal(packaged.dataDir, join(profile, "Restoria-data", "data"));
  assert.equal(packaged.sitesDir, join(profile, "Restoria-data", "sites"));
  assert.equal(packaged.clientsDir, join(profile, "Restoria-data", "clients"));
  assert.equal(packaged.databaseFile, join(profile, "Restoria-data", "data", "control-plane.db"));

  const byHand = resolveFolders({}, { NODE_ENV: "test", USERPROFILE: profile, RESTORIA_DATA_DIR: join(root, "d"), RESTORIA_SITES_DIR: join(root, "s") }, program);
  assert.equal(byHand.dataDir, join(root, "d"), "a variable set by hand wins");
  assert.equal(byHand.sitesDir, join(root, "s"));

  const developer = resolveFolders({}, { NODE_ENV: "test", USERPROFILE: profile }, root);
  assert.equal(developer.dataDir, join(root, "data"), "without the marker file: <cwd>/data");
  assert.equal(developer.sitesDir, join(root, "data", "sites"));
});

/** Runs the command line through tsx (the editor's secrets reader is TypeScript), with a plain fake secrets file. */
function runCli(args: string[], env: Record<string, string>) {
  return spawnSync(process.execPath, ["--import", "tsx", "scripts/client-backup.mjs", ...args], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test", ...env },
    encoding: "utf8",
    timeout: 120_000,
  });
}

test("the command line backs up with the passphrase from the secrets file, restores, and refuses a non-empty folder", async (t) => {
  const source = fixture(t);
  const remote = bareRemote(t);
  const secretsFile = join(source.folder, "secrets.json");
  writeFileSync(secretsFile, JSON.stringify({ backupPassphrase: PASSPHRASE }));
  const env = { RESTORIA_SECRETS_FILE: secretsFile, RESTORIA_DATA_DIR: join(source.folder, "data"), RESTORIA_SITES_DIR: join(source.folder, "data", "sites"), RESTORIA_BACKUP_PASSPHRASE: "" };

  const backup = runCli(["backup", "--remote", remote], env);
  assert.equal(backup.status, 0, `${backup.stdout}${backup.stderr}`);
  assert.match(backup.stdout, /restoria-clients-\d{4}-\d{2}-\d{2}\.rcb pushed/);
  assert.ok(!`${backup.stdout}${backup.stderr}`.includes(PASSPHRASE), "the passphrase is never printed");
  const log = readFileSync(join(source.folder, "data", "client-backup", "runs.jsonl"), "utf8");
  assert.match(log, /"ok":true/);
  assert.ok(!log.includes(PASSPHRASE), "the passphrase is never logged");

  const target = join(source.folder, "cli-restore");
  const restore = runCli(["restore", "--remote", remote, "--into", target], env);
  assert.equal(restore.status, 0, `${restore.stdout}${restore.stderr}`);
  assert.equal(dumpRows(join(target, "control-plane.db")), dumpRows(source.databaseFile));

  const again = runCli(["restore", "--remote", remote, "--into", target], env);
  assert.equal(again.status, 1);
  assert.match(again.stderr, /is not empty/);

  const noPassphrase = runCli(["backup", "--remote", remote], { ...env, RESTORIA_SECRETS_FILE: join(source.folder, "missing.json") });
  assert.equal(noPassphrase.status, 1);
  assert.match(noPassphrase.stderr, /No backup passphrase/);
});

/** An authenticated archive with a hand-made container, as only a buggy backup tool could write it (the audit's restore-run.mjs does the same). */
function craftArchive(manifest: unknown, payload: Buffer = Buffer.alloc(0)): Buffer {
  const manifestBytes = Buffer.from(typeof manifest === "string" ? manifest : JSON.stringify(manifest), "utf8");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(manifestBytes.length);
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const header = Buffer.concat([Buffer.from("RSCB", "ascii"), Buffer.from([1]), salt, iv]);
  const key = scryptSync(PASSPHRASE.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(header);
  const body = Buffer.concat([cipher.update(gzipSync(Buffer.concat([length, manifestBytes, payload]))), cipher.final()]);
  return Buffer.concat([header, body, cipher.getAuthTag()]);
}

const manifestEntry = (path: string, bytes: Buffer) => ({ path, size: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });

/** An empty temp folder to restore into; the archives below are all refused before anything is written. */
function emptyTarget(t: TestContext): string {
  const folder = mkdtempSync(join(tmpdir(), "restoria-client-restore-refused-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test("a restore refuses device names and a file that is also a folder, and writes nothing", async (t) => {
  const bytes = Buffer.from("AAAA");
  const folder = emptyTarget(t);
  const target = join(folder, "into");
  const refused = /holds a file name that is not allowed/;
  // Built in memory only: no file with a device name is ever created on disk.
  for (const name of ["aux.json", "COM¹.json"]) {
    const archive = await encryptArchive([{ path: `clients/${name}`, bytes }], PASSPHRASE);
    await assert.rejects(() => restoreArchive(archive, PASSPHRASE, target), refused, name);
  }
  const fileThenFolder = craftArchive({ format: 1, createdAt: "x", files: [manifestEntry("clients", bytes), manifestEntry("clients/x.json", bytes)] }, Buffer.concat([bytes, bytes]));
  await assert.rejects(() => restoreArchive(fileThenFolder, PASSPHRASE, target), refused);
  const folderThenFile = craftArchive({ format: 1, createdAt: "x", files: [manifestEntry("Clients/x.json", bytes), manifestEntry("clients", bytes)] }, Buffer.concat([bytes, bytes]));
  await assert.rejects(() => restoreArchive(folderThenFile, PASSPHRASE, target), refused);
  const sameNameOtherCase = craftArchive({ format: 1, createdAt: "x", files: [manifestEntry("a.txt", bytes), manifestEntry("A.TXT", bytes)] }, Buffer.concat([bytes, bytes]));
  await assert.rejects(() => restoreArchive(sameNameOtherCase, PASSPHRASE, target), refused);
  assert.ok(!existsSync(target), "nothing was written, not even the folder");
});

test("a damaged file list is one plain sentence, not a JavaScript error", async (t) => {
  const target = join(emptyTarget(t), "into");
  const damaged = /The archive is damaged \(its file list cannot be read\)\. Nothing was restored\./;
  await assert.rejects(() => restoreArchive(craftArchive("not json at all"), PASSPHRASE, target), damaged);
  await assert.rejects(() => restoreArchive(craftArchive({ format: 1, createdAt: "x", files: [null] }), PASSPHRASE, target), /holds a file name that is not allowed/);
  await assert.rejects(() => restoreArchive(craftArchive("null"), PASSPHRASE, target), /file list is of a kind this version cannot read/);
  assert.ok(!existsSync(target));
});

test("a failing write removes the files and folders the restore had made, and leaves an existing empty target alone", (t) => {
  const bytes = Buffer.from("AAAA");
  const files = [
    { path: "clients/one.json", bytes },
    { path: "clients/two.json", bytes },
  ];
  const failOnSecond = (limit: number) => {
    let calls = 0;
    return (...writeArguments: Parameters<typeof writeFileSync>) => {
      calls += 1;
      if (calls === limit) throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
      writeFileSync(...writeArguments);
    };
  };

  const parent = emptyTarget(t);
  const missing = join(parent, "new", "target");
  assert.throws(() => writeRestoredFiles(missing, files, failOnSecond(2)), /The restore stopped at .*two\.json \(ENOSPC\); the files it had written were removed\./);
  assert.deepEqual(readdirSync(parent), [], "the target and every folder made for it are gone");

  const existing = emptyTarget(t);
  assert.throws(() => writeRestoredFiles(existing, files, failOnSecond(2)), /ENOSPC/);
  assert.deepEqual(readdirSync(existing), [], "an empty target that was already there stays, empty");

  writeRestoredFiles(existing, files);
  assert.deepEqual(Object.keys(dumpFiles(existing)).sort(), ["clients/one.json", "clients/two.json"]);
});

test("the command line says plainly that the archive is a folder or the target is a file", (t) => {
  const folder = emptyTarget(t);
  const env = { RESTORIA_BACKUP_PASSPHRASE: PASSPHRASE, RESTORIA_DATA_DIR: join(folder, "data"), RESTORIA_SITES_DIR: join(folder, "sites") };

  const archiveFolder = join(folder, "archive-folder");
  mkdirSync(archiveFolder);
  const asFolder = runCli(["restore", "--archive", archiveFolder, "--into", join(folder, "out")], env);
  assert.equal(asFolder.status, 1);
  assert.match(asFolder.stderr, /is a folder, not a backup archive/);
  assert.doesNotMatch(asFolder.stderr, /EISDIR/);

  const targetFile = join(folder, "target-file");
  writeFileSync(targetFile, "mine");
  const archiveFile = join(folder, "any.rcb");
  writeFileSync(archiveFile, "not an archive");
  const intoFile = runCli(["restore", "--archive", archiveFile, "--into", targetFile], env);
  assert.equal(intoFile.status, 1);
  assert.match(intoFile.stderr, /is a file, not a folder/);
  assert.doesNotMatch(intoFile.stderr, /ENOTDIR/);
  assert.equal(readFileSync(targetFile, "utf8"), "mine");
});

test("AUD-17-c-001: files are written beside the target, which appears only when complete", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);
  const target = join(source.folder, "restored-late");
  let calls = 0;
  const watching = (...writeArguments: Parameters<typeof writeFileSync>) => {
    calls += 1;
    if (calls === 2) {
      assert.ok(!existsSync(target), "the target does not exist while files are being written");
      assert.equal(readdirSync(source.folder).filter((name) => name.startsWith(".restored-late.restoring-")).length, 1);
    }
    writeFileSync(...writeArguments);
  };
  const result = await restoreArchive(archive, PASSPHRASE, target, watching);
  assert.ok(calls >= 2, "the hook ran");
  assert.deepEqual(readdirSync(source.folder).filter((name) => name.includes(".restoring-")), [], "no staging folder remains");
  assert.deepEqual(Object.keys(dumpFiles(target)).sort(), result.files.sort(), "the target holds every file");
});

test("an existing empty target is replaced by the restored folder", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);
  const target = join(source.folder, "empty-before");
  mkdirSync(target);
  await restoreArchive(archive, PASSPHRASE, target);
  assert.ok(existsSync(join(target, "control-plane.db")));
  assert.deepEqual(readdirSync(source.folder).filter((name) => name.includes(".restoring-")), []);
});

test("a write failure leaves neither the target nor a staging folder", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);
  const target = join(source.folder, "never-appears");
  let calls = 0;
  const failing = (...writeArguments: Parameters<typeof writeFileSync>) => {
    calls += 1;
    if (calls === 2) throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    writeFileSync(...writeArguments);
  };
  await assert.rejects(() => restoreArchive(archive, PASSPHRASE, target, failing), /The restore stopped at .*\(ENOSPC\)/);
  assert.ok(!existsSync(target));
  assert.deepEqual(readdirSync(source.folder).filter((name) => name.includes("never-appears")), []);
});

test("the not-empty sentence names a stopped restore", async (t) => {
  const source = fixture(t);
  const archive = await makeArchive(source);
  const busy = join(source.folder, "busy-again");
  mkdirSync(busy);
  writeFileSync(join(busy, "half.txt"), "x");
  await assert.rejects(() => restoreArchive(archive, PASSPHRASE, busy), /If an earlier restore into it was stopped, delete the folder and run the restore again\./);
});
