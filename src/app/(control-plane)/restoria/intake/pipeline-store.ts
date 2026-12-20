/**
 * Minimal pipeline-entry storage of the old intake-import flow (todos/p06-05
 * step 3: "create a pipeline entry at 'Intake pending' -> 'Ready to
 * build'"); the import page that wrote entries was removed by UXF-11, so only reading is left. p06-12 (the actual pipeline dashboard) does not exist yet — per
 * that todo's own scope note, this module only defines and stores the stage
 * value in the control-plane's existing local SQLite (`../lib/db.ts`), it
 * does not build a dashboard.
 *
 * Every function here takes an already-open `DatabaseSync` rather than
 * calling `getControlPlaneDb()` itself, so a test can hand in a throwaway
 * `new DatabaseSync(":memory:")` instead of touching the real `data/
 * control-plane.db` — the same "inject the real thing, not a fake" approach
 * `db.ts` already uses for the process-lifetime connection.
 */
import type { DatabaseSync } from "node:sqlite";
import type { IntakeFacts, PipelineEntry, PipelineStage, Vertical } from "./types";

/** Creates `pipeline_entries` if it doesn't exist yet. Safe to call on every
 *  request — `db.ts`'s own bootstrap table uses the same `IF NOT EXISTS`
 *  pattern. */
export function ensurePipelineTable(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pipeline_entries (
      slug                   TEXT PRIMARY KEY,
      vertical               TEXT NOT NULL,
      stage                  TEXT NOT NULL,
      facts_json             TEXT NOT NULL,
      validation_errors_json TEXT NOT NULL,
      discovery_ref          TEXT,
      created_at             TEXT NOT NULL,
      updated_at             TEXT NOT NULL,
      site_slug              TEXT
    )
  `);
  addSiteSlugColumn(db);
}

/** A table made before the link to a demo site (RS-FOLLOW-INTAKE-DEMO) gets its column; its rows read as not linked. */
function addSiteSlugColumn(db: DatabaseSync): void {
  const hasColumn = () => (db.prepare(`PRAGMA table_info(pipeline_entries)`).all() as { name: string }[]).some((column) => column.name === "site_slug");
  if (hasColumn()) return;
  try {
    db.exec(`ALTER TABLE pipeline_entries ADD COLUMN site_slug TEXT`);
  } catch (err) {
    // Another editor window added it a moment ago.
    if (!hasColumn()) throw err;
  }
}

interface PipelineRow {
  slug: string;
  vertical: string;
  stage: string;
  facts_json: string;
  validation_errors_json: string;
  discovery_ref: string | null;
  created_at: string;
  updated_at: string;
  site_slug: string | null;
}

function rowToEntry(row: PipelineRow): PipelineEntry {
  return {
    slug: row.slug,
    vertical: row.vertical as Vertical,
    stage: row.stage as PipelineStage,
    facts: JSON.parse(row.facts_json) as IntakeFacts,
    validationErrors: JSON.parse(row.validation_errors_json) as readonly string[],
    discoveryRef: row.discovery_ref,
    siteSlug: row.site_slug,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Newest first (`updated_at`) — the order an operator most likely wants
 *  when scanning the list for what just came in. */
export function listPipelineEntries(db: DatabaseSync): PipelineEntry[] {
  ensurePipelineTable(db);
  const rows = db.prepare(`SELECT * FROM pipeline_entries ORDER BY updated_at DESC`).all() as unknown as PipelineRow[];
  return rows.map(rowToEntry);
}
