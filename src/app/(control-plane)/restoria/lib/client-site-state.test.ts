import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs, { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { z } from "zod";
import { DROPPED_KEYS_IGNORE } from "@/lib/dropped-keys";
import { CURRENT_SCHEMA_VERSION } from "@/lib/migrations";
import { ContentSchema, type Content } from "@/lib/schema";
import { FACTS_VERSION, forgetKeptClientSiteFacts, prefetchClientSiteFacts, readClientSiteFacts, siteFactsOf } from "./client-site-state";
import { createClient, listClients, prefetchClientSites, readClientDetail } from "./clients";
import { migrateControlPlaneDb } from "./db";
import { handoverSteps } from "./handover";
import { readSiteHandoverFacts } from "./handover-site-facts";
import { createSite, listSites, prefetchSiteListing, readSite, renameSite, saveSiteContent, trashSite, visitSitesReadingAhead } from "./sites";
import { filesReadBy } from "./test-kit";

/**
 * The facts «Πελάτες» shows for a client's site (`readClientSiteFacts`) are kept while the site's files are unchanged
 * (RS-SCALE-14); after any change to them they are what reading the whole site gives, as they were before the cache.
 */

function workspace(t: TestContext): { base: string; root: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-facts-"));
  const root = join(base, "sites");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return { base, root };
}

function blankSite(slug: string): void {
  createSite({ slug, displayName: slug, source: { kind: "blank", vertical: "doctor" } });
}

/** What «Πελάτες» read before the cache: the whole site opened, its four facts cut from the document. */
function factsByReadingTheSite(slug: string) {
  try {
    return siteFactsOf(readSite(slug).content);
  } catch {
    return null;
  }
}

/** Save the site's document with `change` applied (the editor's own save, so every file of the site is written as it writes them). */
function saveWith(slug: string, change: (content: Content) => void): void {
  const { meta, content } = readSite(slug);
  const edited = structuredClone(content);
  change(edited);
  saveSiteContent(slug, edited, { ifMatch: { siteId: meta.siteId, revision: meta.revision }, reason: "manual" });
}

test("after every save of a site its facts are what reading the whole site gives", (t) => {
  workspace(t);
  blankSite("dr-a");
  assert.deepEqual(readClientSiteFacts("dr-a"), factsByReadingTheSite("dr-a"));

  const steps: ((content: Content) => void)[] = [
    (content) => (content.practice.doctorName.el = "Δρ. Ελένη Ιωαννίδου"),
    (content) => (content.contact.address.city = "Πάτρα"),
    (content) => (content.contact.phone = "+30 2610 123456"),
    (content) => (content.practice.specialty.el = "Ουρολόγος"),
    (content) => (content.contact.address.city = "Πάτρα "),
    (content) => (content.practice.doctorName.el = ""),
  ];
  for (const [index, change] of steps.entries()) {
    saveWith("dr-a", change);
    const facts = readClientSiteFacts("dr-a");
    assert.deepEqual(facts, factsByReadingTheSite("dr-a"), `after save ${index + 1}`);
  }
  const last = readClientSiteFacts("dr-a");
  assert.deepEqual({ ...last, specialtyId: "" }, { name: "", specialtyId: "", city: "Πάτρα", phone: "+30 2610 123456" });
  assert.notEqual(last?.specialtyId, "", "the specialty was read from the site");
});

test("a site that did not change is not read again; one that did is, and only that one", (t) => {
  const { root } = workspace(t);
  blankSite("dr-a");
  blankSite("dr-b");
  const first = readClientSiteFacts("dr-a");
  readClientSiteFacts("dr-b");

  const unchanged = filesReadBy(root, () => {
    assert.deepEqual(readClientSiteFacts("dr-a"), first);
  });
  assert.deepEqual(unchanged, [], "the second read came from memory");

  saveWith("dr-b", (content) => (content.contact.address.city = "Λάρισα"));
  const answers: ReturnType<typeof readClientSiteFacts>[] = [];
  const read = filesReadBy(root, () => {
    readClientSiteFacts("dr-a");
    answers.push(readClientSiteFacts("dr-b"));
  });
  assert.equal(answers[0]?.city, "Λάρισα");
  assert.ok(read.length > 0 && read.every((path) => path.includes("dr-b")), `only dr-b is read again: ${read.join(", ")}`);
});

test("what a caller changes in the facts never reaches the next answer", (t) => {
  workspace(t);
  blankSite("dr-a");
  saveWith("dr-a", (content) => (content.contact.address.city = "Πάτρα"));
  const facts = readClientSiteFacts("dr-a");
  assert.ok(facts);
  Object.assign(facts, { city: "Άλλη" });
  assert.equal(readClientSiteFacts("dr-a")?.city, "Πάτρα");
});

test("a hand edit of the document, a broken document, its repair, a trashed site and no site at all", (t) => {
  const { root } = workspace(t);
  blankSite("dr-a");
  saveWith("dr-a", (content) => (content.contact.address.city = "Πάτρα"));
  assert.equal(readClientSiteFacts("dr-a")?.city, "Πάτρα");

  const documentFile = join(root, "dr-a", "content", "content.json");
  const document = readFileSync(documentFile, "utf8");
  // The file's size changes too: Windows may leave its modified time as it was for a write right after a save.
  writeFileSync(documentFile, document.replace("Πάτρα", "Πάτρας"));
  assert.deepEqual(readClientSiteFacts("dr-a"), factsByReadingTheSite("dr-a"));

  writeFileSync(documentFile, "{ not json");
  assert.equal(readClientSiteFacts("dr-a"), null);
  assert.equal(factsByReadingTheSite("dr-a"), null);
  writeFileSync(documentFile, document);
  assert.equal(readClientSiteFacts("dr-a")?.city, "Πάτρα");

  assert.equal(readClientSiteFacts(""), null);
  assert.equal(readClientSiteFacts("dr-nobody"), null);
  assert.equal(readClientSiteFacts("../dr-a"), null);
  trashSite("dr-a");
  assert.equal(readClientSiteFacts("dr-a"), null);
});

test("a linked site's facts follow its repository's document, whatever was read before", (t) => {
  const { base } = workspace(t);
  blankSite("dr-source");
  saveWith("dr-source", (content) => (content.contact.address.city = "Πάτρα"));
  const repository = join(base, "repository");
  mkdirSync(join(repository, "content"), { recursive: true });
  const documentFile = join(repository, "content", "content.json");
  writeFileSync(documentFile, readFileSync(join(base, "sites", "dr-source", "content", "content.json"), "utf8"));
  createSite({ slug: "dr-linked", displayName: "Συνδεδεμένος", source: { kind: "link", path: repository } });

  assert.equal(readClientSiteFacts("dr-linked")?.city, "Πάτρα");
  const document = JSON.parse(readFileSync(documentFile, "utf8")) as Content;
  document.contact.address.city = "Θεσσαλονίκη";
  writeFileSync(documentFile, JSON.stringify(document));
  assert.equal(readClientSiteFacts("dr-linked")?.city, "Θεσσαλονίκη");
  assert.deepEqual(readClientSiteFacts("dr-linked"), factsByReadingTheSite("dr-linked"));
});

test("a site written after its files were read ahead shows what was written, not what was read", async (t) => {
  const { root } = workspace(t);
  blankSite("dr-a");
  const documentFile = join(root, "dr-a", "content", "content.json");
  const document = JSON.parse(readFileSync(documentFile, "utf8")) as Content;
  document.contact.address.city = "Θεσσαλονίκη";

  const answers: ReturnType<typeof readClientSiteFacts>[] = [];
  await visitSitesReadingAhead(["dr-a"], (slug) => {
    // The write lands after the read-ahead and before the synchronous read that would have used it.
    writeFileSync(documentFile, JSON.stringify(document));
    answers.push(readClientSiteFacts(slug));
  });
  assert.equal(answers[0]?.city, "Θεσσαλονίκη");
});

test("a linked site whose repository is missing reads null, and its facts come back with the repository", (t) => {
  const { base } = workspace(t);
  blankSite("dr-source");
  saveWith("dr-source", (content) => (content.contact.address.city = "Πάτρα"));
  const repository = join(base, "repository");
  mkdirSync(join(repository, "content"), { recursive: true });
  const document = readFileSync(join(base, "sites", "dr-source", "content", "content.json"), "utf8");
  writeFileSync(join(repository, "content", "content.json"), document);
  createSite({ slug: "dr-linked", displayName: "Συνδεδεμένος", source: { kind: "link", path: repository } });
  assert.equal(readClientSiteFacts("dr-linked")?.city, "Πάτρα");

  const moved = join(base, "repository-moved");
  renameSync(repository, moved);
  assert.equal(readClientSiteFacts("dr-linked"), null);
  renameSync(moved, repository);
  assert.equal(readClientSiteFacts("dr-linked")?.city, "Πάτρα");
});

test("a name that is not a direct child of the sites folder is neither read ahead nor visited", async (t) => {
  const { base } = workspace(t);
  blankSite("dr-a");
  mkdirSync(join(base, "x", "content"), { recursive: true });
  writeFileSync(join(base, "x", "site.json"), "{}");
  writeFileSync(join(base, "x", "content", "content.json"), "{}");
  const visited: string[] = [];
  const original = fs.promises.readFile;
  const read: string[] = [];
  const recording = ((path: unknown, ...rest: unknown[]) => {
    read.push(String(path));
    return (original as (...args: unknown[]) => Promise<unknown>)(path, ...rest);
  }) as typeof fs.promises.readFile;
  fs.promises.readFile = recording;
  syncBuiltinESMExports();
  try {
    await visitSitesReadingAhead(["../x", "..", ".", "a/b", "dr-a"], (name) => visited.push(name));
    await prefetchClientSiteFacts(["../x", "dr-a"]);
  } finally {
    fs.promises.readFile = original;
    syncBuiltinESMExports();
  }
  assert.deepEqual(visited, ["dr-a"]);
  assert.ok(read.some((path) => path.includes("dr-a")), "the spy sees the read-ahead's reads");
  assert.deepEqual(
    read.filter((path) => path.startsWith(join(base, "x"))),
    [],
    "nothing outside the sites folder is read ahead",
  );
  assert.equal(readClientSiteFacts("../x"), null);
});

test("facts read ahead are the same facts, and reading them afterwards reads no file", async (t) => {
  const { root } = workspace(t);
  const slugs = ["dr-a", "dr-b", "dr-c"];
  for (const slug of slugs) blankSite(slug);
  saveWith("dr-b", (content) => (content.practice.doctorName.el = "Δρ. Β"));
  writeFileSync(join(root, "dr-c", "content", "content.json"), "{ not json");

  await prefetchClientSiteFacts([...slugs, "", "dr-nobody"]);
  let answers: ReturnType<typeof readClientSiteFacts>[] = [];
  const read = filesReadBy(root, () => {
    answers = slugs.map((slug) => readClientSiteFacts(slug));
  });
  assert.deepEqual(answers, slugs.map(factsByReadingTheSite));
  assert.equal(answers[2], null);
  assert.deepEqual(read, [], "everything came from memory");
});

// ---------------------------------------------------------------------------------------------------------
// The table `client_site_facts` (migration 10, RS-SCALE-14): the same facts kept over a restart.

/** A migrated database in memory, as the editor's control-plane one. */
function controlPlaneDatabase(t: TestContext): DatabaseSync {
  const database = new DatabaseSync(":memory:");
  migrateControlPlaneDb(database);
  t.after(() => database.close());
  return database;
}

/** Every row of the table as text, to compare two states of it. */
function storedRows(database: DatabaseSync): string {
  return JSON.stringify(database.prepare(`SELECT site_slug, stamp, version, facts FROM client_site_facts ORDER BY site_slug`).all());
}

function storedSlugs(database: DatabaseSync): string[] {
  return (database.prepare(`SELECT site_slug FROM client_site_facts ORDER BY site_slug`).all() as { site_slug: string }[]).map((row) => row.site_slug);
}

/**
 * After a restart (memory forgotten) the facts with the table are what reading the whole site gives; once kept, a second
 * restart reads no file of the site.
 */
function assertTableAnswersLikeTheOldReader(root: string, database: DatabaseSync, slug: string, label: string): void {
  const expected = factsByReadingTheSite(slug);
  forgetKeptClientSiteFacts();
  assert.deepEqual(readClientSiteFacts(slug, database), expected, label);
  if (expected === null) return;
  forgetKeptClientSiteFacts();
  let again: ReturnType<typeof readClientSiteFacts> = null;
  const read = filesReadBy(root, () => {
    again = readClientSiteFacts(slug, database);
  });
  assert.deepEqual(again, expected, `${label}, from the table`);
  assert.deepEqual(read, [], `${label}: the table answered, no file was read`);
}

test("after a save, a rename or a trashing the facts of the table are what reading the whole site gives, and a restart reads no site it has facts for", (t) => {
  const { root } = workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-a");
  blankSite("dr-b");
  assertTableAnswersLikeTheOldReader(root, database, "dr-a", "a new site");

  const steps: ((content: Content) => void)[] = [
    (content) => (content.practice.doctorName.el = "Δρ. Ελένη Ιωαννίδου"),
    (content) => (content.contact.address.city = "Πάτρα"),
    (content) => (content.contact.phone = "+30 2610 123456"),
    (content) => (content.practice.specialty.el = "Ουρολόγος"),
    (content) => (content.practice.doctorName.el = ""),
  ];
  for (const [index, change] of steps.entries()) {
    saveWith("dr-a", change);
    assertTableAnswersLikeTheOldReader(root, database, "dr-a", `after save ${index + 1}`);
  }
  assert.equal(readClientSiteFacts("dr-a", database)?.city, "Πάτρα");

  renameSite("dr-a", "Άλλο όνομα");
  assertTableAnswersLikeTheOldReader(root, database, "dr-a", "after renameSite");

  renameSync(join(root, "dr-b"), join(root, "dr-c"));
  assertTableAnswersLikeTheOldReader(root, database, "dr-c", "the folder under a new name");
  assertTableAnswersLikeTheOldReader(root, database, "dr-b", "the folder's old name");
  assert.equal(readClientSiteFacts("dr-b", database), null);

  trashSite("dr-a");
  assertTableAnswersLikeTheOldReader(root, database, "dr-a", "after trashSite");
  assert.equal(readClientSiteFacts("dr-a", database), null);
});

test("a row of the table is used only with the stamp and the version it was written with, and an unusable one is replaced", (t) => {
  workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-a");
  saveWith("dr-a", (content) => (content.contact.address.city = "Πάτρα"));
  readClientSiteFacts("dr-a", database);
  const written = storedRows(database);
  const writtenRow = JSON.parse(written)[0] as { stamp: string; version: string };

  const onlyInTheTable = JSON.stringify({ name: "", specialtyId: "", city: "Πίνακας", phone: "" });
  database.prepare(`UPDATE client_site_facts SET facts = ?`).run(onlyInTheTable);
  forgetKeptClientSiteFacts();
  assert.equal(readClientSiteFacts("dr-a", database)?.city, "Πίνακας", "a row with its stamp and version is trusted");

  const unusable: [string, string, string][] = [
    ["another facts version", "version", `0:${CURRENT_SCHEMA_VERSION}`],
    ["another content schema version", "version", `${FACTS_VERSION}:${CURRENT_SCHEMA_VERSION + 1}`],
    ["a version of the old kind, a number", "version", "1"],
    ["another stamp", "stamp", "dir:1:2:3:4|-|-"],
    ["text that is not JSON", "facts", "{ not json"],
    ["facts of the wrong shape", "facts", JSON.stringify({ name: 1 })],
    ["a number for facts", "facts", "7"],
  ];
  for (const [label, column, value] of unusable) {
    database.prepare(`UPDATE client_site_facts SET facts = ?, stamp = ?, version = ?`).run(onlyInTheTable, writtenRow.stamp, writtenRow.version);
    database.prepare(`UPDATE client_site_facts SET ${column} = ?`).run(value);
    forgetKeptClientSiteFacts();
    assert.equal(readClientSiteFacts("dr-a", database)?.city, "Πάτρα", `${label}: the site is read`);
    assert.equal(storedRows(database), written, `${label}: the row is made right again`);
  }
});

test("the first open fills the empty table, a second changes nothing, and a site no client links loses its row", async (t) => {
  const { root } = workspace(t);
  const database = controlPlaneDatabase(t);
  const slugs = ["dr-a", "dr-b", "dr-c"];
  for (const slug of slugs) blankSite(slug);
  saveWith("dr-b", (content) => (content.practice.doctorName.el = "Δρ. Β"));
  writeFileSync(join(root, "dr-c", "content", "content.json"), "{ not json");
  assert.equal(storedRows(database), "[]", "the migration leaves the table empty");

  await prefetchClientSiteFacts([...slugs, "", "dr-nobody"], database);
  const filled = storedRows(database);
  assert.deepEqual(storedSlugs(database), ["dr-a", "dr-b"], "only a readable site has a row: a broken one may be a read that failed for a moment, which must not outlive a restart");

  forgetKeptClientSiteFacts();
  await prefetchClientSiteFacts(slugs, database);
  assert.equal(storedRows(database), filled, "a second open writes nothing new");
  let answers: ReturnType<typeof readClientSiteFacts>[] = [];
  const read = filesReadBy(root, () => {
    answers = slugs.map((slug) => readClientSiteFacts(slug, database));
  });
  assert.deepEqual(answers, slugs.map(factsByReadingTheSite));
  assert.equal(answers[2], null);
  assert.deepEqual(read, [], "everything came from memory");

  database.prepare(`UPDATE client_site_facts SET facts = ? WHERE site_slug = 'dr-a'`).run(JSON.stringify({ name: "", specialtyId: "", city: "Πίνακας", phone: "" }));
  forgetKeptClientSiteFacts();
  await prefetchClientSiteFacts(slugs, database);
  assert.equal(readClientSiteFacts("dr-a", database)?.city, "Πίνακας", "the second open used the table, not the site");

  await prefetchClientSiteFacts(["dr-a"], database);
  assert.deepEqual(storedSlugs(database), ["dr-a"], "dr-b is no client's site any more");
});

test("a site deleted for good loses its row at the next open, though a client still names it", async (t) => {
  const { root } = workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-a");
  blankSite("dr-b");
  await prefetchClientSiteFacts(["dr-a", "dr-b"], database);
  assert.deepEqual(storedSlugs(database), ["dr-a", "dr-b"]);

  rmSync(join(root, "dr-b"), { recursive: true, force: true });
  forgetKeptClientSiteFacts();
  await prefetchClientSiteFacts(["dr-a", "dr-b"], database);
  assert.deepEqual(storedSlugs(database), ["dr-a"], "no row is left of the deleted site");
  assert.equal(readClientSiteFacts("dr-b", database), null);
});

test("a failing database changes no answer: the facts are what reading the site gives", async (t) => {
  workspace(t);
  t.mock.method(console, "error", () => undefined);
  const slugs = ["dr-a", "dr-b"];
  for (const slug of slugs) blankSite(slug);
  saveWith("dr-b", (content) => (content.contact.address.city = "Πάτρα"));
  const expected = slugs.map(factsByReadingTheSite);

  const withoutTable = controlPlaneDatabase(t);
  withoutTable.exec(`DROP TABLE client_site_facts`);
  await prefetchClientSiteFacts(slugs, withoutTable);
  assert.deepEqual(slugs.map((slug) => readClientSiteFacts(slug, withoutTable)), expected, "the table is gone");
  forgetKeptClientSiteFacts();
  assert.deepEqual(slugs.map((slug) => readClientSiteFacts(slug, withoutTable)), expected, "one read at a time, the table is gone");

  const closed = new DatabaseSync(":memory:");
  migrateControlPlaneDb(closed);
  closed.close();
  forgetKeptClientSiteFacts();
  await prefetchClientSiteFacts(slugs, closed);
  assert.deepEqual(slugs.map((slug) => readClientSiteFacts(slug, closed)), expected, "the database is closed");
  forgetKeptClientSiteFacts();
  assert.deepEqual(slugs.map((slug) => readClientSiteFacts(slug, closed)), expected, "one read at a time, the database is closed");
});

test("an edit of the same size, with the file's times put back, is still found: the facts are read again", (t) => {
  const { root } = workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-a");
  saveWith("dr-a", (content) => (content.contact.address.city = "Πάτρα"));
  assert.equal(readClientSiteFacts("dr-a", database)?.city, "Πάτρα");

  const documentPath = join(root, "dr-a", "content", "content.json");
  const before = statSync(documentPath);
  const text = readFileSync(documentPath, "utf8");
  const edited = text.replace("Πάτρα", "Πάτρε");
  assert.notEqual(edited, text);
  assert.equal(Buffer.byteLength(edited), Buffer.byteLength(text), "the same size");
  writeFileSync(documentPath, edited);
  utimesSync(documentPath, before.atime, before.mtime);

  forgetKeptClientSiteFacts();
  assert.equal(readClientSiteFacts("dr-a", database)?.city, "Πάτρε", "the table's row is not used for the edited file");
  assert.deepEqual(readClientSiteFacts("dr-a", database), factsByReadingTheSite("dr-a"));
});

test("the new reads of one open are written in one transaction", async (t) => {
  workspace(t);
  const database = controlPlaneDatabase(t);
  const slugs = ["dr-a", "dr-b", "dr-c"];
  for (const slug of slugs) blankSite(slug);
  const transactions: string[] = [];
  const exec = database.exec.bind(database);
  t.mock.method(database, "exec", (sql: string) => {
    if (sql.startsWith("BEGIN")) transactions.push(sql);
    return exec(sql);
  });

  await prefetchClientSiteFacts(slugs, database);
  assert.deepEqual(storedSlugs(database), slugs);
  assert.equal(transactions.length, 1, "three new rows, one transaction");
});

test("the content schema is pinned: a change to it asks for a new FACTS_VERSION", () => {
  const schema = JSON.stringify(z.toJSONSchema(ContentSchema, { unrepresentable: "any", io: "input" }));
  // The JSON schema leaves out every refine and transform, so the schema file's own text counts too (line endings as in git).
  const schemaSource = readFileSync(new URL("../../../../lib/schema.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const hash = createHash("sha256").update(schema).update(schemaSource).update(JSON.stringify(DROPPED_KEYS_IGNORE)).update(String(FACTS_VERSION)).digest("hex");
  assert.equal(hash, "df21398fad71ca0c457d3e346bf90cada6b3bd651de5abbff72d5bf9bdb6e4fd","content schema changed: bump FACTS_VERSION and update this hash");
});

test("a document the facts table showed valid is not read again for the sites list, and a document that changed since is checked", async (t) => {
  const { root } = workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-a");
  blankSite("dr-b");
  await prefetchClientSiteFacts(["dr-a", "dr-b"], database);
  forgetKeptClientSiteFacts();
  await prefetchClientSiteFacts(["dr-a", "dr-b"], database);
  writeFileSync(join(root, "dr-b", "content", "content.json"), "{ not json");

  const original = fs.promises.readFile;
  const read: string[] = [];
  fs.promises.readFile = ((path: unknown, ...rest: unknown[]) => {
    read.push(String(path));
    return (original as (...args: unknown[]) => Promise<unknown>)(path, ...rest);
  }) as typeof fs.promises.readFile;
  syncBuiltinESMExports();
  try {
    await prefetchSiteListing();
  } finally {
    fs.promises.readFile = original;
    syncBuiltinESMExports();
  }
  const documentsRead = read.filter((path) => path.endsWith("content.json"));
  assert.equal(documentsRead.length, 1, "one document was read ahead");
  assert.ok(documentsRead[0].includes("dr-b"), "the one that changed");
  assert.ok(read.some((path) => path.includes("dr-a") && path.endsWith("site.json")), "the spy sees the read-ahead's reads");
  const listed = new Map(listSites().map((site) => [site.slug, site.broken]));
  assert.equal(listed.get("dr-a"), null, "a valid document is no problem");
  assert.ok(listed.get("dr-b"), "the changed, broken document is found");
});

test("the clients list shows the same after a restart as before it, its sites' facts coming from the table", async (t) => {
  const { root } = workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-a");
  saveWith("dr-a", (content) => {
    content.practice.doctorName.el = "Δρ. Ελένη Ιωαννίδου";
    content.contact.address.city = "Πάτρα";
    content.contact.phone = "+30 2610 123456";
  });
  const fields = { name: "Όνομα του πελάτη", status: "client", specialtyId: "", city: "Αθήνα", email: "", phone: "", notes: "", siteSlug: "", accounts: undefined } as const;
  createClient({ ...fields, siteSlug: "dr-a" }, database);
  createClient({ ...fields, name: "Χωρίς ιστότοπο" }, database);
  createClient({ ...fields, name: "Ιστότοπος που λείπει", siteSlug: "dr-nobody" }, database);

  await prefetchClientSites(database);
  const before = listClients(database);
  const shown = before.find((client) => client.siteSlug === "dr-a");
  assert.equal(shown?.city, "Πάτρα", "the site's own fact shows");
  assert.equal(shown?.name, "Δρ. Ελένη Ιωαννίδου");
  assert.equal(before.find((client) => client.siteSlug === "dr-nobody")?.city, "Αθήνα", "no site: the record's own value");

  // UXF2-B12-A review R2: the restart forgets the sites' guide facts too (the rows' «next step»), so without the read-ahead
  // the list itself reads the site; with it, the list reads none.
  forgetKeptClientSiteFacts();
  const unprefetched = filesReadBy(root, () => void listClients(database));
  assert.ok(
    unprefetched.some((path) => path.includes("dr-a")),
    "a restart forgets every kept read",
  );
  forgetKeptClientSiteFacts();
  await prefetchClientSites(database);
  let after: ReturnType<typeof listClients> = [];
  const read = filesReadBy(root, () => {
    after = listClients(database);
  });
  assert.deepEqual(after, before);
  assert.deepEqual(read, [], "the list read no site");
  assert.deepEqual(
    filesReadBy(root, () => void listClients(database)),
    [],
    "a second open reads no site either",
  );
});

test("UXF-20 review L10: a site with a missing file counts what blocks a publish, and «Στοιχεία ιστότοπου» shows as an open state in the client's checklist", (t) => {
  workspace(t);
  const database = controlPlaneDatabase(t);
  blankSite("dr-blank");
  // A logo file that is not there stops a real publish (`missing_media`).
  saveWith("dr-blank", (content) => {
    content.identity.logo = "content/media/gone.jpg";
  });
  // The real producer (`readSiteHandoverFacts` → `siteMissing`) into the real consumers (the guide's step, the checklist's task).
  const facts = readSiteHandoverFacts("dr-blank", false);
  assert.ok((facts.blockingCount ?? 0) > 0, "a missing logo file blocks a publish");
  const details = handoverSteps({ ...facts }).find((step) => step.id === "details")!;
  assert.equal(details.state, "needs_you");
  const fields = { name: "Όνομα του πελάτη", status: "client", specialtyId: "", city: "Αθήνα", email: "", phone: "", notes: "", siteSlug: "dr-blank", accounts: undefined } as const;
  const client = createClient(fields, database).client;
  const task = readClientDetail(client.id, database).tasks.find((one) => one.title === "Στοιχεία ιστότοπου")!;
  assert.deepEqual([task.auto, task.done], [true, false]);
});
