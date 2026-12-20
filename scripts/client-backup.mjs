#!/usr/bin/env node
/**
 * The daily encrypted backup of the client list, off the PC (RS-SCALE-05), and its restore.
 *
 *   npx tsx scripts/client-backup.mjs backup [--data <folder>] [--clients <folder>] [--sites <folder>] [--remote <url>] [--keep 30] [--force] [--allow-empty]
 *   npx tsx scripts/client-backup.mjs restore --into <empty folder> (--archive <file> | --remote [url])
 *   npx tsx scripts/client-backup.mjs set-passphrase
 *
 * WHAT IS BACKED UP: `control-plane.db` (one consistent copy made by SQLite's own `VACUUM INTO`, never the live file
 * and its `-wal` one by one: `snapshot-database.mjs`) and every file of the client-files folder `clients/`. Nothing else:
 * the sites live in their own GitHub repositories, and the monthly USB copy (`backup-owner-data.ps1`) keeps the rest.
 * A file whose name looks like a key or a secrets file (`secretFileName`) is never packed, whatever folder it is in.
 *
 * THE ARCHIVE is one file, `restoria-clients-<UTC date>.rcb`, made with Node's `crypto` only:
 *   header (33 bytes, authenticated): "RSCB", version byte (1), random salt (16), random IV (12)
 *   body: AES-256-GCM ciphertext of the gzipped container, then the 16-byte authentication tag
 * The key comes from the passphrase with scrypt (N 32768, r 8, p 1) and the salt, so each archive has its own key. A wrong
 * passphrase or any changed byte fails the authentication tag before anything is read or written. The container holds
 * a JSON manifest (path, size, SHA-256 of every file) and the file bytes; restore checks every hash again.
 * The passphrase is never written into the archive, the repository, a log or a message. It is `RESTORIA_BACKUP_PASSPHRASE`,
 * else the editor's secrets file (`backupPassphrase`, saved by `set-passphrase`, read by `readBackupPassphrase`).
 *
 * WHERE IT GOES: the private repository `<org>/restoria-client-backup` of the business organisation (the org from the
 * editor's settings, else `Restoria-Sites`), through `git` with `gh auth git-credential` as the editor does for its other
 * GitHub writes (the token of the settings' account, in the command's `GH_TOKEN`, never in an argument). A repository that
 * is not private is refused. HISTORY: a run keeps the newest `KEEP_DAILY` (30) daily archives and writes them as ONE new
 * root commit, pushed with `--force-with-lease` against the commit it just fetched. Old archives therefore leave the
 * history too, so the repository stays about 30 archives big instead of growing for ever; the lease makes a run on
 * another PC fail rather than overwrite a push it has not seen. A `--remote` that is not an https GitHub address (a local
 * bare repository in the tests) needs no login.
 *
 * GUARDS (each refuses with one sentence and pushes nothing): the PC clock is behind the newest archive; the same day's
 * archive was made by another PC (its host name is in the manifest; `--force` replaces it); the new copy holds no clients
 * while the newest archive's database had some (`--allow-empty`).
 *
 * Exit code 0 on success, 1 with one sentence on any failure. Each backup adds one line (no secret) to
 * `<data>/client-backup/runs.jsonl`.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from "node:crypto";
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { gunzipSync, gzipSync } from "node:zlib";
import { isWindowsSafeFileName } from "../src/lib/windows-names.ts";
import { resolveFolders as resolveEditorFolders } from "./fleet-health.mjs";
import { describeDatabase, snapshotDatabase } from "./snapshot-database.mjs";

const MAGIC = Buffer.from("RSCB", "ascii");
const FORMAT_VERSION = 1;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
export const HEADER_BYTES = MAGIC.length + 1 + SALT_BYTES + IV_BYTES;
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
/** The container is held in memory: client files and the database are small, and a runaway folder must not fill the PC. */
const MAX_PLAIN_BYTES = 256 * 1024 * 1024;
const MIN_PASSPHRASE_LENGTH = 12;
/** How many daily archives stay in the repository: a month, so damage noticed late can still be undone. */
const KEEP_DAILY = 30;
export const DATABASE_NAME = "control-plane.db";
export const CLIENTS_FOLDER = "clients";
const ARCHIVE_PREFIX = "restoria-clients-";
const ARCHIVE_SUFFIX = ".rcb";
const DEFAULT_ORG = "Restoria-Sites";
const BACKUP_REPO_NAME = "restoria-client-backup";
const PASSPHRASE_ENV = "RESTORIA_BACKUP_PASSPHRASE";
const BACKUP_BRANCH = "main";
const GIT_TIMEOUT_MS = 5 * 60 * 1000;
const GITHUB_HTTPS = /^https:\/\/github\.com\//i;
const ARCHIVE_NAME = /^restoria-clients-\d{4}-\d{2}-\d{2}\.rcb$/;

