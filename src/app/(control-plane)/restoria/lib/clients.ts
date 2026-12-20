/**
 * «Πελάτες» stored in the control-plane SQLite (`db.ts`, tables `clients`, `client_tasks`, `client_emails`): the
 * Owner's prospects and clients, each with his checklist (the handover steps, then his own tasks) and the log of the
 * emails that went to him. Nothing here is secret. Every function takes the database, so a test can hand in
 * `new DatabaseSync(":memory:")`.
 */
import type { DatabaseSync } from "node:sqlite";
import { ui } from "@/lib/ui-text";
import {
  applySiteFacts,
  cleanClient,
  clientProblem,
  findClientForFacts,
  CLIENT_STATUSES,
  GUIDE_HANDOFF_TASK,
  HANDOFF_TASKS,
  isAutoTaskTitle,
  isOnlineTaskTitle,
  lastActivityAt,
  MAX_CLIENTS,
  mergeClientFacts,
  MANUAL_RECORDED_STEPS,
  nextOpenStep,
  ONLINE_TASK,
  RECORDED_STEP_TASKS,
  taskDisplayTitle,
  taskProblem,
  type Client,
  type ClientEmailLog,
  type ClientEmailWay,
  type ClientFields,
  type ClientNextStep,
  type ClientStatus,
  type HandoverUndo,
  type SiteFactField,
  type ClientTask,
  type ClientTaskKind,
} from "./client-rules";
import { accountsFromStoredText, EMPTY_ACCOUNTS, hasAnyAccount, storedAccountsText, type ClientAccounts } from "./client-accounts";
import { backfillClientFiles } from "./client-files";
import { prefetchClientSiteFacts, readClientSiteFacts, readClientSiteState, siteTaskStates, type ClientSiteState } from "./client-site-state";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import type { SiteHandoverFacts } from "./handover-site-facts";
import { isRecord } from "./is-record";
import { boardStep, inOnboarding } from "./onboarding-board";
import { SiteError } from "./site-error";
import { prefetchSiteGuideFacts, readSiteGuideFacts } from "./site-guide-facts";

/** One client with everything his page shows. */
export interface ClientDetail {
  readonly client: Client;
  readonly tasks: ClientTask[];
  readonly emails: ClientEmailLog[];
}

interface ClientRow {
  id: number;
  name: string;
  status: string;
  specialty_id: string;
  city: string;
  email: string;
  phone: string;
  notes: string;
  site_slug: string;
  sample_slug: string;
  sample_seed: number | null;
  sample_made_at: string | null;
  accounts: string;
  created_at: string;
  updated_at: string;
}

interface TaskRow {
  id: number;
  title: string;
  kind: string;
  due_date: string;
  done: number;
}

interface EmailRow {
  id: number;
  way: string;
  recipient: string;
  subject: string;
  ok: number;
  detail: string;
  created_at: string;
}

const NOT_FOUND = "Ο πελάτης δεν βρέθηκε· ίσως άλλαξε από άλλη καρτέλα. Φορτώστε ξανά τη σελίδα.";
const TASK_NOT_FOUND = "Η εργασία δεν βρέθηκε· φορτώστε ξανά τη σελίδα.";
const NOT_A_CLIENT = "Τα στοιχεία του πελάτη δεν στάλθηκαν σωστά. Φορτώστε ξανά τη σελίδα και δοκιμάστε πάλι.";
const HANDOFF_NOT_REMOVED = "Τα βήματα παράδοσης μένουν στη λίστα· αν δεν χρειάζονται, σημειώστε τα ως έγινε.";
const NOT_RECORDED_STEP = "Αυτό το βήμα του οδηγού δεν σημειώνεται με το χέρι.";
const NO_CLIENT_FOR_SITE = "Κανένας πελάτης στους «Πελάτες» δεν έχει αυτόν τον ιστότοπο· διαλέξτε τον εκεί στο «Ιστότοπος» για να σημειώνονται τα βήματα.";
const AUTO_TASK = "Αυτό το βήμα το ελέγχει ο ιστότοπος του πελάτη· δεν σημειώνεται με το χέρι.";

const CLIENT_COLUMNS =
  "id, name, status, specialty_id, city, email, phone, notes, site_slug, sample_slug, sample_seed, sample_made_at, accounts, created_at, updated_at";

function database(given?: DatabaseSync): DatabaseSync {
  const db = given ?? getControlPlaneDb();
  migrateControlPlaneDb(db);
  backfillClientFiles(db);
  return db;
}

