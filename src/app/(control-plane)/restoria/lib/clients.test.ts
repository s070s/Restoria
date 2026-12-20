import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, test, type TestContext } from "node:test";
import { GET as auditRoute } from "../api/sites/[slug]/audit/route";
import { DELETE as undoRoute, POST as handedOverRoute } from "../api/sites/[slug]/handover/handed-over/route";
import { POST as packRoute } from "../api/sites/[slug]/handover/route";
import { POST as stepRoute } from "../api/sites/[slug]/handover/steps/route";
import { GET as listRoute, POST as createRoute } from "../api/clients/route";
import { GET as readRoute, PATCH as updateRoute } from "../api/clients/[id]/route";
import { DELETE as removeTaskRoute, PATCH as tickRoute, POST as addTaskRoute } from "../api/clients/[id]/tasks/route";
import { EMPTY_ACCOUNTS } from "./client-accounts";
import {
  cleanClient,
  clientMatches,
  clientProblem,
  GUIDE_HANDOFF_TASK,
  HANDOFF_TASKS,
  isIsoDate,
  LEGAL_PAGES_TASK,
  MAIL_TASK,
  ONLINE_TASK,
  taskDisplayTitle,
  RECORDED_STEP_TASKS,
  taskProblem,
  type ClientFields,
  type ClientTask,
} from "./client-rules";
import { CLIENT_COMMUNICATION_TITLE, CLIENT_DETAILS_TITLE, cloudflareFacts, cloudflareWorkerUrl, dueDateLabel } from "./clients-copy";
import { publishInfoOf } from "./publish-overview";
import {
  addTask,
  createClient,
  handOverSite,
  listClients,
  logClientEmail,
  parseClientBody,
  parseClientId,
  parseHandoverUndo,
  nextStepOfGuide,
  recordedStepIds,
  readClientDetail,
  readSiteHandoverClient,
  readSiteRecordedSteps,
  recordSample,
  removeTask,
  setSiteStepDone,
  setTaskDone,
  siteClientAccounts,
  undoHandOver,
  updateClient,
} from "./clients";
import { getControlPlaneDb, migrateControlPlaneDb } from "./db";
import type { PublishBadge } from "../publish/types";
import { recordLiveOnlineStep } from "./handover-online";
import { readSiteHandoverFacts, type SiteHandoverFacts } from "./handover-site-facts";
import { buildOnboardingBoard } from "./onboarding-board";
import { readOnboardingBoard } from "./onboarding-board-read";
import { SiteError } from "./site-error";
import { forgetSiteGuideFacts, readSiteGuideFacts } from "./site-guide-facts";
import { createSite, trashSite, updateSiteDeploy } from "./sites";
import { setUiLanguage } from "@/lib/ui-text";

/** «Πελάτες» (plan 39 task 6): the rules, the SQLite store (in memory) and the routes. */

// A route applies the editor's stored interface language (English until chosen): these tests read the Greek texts.
afterEach(async () => {
  await setUiLanguage("el");
});

const ELENI: ClientFields = {
  name: "Δρ. Ελένη Ιωαννίδου",
  status: "prospect",
  specialtyId: "Urologic",
  city: "Πάτρα",
  email: "eleni@example.gr",
  phone: "+30 2610 123456",
  notes: "Μιλήσαμε τη Δευτέρα.",
  siteSlug: "",
  accounts: EMPTY_ACCOUNTS,
};
const LOCAL = { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" };

function memory(): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  return database;
}

function refusal(run: () => unknown): SiteError {
  try {
    run();
  } catch (err) {
    assert.ok(err instanceof SiteError, String(err));
    return err;
  }
  assert.fail("expected a refusal");
}

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

test("a client is cleaned and checked field by field", () => {
  assert.deepEqual(cleanClient({ ...ELENI, name: "  Δρ. Ελένη Ιωαννίδου ", email: " Eleni@Example.GR " }), ELENI);
  assert.equal(cleanClient({ name: "Α" }).status, "prospect");
  assert.equal(clientProblem(ELENI), null);
  assert.equal(clientProblem({ ...ELENI, name: "" })?.field, "name");
  assert.equal(clientProblem(ELENI, "unknown")?.field, "status");
  assert.equal(clientProblem({ ...ELENI, specialtyId: "nothing" })?.field, "specialtyId");
  assert.equal(clientProblem({ ...ELENI, email: "eleni@" })?.field, "email");
  assert.equal(clientProblem({ ...ELENI, phone: "call me" })?.field, "phone");
  assert.equal(clientProblem({ ...ELENI, siteSlug: "../x" })?.field, "siteSlug");
  // The one slug shape of the sites (CP-SITES-08): a folder no site can have is refused, one that a site can have is kept.
  for (const bad of ["1--x", "1x", "-x", "x-", "a".repeat(64)]) assert.equal(clientProblem({ ...ELENI, siteSlug: bad })?.field, "siteSlug", bad);
  for (const good of ["dr-x", "a1-b2", "a".repeat(63)]) assert.equal(clientProblem({ ...ELENI, siteSlug: good }), null, good);
  // Only the name is required: a prospect may start as a name alone.
  assert.equal(clientProblem(cleanClient({ name: "Νίκος" })), null);
});

test("tasks: a title is required, a date must be a real day", () => {
  assert.equal(taskProblem("Τηλέφωνο", ""), null);
  assert.equal(taskProblem("", "")?.field, "title");
  assert.equal(taskProblem("Τηλέφωνο", "2026-02-30")?.field, "dueDate");
  assert.equal(isIsoDate("2026-10-12"), true);
  assert.equal(dueDateLabel("2026-10-12", false, "2026-10-13"), "έως 12/10/2026 · έληξε");
  assert.equal(dueDateLabel("2026-10-12", true, "2026-10-13"), "έως 12/10/2026");
});

test("the search ignores accents and case, and the filter keeps one status", () => {
  assert.equal(clientMatches(ELENI, "ελενη πατρα", "all"), true);
  assert.equal(clientMatches(ELENI, "ΙΩΑΝΝΙΔΟΥ", "prospect"), true);
  assert.equal(clientMatches(ELENI, "", "client"), false);
  assert.equal(clientMatches(ELENI, "Αθήνα", "all"), false);
});

