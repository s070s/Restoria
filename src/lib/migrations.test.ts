import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { CURRENT_SCHEMA_VERSION, migrateContent, MIGRATIONS, type Migration } from "@/lib/migrations";
import { DROPPED_KEYS_IGNORE, findDroppedKeys } from "@/lib/dropped-keys";
import { parseContent } from "@/lib/schema";

/** The content migration chain (plan 39 A6): empty today, working when the schema first changes. */

/** What is wrong with a registry, in plain words; an empty list means it is a usable chain to `latest`. */
function migrationProblems(migrations: readonly Migration[], latest: number = CURRENT_SCHEMA_VERSION): string[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  for (const step of migrations) {
    if (step.to !== step.from + 1) problems.push(`${step.from} -> ${step.to} skips a version`);
    if (seen.has(step.from)) problems.push(`two steps start at version ${step.from}`);
    seen.add(step.from);
  }
  const last = migrations.at(-1);
  if (last && last.to !== latest) problems.push(`the chain ends at version ${last.to}, the schema is at ${latest}`);
  return problems;
}

const ROOT = process.cwd();
const EXAMPLES_DIR = path.join(ROOT, "content", "examples");

/** The documents every engine must keep reading: the active one and each example. */
function exampleDocuments(): { name: string; raw: unknown }[] {
  const files = [
    path.join(ROOT, "content", "content.json"),
    ...fs
      .readdirSync(EXAMPLES_DIR)
      .filter((file) => file.endsWith(".content.json"))
      .map((file) => path.join(EXAMPLES_DIR, file)),
  ];
  return files.map((file) => ({ name: path.relative(ROOT, file), raw: JSON.parse(fs.readFileSync(file, "utf8")) }));
}

test("the registered chain is consistent and ends at the schema's version", () => {
  assert.deepEqual(migrationProblems(MIGRATIONS), []);
  assert.equal(CURRENT_SCHEMA_VERSION, 2);
});

test("today's documents pass through the chain unchanged and still parse", () => {
  const documents = exampleDocuments();
  assert.ok(documents.length >= 2);
  for (const { name, raw } of documents) {
    assert.equal(migrateContent(raw), raw, `${name}: no step runs, the very same object comes back`);
    assert.equal(parseContent(raw).schemaVersion, CURRENT_SCHEMA_VERSION, name);
  }
});

test("a document that is not a versioned object is handed back for the schema to judge", () => {
  for (const value of [null, "text", 7, [], {}, { schemaVersion: "2" }]) assert.equal(migrateContent(value), value);
});

const STEPS: Migration[] = [
  { from: 1, to: 2, migrate: (raw) => ({ ...raw, renamed: raw.old, old: undefined }) },
  { from: 2, to: 3, migrate: (raw) => ({ ...raw, extra: "added" }) },
];

test("steps run in order from the document's version to the latest, never changing the input", () => {
  const raw = { schemaVersion: 1, old: "value" };
  const migrated = migrateContent(raw, STEPS, 3) as Record<string, unknown>;
  assert.deepEqual(migrated, { schemaVersion: 3, renamed: "value", old: undefined, extra: "added" });
  assert.deepEqual(raw, { schemaVersion: 1, old: "value" });
  assert.deepEqual((migrateContent({ schemaVersion: 2 }, STEPS, 3) as Record<string, unknown>).extra, "added");
});

test("a newer document is left alone; an older one with no step throws, naming the version", () => {
  const newer = { schemaVersion: 9 };
  assert.equal(migrateContent(newer, STEPS, 3), newer);
  assert.throws(() => migrateContent({ schemaVersion: 0 }, STEPS, 3), /No migration from schemaVersion 0 to 3/);
  assert.throws(() => migrateContent({ schemaVersion: 1 }, [], 2), /No migration from schemaVersion 1/);
});

test("DATA-007: with a renaming step registered (the recipe), an older document parses and the dropped-key check sees no loss", () => {
  // The recipe's step, registered for this test only: version 1 kept the contact details under `oldContact`.
  const registry = MIGRATIONS as Migration[];
  const renameContact: Migration = {
    from: 1,
    to: 2,
    migrate: ({ oldContact, ...rest }) => ({ ...rest, contact: oldContact }),
  };
  registry.push(renameContact);
  try {
    const { contact, ...withoutContact } = exampleDocuments()[0].raw as Record<string, unknown>;
    const older = { ...withoutContact, schemaVersion: 1, oldContact: contact };
    const parsed = parseContent(older);
    assert.deepEqual(parsed.contact, parseContent({ ...withoutContact, contact }).contact);
    assert.deepEqual(findDroppedKeys(older, parsed, { ignore: DROPPED_KEYS_IGNORE }), [], "a renamed key is not a loss");
    // The guard stays: a key the parse itself strips is still reported.
    const withStray = { ...older, somethingNew: { nested: true } };
    assert.deepEqual(findDroppedKeys(withStray, parseContent(withStray), { ignore: DROPPED_KEYS_IGNORE }), ["somethingNew"]);
  } finally {
    registry.pop();
  }
});

test("migrationProblems names a gap, a duplicate start and a chain that stops short", () => {
  assert.deepEqual(migrationProblems(STEPS, 3), []);
  assert.deepEqual(migrationProblems([{ from: 1, to: 3, migrate: (raw) => raw }], 3), ["1 -> 3 skips a version"]);
  assert.deepEqual(migrationProblems([STEPS[0], STEPS[0]], 2), ["two steps start at version 1"]);
  assert.deepEqual(migrationProblems([STEPS[0]], 3), ["the chain ends at version 2, the schema is at 3"]);
});