/** A sentence for the person at the keyboard (the CLI prints `.message`). */
export class BackupError extends Error {}

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** Names that look like keys or secrets: never packed, so a stray file in `clients/` cannot leak one. */
export function secretFileName(name) {
  return /^secrets?([._-].*)?$/i.test(name) || /^\.env/i.test(name) || /\.(pem|key|pfx|p12|ppk)$/i.test(name) || /^id_(rsa|dsa|ecdsa|ed25519)/i.test(name) || /^\.dev\.vars/i.test(name);
}

function assertPassphrase(passphrase) {
  if (typeof passphrase !== "string" || passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new BackupError(`The backup passphrase must be at least ${MIN_PASSPHRASE_LENGTH} characters long.`);
  }
}

function deriveKey(passphrase, salt) {
  return new Promise((resolveKey, rejectKey) => {
    scrypt(passphrase.normalize("NFKC"), salt, KEY_BYTES, SCRYPT_OPTIONS, (error, key) => (error ? rejectKey(error) : resolveKey(key)));
  });
}

// ------------------------------------------------------------------------------------------------ container

/** The files of `clients/` (every depth; links and other non-files skipped; secret-looking names skipped) as `{path, bytes}`. */
function readClientFiles(clientsDir) {
  const files = [];
  if (!existsSync(clientsDir)) return files;
  const walk = (folder, prefix) => {
    for (const entry of readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (secretFileName(entry.name)) continue;
      const full = join(folder, entry.name);
      if (lstatSync(full).isSymbolicLink()) continue;
      if (entry.isDirectory()) walk(full, `${prefix}${entry.name}/`);
      else if (entry.isFile()) files.push({ path: `${prefix}${entry.name}`, bytes: readFileSync(full) });
    }
  };
  walk(clientsDir, `${CLIENTS_FOLDER}/`);
  return files;
}