test("a new client starts with the handover steps, then keeps his own tasks and his email log", () => {
  const db = memory();
  const created = createClient(ELENI, db);
  assert.deepEqual(
    created.tasks.map((task) => [task.title, task.kind, task.done]),
    HANDOFF_TASKS.map((title) => [title, "handoff", false]),
  );
  const id = created.client.id;
  const own = addTask(id, { title: "Δεύτερο τηλέφωνο", dueDate: "2026-10-20" }, db).at(-1);
  assert.deepEqual([own?.title, own?.kind, own?.dueDate], ["Δεύτερο τηλέφωνο", "own", "2026-10-20"]);
  const first = created.tasks[0];
  assert.equal(setTaskDone(id, first.id, true, db)[0].done, true);
  // A handover step is ticked, never removed; an own task is removed.
  assert.equal(refusal(() => removeTask(id, first.id, db)).status, 400);
  assert.equal(removeTask(id, own!.id, db).some((task) => task.id === own!.id), false);
  assert.equal(refusal(() => setTaskDone(id, 9999, true, db)).code, "not_found");

  logClientEmail(id, { way: "draft", recipient: ELENI.email, subject: "Δείγμα", ok: true }, db);
  logClientEmail(id, { way: "send", recipient: ELENI.email, subject: "Δείγμα", ok: false, detail: "χωρίς πακέτο" }, db);
  const detail = readClientDetail(id, db);
  assert.deepEqual(
    detail.emails.map((email) => [email.way, email.ok]),
    [
      ["send", false],
      ["draft", true],
    ],
  );
});

test("an update replaces the fields, a sample is recorded, and the list shows the latest change first", async () => {
  const db = memory();
  const first = createClient(ELENI, db).client;
  const second = createClient({ ...ELENI, name: "Νίκος Παππάς", email: "" }, db).client;
  // A later clock than the second insert, so the order is not a tie of one millisecond.
  await new Promise((resolve) => setTimeout(resolve, 5));
  updateClient(first.id, { ...ELENI, status: "offer", city: "Αθήνα" }, db);
  const listed = listClients(db);
  assert.deepEqual(
    listed.map((client) => client.id),
    [first.id, second.id],
  );
  assert.deepEqual([listed[0].status, listed[0].city], ["offer", "Αθήνα"]);
  const sampled = recordSample(second.id, { slug: "prospect-nikos-pappas", seed: 1234 }, db);
  assert.deepEqual([sampled.sampleSlug, sampled.sampleSeed], ["prospect-nikos-pappas", 1234]);
  assert.equal(refusal(() => updateClient(999, ELENI, db)).code, "not_found");
});

test("«Λογαριασμοί» (plan 62 Phase 3): stored per client, kept by an update without them, too long refused, read per site", () => {
  const db = memory();
  const accounts = {
    ...EMPTY_ACCOUNTS,
    cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού · χαρτί στο ιατρείο" },
    registrar: { login: "papaki.gr · info@iatreio.gr", recovery: "" },
  };
  const id = createClient({ ...ELENI, siteSlug: "dr-eleni", accounts }, db).client.id;
  assert.deepEqual(readClientDetail(id, db).client.accounts, accounts);
  // A caller that sends no accounts (an older one) keeps the stored ones.
  const { accounts: _dropped, ...withoutAccounts } = ELENI;
  updateClient(id, { ...withoutAccounts, siteSlug: "dr-eleni" }, db);
  assert.deepEqual(readClientDetail(id, db).client.accounts, accounts);
  assert.deepEqual(siteClientAccounts("dr-eleni", db), accounts);
  assert.equal(siteClientAccounts("dr-allos", db), null);
  // Lines are joined, ends trimmed; a part too long names the account.
  assert.equal(cleanClient({ ...ELENI, accounts: { google: { login: " a@b.gr\n " } } }).accounts?.google.login, "a@b.gr");
  const tooLong = clientProblem(cleanClient({ ...ELENI, accounts: { brevo: { recovery: "x".repeat(201) } } }));
  assert.equal(tooLong?.field, "accounts");
  assert.match(tooLong?.message ?? "", /Brevo · Ανάκτηση: έως 200 χαρακτήρες/);
  // An old row (no accounts column value) reads as empty.
  db.prepare("UPDATE clients SET accounts = 'not json' WHERE id = ?").run(id);
  assert.deepEqual(readClientDetail(id, db).client.accounts, EMPTY_ACCOUNTS);
});

test("the body and the path are checked", () => {
  assert.deepEqual(parseClientBody({ client: ELENI }), ELENI);
  assert.equal(refusal(() => parseClientBody({})).status, 400);
  assert.deepEqual(refusal(() => parseClientBody({ client: { ...ELENI, email: "x" } })).details, { field: "email" });
  assert.equal(parseClientId("12"), 12);
  assert.equal(refusal(() => parseClientId("0")).status, 400);
  assert.equal(refusal(() => parseClientId("1; DROP")).status, 400);
});

