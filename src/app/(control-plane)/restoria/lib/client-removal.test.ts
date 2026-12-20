import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { DELETE as deleteRoute, PATCH as patchRoute } from "../api/clients/[id]/route";
import { POST as forSiteRoute } from "../api/clients/for-site/route";
import { linkClientSiteRequest, linkOrCreateClientRequest } from "../components/client-api";
import { assignKeptClientFile, backfillClientFiles, clientFilesDir } from "./client-files";
import { removeClient } from "./client-removal";
import type { ClientFields } from "./client-rules";
import { createClient, linkOrCreateClient, listClients, readClientDetail, updateClient } from "./clients";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import { cleanUpProspects, listCleanupCandidates } from "./prospect-cleanup";
import { createSiteFromBody } from "./site-create";
import { SiteError } from "./site-error";
import { deleteTrashEntry, trashSite } from "./sites";

/** CP-SITES-03 and CP-SITES-14: the client files a client owns, and the order of «Διαγραφή». */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-10-10T12:00:00.000Z");
const ENV_KEYS = ["RESTORIA_SITES_DIR", "RESTORIA_DATA_DIR", "RESTORIA_REPOS_DIR", "RESTORIA_SECRETS_FILE", "RESTORIA_AUDIT_DIR"] as const;
const PRESET = { presetVersion: 1, vertical: "doctor", displayName: "Ιατρείο Α", slug: "dr-a", practice: { name: "Ιατρείο Α" } };
const PROSPECT: ClientFields = { name: "Δρ. Ελένη Ιωαννίδου", status: "prospect", specialtyId: "Urologic", city: "Πάτρα", email: "eleni@example.gr", phone: "2610 123456", notes: "", siteSlug: "" };

function workspace(t: TestContext): void {
  const dir = mkdtempSync(join(tmpdir(), "restoria-client-removal-"));
  const previous = ENV_KEYS.map((key) => [key, process.env[key]] as const);
  process.env.RESTORIA_SITES_DIR = join(dir, "sites");
  process.env.RESTORIA_DATA_DIR = join(dir, "data");
  process.env.RESTORIA_REPOS_DIR = join(dir, "repos");
  process.env.RESTORIA_SECRETS_FILE = join(dir, "secrets.json");
  process.env.RESTORIA_AUDIT_DIR = join(dir, "audit");
  getControlPlaneDb().exec(`DELETE FROM client_files; DELETE FROM client_tasks; DELETE FROM client_emails; DELETE FROM clients;`);
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  });
}

/** A site made with its client file kept, as «Νέος πελάτης…» and the intake demo make it; the file's name in the client files folder. */
function siteWithClientFile(slug: string): string {
  const created = createSiteFromBody({ slug, displayName: "Ιατρείο Α", source: { kind: "preset", preset: { ...PRESET, slug } }, saveClientFile: true }, { scheduleBackup: () => {} });
  assert.ok(created.clientFile);
  return created.clientFile;
}

function backdate(db: DatabaseSync, clientId: number, days: number): void {
  const iso = new Date(NOW.getTime() - days * DAY_MS).toISOString();
  db.prepare(`UPDATE clients SET updated_at = ?, created_at = ?, tasks_changed_at = NULL WHERE id = ?`).run(iso, iso, clientId);
  db.prepare(`UPDATE client_tasks SET created_at = ? WHERE client_id = ?`).run(iso, clientId);
}

