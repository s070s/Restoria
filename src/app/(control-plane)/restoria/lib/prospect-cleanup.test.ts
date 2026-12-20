import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { GET as candidatesRoute, POST as cleanupRoute } from "../api/clients/cleanup/route";
import { WORKSPACE_LOG } from "../publish/audit";
import { CLEANUP_STATUSES, CLIENT_STATUSES, isCleanupCandidate, lastActivityAt, PROSPECT_RETENTION_DAYS, type ClientFields } from "./client-rules";
import { cleanupDoneSentence, cleanupIntro, nothingToCleanSentence } from "./clients-copy";
import { addTask, createClient, listClients, logClientEmail, recordSample, removeTask, setTaskDone } from "./clients";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import { cleanUpProspects, listCleanupCandidates, parseCleanupBody } from "./prospect-cleanup";
import { clientSampleDir, makeProspectSample } from "./prospect-sample";
import { SiteError } from "./site-error";
import { createSite, deleteTrashEntry, listSites, listTrash, trashSite } from "./sites";

/** «Εκκαθάριση…» (plan 56): the candidate rule, the delete (rows and files) and its route. */

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-10-10T12:00:00.000Z");
const ORIGIN = "http://127.0.0.1:3200";
const LOCAL = { Host: "127.0.0.1:3200", Origin: ORIGIN, "Content-Type": "application/json" };
const ENV_KEYS = ["RESTORIA_SITES_DIR", "RESTORIA_DATA_DIR", "RESTORIA_REPOS_DIR", "RESTORIA_SECRETS_FILE", "RESTORIA_AUDIT_DIR"] as const;

const PROSPECT: ClientFields = {
  name: "Δρ. Ελένη Ιωαννίδου",
  status: "prospect",
  specialtyId: "Urologic",
  city: "Πάτρα",
  email: "eleni@example.gr",
  phone: "2610 123456",
  notes: "",
  siteSlug: "",
};

function daysBefore(days: number, from: Date = NOW): string {
  return new Date(from.getTime() - days * DAY_MS).toISOString();
}

function memory(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  return database;
}

/** Every date of the client's rows moved to `iso`, as if nothing happened since. */
function backdate(db: DatabaseSync, clientId: number, iso: string): void {
  db.prepare(`UPDATE clients SET updated_at = ?, created_at = ?, tasks_changed_at = NULL, sample_made_at = CASE WHEN sample_made_at IS NULL THEN NULL ELSE ? END WHERE id = ?`).run(
    iso,
    iso,
    iso,
    clientId,
  );
  db.prepare(`UPDATE client_tasks SET created_at = ? WHERE client_id = ?`).run(iso, clientId);
  db.prepare(`UPDATE client_emails SET created_at = ? WHERE client_id = ?`).run(iso, clientId);
}

function tempWorkspace(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "restoria-cleanup-"));
  const previous = ENV_KEYS.map((key) => [key, process.env[key]] as const);
  process.env.RESTORIA_SITES_DIR = join(dir, "sites");
  process.env.RESTORIA_DATA_DIR = join(dir, "data");
  process.env.RESTORIA_REPOS_DIR = join(dir, "repos");
  process.env.RESTORIA_SECRETS_FILE = join(dir, "secrets.json");
  process.env.RESTORIA_AUDIT_DIR = join(dir, "audit");
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

function auditText(dir: string): string {
  const file = join(dir, "audit", `${WORKSPACE_LOG}.jsonl`);
  return existsSync(file) ? readFileSync(file, "utf8") : "";
}

/** The editor's own (in-memory, under test) database emptied, so each test sees only its own clients. */
function emptyEditorDb(): DatabaseSync {
  const db = getControlPlaneDb();
  db.exec(`DELETE FROM client_tasks; DELETE FROM client_emails; DELETE FROM clients;`);
  return db;
}