function toClient(row: ClientRow): Client {
  return {
    id: row.id,
    name: row.name,
    status: row.status as ClientStatus,
    specialtyId: row.specialty_id,
    city: row.city,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    siteSlug: row.site_slug,
    sampleSlug: row.sample_slug,
    sampleSeed: row.sample_seed,
    sampleMadeAt: row.sample_made_at,
    accounts: accountsFromStoredText(row.accounts),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toTask(row: TaskRow): ClientTask {
  return { id: row.id, title: row.title, kind: row.kind as ClientTaskKind, dueDate: row.due_date, done: row.done === 1 };
}

function toEmail(row: EmailRow): ClientEmailLog {
  return {
    id: row.id,
    way: row.way as ClientEmailWay,
    recipient: row.recipient,
    subject: row.subject,
    ok: row.ok === 1,
    detail: row.detail,
    createdAt: row.created_at,
  };
}

/** Run `work` in one transaction. */
function inTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/** The client with name, specialty, city and phone read from his linked site (`applySiteFacts`) when it answers them. */
function shownClient(client: Client, db: DatabaseSync, siteFacts = readClientSiteFacts(client.siteSlug, db)): Client {
  return applySiteFacts(client, siteFacts);
}

/** Whether the client's own «Λογαριασμοί» have the Cloudflare login: what the guide's «Λογαριασμοί» step looks at. */
function hasCloudflareLogin(client: Client): boolean {
  return (client.accounts ?? EMPTY_ACCOUNTS).cloudflare.login !== "";
}

/** Every client, the most recently changed first, as the screen shows him (see `shownClient`). */
export function listClients(given?: DatabaseSync): Client[] {
  const db = database(given);
  const rows = db.prepare(`SELECT ${CLIENT_COLUMNS} FROM clients ORDER BY updated_at DESC, id DESC`).all() as unknown as ClientRow[];
  const tasksByClient = readTasksByClient(db);
  const guideViews = new Map<string, SiteGuideView>();
  return rows.map((row) => {
    const stored = toClient(row);
    const client = shownClient(stored, db);
    return { ...client, nextStep: clientNextStep(stored, tasksByClient.get(stored.id) ?? [], db, guideViews) };
  });
}

/** The guide steps (`RECORDED_STEP_TASKS`) ticked among these handover task titles. */
export function recordedStepIds(doneTitles: ReadonlySet<string>): string[] {
  return Object.entries(RECORDED_STEP_TASKS)
    .filter(([, title]) => doneTitles.has(title))
    .map(([stepId]) => stepId);
}

/**
 * The client's «next step» (UXF2-B12-A) from his site's guide facts (`guideFacts`, `null`: no site with a guide) and his
 * stored tasks in their order: while he is in onboarding, the step «Πίνακας παράδοσης» names for him (`boardStep`, with
 * his own ticks), so the row and the board never disagree; otherwise the first open task as his panel shows it.
 */
export function nextStepOfGuide(guideFacts: SiteHandoverFacts | null, status: ClientStatus, tasks: readonly ClientTask[], recorded: readonly string[]): ClientNextStep | null {
  // No guide (no site, a linked repository, gone or broken): every task is his to tick, as the panel shows them.
  if (!guideFacts) return nextOpenStep(tasks);
  if (inOnboarding(status)) {
    const step = boardStep({ ...guideFacts, recorded });
    if (step) return { title: step.title, dueDate: "" };
  }
  const taskStates = siteTaskStates(guideFacts);
  return nextOpenStep(tasks.map((task) => shownTask(task, taskStates)));
}

/** What the guide and «Πίνακας παράδοσης» read from the records of the clients linked to one site, not from one client. */
interface SiteGuideView {
  readonly accountsRecorded: boolean;
  readonly recorded: string[];
}

/** Site `slug`'s `SiteGuideView`: the logins of the site's client and the steps ticked on the guide's client (`siteClientAccounts`, `readSiteRecordedSteps`), as the board reads them. */
function guideViewOf(slug: string, db: DatabaseSync, views?: Map<string, SiteGuideView>): SiteGuideView {
  const kept = views?.get(slug);
  if (kept) return kept;
  const view = { accountsRecorded: (siteClientAccounts(slug, db)?.cloudflare.login ?? "") !== "", recorded: readSiteRecordedSteps(slug, db) };
  views?.set(slug, view);
  return view;
}

/**
 * `nextStepOfGuide` with the kept guide facts of his site, and the «Λογαριασμοί» and ticks the guide itself reads (the site's
 * client, so two clients linked to one site get the board's step); reads no site file once they are kept. `views` shares
 * one site's records across the rows of a list.
 */
function clientNextStep(client: Client, tasks: readonly ClientTask[], db: DatabaseSync, views?: Map<string, SiteGuideView>): ClientNextStep | null {
  if (client.siteSlug === "") return nextStepOfGuide(null, client.status, tasks, []);
  const view = guideViewOf(client.siteSlug, db, views);
  const guide = readSiteGuideFacts(client.siteSlug, view.accountsRecorded);
  return nextStepOfGuide(guide?.facts ?? null, client.status, tasks, view.recorded);
}

/** Client `id`'s «next step» now (`clientNextStep`): the tasks answers send it, so the row follows a tick. */
export function readClientNextStep(id: number, given?: DatabaseSync): ClientNextStep | null {
  const db = database(given);
  return clientNextStep(readStoredClient(id, db), readStoredTasks(db, id), db);
}

/** Client `id`'s tasks as stored, in their order. */
function readStoredTasks(db: DatabaseSync, id: number): ClientTask[] {
  const rows = db.prepare(`SELECT id, title, kind, due_date, done FROM client_tasks WHERE client_id = ? ORDER BY position, id`).all(id) as unknown as TaskRow[];
  return rows.map(toTask);
}

/** Every client's tasks in their order, one query for the whole list (the rows' «next step»). */
function readTasksByClient(db: DatabaseSync): Map<number, ClientTask[]> {
  const rows = db.prepare(`SELECT client_id, id, title, kind, due_date, done FROM client_tasks ORDER BY position, id`).all() as unknown as (TaskRow & {
    client_id: number;
  })[];
  const byClient = new Map<number, ClientTask[]>();
  for (const row of rows) {
    const tasks = byClient.get(row.client_id) ?? [];
    tasks.push(toTask(row));
    byClient.set(row.client_id, tasks);
  }
  return byClient;
}

/**
 * Read every client's linked site into memory, many files at a time, so the `listClients` that follows reads none (the
 * first open of «Πελάτες» after a start): the four facts (from the table `client_site_facts` when it has them) and the
 * guide's facts of each local site for the rows' «next step» (memory only: the first open after a start reads each local
 * site's document once, as «Πίνακας παράδοσης» does, and shares that read with it).
 */
export async function prefetchClientSites(given?: DatabaseSync): Promise<void> {
  const db = database(given);
  const rows = db.prepare(`SELECT DISTINCT site_slug FROM clients WHERE site_slug <> ''`).all() as unknown as { site_slug: string }[];
  const slugs = rows.map((row) => row.site_slug);
  await prefetchClientSiteFacts(slugs, db);
  await prefetchSiteGuideFacts(slugs);
}

/** One client as he is stored (his own values, no site read), `not_found` 404 when there is none with that id. */
function readStoredClient(id: number, db: DatabaseSync): Client {
  const row = db.prepare(`SELECT ${CLIENT_COLUMNS} FROM clients WHERE id = ?`).get(id) as unknown as ClientRow | undefined;
  if (!row) throw new SiteError("not_found", 404, NOT_FOUND);
  return toClient(row);
}

/** One client as the screen shows him (see `shownClient`), `not_found` 404 when there is none with that id. */
export function readClient(id: number, given?: DatabaseSync): Client {
  const db = database(given);
  return shownClient(readStoredClient(id, db), db);
}

/** A handover task a site answers shows the site's state and cannot be ticked (`auto`); `taskStates` `null`: no site with a guide. */
function shownTask(task: ClientTask, taskStates: ReadonlyMap<string, boolean> | null): ClientTask {
  // «Έλεγχος online» is the guide's live check, recorded: a state while the site is readable, like the others.
  if (isOnlineTaskTitle(task.kind, task.title) && taskStates) return { ...task, auto: true };
  const done = taskStates?.get(task.title);
  if (done === undefined || !isAutoTaskTitle(task.kind, task.title)) return task;
  return { ...task, done, auto: true };
}

/**
 * One client with his tasks (in their order) and his emails (the newest first). `readState`: the site's state when the
 * caller has just read it (`undefined`: read it here), so a site is not read twice for one answer.
 */
export function readClientDetail(id: number, given?: DatabaseSync, readState?: ClientSiteState | null): ClientDetail {
  const db = database(given);
  const stored = readStoredClient(id, db);
  const state = readState === undefined ? readClientSiteState(stored.siteSlug, hasCloudflareLogin(stored)) : readState;
  const tasks = readStoredTasks(db, id);
  const emailRows = db
    .prepare(`SELECT id, way, recipient, subject, ok, detail, created_at FROM client_emails WHERE client_id = ? ORDER BY id DESC`)
    .all(id) as unknown as EmailRow[];
  return {
    // The row's «next step» comes with him, so a save moves his row on as the list would (UXF2-B12-A).
    client: { ...shownClient(stored, db, state?.facts ?? null), nextStep: clientNextStep(stored, tasks, db) },
    tasks: tasks.map((task) => shownTask(task, state?.taskStates ?? null)),
    emails: emailRows.map(toEmail),
  };
}

/** The request body `{client: {...}}` as cleaned fields; `invalid_request` with the field's sentence otherwise. */
export function parseClientBody(body: unknown): ClientFields {
  const raw = isRecord(body) && isRecord(body.client) ? body.client : null;
  if (!raw) throw new SiteError("invalid_request", 400, NOT_A_CLIENT, { field: "name" });
  const fields = cleanClient(raw);
  const problem = clientProblem(fields, raw.status ?? fields.status);
  if (problem) throw new SiteError("invalid_request", 400, problem.message, { field: problem.field });
  return fields;
}

/** A new client, with the handover steps as his first tasks. */
export function createClient(fields: ClientFields, given?: DatabaseSync): ClientDetail {
  const db = database(given);
  const count = (db.prepare(`SELECT COUNT(*) AS count FROM clients`).get() as { count: number }).count;
  if (count >= MAX_CLIENTS) throw new SiteError("invalid_request", 400, ui("Η λίστα δέχεται έως {maximum} πελάτες.", { maximum: MAX_CLIENTS }), { field: "name" });
  const now = new Date().toISOString();
  const id = inTransaction(db, () => {
    const inserted = db
      .prepare(
        `INSERT INTO clients (name, status, specialty_id, city, email, phone, notes, site_slug, accounts, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(fields.name, fields.status, fields.specialtyId, fields.city, fields.email, fields.phone, fields.notes, fields.siteSlug, accountsText(fields.accounts), now, now);
    const clientId = Number(inserted.lastInsertRowid);
    const insertTask = db.prepare(`INSERT INTO client_tasks (client_id, title, kind, position, created_at) VALUES (?, ?, 'handoff', ?, ?)`);
    HANDOFF_TASKS.forEach((title, position) => insertTask.run(clientId, title, position, now));
    return clientId;
  });
  return readClientDetail(id, db);
}

/**
 * The record that is this client (RS-UX-FIX-01), made or updated: «Νέος πελάτης…» and the intake import both come here.
 * One linked to `facts.siteSlug` or, while it has no site, one with his e-mail or his name takes the new facts (only
 * its empty fields are filled, the notes grow, the site is set); otherwise a new record is made, so the Owner never
 * types a client twice. `created` tells which.
 */
export function linkOrCreateClient(facts: ClientFields, given?: DatabaseSync): { detail: ClientDetail; created: boolean } {
  const db = database(given);
  const known = db.prepare(`SELECT id, name, email, phone, site_slug FROM clients ORDER BY updated_at DESC, id DESC`).all() as unknown as {
    id: number;
    name: string;
    email: string;
    phone: string;
    site_slug: string;
  }[];
  const found = findClientForFacts(
    known.map((row) => ({ id: row.id, name: row.name, email: row.email, phone: row.phone, siteSlug: row.site_slug })),
    facts,
  );
  const result = found
    ? { detail: updateClient(found.id, mergeClientFacts(readStoredClient(found.id, db), facts), db), created: false }
    : { detail: createClient(facts, db), created: true };
  // This site was made for this person, so an older record of another person at a reused folder name lets go of it:
  // one record per site for the accounts, the handover and the client card.
  if (facts.siteSlug) unlinkOtherClients(db, facts.siteSlug, result.detail.client.id);
  return result;
}

/** Clear the folder `slug` from every record but `keepId` (only `linkOrCreateClient`: a re-made site keeps his client). */
function unlinkOtherClients(db: DatabaseSync, slug: string, keepId: number): void {
  db.prepare(`UPDATE clients SET site_slug = '' WHERE site_slug = ? AND id <> ?`).run(slug, keepId);
}

/** The stored record linked to site `slug` (the most recently changed one), `null` when none is: no site read. */
export function readSiteClientRecord(slug: string, given?: DatabaseSync): Client | null {
  const db = database(given);
  const row = db.prepare(`SELECT ${CLIENT_COLUMNS} FROM clients WHERE site_slug = ? ORDER BY updated_at DESC, id DESC LIMIT 1`).get(slug) as unknown as ClientRow | undefined;
  return row ? toClient(row) : null;
}

/** The stored text of a client's «Λογαριασμοί» (`""` when none are written). */
function accountsText(accounts: ClientAccounts | undefined): string {
  return accounts ? storedAccountsText(accounts) : "";
}

/**
 * Replace a client's fields (his sample and tasks stay; fields without `accounts` keep the stored ones). A field his
 * linked site answers now (name, specialty, city, phone) keeps its stored value: the panel sends what the site says, which
 * is the site's to change, and the record's own value is what shows again when the site goes away.
 */
export function updateClient(id: number, fields: ClientFields, given?: DatabaseSync): ClientDetail {
  const db = database(given);
  const current = readStoredClient(id, db);
  const accounts = accountsText(fields.accounts ?? current.accounts);
  // The panel shows (and sends back) the facts of the site linked when it opened: a field that site or the newly
  // chosen one answers keeps the record's stored value, so unlinking or relinking never stores another site's facts.
  const answeredBy = (slug: string) => applySiteFacts(fields, readClientSiteFacts(slug, db)).fromSite;
  const answered = new Set([...answeredBy(fields.siteSlug), ...(current.siteSlug !== fields.siteSlug ? answeredBy(current.siteSlug) : [])]);
  const own = (field: SiteFactField) => (answered.has(field) ? current[field] : fields[field]);
  db.prepare(
    `UPDATE clients SET name = ?, status = ?, specialty_id = ?, city = ?, email = ?, phone = ?, notes = ?, site_slug = ?, accounts = ?, updated_at = ?
     WHERE id = ?`,
  ).run(own("name"), fields.status, own("specialtyId"), own("city"), fields.email, own("phone"), fields.notes, fields.siteSlug, accounts, new Date().toISOString(), id);
  return readClientDetail(id, db);
}

/**
 * «Διαγραφή» of a client: his row, his tasks and his email log, in one transaction. His sample files are removed by
 * the route (`removeClientSamples`); his linked site and his sample site stay in «Οι ιστότοποί μου».
 */
export function deleteClient(id: number, given?: DatabaseSync): void {
  const db = database(given);
  readStoredClient(id, db);
  inTransaction(db, () => deleteClientRows(db, id));
}

/** «Εκκαθάριση…» (plan 56): every client of `ids` with his tasks and email log, all in one transaction. */
export function deleteClients(ids: readonly number[], given?: DatabaseSync): void {
  const db = database(given);
  inTransaction(db, () => {
    for (const id of ids) deleteClientRows(db, id);
  });
}

/** A client's rows in the three tables; the caller holds the transaction. */
function deleteClientRows(db: DatabaseSync, id: number): void {
  db.prepare(`DELETE FROM client_tasks WHERE client_id = ?`).run(id);
  db.prepare(`DELETE FROM client_emails WHERE client_id = ?`).run(id);
  db.prepare(`DELETE FROM clients WHERE id = ?`).run(id);
}

/** One client with the time of his last activity (`lastActivityAt`). */
export interface ClientActivity {
  readonly client: Client;
  readonly lastActivity: string;
}

interface ActivityRow extends ClientRow {
  tasks_changed_at: string | null;
  newest_task_at: string | null;
  newest_email_at: string | null;
}

/** Every client with his last activity, read in one query (the newest task and email dates by sub-query). */
export function listClientActivity(given?: DatabaseSync): ClientActivity[] {
  const db = database(given);
  const columns = CLIENT_COLUMNS.split(", ")
    .map((column) => `c.${column}`)
    .join(", ");
  const rows = db
    .prepare(
      `SELECT ${columns}, c.tasks_changed_at,
         (SELECT MAX(created_at) FROM client_tasks WHERE client_id = c.id) AS newest_task_at,
         (SELECT MAX(created_at) FROM client_emails WHERE client_id = c.id) AS newest_email_at
       FROM clients c ORDER BY c.id`,
    )
    .all() as unknown as ActivityRow[];
  return rows.map((row) => {
    const client = toClient(row);
    const facts = {
      updatedAt: client.updatedAt,
      tasksChangedAt: row.tasks_changed_at,
      newestTaskAt: row.newest_task_at,
      newestEmailAt: row.newest_email_at,
      sampleMadeAt: client.sampleMadeAt,
    };
    return { client, lastActivity: lastActivityAt(facts) };
  });
}

/** A task was added, ticked or removed: the date counts as the client's activity (plan 56). */
function markTasksChanged(db: DatabaseSync, clientId: number): void {
  db.prepare(`UPDATE clients SET tasks_changed_at = ? WHERE id = ?`).run(new Date().toISOString(), clientId);
}

/** What «Δείγμα ιστότοπου» made: the draft site and its variation number. */
export function recordSample(id: number, sample: { slug: string; seed: number }, given?: DatabaseSync): Client {
  const db = database(given);
  const now = new Date().toISOString();
  db.prepare(`UPDATE clients SET sample_slug = ?, sample_seed = ?, sample_made_at = ?, updated_at = ? WHERE id = ?`).run(sample.slug, sample.seed, now, now, id);
  return readStoredClient(id, db);
}

/**
 * The «Λογαριασμοί» of site `slug`'s client (plan 62 Phase 3): of the clients linked to it, the most recently changed
 * one with anything written; `null` when none has.
 */
export function siteClientAccounts(slug: string, given?: DatabaseSync): ClientAccounts | null {
  const db = database(given);
  const rows = db
    .prepare(`SELECT accounts FROM clients WHERE site_slug = ? AND accounts <> '' ORDER BY updated_at DESC, id DESC`)
    .all(slug) as unknown as { accounts: string }[];
  for (const row of rows) {
    const accounts = accountsFromStoredText(row.accounts);
    if (hasAnyAccount(accounts)) return accounts;
  }
  return null;
}

/**
 * Every client linked to site `slug` becomes «Παραδόθηκε» and his «Παράδοση οδηγού» task is ticked, with no check of the other steps:
 * `handOverSite` (the route's «Σήμανση ως παραδομένο») is the checked, undoable way in. A lost client stays lost. Answers how many
 * clients changed (0 when no client names the site).
 */
export function markSiteHandedOver(slug: string, given?: DatabaseSync): number {
  const db = database(given);
  const now = new Date().toISOString();
  return inTransaction(db, () => {
    const changed = db
      .prepare(`UPDATE clients SET status = 'handedOver', updated_at = ? WHERE site_slug = ? AND status <> 'lost'`)
      .run(now, slug);
    db.prepare(
      `UPDATE client_tasks SET done = 1 WHERE kind = 'handoff' AND title = ?
       AND client_id IN (SELECT id FROM clients WHERE site_slug = ? AND status = 'handedOver')`,
    ).run(GUIDE_HANDOFF_TASK, slug);
    return Number(changed.changes);
  });
}

const NOT_ALL_DONE = "Δεν γίνεται ακόμη «Σήμανση ως παραδομένο»: μένουν ανοιχτά τα βήματα {steps}.";

/**
 * The titles of the handover tasks of `clientId` still open (the last one, «Παράδοση οδηγού», is what the mark itself ticks).
 * Only the steps the guide shows count: an older client's leftover task (plan 62: «Διαχείριση ιατρού») names no step there.
 * `liveOnline`: the server's own live answer for «Έλεγχος online» (`onlineVerdict`): it wins over the record, either way;
 * `null` = no clear answer, and the record stands.
 */
function openHandoverTitles(clientId: number, db: DatabaseSync, liveOnline: boolean | null): string[] {
  const tasks = readClientDetail(clientId, db).tasks.filter((task) => task.kind === "handoff" && HANDOFF_TASKS.includes(task.title));
  const isOpen = (task: { title: string; done: boolean }) => (task.title === ONLINE_TASK && liveOnline !== null ? !liveOnline : !task.done);
  const open = tasks.filter((task) => task.title !== GUIDE_HANDOFF_TASK && isOpen(task)).map((task) => task.title);
  // A client from before a step had its task: the step counts as open until it is ticked in the guide.
  const missing = MANUAL_RECORDED_STEPS.map((stepId) => RECORDED_STEP_TASKS[stepId]).filter((title) => !tasks.some((task) => task.title === title));
  // A live «offline» holds the mark back even when this client never had the task.
  const onlineMissing = liveOnline === false && !tasks.some((task) => task.title === ONLINE_TASK) ? [ONLINE_TASK] : [];
  return [...open, ...missing, ...onlineMissing];
}

/**
 * «Σήμανση ως παραδομένο»: every client linked to site `slug` becomes «Παραδόθηκε» and his «Παράδοση οδηγού» task is ticked,
 * but only when every other handover step of his checklist is done (`invalid_request` 409 naming the open ones, nothing
 * written). A lost client stays lost. Answers how many changed and the `undo` that `undoHandOver` takes. `liveOnline` is the
 * server's own live answer for «Έλεγχος online» (`readLiveOnline`), never the browser's: it wins over the record.
 */
export function handOverSite(slug: string, given?: DatabaseSync, liveOnline: boolean | null = null): { changed: number; undo: HandoverUndo } {
  const db = database(given);
  const clients = db.prepare(`SELECT id, status, updated_at FROM clients WHERE site_slug = ? AND status <> 'lost'`).all(slug) as unknown as { id: number; status: string; updated_at: string }[];
  const open = [...new Set(clients.flatMap((client) => openHandoverTitles(client.id, db, liveOnline)))];
  if (open.length > 0) throw new SiteError("invalid_request", 409, ui(NOT_ALL_DONE, { steps: open.map((title) => ui(taskDisplayTitle(title))).join(", ") }));
  const ids = clients.map((client) => client.id);
  const guideTasks = db
    .prepare(`SELECT id FROM client_tasks WHERE kind = 'handoff' AND title = ? AND done = 0 AND client_id IN (${ids.map(() => "?").join(", ")})`)
    .all(GUIDE_HANDOFF_TASK, ...ids) as unknown as { id: number }[];
  const undo: HandoverUndo = {
    clients: clients.map((client) => ({ id: client.id, status: client.status as ClientStatus, updatedAt: client.updated_at })),
    ticked: guideTasks.map((task) => task.id),
  };
  return { changed: markSiteHandedOver(slug, db), undo };
}

/**
 * «Αναίρεση» of `handOverSite`: the statuses, their times and the guide tasks go back as they were. Only the records linked to
 * `slug` are touched, so a made-up undo changes nothing elsewhere. Answers how many clients were put back.
 */
export function undoHandOver(slug: string, undo: HandoverUndo, given?: DatabaseSync): number {
  const db = database(given);
  return inTransaction(db, () => {
    let restored = 0;
    const restore = db.prepare(`UPDATE clients SET status = ?, updated_at = ? WHERE id = ? AND site_slug = ?`);
    for (const client of undo.clients) restored += Number(restore.run(client.status, client.updatedAt, client.id, slug).changes);
    const untick = db.prepare(
      `UPDATE client_tasks SET done = 0 WHERE id = ? AND kind = 'handoff' AND title = ? AND client_id IN (SELECT id FROM clients WHERE site_slug = ?)`,
    );
    for (const taskId of undo.ticked) untick.run(taskId, GUIDE_HANDOFF_TASK, slug);
    return restored;
  });
}

/** The request body `{undo}` of «Αναίρεση»: shape-checked, `invalid_request` 400 otherwise. */
export function parseHandoverUndo(body: unknown): HandoverUndo {
  const raw = isRecord(body) && isRecord(body.undo) ? body.undo : null;
  const clients = raw && Array.isArray(raw.clients) ? raw.clients : null;
  const ticked = raw && Array.isArray(raw.ticked) ? raw.ticked : null;
  if (!clients || !ticked) throw new SiteError("invalid_request", 400, NOT_A_CLIENT);
  const parsedClients = clients.map((entry: unknown) => {
    const valid =
      isRecord(entry) && Number.isInteger(entry.id) && typeof entry.status === "string" && (CLIENT_STATUSES as readonly string[]).includes(entry.status) && typeof entry.updatedAt === "string" && !Number.isNaN(Date.parse(entry.updatedAt));
    if (!valid) throw new SiteError("invalid_request", 400, NOT_A_CLIENT);
    return { id: Number(entry.id), status: entry.status as ClientStatus, updatedAt: String(entry.updatedAt) };
  });
  if (!ticked.every((id: unknown) => Number.isInteger(id))) throw new SiteError("invalid_request", 400, NOT_A_CLIENT);
  return { clients: parsedClients, ticked: ticked.map(Number) };
}

/** The id of the client whose record the guide reads and writes for site `slug` (the most recently changed one, a lost one last), `null` when none is linked. */
function siteClientId(slug: string, db: DatabaseSync): number | null {
  const row = db.prepare(`SELECT id FROM clients WHERE site_slug = ? ORDER BY status = 'lost', updated_at DESC, id DESC LIMIT 1`).get(slug) as { id: number } | undefined;
  return row?.id ?? null;
}

/**
 * Which client the guide means for site `slug`, from one place: `clientId` is the record whose tasks the guide reads and ticks
 * (`siteClientId`), `hasActiveClient` is whether any linked client is not «Χάθηκε» (the ones «Σήμανση ως παραδομένο»
 * changes), and `handedOver` is whether any of those is «Παραδόθηκε». A lost record never decides the last two.
 */
export function readSiteHandoverClient(slug: string, given?: DatabaseSync): { clientId: number | null; hasActiveClient: boolean; handedOver: boolean } {
  const db = database(given);
  const rows = db.prepare(`SELECT status FROM clients WHERE site_slug = ? AND status <> 'lost'`).all(slug) as unknown as { status: string }[];
  return { clientId: siteClientId(slug, db), hasActiveClient: rows.length > 0, handedOver: rows.some((row) => row.status === "handedOver") };
}

/** The guide steps (`RECORDED_STEP_TASKS`) that site `slug`'s client has ticked, from the same tasks his checklist shows. */
export function readSiteRecordedSteps(slug: string, given?: DatabaseSync): string[] {
  const db = database(given);
  const clientId = siteClientId(slug, db);
  if (clientId === null) return [];
  const rows = db.prepare(`SELECT title FROM client_tasks WHERE client_id = ? AND kind = 'handoff' AND done = 1`).all(clientId) as unknown as { title: string }[];
  return recordedStepIds(new Set(rows.map((row) => row.title)));
}

/**
 * The guide's tick of a recorded step (`RECORDED_STEP_TASKS`) for site `slug`: the one field of the client's checklist, so
 * the panel shows it and a tick there shows in the guide. A client from before the step had its task gets the task now.
 * `invalid_request` 400 for any other step; `not_found` 404 when no client has the site. Answers the recorded steps.
 */
export function setSiteStepDone(slug: string, stepId: string, done: boolean, given?: DatabaseSync): string[] {
  const db = database(given);
  if (!Object.hasOwn(RECORDED_STEP_TASKS, stepId)) throw new SiteError("invalid_request", 400, ui(NOT_RECORDED_STEP));
  const clientId = siteClientId(slug, db);
  if (clientId === null) throw new SiteError("not_found", 404, ui(NO_CLIENT_FOR_SITE));
  const title = RECORDED_STEP_TASKS[stepId];
  inTransaction(db, () => {
    const changed = db.prepare(`UPDATE client_tasks SET done = ? WHERE client_id = ? AND kind = 'handoff' AND title = ?`).run(done ? 1 : 0, clientId, title);
    if (Number(changed.changes) === 0) {
      // Before «Παράδοση οδηγού», where a new client has it: the tasks from there on move down by one.
      const guide = db.prepare(`SELECT position FROM client_tasks WHERE client_id = ? AND kind = 'handoff' AND title = ?`).get(clientId, GUIDE_HANDOFF_TASK) as { position: number } | undefined;
      const last = db.prepare(`SELECT MAX(position) AS position FROM client_tasks WHERE client_id = ?`).get(clientId) as { position: number | null };
      const position = guide?.position ?? (last.position ?? -1) + 1;
      if (guide) db.prepare(`UPDATE client_tasks SET position = position + 1 WHERE client_id = ? AND position >= ?`).run(clientId, position);
      db.prepare(`INSERT INTO client_tasks (client_id, title, kind, done, position, created_at) VALUES (?, ?, 'handoff', ?, ?, ?)`).run(clientId, title, done ? 1 : 0, position, new Date().toISOString());
    }
    markTasksChanged(db, clientId);
  });
  return readSiteRecordedSteps(slug, db);
}

// ---------------------------------------------------------------------------------------------------------
// Tasks

/** A task as the request body sends it: `{title, dueDate?}`; `invalid_request` with the sentence otherwise. */
export function parseTaskBody(body: unknown): { title: string; dueDate: string } {
  const raw = isRecord(body) ? body : {};
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  const dueDate = typeof raw.dueDate === "string" ? raw.dueDate.trim() : "";
  const problem = taskProblem(title, dueDate);
  if (problem) throw new SiteError("invalid_request", 400, problem.message, { field: problem.field });
  return { title, dueDate };
}

/** The Owner's own task, at the end of the list. */
export function addTask(clientId: number, task: { title: string; dueDate: string }, given?: DatabaseSync): ClientTask[] {
  const db = database(given);
  readStoredClient(clientId, db);
  const last = db.prepare(`SELECT MAX(position) AS position FROM client_tasks WHERE client_id = ?`).get(clientId) as { position: number | null };
  const position = (last.position ?? -1) + 1;
  db.prepare(`INSERT INTO client_tasks (client_id, title, kind, due_date, position, created_at) VALUES (?, ?, 'own', ?, ?, ?)`).run(
    clientId,
    task.title,
    task.dueDate,
    position,
    new Date().toISOString(),
  );
  markTasksChanged(db, clientId);
  return readClientDetail(clientId, db).tasks;
}

function readTask(db: DatabaseSync, clientId: number, taskId: number): { kind: ClientTaskKind; title: string } {
  const row = db.prepare(`SELECT kind, title FROM client_tasks WHERE id = ? AND client_id = ?`).get(taskId, clientId) as { kind: string; title: string } | undefined;
  if (!row) throw new SiteError("not_found", 404, TASK_NOT_FOUND);
  return { kind: row.kind as ClientTaskKind, title: row.title };
}

function readTaskKind(db: DatabaseSync, clientId: number, taskId: number): ClientTaskKind {
  return readTask(db, clientId, taskId).kind;
}

/** Tick or untick a task; a step the client's linked site answers (`auto`) is refused: the site is its one source. */
export function setTaskDone(clientId: number, taskId: number, done: boolean, given?: DatabaseSync): ClientTask[] {
  const db = database(given);
  const { kind, title } = readTask(db, clientId, taskId);
  let state: ClientSiteState | null | undefined;
  if (isAutoTaskTitle(kind, title) || isOnlineTaskTitle(kind, title)) {
    const stored = readStoredClient(clientId, db);
    state = readClientSiteState(stored.siteSlug, hasCloudflareLogin(stored));
    if (state?.taskStates?.has(title)) throw new SiteError("invalid_request", 400, AUTO_TASK);
    if (isOnlineTaskTitle(kind, title) && state?.taskStates) throw new SiteError("invalid_request", 400, AUTO_TASK);
  }
  db.prepare(`UPDATE client_tasks SET done = ? WHERE id = ? AND client_id = ?`).run(done ? 1 : 0, taskId, clientId);
  markTasksChanged(db, clientId);
  return readClientDetail(clientId, db, state).tasks;
}

/** Remove one of the Owner's own tasks; a handover step only gets ticked. */
export function removeTask(clientId: number, taskId: number, given?: DatabaseSync): ClientTask[] {
  const db = database(given);
  if (readTaskKind(db, clientId, taskId) !== "own") throw new SiteError("invalid_request", 400, HANDOFF_NOT_REMOVED);
  db.prepare(`DELETE FROM client_tasks WHERE id = ? AND client_id = ?`).run(taskId, clientId);
  markTasksChanged(db, clientId);
  return readClientDetail(clientId, db).tasks;
}

// ---------------------------------------------------------------------------------------------------------
// The email log

/** One line of the client's email log: a draft opened or a message sent (or why it was not). */
export function logClientEmail(
  clientId: number,
  entry: { way: ClientEmailWay; recipient: string; subject: string; ok: boolean; detail?: string },
  given?: DatabaseSync,
): void {
  const db = database(given);
  db.prepare(`INSERT INTO client_emails (client_id, way, recipient, subject, ok, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
    clientId,
    entry.way,
    entry.recipient,
    entry.subject,
    entry.ok ? 1 : 0,
    entry.detail ?? "",
    new Date().toISOString(),
  );
}

/** A client id of a path (`/clients/<id>`): a positive whole number, else `invalid_request`. */
export function parseClientId(value: string): number {
  const id = /^[1-9]\d{0,9}$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(id)) throw new SiteError("invalid_request", 400, NOT_FOUND);
  return id;
}
