import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { POST as forSiteRoute } from "../api/clients/for-site/route";
import { cleanAccounts, EMPTY_ACCOUNTS } from "./client-accounts";
import { clientFileFromForm, clientRecordFromForm, EMPTY_CLIENT_FORM } from "./client-form";
import { PRESET_VERSION } from "./client-preset";
import {
  applySiteFacts,
  cleanClient,
  findClientForFacts,
  HANDOFF_TASKS,
  HANDOVER_TASK_STEPS,
  isAutoTaskTitle,
  ONLINE_TASK,
  mergeClientFacts,
  CLIENT_LABELS,
  MAX_CLIENT_NOTES,
  type ClientFields,
} from "./client-rules";
import { createClient, linkOrCreateClient, listClients, readClientDetail, readSiteClientRecord, setTaskDone, siteClientAccounts, updateClient } from "./clients";
import { moveAllHandoffAccountsToRecords, moveHandoffAccountsToRecord } from "./handoff-accounts";
import { migrateControlPlaneDb } from "./db";
import { createSiteFromBody } from "./site-create";
import { createSite, readSite, readSiteDeployAndHandoff, saveSiteContent, siteDir } from "./sites";
import { SiteError } from "./site-error";

/**
 * One client record (RS-UX-FIX-01): «Νέος πελάτης…», the intake import and the linked site share it. The record
 * rules, the fields read from the site, the handover steps that follow the site, and the move of an older site's
 * `handoff.accounts` into the record. A temp sites root and an in-memory database; nothing leaves the computer.
 */