test("the candidate rule: only «Υποψήφιος», «Επαφή», «Χαμένος» with no site, more than 365 days without activity", () => {
  const old = daysBefore(PROSPECT_RETENTION_DAYS + 1);
  for (const status of CLIENT_STATUSES) {
    const expected = CLEANUP_STATUSES.includes(status);
    assert.equal(isCleanupCandidate({ status, siteSlug: "" }, old, NOW), expected, status);
  }
  assert.deepEqual([...CLEANUP_STATUSES], ["prospect", "contact", "lost"]);
  // The boundary: exactly 365 days is kept, one millisecond more is a candidate, 364 days is kept.
  assert.equal(isCleanupCandidate({ status: "prospect", siteSlug: "" }, daysBefore(PROSPECT_RETENTION_DAYS), NOW), false);
  assert.equal(isCleanupCandidate({ status: "prospect", siteSlug: "" }, new Date(NOW.getTime() - PROSPECT_RETENTION_DAYS * DAY_MS - 1).toISOString(), NOW), true);
  assert.equal(isCleanupCandidate({ status: "lost", siteSlug: "" }, daysBefore(PROSPECT_RETENTION_DAYS - 1), NOW), false);
  // A client linked to a site is never deleted, whatever his status and age.
  assert.equal(isCleanupCandidate({ status: "lost", siteSlug: "dr-eleni" }, daysBefore(2000), NOW), false);
  // A date that cannot be read is never old enough.
  assert.equal(isCleanupCandidate({ status: "prospect", siteSlug: "" }, "not a date", NOW), false);
});

test("the last activity is the latest of the change, a task change, the tasks, an email and the sample", () => {
  const base = { updatedAt: "2025-01-01T00:00:00.000Z", tasksChangedAt: null, newestTaskAt: null, newestEmailAt: null, sampleMadeAt: null };
  assert.equal(lastActivityAt(base), base.updatedAt);
  assert.equal(lastActivityAt({ ...base, tasksChangedAt: "2025-03-01T00:00:00.000Z" }), "2025-03-01T00:00:00.000Z");
  assert.equal(lastActivityAt({ ...base, newestTaskAt: "2025-02-01T00:00:00.000Z" }), "2025-02-01T00:00:00.000Z");
  assert.equal(lastActivityAt({ ...base, newestEmailAt: "2025-04-01T00:00:00.000Z", sampleMadeAt: "2025-05-01T00:00:00.000Z" }), "2025-05-01T00:00:00.000Z");
  assert.equal(lastActivityAt({ ...base, sampleMadeAt: "2024-01-01T00:00:00.000Z" }), base.updatedAt, "an older date never wins");
});

test("each kind of activity keeps an old prospect: a task added, ticked or removed, an email, a sample", () => {
  const db = memory();
  const longAgo = daysBefore(500, new Date());
  const ids = ["task", "tick", "remove", "email", "sample", "none"].map((name) => createClient({ ...PROSPECT, name }, db).client.id);
  const own = addTask(ids[2], { title: "Τηλέφωνο", dueDate: "" }, db).at(-1)!;
  for (const id of ids) backdate(db, id, longAgo);
  addTask(ids[0], { title: "Δεύτερο τηλέφωνο", dueDate: "" }, db);
  const firstTask = db.prepare(`SELECT id FROM client_tasks WHERE client_id = ? LIMIT 1`).get(ids[1]) as { id: number };
  setTaskDone(ids[1], firstTask.id, true, db);
  removeTask(ids[2], own.id, db);
  logClientEmail(ids[3], { way: "draft", recipient: PROSPECT.email, subject: "Δείγμα", ok: true }, db);
  // `recordSample` also moves `updated_at`: the sample date alone is tested through `lastActivityAt` above.
  recordSample(ids[4], { slug: "prospect-sample", seed: 1 }, db);
  const candidates = listCleanupCandidates(new Date(), db).map((candidate) => candidate.id);
  assert.deepEqual(candidates, [ids[5]]);
});