test("the routes: loopback only, a write needs this editor's own Origin, and each answers the stored state", async () => {
  const refused = await listRoute(new Request("http://127.0.0.1:3200/restoria/api/clients", { headers: { Host: "example.com" } }));
  assert.equal(refused.status, 403);
  const foreign = await createRoute(
    new Request("http://127.0.0.1:3200/restoria/api/clients", { method: "POST", headers: { ...LOCAL, Origin: "http://evil.test" }, body: "{}" }),
  );
  assert.equal(foreign.status, 403);

  const created = await createRoute(
    new Request("http://127.0.0.1:3200/restoria/api/clients", { method: "POST", headers: LOCAL, body: JSON.stringify({ client: ELENI }) }),
  );
  assert.equal(created.status, 201);
  const id = String(((await created.json()) as { client: { id: number } }).client.id);

  const wrong = await updateRoute(
    new Request(`http://127.0.0.1:3200/restoria/api/clients/${id}`, { method: "PATCH", headers: LOCAL, body: JSON.stringify({ client: { name: "" } }) }),
    params({ id }),
  );
  assert.equal(wrong.status, 400);
  assert.equal(((await wrong.json()) as { field: string }).field, "name");

  const read = await readRoute(new Request(`http://127.0.0.1:3200/restoria/api/clients/${id}`, { headers: { Host: LOCAL.Host } }), params({ id }));
  const detail = (await read.json()) as { client: { name: string }; tasks: { id: number }[] };
  assert.equal(detail.client.name, ELENI.name);

  const added = await addTaskRoute(
    new Request(`http://127.0.0.1:3200/restoria/api/clients/${id}/tasks`, { method: "POST", headers: LOCAL, body: JSON.stringify({ title: "Προσφορά" }) }),
    params({ id }),
  );
  const tasks = ((await added.json()) as { tasks: { id: number; kind: string }[] }).tasks;
  const own = tasks.find((task) => task.kind === "own");
  assert.ok(own);
  const ticked = await tickRoute(
    new Request(`http://127.0.0.1:3200/restoria/api/clients/${id}/tasks`, { method: "PATCH", headers: LOCAL, body: JSON.stringify({ taskId: own.id, done: true }) }),
    params({ id }),
  );
  assert.equal(ticked.status, 200);
  // UXF2-B12-A review R1: a tasks answer carries the row's «next step», so the screen never works it out itself.
  assert.deepEqual(((await ticked.json()) as { nextStep: unknown }).nextStep, { title: HANDOFF_TASKS[0], dueDate: "" });
  const removed = await removeTaskRoute(
    new Request(`http://127.0.0.1:3200/restoria/api/clients/${id}/tasks?task=${own.id}`, { method: "DELETE", headers: LOCAL }),
    params({ id }),
  );
  assert.equal(((await removed.json()) as { tasks: unknown[] }).tasks.length, HANDOFF_TASKS.length);
});

test("Cloudflare per client: the Worker, the last publish and the dashboard link, from the site's deploy block", () => {
  const deploy = {
    mode: "operator" as const,
    github: { repo: "org/site", lastPublishedSha: "a".repeat(40), lastPublishedAt: "2026-10-06T11:25:00.000Z" },
    cloudflare: { accountId: "c".repeat(32), workerName: "dr-eleni" },
    url: "https://dr-eleni.example.workers.dev",
    access: null,
    domain: null,
    offline: false,
    detachedDomains: [],
    test: false,
    changedAt: null,
  };
  const info = publishInfoOf(deploy);
  assert.deepEqual([info.workerName, info.lastPublishedAt], ["dr-eleni", "2026-10-06T11:25:00.000Z"]);
  const facts = cloudflareFacts(info);
  assert.deepEqual(
    facts.map((fact) => fact.label),
    ["Λογαριασμός", "Ιστότοπος στο Cloudflare (Worker)", "Διεύθυνση", "Τελευταία δημοσίευση"],
  );
  assert.equal(facts[2].href, "https://dr-eleni.example.workers.dev");
  assert.match(facts[3].value, /^\d{1,2}\/10\/2026 \d{2}:25$/);
  assert.equal(cloudflareWorkerUrl(info.accountId, info.workerName), `https://dash.cloudflare.com/${"c".repeat(32)}/workers/services/view/dr-eleni/production`);
  // Before a Worker exists there is no link, and every fact says «—».
  const none = publishInfoOf(null);
  assert.equal(cloudflareWorkerUrl(none.accountId, none.workerName), null);
  assert.deepEqual(
    cloudflareFacts(none).map((fact) => fact.value),
    ["—", "—", "—", "—"],
  );
});