test("CP-SITES-03: «Διαγραφή» removes the client's own client file, never another client's file of a reused folder name", async (t) => {
  workspace(t);
  const db = getControlPlaneDb();
  const first = siteWithClientFile("dr-a"); // dr-a.json
  const eleni = createClient({ ...PROSPECT, siteSlug: "dr-a" });
  assignKeptClientFile(db, eleni.client.id, "dr-a", first);
  trashSite("dr-a");
  const second = siteWithClientFile("dr-a"); // the same folder name again: dr-a-2.json
  const nikos = createClient({ ...PROSPECT, name: "Δρ. Νίκος", email: "nikos@example.gr", siteSlug: "dr-a" });
  assert.notEqual(first, second);
  // The creation flow names the file it kept: Nikos owns the re-made site's file, and a client may own more than one.
  assignKeptClientFile(db, nikos.client.id, "dr-a", second);
  assignKeptClientFile(db, nikos.client.id, "dr-a", first);
  assert.equal((db.prepare(`SELECT client_id FROM client_files WHERE file_name = 'dr-a.json'`).get() as { client_id: number }).client_id, eleni.client.id, "an owned file is never taken over");

  const response = await deleteRoute(new Request(`http://127.0.0.1:3200/restoria/api/clients/${eleni.client.id}`, { method: "DELETE", headers: { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200" } }), {
    params: Promise.resolve({ id: String(eleni.client.id) }),
  } as never);
  assert.equal(response.status, 200);
  assert.ok(!existsSync(first), "his own file is gone");
  assert.ok(existsSync(second), "the other client's file stays");
  assert.deepEqual(listClients().map((client) => client.id), [nikos.client.id]);
  assert.ok(existsSync(clientFilesDir()));
});

test("CP-SITES-03: a prospect whose site is trashed or deleted is offered by «Εκκαθάριση…», and its client file goes with him", async (t) => {
  workspace(t);
  const db = getControlPlaneDb();
  siteWithClientFile("dr-live");
  const kept = createClient({ ...PROSPECT, name: "Με ιστότοπο", siteSlug: "dr-live" }).client;
  const file = siteWithClientFile("dr-gone");
  const gone = createClient({ ...PROSPECT, name: "Χωρίς ιστότοπο", email: "x@example.gr", siteSlug: "dr-gone" }).client;
  assignKeptClientFile(db, gone.id, "dr-gone", file);
  for (const id of [kept.id, gone.id]) backdate(db, id, 400);
  assert.deepEqual(listCleanupCandidates(NOW, db), [], "both have a site");

  // REGRESSION2-07: a site in the trash is still a site («Επαναφορά» needs his client file); deleted for good, it is none.
  const trashed = trashSite("dr-gone");
  assert.deepEqual(listCleanupCandidates(NOW, db), [], "a trashed site is still a site");
  deleteTrashEntry(trashed.entry);
  assert.deepEqual(listCleanupCandidates(NOW, db).map((candidate) => candidate.id), [gone.id], "a site deleted for good is no site");

  const result = await cleanUpProspects([kept.id, gone.id], NOW, { removeSample: async () => null });
  assert.deepEqual(result.deletedIds, [gone.id]);
  assert.deepEqual(result.problems, []);
  assert.ok(!existsSync(file), "his client file is removed with him");
  assert.deepEqual(listClients().map((client) => client.id), [kept.id]);
});

test("CP-SITES-03: a client linked to a hand-made site, or to none, owns no file", (t) => {
  workspace(t);
  const file = siteWithClientFile("dr-a");
  const other = createClient({ ...PROSPECT, name: "Άλλος", email: "allos@example.gr" });
  updateClient(other.client.id, { ...PROSPECT, name: "Άλλος", email: "allos@example.gr", siteSlug: "dr-b" });
  // Linking a client to a folder never hands him another site's file, whatever name a request carries.
  assignKeptClientFile(getControlPlaneDb(), other.client.id, "dr-b", file);
  assignKeptClientFile(getControlPlaneDb(), other.client.id, "dr-a", "../../x.json");
  removeClient(other.client.id);
  assert.ok(existsSync(file), "a file nobody claimed is not touched");
});

test("CP-SITES-03: the one-time backfill notes every old file and assigns it only when exactly one client links its folder", (t) => {
  workspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  mkdirSync(clientFilesDir(), { recursive: true });
  const slugs: Record<string, string> = { "dr-one.json": "dr-one", "dr-one-2.json": "dr-one", "dr-two.json": "dr-two", "dr-nobody.json": "dr-nobody", "notes.txt": "dr-one" };
  for (const [name, slug] of Object.entries(slugs)) writeFileSync(join(clientFilesDir(), name), JSON.stringify({ slug }));
  const insert = (name: string, slug: string) => Number(db.prepare(`INSERT INTO clients (name, status, site_slug, created_at, updated_at) VALUES (?, 'prospect', ?, 'x', 'x')`).run(name, slug).lastInsertRowid);
  const one = insert("Ένας", "dr-one");
  insert("Δύο Α", "dr-two");
  insert("Δύο Β", "dr-two");
  backfillClientFiles(db);
  const owners = Object.fromEntries((db.prepare(`SELECT file_name, client_id FROM client_files`).all() as { file_name: string; client_id: number | null }[]).map((row) => [row.file_name, row.client_id]));
  assert.deepEqual(owners, { "dr-one.json": one, "dr-one-2.json": one, "dr-two.json": null, "dr-nobody.json": null }, "two clients on one folder, or none: no guess");
  // Once only: a file written later and a client added later change nothing.
  writeFileSync(join(clientFilesDir(), "dr-late.json"), JSON.stringify({ slug: "dr-late" }));
  backfillClientFiles(db);
  assert.equal((db.prepare(`SELECT COUNT(*) AS count FROM client_files`).get() as { count: number }).count, 4);
});

test("CP-SITES-03: a failing sample removal never keeps the client file, and both are reported", async (t) => {
  workspace(t);
  const db = getControlPlaneDb();
  const file = siteWithClientFile("dr-gone");
  const gone = createClient({ ...PROSPECT, siteSlug: "dr-gone" }).client;
  assignKeptClientFile(db, gone.id, "dr-gone", file);
  deleteTrashEntry(trashSite("dr-gone").entry);
  backdate(db, gone.id, 400);
  const result = await cleanUpProspects([gone.id], NOW, {
    removeSample: async () => {
      throw new Error("EBUSY: the sample is open in another program");
    },
  });
  assert.deepEqual(result.deletedIds, [gone.id]);
  assert.equal(result.problems.length, 1);
  assert.match(result.problems[0].message, /EBUSY/);
  assert.ok(!existsSync(file), "the client file is removed although the sample was not");
});

test("CP-SITES-03: a client file that cannot be noted is still answered as kept", (t) => {
  workspace(t);
  const db = getControlPlaneDb();
  db.exec(`ALTER TABLE client_files RENAME TO client_files_off`);
  t.after(() => db.exec(`ALTER TABLE client_files_off RENAME TO client_files`));
  const file = siteWithClientFile("dr-a");
  assert.ok(existsSync(file), "the file exists and its path is answered");
});

test("CP-SITES-03: a site re-made at its own folder name (from a client file or blank) keeps the real client's link", (t) => {
  workspace(t);
  const client = createClient({ ...PROSPECT, siteSlug: "dr-a" });
  siteWithClientFile("dr-a");
  assert.equal(readClientDetail(client.client.id).client.siteSlug, "dr-a", "a client file");
  trashSite("dr-a");
  createSiteFromBody({ slug: "dr-a", displayName: "Ιατρείο Α", source: { kind: "blank", vertical: "doctor" } }, { scheduleBackup: () => {} });
  assert.equal(readClientDetail(client.client.id).client.siteSlug, "dr-a", "a blank site");
});

test("CP-SITES-03: facts of another person at a linked folder name make another record, never merge into the linked client", (t) => {
  workspace(t);
  const first = createClient({ ...PROSPECT, siteSlug: "dr-a" });
  const other = linkOrCreateClient({ ...PROSPECT, name: "Δρ. Νίκος", email: "nikos@example.gr", phone: "", siteSlug: "dr-a" });
  assert.equal(other.created, true);
  assert.notEqual(other.detail.client.id, first.client.id);
  assert.equal(readClientDetail(first.client.id).client.name, PROSPECT.name, "his record is not changed");
});

test("CP-SITES-03: the backfill gives a file to the client of the folder in its own slug field, never by its name", (t) => {
  workspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  mkdirSync(clientFilesDir(), { recursive: true });
  writeFileSync(join(clientFilesDir(), "dr-a.json"), JSON.stringify({ slug: "dr-a" }));
  writeFileSync(join(clientFilesDir(), "dr-a-2.json"), JSON.stringify({ slug: "dr-a-2" }));
  writeFileSync(join(clientFilesDir(), "dr-a-3.json"), JSON.stringify({ name: "no slug" }));
  writeFileSync(join(clientFilesDir(), "dr-a-4.json"), "{ not json");
  const owner = Number(db.prepare(`INSERT INTO clients (name, status, site_slug, created_at, updated_at) VALUES ('A', 'prospect', 'dr-a', 'x', 'x')`).run().lastInsertRowid);
  backfillClientFiles(db);
  const owners = Object.fromEntries((db.prepare(`SELECT file_name, client_id FROM client_files`).all() as { file_name: string; client_id: number | null }[]).map((row) => [row.file_name, row.client_id]));
  assert.deepEqual(owners, { "dr-a.json": owner, "dr-a-2.json": null, "dr-a-3.json": null, "dr-a-4.json": null });
});

test("CP-SITES-03: a backfill that fails half-way leaves no marker, does not throw, and a later request retries it", (t) => {
  workspace(t);
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  mkdirSync(clientFilesDir(), { recursive: true });
  for (const slug of ["dr-a", "dr-b"]) writeFileSync(join(clientFilesDir(), `${slug}.json`), JSON.stringify({ slug }));
  let failures = 1;
  const flaky = {
    exec: (sql: string) => db.exec(sql),
    prepare: (sql: string) => {
      const statement = db.prepare(sql);
      if (!sql.startsWith("INSERT OR IGNORE INTO client_files")) return statement;
      let runs = 0;
      return {
        run: (...args: never[]) => {
          if (++runs === 2 && failures-- > 0) throw new Error("disk I/O error");
          return statement.run(...args);
        },
      };
    },
  } as unknown as DatabaseSync;
  const originalError = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = originalError;
  });
  assert.doesNotThrow(() => backfillClientFiles(flaky));
  const count = () => (db.prepare(`SELECT COUNT(*) AS count FROM client_files`).get() as { count: number }).count;
  assert.equal(count(), 0, "the first file was rolled back");
  assert.equal(db.prepare(`SELECT 1 FROM schema_meta WHERE key = 'client_files_backfilled'`).get(), undefined, "no marker");
  backfillClientFiles(flaky);
  assert.equal(count(), 2, "the retry noted both files");
  assert.ok(db.prepare(`SELECT 1 FROM schema_meta WHERE key = 'client_files_backfilled'`).get(), "and wrote the marker");
});