test("the list: the oldest first, with name, status and date only; the copy counts them", () => {
  const db = memory();
  const older = createClient({ ...PROSPECT, name: "Παλιός", status: "lost" }, db).client.id;
  const newer = createClient({ ...PROSPECT, name: "Νεότερος", status: "contact" }, db).client.id;
  const offer = createClient({ ...PROSPECT, name: "Προσφορά", status: "offer" }, db).client.id;
  backdate(db, older, daysBefore(900));
  backdate(db, newer, daysBefore(400));
  backdate(db, offer, daysBefore(900));
  const listed = listCleanupCandidates(NOW, db);
  assert.deepEqual(
    listed.map((candidate) => [candidate.id, candidate.status]),
    [
      [older, "lost"],
      [newer, "contact"],
    ],
  );
  assert.deepEqual(Object.keys(listed[0]).sort(), ["id", "lastActivity", "name", "status"]);
  assert.match(cleanupIntro(2), /^Αυτοί οι 2 πελάτες .* 365 ημέρες\./);
  assert.match(cleanupIntro(1), /^Αυτός ο πελάτης/);
  assert.match(nothingToCleanSentence(), /365 ημέρες/);
  assert.equal(cleanupDoneSentence(2, 0), "Διαγράφηκαν 2 πελάτες.");
  assert.match(cleanupDoneSentence(1, 1), /^Διαγράφηκε 1 πελάτης\. 1 έμειναν/);
});

test("the body: a list of client ids, nothing else", () => {
  assert.deepEqual(parseCleanupBody({ ids: [3, 1, 3] }), [3, 1]);
  for (const body of [{}, { ids: [] }, { ids: [0] }, { ids: ["1"] }, { ids: [1.5] }, null]) {
    assert.throws(() => parseCleanupBody(body), (err: unknown) => err instanceof SiteError && err.status === 400, JSON.stringify(body));
  }
});