test("UX-031: a saved client's panel puts the site action first, then «Στοιχεία πελάτη», «Εργασίες» and «Επικοινωνία»", () => {
  assert.deepEqual([CLIENT_DETAILS_TITLE, CLIENT_COMMUNICATION_TITLE], ["Στοιχεία πελάτη", "Επικοινωνία"]);
  const panel = readFileSync("src/app/(control-plane)/restoria/components/client-panel.tsx", "utf8");
  const order = ["<h2 ", "<SiteLink ", "{ui(CLIENT_DETAILS_TITLE)}", "<form ", "</form>", "<ClientCloudflare", "<ClientTasks", "{ui(CLIENT_COMMUNICATION_TITLE)}", "<ClientSample", "<ClientEmail"];
  const at = order.map((part) => panel.indexOf(part));
  assert.ok(at.every((index) => index > 0), "every part is in the panel: " + at.join(", "));
  assert.deepEqual([...at].sort((first, second) => first - second), at, "in this order");
  // A new client (no record yet) has no site action: «Δημιουργία ιστότοπου» needs the saved record.
  assert.match(panel, /\{detail \? <SiteLink /);
});

test("UXF-03: the list carries each client's next open task, and the next one once it is done", () => {
  const db = memory();
  const client = createClient(ELENI, db).client;
  const before = listClients(db).find((row) => row.id === client.id);
  assert.equal(before?.nextStep?.title, HANDOFF_TASKS[0], "the first handover step is the next one");
  addTask(client.id, { title: "Κλήση", dueDate: "2026-12-01" }, db);
  const tasks = readClientDetail(client.id, db, null).tasks;
  for (const task of tasks.filter((one) => one.title !== "Κλήση")) setTaskDone(client.id, task.id, true, db);
  const after = listClients(db).find((row) => row.id === client.id);
  assert.deepEqual(after?.nextStep, { title: "Κλήση", dueDate: "2026-12-01" });
});

// ---------------------------------------------------------------------------------------------------------
// UXF-20: no silent «Παραδόθηκε» (R-072), one field for the guide's tick and the panel's (R-043)

const HANDOVER_SLUG = "dr-eleni";
const LINKED: ClientFields = { ...ELENI, status: "client", siteSlug: HANDOVER_SLUG };

/** Every handover task of the client ticked the way the Owner would, but the last one («Παράδοση οδηγού»). */
function tickEveryStep(clientId: number, db?: DatabaseSync, slug = HANDOVER_SLUG): void {
  for (const task of readClientDetail(clientId, db, null).tasks) {
    if (task.kind !== "handoff" || task.title === GUIDE_HANDOFF_TASK || task.title === ONLINE_TASK) continue;
    setTaskDone(clientId, task.id, true, db);
  }
  setSiteStepDone(slug, "online", true, db);
}

function stateOf(clientId: number, db?: DatabaseSync): { status: string; ticked: string[] } {
  const detail = readClientDetail(clientId, db, null);
  return { status: detail.client.status, ticked: detail.tasks.filter((task) => task.done).map((task) => task.title) };
}

test("UXF-20 R-072: «Πακέτο παράδοσης» builds the pack and leaves every client of the site exactly as it was", async (t: TestContext) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-clients-pack-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  createSite({ slug: HANDOVER_SLUG, displayName: "Ιατρείο Ελένης", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(HANDOVER_SLUG, {
    mode: "operator",
    github: { repo: "org/dr-eleni", lastPublishedSha: "a".repeat(40) },
    cloudflare: { accountId: "c".repeat(32), workerName: "dr-eleni", buildTriggerId: "trigger" },
    url: "https://dr-eleni.example.workers.dev",
  });
  // The editor's own database (in memory under a test run): the route reads and could write it.
  const client = createClient(LINKED).client;
  const before = stateOf(client.id);
  const response = await packRoute(
    new Request(`http://127.0.0.1:3200/restoria/api/sites/${HANDOVER_SLUG}/handover`, { method: "POST", headers: LOCAL, body: "{}" }),
    params({ slug: HANDOVER_SLUG }) as never,
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as Record<string, unknown>;
  assert.equal(body.ok, true);
  assert.equal(body.fileName, "dr-eleni-paradosi.txt");
  assert.ok(!("handedOver" in body), "the answer no longer says a client was marked");
  assert.deepEqual(stateOf(client.id), before, "status and ticks are untouched");
  assert.equal(before.status, "client");
});

test("UXF-20 R-072: «Σήμανση ως παραδομένο» refuses while a step is open, and names the open steps", () => {
  const db = memory();
  const client = createClient(LINKED, db).client;
  const refused = refusal(() => handOverSite(HANDOVER_SLUG, db));
  assert.equal(refused.status, 409);
  assert.match(refused.message, new RegExp(MAIL_TASK));
  assert.match(refused.message, new RegExp(LEGAL_PAGES_TASK));
  assert.deepEqual(stateOf(client.id, db), { status: "client", ticked: [] }, "nothing was marked");

  tickEveryStep(client.id, db);
  const handed = handOverSite(HANDOVER_SLUG, db);
  assert.equal(handed.changed, 1);
  const after = stateOf(client.id, db);
  assert.equal(after.status, "handedOver");
  assert.ok(after.ticked.includes(GUIDE_HANDOFF_TASK));
});

test("UXF-20 R-072: «Αναίρεση» puts the status and the guide task back, and leaves other people's records alone", () => {
  const db = memory();
  const linked = createClient(LINKED, db).client.id;
  const lost = createClient({ ...LINKED, status: "lost" }, db).client.id;
  const other = createClient({ ...LINKED, siteSlug: "dr-allos" }, db).client.id;
  tickEveryStep(linked, db);
  const before = stateOf(linked, db);
  const { undo } = handOverSite(HANDOVER_SLUG, db);
  assert.equal(stateOf(linked, db).status, "handedOver");
  assert.equal(undoHandOver(HANDOVER_SLUG, undo, db), 1);
  assert.deepEqual(stateOf(linked, db), before, "back to the state before the mark");
  assert.equal(stateOf(lost, db).status, "lost");
  assert.equal(stateOf(other, db).status, "client");
  // An undo naming a record of another site changes nothing there.
  const foreign = { clients: [{ id: other, status: "prospect" as const, updatedAt: "2026-01-01T00:00:00.000Z" }], ticked: [] };
  assert.equal(undoHandOver(HANDOVER_SLUG, foreign, db), 0);
  assert.equal(stateOf(other, db).status, "client");
});

test("UXF-20 R-043: the guide's tick and the panel's write the same field, each shown in the other", () => {
  const db = memory();
  const client = createClient(LINKED, db).client;
  const taskOf = (title: string) => readClientDetail(client.id, db, null).tasks.find((task) => task.title === title)!;
  assert.deepEqual(readSiteRecordedSteps(HANDOVER_SLUG, db), []);
  // The guide ticks «lawyer»: the panel's «Νομικές σελίδες» shows it.
  assert.deepEqual(setSiteStepDone(HANDOVER_SLUG, "lawyer", true, db), ["lawyer"]);
  assert.equal(taskOf(LEGAL_PAGES_TASK).done, true);
  // The panel ticks «Email τομέα»: the guide reads it after reopening.
  setTaskDone(client.id, taskOf(MAIL_TASK).id, true, db);
  assert.deepEqual(readSiteRecordedSteps(HANDOVER_SLUG, db).sort(), ["lawyer", "mail"]);
  // And back: unticked in the guide, unticked in the panel.
  setSiteStepDone(HANDOVER_SLUG, "lawyer", false, db);
  assert.equal(taskOf(LEGAL_PAGES_TASK).done, false);
  assert.deepEqual(readSiteRecordedSteps(HANDOVER_SLUG, db), ["mail"]);
  // Only the recorded steps: an automatic one (or nonsense) is refused.
  assert.equal(refusal(() => setSiteStepDone(HANDOVER_SLUG, "https", true, db)).status, 400);
  assert.equal(refusal(() => setSiteStepDone("dr-kanenas", "lawyer", true, db)).code, "not_found");
});

test("UXF-20 R-043: a client from before «Email τομέα» got its task gets it when the guide first ticks it", () => {
  const db = memory();
  const client = createClient(LINKED, db).client;
  db.prepare("DELETE FROM client_tasks WHERE client_id = ? AND title = ?").run(client.id, MAIL_TASK);
  assert.equal(readClientDetail(client.id, db, null).tasks.some((task) => task.title === MAIL_TASK), false);
  assert.deepEqual(setSiteStepDone(HANDOVER_SLUG, "mail", true, db), ["mail"]);
  const task = readClientDetail(client.id, db, null).tasks.find((one) => one.title === MAIL_TASK);
  assert.deepEqual([task?.kind, task?.done], ["handoff", true]);
});

test("UXF-20 R-043: «Έλεγχος online» is automatic in the panel too: a state of the guide's live check, never ticked by hand", (t: TestContext) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-clients-online-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  createSite({ slug: HANDOVER_SLUG, displayName: "Ιατρείο Ελένης", source: { kind: "blank", vertical: "doctor" } });
  const db = memory();
  const client = createClient(LINKED, db).client;
  const online = () => readClientDetail(client.id, db).tasks.find((task) => task.title === ONLINE_TASK)!;
  assert.equal(online().auto, true);
  assert.equal(refusal(() => setTaskDone(client.id, online().id, true, db)).status, 400);
  setSiteStepDone(HANDOVER_SLUG, "online", true, db);
  assert.deepEqual([online().auto, online().done], [true, true]);
  setSiteStepDone(HANDOVER_SLUG, "online", false, db);
  assert.equal(online().done, false);
});

test("UXF-20: the routes — a tick of the guide, the refused mark with its open steps, the mark, and «Αναίρεση»", async () => {
  const slug = "dr-route";
  const base = `http://127.0.0.1:3200/restoria/api/sites/${slug}/handover`;
  const call = (route: typeof stepRoute | typeof handedOverRoute | typeof undoRoute, path: string, method: string, body: unknown) =>
    route(new Request(`${base}${path}`, { method, headers: LOCAL, body: JSON.stringify(body) }), params({ slug }) as never);
  const client = createClient({ ...LINKED, siteSlug: slug }).client;

  const ticked = await call(stepRoute, "/steps", "POST", { step: "lawyer", done: true });
  assert.equal(ticked.status, 200);
  assert.deepEqual(await ticked.json(), { ok: true, recorded: ["lawyer"] });
  assert.equal((await call(stepRoute, "/steps", "POST", { step: "https", done: true })).status, 400, "an automatic step is not ticked by hand");
  assert.equal((await call(stepRoute, "/steps", "POST", { step: "lawyer", done: "yes" })).status, 400);

  const refused = await call(handedOverRoute, "/handed-over", "POST", {});
  assert.equal(refused.status, 409);
  // A route answers in the editor's stored language (English until chosen).
  assert.match(((await refused.json()) as { message: string }).message, /still open|μένουν ανοιχτά τα βήματα/);
  assert.equal(stateOf(client.id).status, "client");

  tickEveryStep(client.id, undefined, slug);
  const marked = await call(handedOverRoute, "/handed-over", "POST", {});
  assert.equal(marked.status, 200);
  const answer = (await marked.json()) as { changed: number; undo: unknown };
  assert.equal(answer.changed, 1);
  assert.equal(stateOf(client.id).status, "handedOver");

  assert.equal((await call(undoRoute, "/handed-over", "DELETE", { undo: { clients: "x", ticked: [] } })).status, 400);
  const undone = await call(undoRoute, "/handed-over", "DELETE", { undo: answer.undo });
  assert.equal(undone.status, 200);
  assert.equal(stateOf(client.id).status, "client");
  assert.ok(!stateOf(client.id).ticked.includes(GUIDE_HANDOFF_TASK));
});

test("AUD-15-e-002/e-003/f-003: the audit and handover routes refuse a reserved or path-like folder name with 400 invalid_slug", async () => {
  for (const slug of ["_workspace", "..%2fx", "../x"]) {
    const base = `http://127.0.0.1:3200/restoria/api/sites/${encodeURIComponent(slug)}`;
    const send = (route: typeof stepRoute | typeof handedOverRoute | typeof undoRoute | typeof auditRoute, path: string, method: string) =>
      route(new Request(`${base}${path}`, { method, headers: LOCAL, ...(method === "GET" ? {} : { body: JSON.stringify({ step: "lawyer", done: true, undo: {} }) }) }), params({ slug }) as never);
    const answers = [
      await send(auditRoute, "/audit", "GET"),
      await send(stepRoute, "/handover/steps", "POST"),
      await send(handedOverRoute, "/handover/handed-over", "POST"),
      await send(undoRoute, "/handover/handed-over", "DELETE"),
    ];
    for (const answer of answers) {
      assert.equal(answer.status, 400, slug);
      assert.equal(((await answer.json()) as { error: string }).error, "invalid_slug", slug);
    }
  }
});

// ---------------------------------------------------------------------------------------------------------
// UXF-20 review round: the server's own live answer, never the browser's word

test("UXF-20 review M1: at the mark the server's live answer decides «Έλεγχος online»: a record never beats offline, a live online needs none", () => {
  const db = memory();
  const client = createClient(LINKED, db).client;
  tickEveryStep(client.id, db);
  assert.ok(stateOf(client.id, db).ticked.includes(ONLINE_TASK), "the record says «έγινε»");
  const refused = refusal(() => handOverSite(HANDOVER_SLUG, db, false));
  assert.equal(refused.status, 409);
  assert.match(refused.message, new RegExp(taskDisplayTitle(ONLINE_TASK)), "the refusal names the step as the screens do");
  assert.equal(stateOf(client.id, db).status, "client", "nothing was marked");
  // A live «online» stands in for a record that is not there.
  setSiteStepDone(HANDOVER_SLUG, "online", false, db);
  assert.equal(handOverSite(HANDOVER_SLUG, db, true).changed, 1);
  assert.equal(stateOf(client.id, db).status, "handedOver");
});

test("UXF-20 review M2: the server records «Έλεγχος online» from its own live read; a build running or no answer writes nothing", async () => {
  const db = memory();
  createClient(LINKED, db);
  const reads = (badge: PublishBadge | null) => async () => badge;
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads("online"), db), ["online"]);
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads("building"), db), ["online"], "a build running says nothing");
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads(null), db), ["online"], "no answer: nothing written");
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads("offline"), db), [], "a clear negative answer clears the record");
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads("unpublished_changes"), db), ["online"]);
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads("failed"), db), []);
  assert.deepEqual(await recordLiveOnlineStep(HANDOVER_SLUG, reads("local_only"), db), []);
});