test("CP-SITES-14: a file that cannot be removed answers its error while the client is still there; the retry then works", () => {
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  const client = createClient(PROSPECT, db).client;
  let locked = true;
  const steps = {
    removeSamples: () => {
      if (locked) throw new Error("EBUSY: resource busy or locked");
    },
    removeFiles: () => {},
  };
  assert.throws(() => removeClient(client.id, steps, db), /EBUSY/);
  assert.equal(readClientDetail(client.id, db).client.id, client.id, "the row is still there, so the panel and the list stay true");
  locked = false;
  removeClient(client.id, steps, db);
  assert.throws(() => readClientDetail(client.id, db), (error) => error instanceof SiteError && error.status === 404);
});

test("CP-SITES-14: a client that is not there answers 404 and no file step runs", () => {
  const db = new DatabaseSync(":memory:");
  migrateControlPlaneDb(db);
  let ran = false;
  const steps = { removeSamples: () => (ran = true), removeFiles: () => (ran = true) };
  assert.throws(() => removeClient(999, steps, db), (error) => error instanceof SiteError && error.status === 404);
  assert.equal(ran, false);
});

const WRITE_HEADERS = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };
const ownerOfFile = (file: string) => (getControlPlaneDb().prepare(`SELECT client_id FROM client_files WHERE file_name = ?`).get(basename(file)) as { client_id: number | null }).client_id;

