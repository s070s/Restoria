import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { setUiLanguage } from "@/lib/ui-text";
import { GET, POST } from "../api/publish-settings/colleagues/route";
import { cleanColleague, colleagueProblemSentence, colleaguesProblem, MAX_COLLEAGUES, tooManyColleaguesSentence } from "./colleague-rules";
import { colleagueEmails, listColleagues, parseColleagues, saveColleagues } from "./colleagues";
import { databaseFile, getControlPlaneDb, migrateControlPlaneDb } from "./db";
import { SiteError } from "./site-error";

/** «Συνεργάτες» (plan 39 task 1): the rules, the SQLite store (in memory) and the route. */

const MARIA = { name: "Μαρία Παππά", email: "maria@example.gr", githubLogin: "maria-p" };
const NIKOS = { name: "Νίκος", email: "nikos@example.gr", githubLogin: "nikos01" };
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

test("a row is cleaned (spaces, the address in lower case) and checked field by field", () => {
  assert.deepEqual(cleanColleague({ name: "  Μαρία Παππά ", email: " Maria@Example.GR ", githubLogin: " maria-p " }), MARIA);
  assert.equal(colleaguesProblem([MARIA, NIKOS]), null);
  assert.equal(colleaguesProblem([{ ...MARIA, name: "" }])?.field, "name");
  assert.equal(colleaguesProblem([{ ...MARIA, email: "maria@" }])?.field, "email");
  assert.equal(colleaguesProblem([{ ...MARIA, githubLogin: "maria p" }])?.field, "githubLogin");
  assert.equal(colleaguesProblem([{ ...MARIA, githubLogin: "-maria" }])?.field, "githubLogin");
  const duplicate = colleaguesProblem([MARIA, { ...NIKOS, email: MARIA.email }]);
  assert.deepEqual([duplicate?.index, duplicate?.field], [1, "email"]);
  assert.match(colleagueProblemSentence(duplicate!, 2), /^Γραμμή 2: /);
  const many = Array.from({ length: MAX_COLLEAGUES + 1 }, (_, index) => ({ ...MARIA, email: `p${index}@example.gr` }));
  assert.equal(colleaguesProblem(many)?.message, tooManyColleaguesSentence());
});

test("the migration adds the colleagues table once (schema version 1 or later)", () => {
  const database = memory();
  migrateControlPlaneDb(database);
  const version = database.prepare(`SELECT value FROM schema_meta WHERE key = 'schema_version'`).get() as { value: string };
  // Later migrations (plan 39 task 6: «Πελάτες») move the number on; the colleagues table is version 1's.
  assert.ok(Number(version.value) >= 1);
  const tables = database.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'colleagues'`).all();
  assert.equal(tables.length, 1);
});

test("saving replaces the whole list; the addresses are what the invitations use", () => {
  const database = memory();
  assert.deepEqual(listColleagues(database), []);
  saveColleagues([MARIA, NIKOS], database);
  assert.deepEqual(listColleagues(database), [MARIA, NIKOS]);
  assert.deepEqual(colleagueEmails(database), ["maria@example.gr", "nikos@example.gr"]);
  saveColleagues([NIKOS], database);
  assert.deepEqual(listColleagues(database), [NIKOS]);
  saveColleagues([], database);
  assert.deepEqual(listColleagues(database), []);
});

test("the request body: a wrong row is refused with its row and field, and nothing is stored", () => {
  assert.deepEqual(parseColleagues({ colleagues: [{ ...MARIA, email: " MARIA@example.gr " }] }), [MARIA]);
  const wrong = refusal(() => parseColleagues({ colleagues: [MARIA, { ...NIKOS, githubLogin: "νίκος" }] }));
  assert.equal(wrong.code, "invalid_request");
  assert.deepEqual([wrong.details.index, wrong.details.field], [1, "githubLogin"]);
  assert.equal(refusal(() => parseColleagues({ colleagues: "maria" })).details.field, "colleagues");
  assert.equal(refusal(() => parseColleagues(null)).details.field, "colleagues");
});

test("AUD-01-l-002: the refusal of a body that is no list follows the interface language", async () => {
  await setUiLanguage("en");
  try {
    for (const body of ["x", {}]) {
      const refused = refusal(() => parseColleagues(body));
      assert.match(refused.message, /^The colleagues list was not sent correctly/);
    }
  } finally {
    await setUiLanguage("el");
  }
});

test("under a test run the editor's database is in memory, never this computer's data/control-plane.db", () => {
  assert.equal(databaseFile(), ":memory:");
  assert.ok(getControlPlaneDb() instanceof DatabaseSync);
});

test("the route: GET lists, POST replaces, a foreign origin is refused and a wrong row answers 400", async () => {
  const url = "http://127.0.0.1:3200/restoria/api/publish-settings/colleagues";
  const saved = await POST(new Request(url, { method: "POST", headers: LOCAL, body: JSON.stringify({ colleagues: [MARIA] }) }));
  assert.equal(saved.status, 200);
  assert.deepEqual(((await saved.json()) as { colleagues: unknown }).colleagues, [MARIA]);
  const listed = await GET(new Request(url, { headers: { Host: LOCAL.Host } }));
  assert.deepEqual(((await listed.json()) as { colleagues: unknown }).colleagues, [MARIA]);

  const foreign = await POST(new Request(url, { method: "POST", headers: { ...LOCAL, Origin: "http://evil.example" }, body: JSON.stringify({ colleagues: [] }) }));
  assert.equal(foreign.status, 403);
  const wrong = await POST(new Request(url, { method: "POST", headers: LOCAL, body: JSON.stringify({ colleagues: [{ ...MARIA, email: "x" }] }) }));
  assert.equal(wrong.status, 400);
  assert.deepEqual(listColleagues(), [MARIA], "a refused list changes nothing");
  saveColleagues([]);
});

test("RS-UX-FORMS-g: a row with no GitHub login is right; a stored login that is not one is still refused", () => {
  assert.equal(colleaguesProblem([{ ...MARIA, githubLogin: "" }]), null);
  assert.deepEqual(cleanColleague({ name: "Μαρία Παππά", email: "maria@example.gr" }), { ...MARIA, githubLogin: "" });
  assert.equal(colleaguesProblem([{ ...MARIA, githubLogin: "maria p" }])?.field, "githubLogin");
  assert.deepEqual(parseColleagues({ colleagues: [{ name: "Μαρία Παππά", email: "maria@example.gr" }, NIKOS] }).map((row) => row.githubLogin), ["", "nikos01"]);
});