/** The files to archive: the database's consistent copy and the client files. Throws when the copy fails its integrity check. */
export function collectBackupFiles({ databaseFile, clientsDir }) {
  const staging = mkdtempSync(join(tmpdir(), "restoria-client-backup-"));
  try {
    const copy = join(staging, DATABASE_NAME);
    snapshotDatabase(databaseFile, copy);
    const { integrity } = describeDatabase(copy);
    if (integrity !== "ok") throw new BackupError(`The database copy failed SQLite's integrity check (${integrity}); nothing was backed up.`);
    return [{ path: DATABASE_NAME, bytes: readFileSync(copy) }, ...readClientFiles(clientsDir)];
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

/** How many rows the `clients` table of a database file's bytes has; `null` when the table is missing. */
function clientCountOf(databaseBytes) {
  const staging = mkdtempSync(join(tmpdir(), "restoria-client-backup-count-"));
  try {
    const copy = join(staging, DATABASE_NAME);
    writeFileSync(copy, databaseBytes);
    return describeDatabase(copy).counts.clients ?? null;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function packContainer(files, now, host) {
  const manifest = { format: FORMAT_VERSION, createdAt: now.toISOString(), host, files: files.map((file) => ({ path: file.path, size: file.bytes.length, sha256: sha256(file.bytes) })) };
  const manifestBytes = Buffer.from(JSON.stringify(manifest), "utf8");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(manifestBytes.length);
  return gzipSync(Buffer.concat([length, manifestBytes, ...files.map((file) => file.bytes)]));
}

/** A manifest path that stays inside the folder it is restored into: relative, forward slashes, no `..`, names Windows can hold (no `aux.json`). */
function safeRelativePath(path) {
  if (typeof path !== "string" || !path || isAbsolute(path) || path.includes("\\") || path.includes(":") || path.includes("\0")) return false;
  return path.split("/").every((part) => part !== "" && part !== "." && part !== ".." && isWindowsSafeFileName(part));
}

/** The folder paths above `path`, lower-cased (`a/b/c.json` gives `a` and `a/b`): Windows treats `A` and `a` as one name. */
function parentPaths(path) {
  const parts = path.toLowerCase().split("/");
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
}

function unpackContainer(compressed) {
  let plain;
  try {
    plain = gunzipSync(compressed, { maxOutputLength: MAX_PLAIN_BYTES });
  } catch {
    throw new BackupError("The archive is damaged (its content does not unpack).");
  }
  const manifestLength = plain.length >= 4 ? plain.readUInt32BE(0) : -1;
  if (manifestLength < 0 || 4 + manifestLength > plain.length) throw new BackupError("The archive is damaged (its file list is cut short).");
  let manifest;
  try {
    manifest = JSON.parse(plain.subarray(4, 4 + manifestLength).toString("utf8"));
  } catch {
    throw new BackupError("The archive is damaged (its file list cannot be read). Nothing was restored.");
  }
  if (manifest?.format !== FORMAT_VERSION || !Array.isArray(manifest.files)) throw new BackupError("The archive's file list is of a kind this version cannot read.");
  const files = [];
  const seen = new Set();
  // Every folder some listed file sits in: a file of the same name would clash with it.
  const folders = new Set();
  let offset = 4 + manifestLength;
  for (const entry of manifest.files) {
    const isEntry = entry !== null && typeof entry === "object";
    const key = isEntry && typeof entry.path === "string" ? entry.path.toLowerCase() : "";
    const clashes = !isEntry || !safeRelativePath(entry.path) || seen.has(key) || folders.has(key) || parentPaths(key).some((parent) => seen.has(parent));
    if (clashes || !Number.isInteger(entry.size) || entry.size < 0) {
      throw new BackupError("The archive holds a file name that is not allowed; nothing was restored.");
    }
    seen.add(key);
    for (const parent of parentPaths(key)) folders.add(parent);
    const bytes = plain.subarray(offset, offset + entry.size);
    offset += entry.size;
    if (bytes.length !== entry.size || sha256(bytes) !== entry.sha256) throw new BackupError(`The archive is damaged: ${entry.path} does not match its checksum.`);
    files.push({ path: entry.path, bytes });
  }
  return { files, createdAt: manifest.createdAt, host: typeof manifest.host === "string" ? manifest.host : null };
}

// ------------------------------------------------------------------------------------------------ encryption

/** Encrypts `files` with `passphrase`: the single-file archive (header, ciphertext, tag); the manifest names the PC (`host`) that made it. */
export async function encryptArchive(files, passphrase, now = new Date(), host = hostname()) {
  assertPassphrase(passphrase);
  const salt = randomBytes(SALT_BYTES);
  const iv = randomBytes(IV_BYTES);
  const header = Buffer.concat([MAGIC, Buffer.from([FORMAT_VERSION]), salt, iv]);
  const cipher = createCipheriv("aes-256-gcm", await deriveKey(passphrase, salt), iv);
  // The header is authenticated too: changing the salt, IV or version breaks the tag.
  cipher.setAAD(header);
  const body = Buffer.concat([cipher.update(packContainer(files, now, host)), cipher.final()]);
  return Buffer.concat([header, body, cipher.getAuthTag()]);
}

/** The files inside `archive` (and the `createdAt` and `host` of its manifest), or a `BackupError` (wrong passphrase, damaged or foreign file) with nothing read out. */
export async function decryptArchive(archive, passphrase) {
  if (archive.length < HEADER_BYTES + TAG_BYTES || !archive.subarray(0, MAGIC.length).equals(MAGIC)) throw new BackupError("This is not a Restoria client backup file.");
  if (archive[MAGIC.length] !== FORMAT_VERSION) throw new BackupError(`This backup was made by a different version (format ${archive[MAGIC.length]}); this program reads format ${FORMAT_VERSION}.`);
  const header = archive.subarray(0, HEADER_BYTES);
  const salt = header.subarray(MAGIC.length + 1, MAGIC.length + 1 + SALT_BYTES);
  const iv = header.subarray(MAGIC.length + 1 + SALT_BYTES);
  const decipher = createDecipheriv("aes-256-gcm", await deriveKey(typeof passphrase === "string" ? passphrase : "", salt), iv);
  decipher.setAAD(header);
  decipher.setAuthTag(archive.subarray(archive.length - TAG_BYTES));
  let compressed;
  try {
    compressed = Buffer.concat([decipher.update(archive.subarray(HEADER_BYTES, archive.length - TAG_BYTES)), decipher.final()]);
  } catch {
    throw new BackupError("The backup could not be opened: the passphrase is wrong or the file is damaged. Nothing was restored.");
  }
  return unpackContainer(compressed);
}

// ------------------------------------------------------------------------------------------------ restore

const RENAME_RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
const RENAME_ATTEMPTS = 3;
const RENAME_WAIT_MS = 200;
const STAGING_MARK = ".restoring-";

/** The sentence for a target that holds something; one place for the command line's early check and `restoreArchive`. */
const notEmptyMessage = (folder) =>
  `${folder} is not empty. Restore into a new, empty folder so nothing is written over. If an earlier restore into it was stopped, delete the folder and run the restore again.`;

/** The hidden folders `.<name>.restoring-*` an earlier stopped restore left beside `target`. */
function leftoverStagingFolders(target) {
  const parent = dirname(target);
  if (!existsSync(parent)) return [];
  const prefix = `.${basename(target)}${STAGING_MARK}`;
  return readdirSync(parent).filter((name) => name.startsWith(prefix)).map((name) => join(parent, name));
}

/** Renames `from` to `to`; antivirus can hold a fresh folder for a moment, so a locked rename is retried with growing waits. */
async function renameWithRetry(from, to) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      const retryable = RENAME_RETRY_CODES.has(error?.code) && attempt < RENAME_ATTEMPTS;
      if (!retryable) {
        throw new BackupError(`The restore is complete in ${from}, but it could not be renamed to ${to} (${error?.code ?? "error"}). Rename it by hand.`);
      }
      await new Promise((done) => setTimeout(done, RENAME_WAIT_MS * attempt));
    }
  }
}

/** Whether `folder` exists and holds anything. */
function isNonEmptyFolder(folder) {
  return existsSync(folder) && lstatSync(folder).isDirectory() && readdirSync(folder).length > 0;
}

/**
 * Writes `files` ({path, bytes}) below `target`, never over an existing file. When any write fails it removes exactly the
 * files and folders it created, newest first, and stops with one sentence: no partial folder is left behind.
 */
export function writeRestoredFiles(target, files, write = writeFileSync) {
  const created = [];
  const createFolder = (folder) => {
    const firstCreated = mkdirSync(folder, { recursive: true });
    if (firstCreated) created.push(firstCreated);
  };
  let current = target;
  try {
    createFolder(target);
    for (const file of files) {
      current = join(target, ...file.path.split("/"));
      createFolder(dirname(current));
      created.push(current);
      write(current, file.bytes, { flag: "wx" });
    }
  } catch (error) {
    // A file that was already there is not ours to remove.
    if (error?.code === "EEXIST" && created.at(-1) === current) created.pop();
    for (const path of created.reverse()) rmSync(path, { recursive: true, force: true });
    throw new BackupError(`The restore stopped at ${current} (${error?.code ?? "error"}); the files it had written were removed.`);
  }
}

/** Decrypts `archive` into `folder`, which must not exist or be empty (never merged into or written over anything). */
export async function restoreArchive(archive, passphrase, folder, write = writeFileSync) {
  const target = resolve(folder);
  if (existsSync(target) && !lstatSync(target).isDirectory()) throw new BackupError(`${target} is a file, not a folder.`);
  if (isNonEmptyFolder(target)) throw new BackupError(notEmptyMessage(target));
  // Decrypted and verified completely before the first file is written.
  const { files, createdAt } = await decryptArchive(archive, passphrase);
  // Written beside the target and renamed when complete: a stopped restore never leaves a half folder under the name the
  // runbook tells the Owner to copy from (AUD-17-c-001). A failed write removes the staging folder itself.
  mkdirSync(dirname(target), { recursive: true });
  const staging = join(dirname(target), `.${basename(target)}${STAGING_MARK}${randomBytes(4).toString("hex")}`);
  writeRestoredFiles(staging, files, write);
  if (existsSync(target)) rmdirSync(target);
  await renameWithRetry(staging, target);
  return { files: files.map((file) => file.path), createdAt };
}

// ------------------------------------------------------------------------------------------------ git

const archiveNameFor = (now) => `${ARCHIVE_PREFIX}${now.toISOString().slice(0, 10)}${ARCHIVE_SUFFIX}`;

/** One git command in `cwd`: stdout, or a `BackupError` with git's own last lines (the remote address carries no token). */
function git(cwd, prefix, env, args, { allowFailure = false } = {}) {
  const result = spawnSync("git", [...prefix, ...args], { cwd, env, encoding: "utf8", timeout: GIT_TIMEOUT_MS, windowsHide: true });
  if (result.error) throw new BackupError(`git could not be started (${result.error.message}). Install Git for Windows and try again.`);
  if (result.status !== 0 && !allowFailure) {
    const tail = `${result.stderr}`.trim().split(/\r?\n/).slice(-3).join(" ");
    throw new BackupError(`git ${args[0]} failed: ${tail || `exit ${result.status}`}`);
  }
  return { status: result.status, stdout: `${result.stdout}`.trim() };
}

const COMMIT_SETTINGS = ["-c", "user.name=restoria-backup", "-c", "user.email=restoria-backup@localhost", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", "-c", "core.hooksPath=", "-c", "gc.auto=0"];

/** A fresh temp working folder with the remote's current branch checked out (nothing yet when the branch does not exist). */
function openWorkingCopy({ remote, prefix, env }) {
  const folder = mkdtempSync(join(tmpdir(), "restoria-client-backup-repo-"));
  git(folder, prefix, env, ["init", "-q", "-b", BACKUP_BRANCH]);
  const listed = git(folder, prefix, env, ["ls-remote", "--heads", remote, BACKUP_BRANCH]).stdout;
  let remoteHead = null;
  if (listed) {
    git(folder, prefix, env, ["fetch", "-q", "--depth", "1", remote, BACKUP_BRANCH]);
    remoteHead = git(folder, prefix, env, ["rev-parse", "FETCH_HEAD"]).stdout;
    git(folder, prefix, env, ["checkout", "-q", "-f", "FETCH_HEAD"]);
  }
  return { folder, remoteHead };
}

/** The archive files of a working copy, newest name first (names carry the date). */
function archiveFilesIn(folder) {
  return readdirSync(folder).filter((name) => ARCHIVE_NAME.test(name)).sort().reverse();
}

const dateOf = (name) => name.slice(ARCHIVE_PREFIX.length, -ARCHIVE_SUFFIX.length);

/** An archive of the working copy opened with `passphrase`, or `null` when it cannot be opened. */
async function openStoredArchive(folder, name, passphrase) {
  try {
    return await decryptArchive(readFileSync(join(folder, name)), passphrase);
  } catch {
    return null;
  }
}

/**
 * Refuses (a `BackupError`, nothing pushed) a push that would do harm; `existing` are the archive names of the remote, newest first.
 * The clock is behind the newest archive; today's archive was made by another PC (unless `force`); the new copy has no
 * clients while the newest archive had some (unless `allowEmpty`).
 */
async function assertSafeToPush({ folder, existing, name, passphrase, host, force, allowEmpty, newClientCount }) {
  const newest = existing[0];
  if (newest && newest > name) throw new BackupError("The PC clock is behind the newest backup; nothing was pushed.");
  if (!force && existing.includes(name)) {
    const sameDay = await openStoredArchive(folder, name, passphrase);
    if (sameDay?.host !== host) {
      const who = sameDay?.host ? `another PC (${sameDay.host})` : "another PC (or with another passphrase)";
      throw new BackupError(`Today's archive was made by ${who}; nothing was pushed. If this PC is the editor now, run it again with --force.`);
    }
  }
  if (!allowEmpty && newClientCount === 0 && newest) {
    const previous = await openStoredArchive(folder, newest, passphrase);
    const database = previous?.files.find((file) => file.path === DATABASE_NAME);
    const previousCount = database ? clientCountOf(database.bytes) : null;
    if (previousCount) {
      throw new BackupError(`The new copy holds no clients, but the newest backup (${dateOf(newest)}) held ${previousCount}; nothing was pushed. If the list is really empty, run it again with --allow-empty.`);
    }
  }
}

/**
 * Adds `archive` (named by `now`) to the remote's newest `keep` daily archives and pushes that as one new root commit
 * (see the header: bounded size, lease instead of a blind force; the guards of `assertSafeToPush` first). Returns the archive
 * names now in the repository. `beforePush` is a hook for tests, called between the fetch and the push.
 */
export async function pushArchive({ archive, remote, prefix = [], env = process.env, keep = KEEP_DAILY, now = new Date(), passphrase = undefined, host = hostname(), force = false, allowEmpty = false, newClientCount = null, beforePush = /** @type {(() => void) | undefined} */ (undefined) }) {
  const { folder, remoteHead } = openWorkingCopy({ remote, prefix, env });
  try {
    const name = archiveNameFor(now);
    await assertSafeToPush({ folder, existing: archiveFilesIn(folder), name, passphrase, host, force, allowEmpty, newClientCount });
    writeFileSync(join(folder, name), archive);
    for (const old of archiveFilesIn(folder).slice(keep)) rmSync(join(folder, old));
    if (!existsSync(join(folder, name))) throw new BackupError(`The new archive is older than the ${keep} kept ones; nothing was pushed.`);
    git(folder, prefix, env, ["checkout", "-q", "--orphan", "backup-next"]);
    git(folder, prefix, env, ["add", "-A"]);
    git(folder, prefix, env, [...COMMIT_SETTINGS, "commit", "-q", "-m", `client backup ${dateOf(name)}`]);
    beforePush?.();
    const pushArgs = remoteHead ? [`--force-with-lease=${BACKUP_BRANCH}:${remoteHead}`] : [];
    git(folder, prefix, env, ["push", "-q", ...pushArgs, remote, `backup-next:${BACKUP_BRANCH}`]);
    return archiveFilesIn(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The newest archive in the remote's branch, as bytes; a `BackupError` when the repository holds none. */
export function fetchLatestArchive({ remote, prefix = [], env = process.env }) {
  const { folder, remoteHead } = openWorkingCopy({ remote, prefix, env });
  try {
    const newest = remoteHead ? archiveFilesIn(folder)[0] : undefined;
    if (!newest) throw new BackupError("The backup repository holds no archive yet.");
    return { name: newest, bytes: readFileSync(join(folder, newest)) };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------------------------------------ the backup run

/** Builds, self-tests and pushes today's archive. `remote` is the repository address (or a local bare repository). */
export async function runBackup({ databaseFile, clientsDir, passphrase, remote, prefix = [], env = process.env, keep = KEEP_DAILY, now = new Date(), host = hostname(), force = false, allowEmpty = false }) {
  const files = collectBackupFiles({ databaseFile, clientsDir });
  const archive = await encryptArchive(files, passphrase, now, host);
  // A backup that would not open again is noticed now, before it replaces anything.
  const check = await decryptArchive(archive, passphrase);
  if (check.files.length !== files.length) throw new BackupError("The new archive failed its own test; nothing was pushed.");
  const newClientCount = clientCountOf(files[0].bytes);
  const kept = await pushArchive({ archive, remote, prefix, env, keep, now, passphrase, host, force, allowEmpty, newClientCount });
  return { archiveName: archiveNameFor(now), bytes: archive.length, files: files.length, kept: kept.length };
}

// ------------------------------------------------------------------------------------------------ command line

function parseArguments(argv) {
  const options = {};
  const [command, ...rest] = argv;
  for (let index = 0; index < rest.length; index += 1) {
    const flag = rest[index];
    if (!flag.startsWith("--")) throw new BackupError(`Unexpected argument "${flag}".`);
    const next = rest[index + 1];
    const hasValue = next !== undefined && !next.startsWith("--");
    options[flag.slice(2)] = hasValue ? next : true;
    if (hasValue) index += 1;
  }
  return { command, options };
}

/** The folders the editor uses: the rules of `fleet-health.mjs` (a packaged copy included); client files sit beside the sites folder. */
export function resolveFolders(options, env = process.env, cwd = process.cwd()) {
  const { dataDir, sitesDir } = resolveEditorFolders(options, env, cwd);
  const clientsDir = resolve(options.clients ?? join(dirname(sitesDir), CLIENTS_FOLDER));
  return { dataDir, sitesDir, clientsDir, databaseFile: join(dataDir, DATABASE_NAME) };
}

/** Types a secret without showing it (Enter ends; Ctrl-C stops). */
function promptHidden(question) {
  return new Promise((resolveText, rejectText) => {
    if (!process.stdin.isTTY) return rejectText(new BackupError(`${question.trim()} needs a keyboard; set ${PASSPHRASE_ENV} instead.`));
    process.stdout.write(question);
    let typed = "";
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding("utf8");
    const onData = (chunk) => {
      for (const char of chunk) {
        if (char === "\u0003") return finish(() => rejectText(new BackupError("Stopped.")));
        if (char === "\r" || char === "\n") return finish(() => resolveText(typed));
        typed = char === "\u007f" || char === "\b" ? typed.slice(0, -1) : typed + char;
      }
    };
    const finish = (settle) => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.off("data", onData);
      process.stdout.write("\n");
      settle();
    };
    process.stdin.on("data", onData);
  });
}

/** The editor's own modules (TypeScript): loaded only when needed, so the archive code above stays Node-only and testable. */
async function editorModule(file) {
  return import(pathToFileURL(resolve(import.meta.dirname, "..", "src/app/(control-plane)/restoria/publish", file)).href);
}

async function readStoredPassphrase() {
  const secrets = await editorModule("secrets.ts");
  return secrets.readBackupPassphrase();
}

/** The passphrase saved on this PC, or `null` when none is (no file); a file that cannot be read now is an error, not «none saved». */
export async function storedPassphrase(load = readStoredPassphrase) {
  try {
    return await load();
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw new BackupError("The editor's secrets file could not be read just now; try again.");
  }
}

async function resolvePassphrase({ allowPrompt }) {
  const fromEnv = process.env[PASSPHRASE_ENV];
  if (fromEnv) return fromEnv;
  const stored = await storedPassphrase();
  if (stored) return stored;
  if (allowPrompt) return promptHidden("Backup passphrase: ");
  throw new BackupError(`No backup passphrase: run "npm run client-backup:passphrase" once on this PC (or set ${PASSPHRASE_ENV}).`);
}

/** The environment of `git` and `gh`: the caller's, without the backup passphrase, plus the token when there is one. */
export function gitChildEnv(base = process.env, token = /** @type {string | undefined} */ (undefined)) {
  const { [PASSPHRASE_ENV]: _omit, ...rest } = base;
  return token === undefined ? rest : { ...rest, GH_TOKEN: token, GIT_TERMINAL_PROMPT: "0" };
}

/** The repository address and the git settings for it: GitHub needs the settings' account; a local path needs nothing. */
async function remoteSettings(options) {
  if (typeof options.remote === "string" && !GITHUB_HTTPS.test(options.remote)) return { remote: resolve(options.remote), prefix: [], env: gitChildEnv() };
  const secretsModule = await editorModule("secrets.ts");
  const commands = await editorModule("run-command.ts");
  const secrets = await secretsModule.readSecrets().catch(() => null);
  const org = secrets?.githubOrg || DEFAULT_ORG;
  const remote = typeof options.remote === "string" ? options.remote : `https://github.com/${org}/${BACKUP_REPO_NAME}.git`;
  if (!secrets?.expectedGithubLogin) throw new BackupError("The publishing settings are not saved on this PC: open Publish settings… («Ρυθμίσεις δημοσίευσης…») first.");
  const token = await secretsModule.readGithubToken(commands.runCommand, secrets.expectedGithubLogin);
  const env = gitChildEnv(process.env, token);
  return { remote, prefix: [...commands.GH_CREDENTIAL_ARGS], env, repository: remote.replace(GITHUB_HTTPS, "").replace(/\.git$/, "") };
}

/** Refuses a repository that is not private (the archive is encrypted; this is the second lock). */
function assertPrivateRepository(repository, env) {
  const answer = spawnSync("gh", ["api", `repos/${repository}`, "--jq", ".private"], { env, encoding: "utf8", timeout: 60_000, windowsHide: true });
  if (answer.error) throw new BackupError("The GitHub CLI (gh) was not found. Install it (winget install GitHub.cli) and try again.");
  if (answer.status !== 0) throw new BackupError(`The repository ${repository} was not found. Create it once as docs/owner/HUMAN-AND-HANDOVER-STEPS/ part A (A22) says.`);
  if (answer.stdout.trim() !== "true") throw new BackupError(`The repository ${repository} is not private; nothing was pushed.`);
}

function logRun(dataDir, entry) {
  const folder = join(dataDir, "client-backup");
  mkdirSync(folder, { recursive: true });
  appendFileSync(join(folder, "runs.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

async function backupCommand(options) {
  const folders = resolveFolders(options);
  const keep = options.keep === undefined ? KEEP_DAILY : Number(options.keep);
  if (!Number.isInteger(keep) || keep < 1 || keep > 365) throw new BackupError("--keep must be a whole number from 1 to 365.");
  try {
    const passphrase = await resolvePassphrase({ allowPrompt: false });
    const settings = await remoteSettings(options);
    if (settings.repository) assertPrivateRepository(settings.repository, settings.env);
    const result = await runBackup({ ...folders, passphrase, remote: settings.remote, prefix: settings.prefix, env: settings.env, keep, force: options.force === true, allowEmpty: options["allow-empty"] === true });
    logRun(folders.dataDir, { ok: true, archive: result.archiveName, bytes: result.bytes, files: result.files, kept: result.kept });
    console.log(`client-backup: ${result.archiveName} pushed (${result.files} files, ${result.bytes} bytes encrypted); ${result.kept} daily archives kept.`);
  } catch (error) {
    if (existsSync(folders.dataDir)) logRun(folders.dataDir, { ok: false, error: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

async function restoreCommand(options) {
  if (typeof options.into !== "string") throw new BackupError("Usage: client-restore --into <empty folder> (--archive <file> | --remote [address]).");
  let archive;
  if (typeof options.archive === "string") {
    if (!existsSync(options.archive)) throw new BackupError(`The archive ${options.archive} does not exist.`);
    if (lstatSync(resolve(options.archive)).isDirectory()) throw new BackupError(`${options.archive} is a folder, not a backup archive.`);
    archive = readFileSync(resolve(options.archive));
  } else if (options.remote) {
    const settings = await remoteSettings(options);
    archive = fetchLatestArchive(settings).bytes;
  } else {
    throw new BackupError("Name the archive with --archive <file>, or fetch the newest one with --remote.");
  }
  // Refuse a non-empty folder before asking for the passphrase.
  if (isNonEmptyFolder(resolve(options.into))) throw new BackupError(notEmptyMessage(resolve(options.into)));
  const passphrase = await resolvePassphrase({ allowPrompt: true });
  const result = await restoreArchive(archive, passphrase, options.into);
  console.log(`client-restore: ${result.files.length} files restored into ${resolve(options.into)} (backup made ${result.createdAt}).`);
  for (const leftover of leftoverStagingFolders(resolve(options.into))) {
    console.log(`client-restore: an unfinished earlier restore was left in ${leftover}; delete it.`);
  }
}

async function setPassphraseCommand() {
  const first = await promptHidden("New backup passphrase (12 or more characters): ");
  assertPassphrase(first);
  if ((await promptHidden("Type it again: ")) !== first) throw new BackupError("The two passphrases differ; nothing was saved.");
  const secrets = await editorModule("secrets.ts");
  await secrets.writeBackupPassphrase(first);
  console.log("client-backup: the passphrase is saved in the editor's secrets file. Keep a copy in the password manager: without it no backup opens.");
}

async function main() {
  const { command, options } = parseArguments(process.argv.slice(2));
  if (command === "backup") return backupCommand(options);
  if (command === "restore") return restoreCommand(options);
  if (command === "set-passphrase") return setPassphraseCommand();
  throw new BackupError("Usage: npx tsx scripts/client-backup.mjs backup | restore --into <folder> (--archive <file> | --remote) | set-passphrase");
}

// Run only as a command, not when a test imports the functions.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`client-backup: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
