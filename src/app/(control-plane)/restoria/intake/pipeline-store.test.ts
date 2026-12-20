import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { ensurePipelineTable, listPipelineEntries } from "./pipeline-store";
import type { IntakeFacts, PipelineEntry } from "./types";

const FACTS: IntakeFacts = {
  vertical: "doctor",
  seed: {
    identity: { name: { el: "Ιατρείο Το Πηγάδι", en: "" } },
    contact: {
      phone: "2101234567",
      address: { street: "Οδός 1", zip: "11111", area: "Αθήνα", city: "Αθήνα", full: "Οδός 1, Αθήνα" },
    },
    presence: { google: "https://www.google.com/maps/place/example" },
  },
  items: [{ name: "Κυστεοσκόπηση", price: "60" }],
  photos: [{ filename: "storefront.jpg" }],
  submittedAt: "2026-09-22T10:00:00.000Z",
};

function entry(overrides: Partial<PipelineEntry> = {}): PipelineEntry {
  return {
    slug: "test-clinic",
    vertical: "doctor",
    stage: "Intake pending",
    facts: FACTS,
    validationErrors: [],
    discoveryRef: null,
    siteSlug: null,
    createdAt: "2026-09-22T10:00:00.000Z",
    updatedAt: "2026-09-22T10:00:00.000Z",
    ...overrides,
  };
}

function memoryDb(): DatabaseSync {
  return new DatabaseSync(":memory:");
}

/** Stores a row the way the removed import did (the table has no writer in the product any more; the page only reads it). */
function store(db: DatabaseSync, row: PipelineEntry): void {
  ensurePipelineTable(db);
  db.prepare(
    `INSERT INTO pipeline_entries
       (slug, vertical, stage, facts_json, validation_errors_json, discovery_ref, site_slug, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(row.slug, row.vertical, row.stage, JSON.stringify(row.facts), JSON.stringify(row.validationErrors), row.discoveryRef, row.siteSlug, row.createdAt, row.updatedAt);
}

test("listPipelineEntries reads every field of a stored row back, including nested facts and the linked site", () => {
  const db = memoryDb();
  store(db, entry({ siteSlug: "test-clinic-demo", discoveryRef: "lead-1", validationErrors: ["seed.contact.phone: required"] }));
  assert.deepEqual(listPipelineEntries(db), [entry({ siteSlug: "test-clinic-demo", discoveryRef: "lead-1", validationErrors: ["seed.contact.phone: required"] })]);
});

test("listPipelineEntries returns every row, newest updated_at first", () => {
  const db = memoryDb();
  store(db, entry({ slug: "older", updatedAt: "2026-09-20T00:00:00.000Z" }));
  store(db, entry({ slug: "newer", updatedAt: "2026-09-22T00:00:00.000Z" }));
  const rows = listPipelineEntries(db);
  assert.deepEqual(
    rows.map((r) => r.slug),
    ["newer", "older"],
  );
});

test("listPipelineEntries on an empty table returns an empty array, not null/throw", () => {
  const db = memoryDb();
  assert.deepEqual(listPipelineEntries(db), []);
});

test("a database from before the link column gets it, and its rows read as not linked", () => {
  const db = memoryDb();
  db.exec(`CREATE TABLE pipeline_entries (
    slug TEXT PRIMARY KEY, vertical TEXT NOT NULL, stage TEXT NOT NULL, facts_json TEXT NOT NULL,
    validation_errors_json TEXT NOT NULL, discovery_ref TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  db.prepare(`INSERT INTO pipeline_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    "old-clinic", "doctor", "Ready to build", JSON.stringify(FACTS), "[]", null, "2026-09-22T10:00:00.000Z", "2026-09-22T10:00:00.000Z",
  );
  assert.equal(listPipelineEntries(db)[0].siteSlug, null);
  // Opening it again changes nothing (the column is there already).
  assert.equal(listPipelineEntries(db)[0].siteSlug, null);
});