test("the delete: rows in one go, then the sample files, the draft site and its earlier drafts; others stay", async (t) => {
  const dir = tempWorkspace(t);
  const db = emptyEditorDb();
  const old = createClient(PROSPECT).client;
  // Made twice: the first draft is in the Κάδος, the second is in «Οι ιστότοποί μου».
  const sample = await makeProspectSample(old.id, ORIGIN, { browser: null, fetchResource: async () => null, seed: 5 });
  await makeProspectSample(old.id, ORIGIN, { browser: null, fetchResource: async () => null, seed: 5 });
  mkdirSync(clientSampleDir(old.id), { recursive: true });
  writeFileSync(join(clientSampleDir(old.id), "desktop.png"), "PNG");
  logClientEmail(old.id, { way: "send", recipient: PROSPECT.email, subject: "Δείγμα", ok: true });
  const recent = createClient({ ...PROSPECT, name: "Πρόσφατος" }).client;
  const offer = createClient({ ...PROSPECT, name: "Με προσφορά", status: "offer" }).client;
  for (const id of [old.id, offer.id]) backdate(db, id, daysBefore(400));
  assert.equal(listTrash().filter((entry) => entry.slug === sample.slug).length, 1);

  // An id the dialog did not list (too recent, or an offer) is never deleted, even when sent.
  const result = await cleanUpProspects([old.id, recent.id, offer.id], NOW);
  assert.deepEqual(result.deletedIds, [old.id]);
  assert.equal(result.skipped, 2);
  assert.deepEqual(result.problems, []);
  assert.deepEqual(
    listClients().map((client) => client.id).sort(),
    [recent.id, offer.id].sort(),
  );
  for (const table of ["client_tasks", "client_emails"]) {
    const count = (db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE client_id = ?`).get(old.id) as { count: number }).count;
    assert.equal(count, 0, table);
  }
  assert.ok(!existsSync(clientSampleDir(old.id)));
  assert.ok(!listSites().some((site) => site.slug === sample.slug));
  assert.equal(listTrash().filter((entry) => entry.slug === sample.slug).length, 0);
  // The activity log: counts only, never a name or an address.
  const logged = auditText(dir);
  assert.match(logged, /"operation":"clients".*1 deleted, 2 skipped, 0 with files left/);
  assert.ok(!logged.includes("Ελένη") && !logged.includes("eleni@"));
});

test("a failed file is reported for that client alone: every chosen row is gone, the others' files too", async (t) => {
  const dir = tempWorkspace(t);
  const db = emptyEditorDb();
  const first = createClient({ ...PROSPECT, name: "Πρώτος" }).client;
  const second = createClient({ ...PROSPECT, name: "Δεύτερος", status: "lost" }).client;
  for (const client of [first, second]) {
    backdate(db, client.id, daysBefore(400));
    mkdirSync(clientSampleDir(client.id), { recursive: true });
    writeFileSync(join(clientSampleDir(client.id), "phone.png"), "PNG");
  }
  const removed: number[] = [];
  const removeSample = async (clientId: number) => {
    if (clientId === first.id) throw new Error("EBUSY: the file is open in another program");
    rmSync(clientSampleDir(clientId), { recursive: true, force: true });
    removed.push(clientId);
    return null;
  };
  const result = await cleanUpProspects([first.id, second.id], NOW, { removeSample });
  assert.deepEqual(result.deletedIds.sort(), [first.id, second.id].sort());
  assert.deepEqual(removed, [second.id]);
  assert.deepEqual(
    result.problems.map((problem) => problem.name),
    ["Πρώτος"],
  );
  assert.match(result.problems[0].message, /^Τα αρχεία του δεν διαγράφηκαν όλα: EBUSY/);
  assert.equal(listClients().length, 0);
  assert.ok(existsSync(clientSampleDir(first.id)), "the failed one's files are still there, said in the answer");
  assert.match(auditText(dir), /2 deleted, 0 skipped, 1 with files left","ok":false/);
});

test("the route: loopback only, a write needs this editor's own Origin; GET lists, POST deletes", async (t) => {
  tempWorkspace(t);
  const db = emptyEditorDb();
  const old = createClient({ ...PROSPECT, status: "contact" }).client;
  backdate(db, old.id, daysBefore(400, new Date()));
  const url = `${ORIGIN}/restoria/api/clients/cleanup`;

  assert.equal((await candidatesRoute(new Request(url, { headers: { Host: "example.com" } }))).status, 403);
  const listed = await candidatesRoute(new Request(url, { headers: { Host: LOCAL.Host } }));
  const candidates = ((await listed.json()) as { candidates: { id: number; name: string }[] }).candidates;
  assert.deepEqual(
    candidates.map((candidate) => candidate.id),
    [old.id],
  );

  const body = JSON.stringify({ ids: [old.id] });
  const foreign = await cleanupRoute(new Request(url, { method: "POST", headers: { ...LOCAL, Origin: "http://evil.test" }, body }));
  assert.equal(foreign.status, 403);
  assert.equal(listClients().length, 1, "a refused request deletes nothing");
  const empty = await cleanupRoute(new Request(url, { method: "POST", headers: LOCAL, body: JSON.stringify({ ids: [] }) }));
  assert.equal(empty.status, 400);
  const done = await cleanupRoute(new Request(url, { method: "POST", headers: LOCAL, body }));
  assert.equal(done.status, 200);
  assert.deepEqual(((await done.json()) as { deletedIds: number[] }).deletedIds, [old.id]);
  assert.equal(listClients().length, 0);
});

test("REGRESSION2-07: a prospect whose site is only in the trash is no candidate; once the trash entry is deleted for good he is", (t) => {
  tempWorkspace(t);
  const db = emptyEditorDb();
  createSite({ slug: "dr-eleni", displayName: "Δρ. Ελένη", source: { kind: "blank", vertical: "doctor" } });
  const prospect = createClient({ ...PROSPECT, siteSlug: "dr-eleni" }).client;
  backdate(db, prospect.id, daysBefore(400));
  assert.deepEqual(listCleanupCandidates(NOW), [], "his site exists");

  const trashed = trashSite("dr-eleni");
  assert.ok(!listSites().some((site) => site.slug === "dr-eleni"), "the dashboard no longer lists it");
  assert.deepEqual(listCleanupCandidates(NOW), [], "the trash keeps his site restorable, so his client file stays");

  deleteTrashEntry(trashed.entry);
  assert.deepEqual(listCleanupCandidates(NOW).map((candidate) => candidate.id), [prospect.id], "deleted for good: nothing to restore");
});