const MARIA: ClientFields = {
  name: "Δρ. Μαρία Κωνσταντίνου",
  status: "prospect",
  specialtyId: "",
  city: "",
  email: "maria@example.gr",
  phone: "",
  notes: "",
  siteSlug: "",
  accounts: EMPTY_ACCOUNTS,
};
const ACCOUNTS = cleanAccounts({ cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού" }, registrar: { login: "papaki.gr" } });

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

/** A temp sites root; every change to the environment is put back. */
function workspace(t: TestContext): { root: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-client-record-"));
  const keys = ["RESTORIA_SITES_DIR", "RESTORIA_SECRETS_FILE"] as const;
  const previous = keys.map((key) => process.env[key]);
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  process.env.RESTORIA_SECRETS_FILE = join(base, "no-secrets.json");
  t.after(() => {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
    rmSync(base, { recursive: true, force: true });
  });
  return { root: join(base, "sites") };
}

/** The form's values for a doctor, and the site «Νέος πελάτης…» makes from them (no backup is scheduled). */
function newClientSite(slug: string, overrides: Partial<typeof EMPTY_CLIENT_FORM> = {}) {
  const values = { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Μαρία Κωνσταντίνου", specialtyId: "Urologic", street: "Τσιμισκή 45", zip: "54623", city: "Θεσσαλονίκη", phone: "2310 123456", email: "info@iatreio.gr", ...overrides };
  const file = clientFileFromForm(values, { displayName: "Ιατρείο Κωνσταντίνου", slug });
  createSiteFromBody({ slug, displayName: "Ιατρείο Κωνσταντίνου", source: { kind: "preset", preset: file } }, { scheduleBackup: () => undefined });
  return values;
}

test("the record's e-mail is «Email πελάτη», not the practice's «Email»", () => {
  assert.equal(CLIENT_LABELS.email, "Email πελάτη");
});

const NO_PHONE = { phone: "" };

test("finding a client: the same site first, then his e-mail, then his name, and never a record of another site", () => {
  const known = [
    { id: 1, name: "Δρ. Άλλος", email: "allos@example.gr", phone: "", siteSlug: "dr-allos" },
    { id: 2, name: "Δρ. Μαρία Κωνσταντίνου", email: "", phone: "", siteSlug: "" },
    { id: 3, name: "Δρ. Νίκος Αλεξίου", email: "nikos@example.gr", phone: "", siteSlug: "" },
  ];
  assert.equal(findClientForFacts(known, { name: "Δρ. Άλλος", email: "", ...NO_PHONE, siteSlug: "dr-allos" })?.id, 1, "the same site and name, no e-mail");
  assert.equal(findClientForFacts(known, { name: "x", email: "ALLOS@example.gr", ...NO_PHONE, siteSlug: "dr-allos" })?.id, 1, "the same site and e-mail");
  assert.equal(findClientForFacts(known, { name: "Δρ. Άλλος", email: "other@example.gr", ...NO_PHONE, siteSlug: "dr-allos" }), null, "the same site, another person's e-mail");
  assert.equal(findClientForFacts(known, { name: "Δρ. Κάποιος", email: "", ...NO_PHONE, siteSlug: "dr-allos" }), null, "the same site, another name and no e-mail");
  const noEmail = [{ id: 5, name: "Δρ. Χωρίς Email", email: "", phone: "", siteSlug: "dr-xoris" }];
  assert.equal(findClientForFacts(noEmail, { name: "Δρ. Χωρίς Email", email: "neo@example.gr", ...NO_PHONE, siteSlug: "dr-xoris" })?.id, 5, "the same site, a stored record with no e-mail, the same name");
  const phoned = [{ id: 6, name: "Ιατρείο Παλιό Όνομα", email: "", phone: "2310 123456", siteSlug: "dr-tilefono" }];
  assert.equal(findClientForFacts(phoned, { name: "Ιατρείο Νέο Όνομα", email: "", phone: "+30 2310 123456", siteSlug: "dr-tilefono" })?.id, 6, "the same site, no e-mails, a corrected name, the same phone");
  assert.equal(findClientForFacts(known, { name: "Δρ. Νίκος Αλεξίου", email: "NIKOS@example.gr", ...NO_PHONE, siteSlug: "" })?.id, 3, "the e-mail, in any case");
  assert.equal(findClientForFacts(known, { name: "δρ. μαρία κωνσταντινου", email: "", ...NO_PHONE, siteSlug: "" })?.id, 2, "the name ignores case and accents");
  assert.equal(findClientForFacts(known, { name: "Δρ. Άλλος", email: "allos@example.gr", ...NO_PHONE, siteSlug: "" }), null, "a record of another site is never taken over");
  assert.equal(findClientForFacts(known, { name: "", email: "", ...NO_PHONE, siteSlug: "" }), null, "nothing to match on");
});

test("a wrong match is worse than a second record: a different e-mail or phone, a shared e-mail or a repeated name make a new record", () => {
  const known = [
    { id: 1, name: "Δρ. Μαρία Κωνσταντίνου", email: "maria@example.gr", phone: "2310 123456", siteSlug: "" },
    { id: 2, name: "Δρ. Νίκος Αλεξίου", email: "praktiko@example.gr", phone: "", siteSlug: "" },
  ];
  const maria = { name: "Δρ. Μαρία Κωνσταντίνου", email: "maria@example.gr", phone: "+30 2310 123456", siteSlug: "" };
  assert.equal(findClientForFacts(known, maria)?.id, 1, "the same e-mail, name and phone (+30 or not) is one client");
  assert.equal(findClientForFacts(known, { ...maria, email: "allo@example.gr" }), null, "the same name with another e-mail is another doctor");
  assert.equal(findClientForFacts(known, { ...maria, email: "", phone: "2310 999999" }), null, "the same name with another phone is another doctor");
  assert.equal(findClientForFacts(known, { ...maria, email: "praktiko@example.gr", name: "Δρ. Άλλη Γιατρός" }), null, "two doctors who share a practice e-mail stay two records");
  assert.equal(findClientForFacts(known, { name: "Δρ. Άλλη Γιατρός", email: "maria@example.gr", phone: "", siteSlug: "" }), null, "the same e-mail with another name is not him");
  const twins = [...known, { id: 3, name: "Δρ. Μαρία Κωνσταντίνου", email: "", phone: "", siteSlug: "" }];
  assert.equal(findClientForFacts(twins, { name: "Δρ. Μαρία Κωνσταντίνου", email: "", phone: "", siteSlug: "" }), null, "two records of that name: no guess");
  assert.equal(findClientForFacts([...known, { ...known[1], id: 4 }], { name: "Άλλος", email: "praktiko@example.gr", phone: "", siteSlug: "" }), null, "two records with the e-mail: no guess");
});

test("a known client keeps his own values: only empty fields are filled, the notes grow once, written accounts replace", () => {
  const current: ClientFields = { ...MARIA, status: "offer", city: "Πάτρα", notes: "Μίλησαν." };
  const merged = mergeClientFacts(current, { ...MARIA, name: "Άλλο όνομα", status: "client", specialtyId: "Urologic", city: "Αθήνα", phone: "2310 123456", notes: "Αναφορά επαφής: x", siteSlug: "dr-maria", accounts: ACCOUNTS });
  assert.deepEqual([merged.name, merged.status, merged.city, merged.specialtyId, merged.phone, merged.siteSlug], [current.name, "offer", "Πάτρα", "Urologic", "2310 123456", "dr-maria"]);
  assert.equal(merged.notes, "Μίλησαν.\nΑναφορά επαφής: x");
  assert.deepEqual(merged.accounts, ACCOUNTS);
  assert.equal(mergeClientFacts(merged, { ...MARIA, notes: "Αναφορά επαφής: x" }).notes, merged.notes, "the same note is not added twice");
  assert.deepEqual(mergeClientFacts({ ...current, accounts: ACCOUNTS }, MARIA).accounts, ACCOUNTS, "empty accounts never wipe written ones");
});

test("linkOrCreateClient makes one record, and a second call for the same client links it instead of making another", () => {
  const db = memory();
  const first = linkOrCreateClient({ ...MARIA, siteSlug: "dr-maria", phone: "2310 123456" }, db);
  assert.equal(first.created, true);
  const again = linkOrCreateClient({ ...MARIA, siteSlug: "dr-maria", city: "Θεσσαλονίκη" }, db);
  assert.equal(again.created, false);
  assert.equal(again.detail.client.id, first.detail.client.id);
  assert.equal(again.detail.client.city, "Θεσσαλονίκη", "its empty city was filled");
  assert.equal(listClients(db).length, 1);
  // The prospect typed in «Νέα καρτέλα πελάτη» first: the new site links to him by e-mail.
  const prospect = createClient({ ...MARIA, name: "Δρ. Νίκος Αλεξίου", siteSlug: "", email: "info@iatreio.gr" }, db).client;
  const linked = linkOrCreateClient({ ...MARIA, name: "Δρ. Νίκος Αλεξίου", siteSlug: "dr-iatreio", email: "info@iatreio.gr" }, db);
  assert.equal(linked.created, false);
  assert.deepEqual([linked.detail.client.id, linked.detail.client.siteSlug], [prospect.id, "dr-iatreio"]);
  assert.equal(listClients(db).length, 2);
  // Another doctor with the same name but another e-mail is another client, not a merge.
  const other = linkOrCreateClient({ ...MARIA, siteSlug: "dr-allo", email: "allo@example.gr" }, db);
  assert.equal(other.created, true);
  assert.notEqual(other.detail.client.id, first.detail.client.id);
});

test("two people on one folder name leave one linked record: the person the site was made for", () => {
  const db = memory();
  const old = linkOrCreateClient({ ...MARIA, siteSlug: "dr-reused", email: "old@example.gr" }, db).detail.client;
  const next = linkOrCreateClient({ ...MARIA, name: "Δρ. Νίκος Αλεξίου", siteSlug: "dr-reused", email: "new@example.gr" }, db);
  assert.equal(next.created, true);
  assert.deepEqual(
    listClients(db).filter((client) => client.siteSlug === "dr-reused").map((client) => client.id),
    [next.detail.client.id],
  );
  assert.equal(readSiteClientRecord("dr-reused", db)?.id, next.detail.client.id);
  assert.equal(readClientDetail(old.id, db)?.client.siteSlug, "", "the older person lets go of the folder");
});

test("the form's values make the record: name, specialty, city, phone, e-mail and accounts, status «Πελάτης», «Άλλη…» has no id", () => {
  const values = { ...EMPTY_CLIENT_FORM, nameEl: " Δρ. Μαρία Κωνσταντίνου ", specialtyId: "Urologic", city: "Θεσσαλονίκη", phone: "2310 123456", email: "INFO@iatreio.gr", accounts: ACCOUNTS };
  assert.deepEqual(clientRecordFromForm(values, "dr-maria"), {
    name: "Δρ. Μαρία Κωνσταντίνου",
    status: "client",
    specialtyId: "Urologic",
    city: "Θεσσαλονίκη",
    email: "info@iatreio.gr",
    phone: "2310 123456",
    notes: "",
    siteSlug: "dr-maria",
    accounts: ACCOUNTS,
  });
  assert.equal(clientRecordFromForm({ ...values, specialtyId: "other", specialtyOtherEl: "Κάτι" }, "dr-maria").specialtyId, "");
});

test("the route links or creates: 201 for a new record, 200 for the same client again, and one record in the end", async (t) => {
  workspace(t);
  const send = (client: ClientFields) =>
    forSiteRoute(
      new Request("http://127.0.0.1:3200/restoria/api/clients/for-site", {
        method: "POST",
        headers: { Host: "127.0.0.1:3200", Origin: "http://127.0.0.1:3200", "Content-Type": "application/json" },
        body: JSON.stringify({ client }),
      }),
    );
  // The route's database is the in-memory one of a test run (`db.ts`), never the Owner's.
  const first = await send({ ...MARIA, siteSlug: "route-test-site" });
  assert.equal(first.status, 201);
  const second = await send({ ...MARIA, siteSlug: "route-test-site" });
  assert.equal(second.status, 200);
  const idOf = async (answer: Response) => ((await answer.json()) as { client: { id: number } }).client.id;
  assert.equal(await idOf(first), await idOf(second));
  const refused = await forSiteRoute(
    new Request("http://127.0.0.1:3200/restoria/api/clients/for-site", { method: "POST", headers: { Host: "example.com", "Content-Type": "application/json" }, body: "{}" }),
  );
  assert.equal(refused.status, 403);
});

test("applySiteFacts: what the site says replaces the record's name, specialty, city and phone; empty or refused facts keep the record's", () => {
  const client = { ...MARIA, specialtyId: "Dermatology", city: "Πάτρα", phone: "2610 111111" };
  const shown = applySiteFacts(client, { name: "Δρ. Νίκος Αλεξίου", specialtyId: "Urologic", city: "", phone: "2310 123456" });
  assert.deepEqual([shown.name, shown.specialtyId, shown.city, shown.phone], ["Δρ. Νίκος Αλεξίου", "Urologic", "Πάτρα", "2310 123456"]);
  assert.deepEqual(shown.fromSite, ["name", "specialtyId", "phone"]);
  // «Email πελάτη», the status and the notes are never read from a site.
  assert.deepEqual([shown.email, shown.status], [client.email, client.status]);
  const refused = applySiteFacts(client, { name: "x".repeat(200), specialtyId: "", city: "", phone: "δεν είναι τηλέφωνο" });
  assert.deepEqual(refused.fromSite, []);
  assert.equal(refused.phone, "2610 111111");
  assert.deepEqual(applySiteFacts(client, null).fromSite, []);
});

test("a linked site's name, specialty, city and phone show on the record, and a change in the editor shows at once", (t) => {
  workspace(t);
  const db = memory();
  newClientSite("dr-maria");
  const id = createClient({ ...MARIA, name: "Μαρία (παλιό όνομα)", phone: "2610 000000", siteSlug: "dr-maria" }, db).client.id;
  const shown = readClientDetail(id, db).client;
  assert.deepEqual([shown.name, shown.specialtyId, shown.city, shown.phone], ["Δρ. Μαρία Κωνσταντίνου", "Urologic", "Θεσσαλονίκη", "2310 123456"]);
  assert.deepEqual(shown.fromSite, ["name", "specialtyId", "city", "phone"]);
  assert.equal(shown.email, MARIA.email, "«Email πελάτη» is the record's own");
  assert.equal(listClients(db)[0].phone, "2310 123456", "the list shows the site's value too");

  // «Τηλέφωνο» changed in the editor: the record shows it, nothing was typed on the record.
  const site = readSite("dr-maria");
  saveSiteContent("dr-maria", { ...site.content, contact: { ...site.content.contact, phone: "2310 999888" } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
  assert.equal(readClientDetail(id, db).client.phone, "2310 999888");
  // The stored value is untouched: with the site link removed the record shows his own again.
  db.prepare("UPDATE clients SET site_slug = '' WHERE id = ?").run(id);
  assert.equal(listClients(db)[0].phone, "2610 000000");
});

test("a site that is gone, never linked, or still holds the example's doctor does not overwrite the record", (t) => {
  workspace(t);
  const db = memory();
  const missing = createClient({ ...MARIA, phone: "2610 000000", siteSlug: "no-such-site" }, db).client.id;
  assert.deepEqual([readClientDetail(missing, db).client.phone, readClientDetail(missing, db).client.fromSite], ["2610 000000", []]);
  // An intake demo: the doctor and specialty are still the example's (the handoff lists them), so the record keeps its own.
  const slug = "to-pigadi";
  const file = {
    presetVersion: PRESET_VERSION,
    vertical: "doctor",
    displayName: "Ιατρείο Το Πηγάδι",
    slug,
    practice: { name: "Ιατρείο Το Πηγάδι" },
    contact: { phone: "210 1234567", address: { street: "Οδός Αθηνάς 1", zip: "26221", area: "Κέντρο", city: "Πάτρα" } },
  };
  createSiteFromBody({ slug, displayName: "Ιατρείο Το Πηγάδι", source: { kind: "preset", preset: file } }, { scheduleBackup: () => undefined });
  const id = createClient({ ...MARIA, name: "Ιατρείο Το Πηγάδι", siteSlug: slug }, db).client.id;
  const shown = readClientDetail(id, db).client;
  assert.equal(shown.name, "Ιατρείο Το Πηγάδι");
  assert.deepEqual(shown.fromSite, ["city", "phone"], "only what the form gave is read from the site");

  // (a) The Owner later types the real doctor's name in the editor: the record follows it (no list written at creation holds it back).
  const site = readSite(slug);
  saveSiteContent(slug, { ...site.content, practice: { ...site.content.practice, doctorName: { el: "Δρ. Μαρία Κωνσταντίνου", en: "Dr. Maria Konstantinou" } } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
  const later = readClientDetail(id, db).client;
  assert.equal(later.name, "Δρ. Μαρία Κωνσταντίνου");
  assert.deepEqual(later.fromSite, ["name", "city", "phone"]);
});

test("a site made from the example («Ιστότοπος χωρίς πελάτη…», no handoff list) does not show the example's doctor on its record", (t) => {
  workspace(t);
  const db = memory();
  createSite({ slug: "from-example", displayName: "Δοκιμή", source: { kind: "example", name: "doctor" } });
  const id = createClient({ ...MARIA, phone: "2610 000000", siteSlug: "from-example" }, db).client.id;
  const shown = readClientDetail(id, db).client;
  assert.deepEqual([shown.name, shown.phone, shown.fromSite], [MARIA.name, "2610 000000", []]);
  // Once a fact is the client's own, only that one is read.
  const site = readSite("from-example");
  saveSiteContent("from-example", { ...site.content, contact: { ...site.content.contact, phone: "2310 111222" } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
  const edited = readClientDetail(id, db).client;
  assert.deepEqual([edited.name, edited.phone, edited.fromSite], [MARIA.name, "2310 111222", ["phone"]]);
});

test("a save from the panel keeps the record's own stored values for the fields the site answers", (t) => {
  workspace(t);
  const db = memory();
  newClientSite("dr-maria");
  const id = createClient({ ...MARIA, name: "Μαρία (παλιό)", phone: "2610 000000", city: "Πάτρα", siteSlug: "dr-maria" }, db).client.id;
  const shown = readClientDetail(id, db).client;
  // The panel sends back what it showed (the site's values) with a changed «Email πελάτη» and notes.
  updateClient(id, { ...MARIA, name: shown.name, phone: shown.phone, city: shown.city, specialtyId: shown.specialtyId, email: "neo@example.gr", notes: "νέο", siteSlug: "dr-maria" }, db);
  const row = db.prepare("SELECT name, phone, city, specialty_id AS specialty, email, notes FROM clients WHERE id = ?").get(id) as Record<string, string>;
  assert.deepEqual([row.name, row.phone, row.city, row.specialty], ["Μαρία (παλιό)", "2610 000000", "Πάτρα", ""], "the stored values are untouched");
  assert.deepEqual([row.email, row.notes], ["neo@example.gr", "νέο"], "the record's own fields are saved");
  assert.equal(readClientDetail(id, db).client.name, "Δρ. Μαρία Κωνσταντίνου", "and the site's still shows");

  // «Ιστότοπος» cleared in the same panel: what it still shows is the old site's, never the record's own.
  updateClient(id, { ...MARIA, name: shown.name, phone: shown.phone, city: shown.city, specialtyId: shown.specialtyId, email: "neo@example.gr", notes: "νέο", siteSlug: "" }, db);
  const unlinked = db.prepare("SELECT name, phone, city, site_slug AS site FROM clients WHERE id = ?").get(id) as Record<string, string>;
  assert.deepEqual([unlinked.name, unlinked.phone, unlinked.city, unlinked.site], ["Μαρία (παλιό)", "2610 000000", "Πάτρα", ""], "unlinking keeps the stored values");
});

test("handover steps the guide checks are read-only states on the record; the others stay tickable", (t) => {
  workspace(t);
  const db = memory();
  newClientSite("dr-maria");
  const id = createClient({ ...MARIA, siteSlug: "dr-maria" }, db).client.id;
  const byTitle = () => new Map(readClientDetail(id, db).tasks.map((task) => [task.title, task]));
  let tasks = byTitle();
  for (const title of HANDOFF_TASKS) {
    const task = tasks.get(title);
    // UXF-20: «Έλεγχος online» is the guide's recorded live check, a state here too.
    assert.equal(task?.auto === true, title in HANDOVER_TASK_STEPS || title === ONLINE_TASK, `${title}: auto only where the guide checks it`);
  }
  for (const title of ["Νομικές σελίδες", "Email τομέα", "Παράδοση οδηγού"]) assert.equal(tasks.get(title)?.auto, undefined, `${title} is ticked by hand`);
  assert.equal(tasks.get("Εμφάνιση Google")?.done, false, "the site is still hidden from search engines");
  assert.equal(tasks.get("Λογαριασμοί")?.done, false, "no Cloudflare login on the record yet");

  // The site and the record change; the tasks follow, nobody ticks.
  const site = readSite("dr-maria");
  saveSiteContent("dr-maria", { ...site.content, identity: { ...site.content.identity, noindex: false } }, { ifMatch: { siteId: site.meta.siteId, revision: site.meta.revision }, reason: "manual" });
  updateClient(id, { ...MARIA, siteSlug: "dr-maria", accounts: ACCOUNTS }, db);
  tasks = byTitle();
  assert.equal(tasks.get("Εμφάνιση Google")?.done, true);
  assert.equal(tasks.get("Λογαριασμοί")?.done, true);

  // A read-only step cannot be ticked; a free one can.
  const auto = tasks.get("Εμφάνιση Google");
  assert.equal(refusal(() => setTaskDone(id, auto!.id, false, db)).status, 400);
  assert.equal(readClientDetail(id, db).tasks.find((task) => task.id === auto!.id)?.done, true, "and the refusal changed nothing");
  const free = tasks.get("Νομικές σελίδες");
  assert.equal(setTaskDone(id, free!.id, true, db).find((task) => task.id === free!.id)?.done, true);
});

test("without a readable site every handover task stays a tick box, as before", (t) => {
  workspace(t);
  const db = memory();
  const unlinked = createClient(MARIA, db).client.id;
  const dangling = createClient({ ...MARIA, name: "Άλλος", email: "", siteSlug: "no-such-site" }, db).client.id;
  for (const id of [unlinked, dangling]) {
    const tasks = readClientDetail(id, db).tasks;
    assert.ok(tasks.every((task) => task.auto === undefined));
    assert.equal(setTaskDone(id, tasks[0].id, true, db).find((task) => task.id === tasks[0].id)?.done, true);
  }
  assert.equal(isAutoTaskTitle("own", "Λογαριασμοί"), false, "an own task of that name is never read-only");
});

test("«Νέος πελάτης…» no longer writes handoff.accounts into site.json", (t) => {
  workspace(t);
  newClientSite("dr-maria", { accounts: ACCOUNTS });
  const raw = JSON.parse(readFileSync(join(siteDir("dr-maria"), "site.json"), "utf8")) as { handoff: Record<string, unknown> };
  assert.equal("accounts" in raw.handoff, false);
  assert.equal(raw.handoff.fromPreset, true);
});

/** An older site: its `site.json` handoff block holds the accounts, as «Νέος πελάτης…» wrote them before. */
function olderSiteWithAccounts(slug: string): string {
  newClientSite(slug);
  const file = join(siteDir(slug), "site.json");
  const raw = JSON.parse(readFileSync(file, "utf8")) as { handoff: Record<string, unknown> };
  raw.handoff.accounts = { cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού" }, registrar: { login: "papaki.gr" } };
  writeFileSync(file, `${JSON.stringify(raw, null, 2)}\n`);
  return file;
}

test("an older site's handoff.accounts move into a new record for it, leave site.json, and read only from the record", (t) => {
  workspace(t);
  const db = memory();
  const file = olderSiteWithAccounts("dr-maria");
  assert.equal(readSiteDeployAndHandoff("dr-maria").handoff.accounts?.cloudflare.login, "info@iatreio.gr", "an old file still loads");
  assert.equal(siteClientAccounts("dr-maria", db), null, "the record reader does not look in site.json");

  assert.equal(moveHandoffAccountsToRecord("dr-maria", db), true);
  const record = readSiteClientRecord("dr-maria", db);
  assert.ok(record);
  assert.deepEqual([record.name, record.status, record.siteSlug], ["Δρ. Μαρία Κωνσταντίνου", "client", "dr-maria"]);
  assert.deepEqual(siteClientAccounts("dr-maria", db), ACCOUNTS_OF_OLDER_SITE);
  const raw = JSON.parse(readFileSync(file, "utf8")) as { handoff: Record<string, unknown> };
  assert.equal("accounts" in raw.handoff, false, "the client's repository never gets them");
  assert.equal(raw.handoff.fromPreset, true, "the rest of the block stays");
  assert.equal(readSiteDeployAndHandoff("dr-maria").handoff.accounts, undefined);
  assert.equal(moveHandoffAccountsToRecord("dr-maria", db), false, "a second read moves nothing and makes no second record");
  assert.equal(listClients(db).length, 1);
});

const ACCOUNTS_OF_OLDER_SITE = cleanAccounts({ cloudflare: { login: "info@iatreio.gr", recovery: "κινητό ιατρού" }, registrar: { login: "papaki.gr" } });

test("an older site's accounts go into its existing record slot by slot: the record's own texts win, its empty ones are filled, nothing is lost", (t) => {
  workspace(t);
  const db = memory();
  olderSiteWithAccounts("dr-empty");
  olderSiteWithAccounts("dr-written");
  const empty = createClient({ ...MARIA, siteSlug: "dr-empty" }, db).client.id;
  const written = createClient({ ...MARIA, name: "Άλλος", email: "", siteSlug: "dr-written", accounts: cleanAccounts({ google: { login: "g@example.gr" }, cloudflare: { login: "own@iatreio.gr" } }) }, db).client.id;
  assert.equal(moveAllHandoffAccountsToRecords(db), 2);
  assert.deepEqual(readClientDetail(empty, db).client.accounts, ACCOUNTS_OF_OLDER_SITE);
  const merged = readClientDetail(written, db).client.accounts;
  assert.equal(merged?.google.login, "g@example.gr", "the record's own text stays");
  assert.equal(merged?.cloudflare.login, "own@iatreio.gr", "the record's own text wins over the site's");
  assert.ok(readClientDetail(written, db).client.notes.includes("site.json cloudflare login: info@iatreio.gr"), "and the site's differing text is kept in the notes");
  assert.equal(merged?.cloudflare.recovery, "κινητό ιατρού", "the record's empty slot is filled from the site");
  assert.equal(merged?.registrar.login, "papaki.gr", "an account the record lacked comes from the site");
  assert.equal(listClients(db).length, 2, "no extra record");
  for (const slug of ["dr-empty", "dr-written"]) assert.equal(readSiteDeployAndHandoff(slug).handoff.accounts, undefined, `${slug}: gone from site.json`);
});

test("an older site whose differing account text no longer fits the record's notes keeps its accounts in site.json", (t) => {
  workspace(t);
  const db = memory();
  olderSiteWithAccounts("dr-full");
  const full = "σ".repeat(MAX_CLIENT_NOTES - 5);
  const id = createClient({ ...MARIA, email: "", notes: full, siteSlug: "dr-full", accounts: cleanAccounts({ cloudflare: { login: "own@iatreio.gr" } }) }, db).client.id;
  assert.equal(moveHandoffAccountsToRecord("dr-full", db), false, "nothing is moved");
  assert.equal(readSiteDeployAndHandoff("dr-full").handoff.accounts?.cloudflare.login, "info@iatreio.gr", "site.json keeps the text the record cannot take");
  const record = readClientDetail(id, db).client;
  assert.equal(record.notes, full, "the notes are unchanged");
  assert.equal(record.accounts?.cloudflare.login, "own@iatreio.gr", "the record's own text still wins when read");
});

test("an older site that cannot be moved is left as it was and nothing throws", (t) => {
  workspace(t);
  const db = memory();
  assert.equal(moveHandoffAccountsToRecord("no-such-site", db), false);
  newClientSite("dr-plain");
  assert.equal(moveHandoffAccountsToRecord("dr-plain", db), false, "a site without accounts has nothing to move");
  assert.equal(listClients(db).length, 0);
  assert.equal(cleanClient({}).accounts?.cloudflare.login, "");
});