test("CP-SITES-03: «Νέος πελάτης…» gives the client the file its site's creation kept, through both routes it uses", async (t) => {
  workspace(t);
  const first = siteWithClientFile("dr-a");
  const made = await forSiteRoute(new Request("http://127.0.0.1:3200/restoria/api/clients/for-site", { method: "POST", headers: WRITE_HEADERS, body: JSON.stringify({ client: { ...PROSPECT, siteSlug: "dr-a" }, clientFile: first }) }));
  assert.equal(made.status, 201);
  const clientId = ((await made.json()) as { client: { id: number } }).client.id;
  assert.equal(ownerOfFile(first), clientId, "the new record owns the file of his site");

  // The client already existed and is linked to the new site: the PATCH route names the file.
  const second = siteWithClientFile("dr-b");
  const other = createClient({ ...PROSPECT, name: "Άλλος", email: "allos@example.gr" }).client;
  const linked = await patchRoute(new Request(`http://127.0.0.1:3200/restoria/api/clients/${other.id}`, { method: "PATCH", headers: WRITE_HEADERS, body: JSON.stringify({ client: { ...PROSPECT, name: "Άλλος", email: "allos@example.gr", siteSlug: "dr-b" }, clientFile: second }) }), {
    params: Promise.resolve({ id: String(other.id) }),
  } as never);
  assert.equal(linked.status, 200);
  assert.equal(ownerOfFile(second), other.id);

  // A request that names a file of another site, or none, gives him nothing.
  const third = siteWithClientFile("dr-c");
  const stranger = createClient({ ...PROSPECT, name: "Τρίτος", email: "tritos@example.gr", siteSlug: "dr-b" }).client;
  await patchRoute(new Request(`http://127.0.0.1:3200/restoria/api/clients/${stranger.id}`, { method: "PATCH", headers: WRITE_HEADERS, body: JSON.stringify({ client: { ...PROSPECT, name: "Τρίτος", email: "tritos@example.gr", siteSlug: "dr-b" }, clientFile: third }) }), {
    params: Promise.resolve({ id: String(stranger.id) }),
  } as never);
  assert.equal(ownerOfFile(third), null, "dr-c's file is not claimed by a client of dr-b");
});

test("CP-SITES-03: the dashboard's two requests carry the kept file's name in their body, and no key when there is none", async (t) => {
  const bodies: Record<string, unknown>[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    if (init?.body) bodies.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ ok: true, client: { ...PROSPECT, id: 5 }, tasks: [], emails: [], files: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = realFetch;
  });
  await linkOrCreateClientRequest(PROSPECT, "dr-a.json");
  await linkOrCreateClientRequest(PROSPECT, null);
  await linkClientSiteRequest(5, "dr-a", undefined, "dr-a.json");
  assert.equal(bodies[0].clientFile, "dr-a.json");
  assert.equal("clientFile" in bodies[1], false);
  assert.equal(bodies[2].clientFile, "dr-a.json", "also when an existing client is linked (the lookup of his record is read first)");
});