test("UXF-20 review M2: the routes ignore what the browser says about «Έλεγχος online», and the mark follows the server's own answer", async (t: TestContext) => {
  const base = mkdtempSync(join(tmpdir(), "restoria-clients-spoof-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  const slug = "dr-spoof";
  // A site never published: the server's own read answers «local only» with no network call.
  createSite({ slug, displayName: "Ιατρείο Spoof", source: { kind: "blank", vertical: "doctor" } });
  const client = createClient({ ...LINKED, siteSlug: slug }).client;
  const call = (route: typeof stepRoute | typeof handedOverRoute, path: string, body: unknown) =>
    route(new Request(`http://127.0.0.1:3200/restoria/api/sites/${slug}/handover${path}`, { method: "POST", headers: LOCAL, body: JSON.stringify(body) }), params({ slug }) as never);

  const spoofed = await call(stepRoute, "/steps", { step: "online", done: true });
  assert.equal(spoofed.status, 200);
  assert.deepEqual(await spoofed.json(), { ok: true, recorded: [] }, "«done: true» from the browser records nothing");
  assert.ok(!readSiteRecordedSteps(slug).includes("online"));
  const withoutDone = await call(stepRoute, "/steps", { step: "online" });
  assert.equal(withoutDone.status, 200, "the dialog posts the step alone");
  assert.equal((await call(stepRoute, "/steps", { step: "lawyer" })).status, 400, "a hand tick still needs its yes or no");
  assert.equal((await call(stepRoute, "/steps", { step: "https", done: true })).status, 400);

  // Every checklist task ticked (straight in the table: a real site makes some of them read-only states) and «online» recorded as done,
  // yet the server's own read says the site is not online.
  getControlPlaneDb().prepare(`UPDATE client_tasks SET done = 1 WHERE client_id = ? AND kind = 'handoff' AND title <> ?`).run(client.id, GUIDE_HANDOFF_TASK);
  assert.ok(readSiteRecordedSteps(slug).includes("online"));
  const refused = await call(handedOverRoute, "/handed-over", {});
  assert.equal(refused.status, 409);
  assert.match(((await refused.json()) as { message: string }).message, new RegExp(`${taskDisplayTitle(ONLINE_TASK)}|Published site check`));
  assert.equal(stateOf(client.id).status, "client");
});

test("UXF-20 review L3 + L4: the guide reads one client, and a lost client alone is not a client to hand over", () => {
  const db = memory();
  const lost = createClient({ ...LINKED, status: "lost" }, db).client.id;
  assert.deepEqual(readSiteHandoverClient(HANDOVER_SLUG, db), { clientId: lost, hasActiveClient: false, handedOver: false });
  const active = createClient(LINKED, db).client.id;
  // The lost record was changed last: the ticks still go to the active one, and so does the guide's «clientId».
  db.prepare("UPDATE clients SET updated_at = ? WHERE id = ?").run("2099-01-01T00:00:00.000Z", lost);
  assert.deepEqual(readSiteHandoverClient(HANDOVER_SLUG, db), { clientId: active, hasActiveClient: true, handedOver: false });
  db.prepare("UPDATE clients SET status = 'handedOver' WHERE id = ?").run(active);
  assert.equal(readSiteHandoverClient(HANDOVER_SLUG, db).handedOver, true, "the lost record does not decide it");
});

test("UXF-20 review L5: a legacy handover task the guide does not show never blocks the mark", () => {
  const db = memory();
  const client = createClient(LINKED, db).client;
  tickEveryStep(client.id, db);
  db.prepare(`INSERT INTO client_tasks (client_id, title, kind, done, position, created_at) VALUES (?, 'Διαχείριση ιατρού', 'handoff', 0, 99, ?)`).run(client.id, "2026-01-01T00:00:00.000Z");
  assert.equal(handOverSite(HANDOVER_SLUG, db).changed, 1);
});

test("UXF-20 review L6: a task made for an older client sits before «Παράδοση οδηγού», where a new client has it", () => {
  const db = memory();
  const client = createClient(LINKED, db).client;
  addTask(client.id, { title: "Δικό μου", dueDate: "" }, db);
  db.prepare("DELETE FROM client_tasks WHERE client_id = ? AND title = ?").run(client.id, MAIL_TASK);
  setSiteStepDone(HANDOVER_SLUG, "mail", true, db);
  const titles = readClientDetail(client.id, db, null).tasks.map((task) => task.title);
  const positionOf = (title: string) => titles.indexOf(title);
  assert.equal(positionOf(MAIL_TASK), positionOf(GUIDE_HANDOFF_TASK) - 1, "right before the guide task");
  assert.equal(positionOf("Δικό μου"), titles.length - 1, "the Owner's own task stays last");
  const positions = (db.prepare("SELECT position FROM client_tasks WHERE client_id = ?").all(client.id) as unknown as { position: number }[]).map((row) => row.position);
  assert.equal(new Set(positions).size, positions.length, "no two tasks share a position");
});

test("UXF-20 review L9: an undo whose time is not a date is refused", () => {
  const entry = { id: 1, status: "client", updatedAt: "2026-11-20T10:00:00.000Z" };
  assert.deepEqual(parseHandoverUndo({ undo: { clients: [entry], ticked: [] } }).clients[0].updatedAt, entry.updatedAt);
  assert.equal(refusal(() => parseHandoverUndo({ undo: { clients: [{ ...entry, updatedAt: "not a date" }], ticked: [] } })).status, 400);
});

// ---------------------------------------------------------------------------------------------------------
// UXF2-B12-A: the list row, the panel and the board name the same next step

/** A site of a new client: created, not yet published, no Cloudflare account. */
function useTempSites(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-clients-next-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

/** The first open step the board shows for the client's site (the same site facts, `boardRows`' own input). */
function boardStepTitle(slug: string, accountsRecorded: boolean): string | undefined {
  const facts = readSiteHandoverFacts(slug, accountsRecorded);
  const [row] = buildOnboardingBoard([{ slug, name: slug, facts, since: new Date().toISOString(), handedOver: false }], Date.now());
  return row?.stepTitle;
}

test("UXF2-B12-A B2-01: the list row of a linked, unpublished site names the panel's and the board's first open step", (t: TestContext) => {
  useTempSites(t);
  createSite({ slug: HANDOVER_SLUG, displayName: "Ιατρείο Ελένης", source: { kind: "blank", vertical: "doctor" } });
  const db = memory();
  const client = createClient(LINKED, db).client;
  const row = listClients(db).find((one) => one.id === client.id);
  assert.equal(row?.nextStep?.title, "Λογαριασμός Cloudflare");
  assert.equal(row?.nextStep?.title, boardStepTitle(HANDOVER_SLUG, false));
  const panel = readClientDetail(client.id, db).tasks.find((task) => !task.done);
  assert.equal(row?.nextStep?.title, panel?.title, "the panel's first open task is the row's");
});

test("UXF2-B12-A B2-01: with the Cloudflare account done, the list row moves on to the board's next step", (t: TestContext) => {
  useTempSites(t);
  createSite({ slug: HANDOVER_SLUG, displayName: "Ιατρείο Ελένης", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(HANDOVER_SLUG, {
    mode: "operator",
    github: { repo: "org/dr-eleni", lastPublishedSha: "a".repeat(40) },
    cloudflare: { accountId: "c".repeat(32), workerName: "dr-eleni", buildTriggerId: "trigger" },
    url: "https://dr-eleni.example.workers.dev",
  });
  const db = memory();
  const client = createClient(LINKED, db).client;
  const row = listClients(db).find((one) => one.id === client.id);
  assert.notEqual(row?.nextStep?.title, "Λογαριασμός Cloudflare");
  assert.equal(row?.nextStep?.title, boardStepTitle(HANDOVER_SLUG, false));
});

/** A new client's handover tasks in their order, the titles in `ticked` done (as `createClient` writes them). */
function handoverTasks(ticked: readonly string[] = []): ClientTask[] {
  return HANDOFF_TASKS.map((title, index) => ({ id: index + 1, title, kind: "handoff" as const, dueDate: "", done: ticked.includes(title) }));
}

const NEW_GUIDE: SiteHandoverFacts = {
  provisioned: false,
  accountId: null,
  url: null,
  test: false,
  attachedDomain: null,
  plannedDomain: null,
  fromPreset: false,
  unfilled: [],
  noindex: true,
  legalDetails: false,
  accountsRecorded: false,
  blockingCount: 3,
};

/** The handover's states one after another, each with the tasks the Owner has ticked by then. */
const HANDOVER_STATES: readonly { name: string; facts: SiteHandoverFacts; ticked?: readonly string[] }[] = (() => {
  const account = { ...NEW_GUIDE, provisioned: true, accountId: "c".repeat(32), url: "https://dr-eleni.example.workers.dev" };
  const logins = { ...account, accountsRecorded: true };
  const details = { ...logins, blockingCount: 0 };
  const legal = { ...details, legalDetails: true, plannedDomain: "dr-eleni.gr" };
  const domain = { ...legal, attachedDomain: "dr-eleni.gr" };
  const indexed = { ...domain, noindex: false };
  return [
    { name: "a new site", facts: NEW_GUIDE },
    { name: "the Cloudflare account and the first publish done", facts: account },
    { name: "the logins written", facts: logins },
    { name: "nothing blocks a publish, the legal details missing", facts: details },
    { name: "the legal details there, a domain planned", facts: legal },
    { name: "the same, «Έλεγχος online» recorded", facts: legal, ticked: [ONLINE_TASK] },
    { name: "no domain planned", facts: { ...legal, plannedDomain: null } },
    { name: "the domain connected", facts: domain },
    { name: "the lawyer's tick", facts: domain, ticked: [LEGAL_PAGES_TASK] },
    { name: "the mailbox's tick", facts: domain, ticked: [LEGAL_PAGES_TASK, MAIL_TASK] },
    { name: "shown to Google", facts: indexed, ticked: [LEGAL_PAGES_TASK, MAIL_TASK] },
    { name: "a form that needs Turnstile", facts: { ...indexed, turnstile: { required: true, needed: ["dr-eleni.gr"], confirmed: [] } }, ticked: [LEGAL_PAGES_TASK, MAIL_TASK] },
    { name: "a detail missing again after the publish", facts: { ...domain, blockingCount: 2 }, ticked: [LEGAL_PAGES_TASK] },
  ];
})();

test("UXF2-B12-A review R1: in every handover state the row of «Πελάτες» names the step «Πίνακας παράδοσης» names", () => {
  for (const state of HANDOVER_STATES) {
    const ticked = state.ticked ?? [];
    const [row] = buildOnboardingBoard([{ slug: HANDOVER_SLUG, name: "Ελένη", facts: { ...state.facts, recorded: recordedStepIds(new Set(ticked)) }, since: new Date().toISOString(), handedOver: false }], Date.now());
    assert.ok(row, `${state.name}: the board lists him`);
    assert.deepEqual(nextStepOfGuide(state.facts, "client", handoverTasks(ticked), recordedStepIds(new Set(ticked))), { title: row.stepTitle, dueDate: "" }, state.name);
  }
});

test("UXF2-B12-A review R1: out of onboarding, or without a guide, the row is the panel's first open task", () => {
  const facts = HANDOVER_STATES[7].facts;
  assert.deepEqual(nextStepOfGuide(facts, "handedOver", handoverTasks([LEGAL_PAGES_TASK, MAIL_TASK]), ["legal"]), { title: "Εμφάνιση Google", dueDate: "" }, "his panel: «Τομέας» done by the site");
  assert.deepEqual(nextStepOfGuide(null, "client", handoverTasks(), []), { title: HANDOFF_TASKS[0], dueDate: "" }, "no guide: every task is his to tick");
  const own: ClientTask = { id: 99, title: "Κλήση", kind: "own", dueDate: "2026-12-01", done: false };
  const allHandoverDone = handoverTasks(HANDOFF_TASKS);
  assert.deepEqual(nextStepOfGuide(null, "client", [...allHandoverDone, own], []), { title: "Κλήση", dueDate: "2026-12-01" });
});

test("UXF2-B12-A review R3: the kept site state follows a change in the same process, a trashed site and a broken one", (t: TestContext) => {
  useTempSites(t);
  forgetSiteGuideFacts();
  t.after(forgetSiteGuideFacts);
  createSite({ slug: HANDOVER_SLUG, displayName: "Ιατρείο Ελένης", source: { kind: "blank", vertical: "doctor" } });
  createSite({ slug: "dr-broken", displayName: "Χαλασμένος", source: { kind: "blank", vertical: "doctor" } });
  const db = memory();
  const client = createClient(LINKED, db).client;
  createClient({ ...LINKED, name: "Δρ. Χαλασμένος", email: "broken@example.gr", siteSlug: "dr-broken" }, db);
  const rowOf = () => listClients(db).find((one) => one.id === client.id);
  const boardTitle = () => readOnboardingBoard(Date.now(), db).find((row) => row.slug === HANDOVER_SLUG)?.stepTitle;

  assert.equal(rowOf()?.nextStep?.title, "Λογαριασμός Cloudflare");
  assert.equal(rowOf()?.nextStep?.title, boardTitle());

  updateSiteDeploy(HANDOVER_SLUG, {
    mode: "operator",
    github: { repo: "org/dr-eleni", lastPublishedSha: "a".repeat(40) },
    cloudflare: { accountId: "c".repeat(32), workerName: "dr-eleni", buildTriggerId: "trigger" },
    url: "https://dr-eleni.example.workers.dev",
  });
  assert.equal(rowOf()?.nextStep?.title, "Λογαριασμοί", "the published site moves the row on at once, not from a stale kept state");
  assert.equal(rowOf()?.nextStep?.title, boardTitle());
  assert.equal(readClientDetail(client.id, db).client.nextStep?.title, "Λογαριασμοί", "the panel's answer carries the same step");

  writeFileSync(join(process.env.RESTORIA_SITES_DIR ?? "", "dr-broken", "content", "content.json"), "{ not json");
  const listed = listClients(db);
  assert.equal(listed.length, 2, "a broken site never breaks the list");
  assert.deepEqual(listed.find((one) => one.siteSlug === "dr-broken")?.nextStep, { title: HANDOFF_TASKS[0], dueDate: "" }, "a broken site: his own tasks");

  trashSite(HANDOVER_SLUG);
  assert.deepEqual(rowOf()?.nextStep, { title: HANDOFF_TASKS[0], dueDate: "" }, "a trashed site: his own tasks, as his panel shows them");
});

/** A published site of the doctor, so the next step looks at «Λογαριασμοί» and what follows. */
function createPublishedSite(): void {
  createSite({ slug: HANDOVER_SLUG, displayName: "Ιατρείο Ελένης", source: { kind: "blank", vertical: "doctor" } });
  updateSiteDeploy(HANDOVER_SLUG, {
    mode: "operator",
    github: { repo: "org/dr-eleni", lastPublishedSha: "a".repeat(40) },
    cloudflare: { accountId: "c".repeat(32), workerName: "dr-eleni", buildTriggerId: "trigger" },
    url: "https://dr-eleni.example.workers.dev",
  });
}

test("UXF2-B12-A re-review N1: two clients linked to one site, the row of each equals the board's row", (t: TestContext) => {
  useTempSites(t);
  forgetSiteGuideFacts();
  t.after(forgetSiteGuideFacts);
  createPublishedSite();
  const db = memory();
  // The first client holds the logins; the second, changed last, is the one the guide and the board read ticks from.
  const withLogins = { ...EMPTY_ACCOUNTS, cloudflare: { login: "info@iatreio.gr", recovery: "" } };
  const first = createClient({ ...LINKED, accounts: withLogins }, db).client;
  const second = createClient({ ...LINKED, name: "Δρ. Ελένη Β", email: "second@example.gr" }, db).client;
  const boardTitle = readOnboardingBoard(Date.now(), db).find((row) => row.slug === HANDOVER_SLUG)?.stepTitle;
  assert.notEqual(boardTitle, "Λογαριασμοί", "the board reads the logins of the site's client");
  const rows = listClients(db);
  assert.equal(rows.find((one) => one.id === second.id)?.nextStep?.title, boardTitle, "the second client's row");
  assert.equal(rows.find((one) => one.id === first.id)?.nextStep?.title, boardTitle, "the first client's row");
  assert.equal(readClientDetail(second.id, db).client.nextStep?.title, boardTitle, "the panel's answer");
});

test("UXF2-B12-A re-review N3: a file added to the media folder moves the kept «what is missing» count, as the panel's fresh read", (t: TestContext) => {
  useTempSites(t);
  forgetSiteGuideFacts();
  t.after(forgetSiteGuideFacts);
  createPublishedSite();
  const siteFolder = join(process.env.RESTORIA_SITES_DIR ?? "", HANDOVER_SLUG);
  const documentFile = join(siteFolder, "content", "content.json");
  const document = JSON.parse(readFileSync(documentFile, "utf8"));
  document.identity.logo = "content/media/gone.jpg";
  writeFileSync(documentFile, JSON.stringify(document));
  const keptCount = () => readSiteGuideFacts(HANDOVER_SLUG, false)?.facts.blockingCount;
  const freshCount = () => readSiteHandoverFacts(HANDOVER_SLUG, false).blockingCount;
  assert.equal(keptCount(), freshCount());
  const withMissingFile = keptCount() ?? 0;

  mkdirSync(join(siteFolder, "content", "media"), { recursive: true });
  writeFileSync(join(siteFolder, "content", "media", "gone.jpg"), "image");
  assert.ok((freshCount() ?? 0) < withMissingFile, "the uploaded file settles the missing one");
  assert.equal(keptCount(), freshCount(), "the kept read follows the upload");
});

test("UXF2-B12-A re-review N2: through the real readers, with logins and ticks written, the row is the board's", (t: TestContext) => {
  useTempSites(t);
  forgetSiteGuideFacts();
  t.after(forgetSiteGuideFacts);
  createPublishedSite();
  const db = memory();
  const withLogins = { ...EMPTY_ACCOUNTS, cloudflare: { login: "info@iatreio.gr", recovery: "" } };
  const client = createClient({ ...LINKED, accounts: withLogins }, db).client;
  const stepsOf = () => ({
    row: listClients(db).find((one) => one.id === client.id)?.nextStep?.title,
    board: readOnboardingBoard(Date.now(), db).find((row) => row.slug === HANDOVER_SLUG)?.stepTitle,
  });
  const before = stepsOf();
  assert.equal(before.row, before.board);
  for (const stepId of Object.keys(RECORDED_STEP_TASKS)) setSiteStepDone(HANDOVER_SLUG, stepId, true, db);
  const after = stepsOf();
  assert.equal(after.row, after.board);
  assert.deepEqual(readSiteRecordedSteps(HANDOVER_SLUG, db).sort(), Object.keys(RECORDED_STEP_TASKS).sort());
});
