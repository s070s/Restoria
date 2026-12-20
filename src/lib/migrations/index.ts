/**
 * The content migration chain (plan 39 A6): how a document saved under an older `schemaVersion` is brought to the
 * current one BEFORE it is parsed.
 *
 * Today there is nothing to migrate: the schema is at version 2 and `MIGRATIONS` is empty, so `migrateContent()`
 * hands every document back untouched. The seam exists so the day the schema changes shape (a field renamed, a
 * section split), the change is one new file here plus a version bump, instead of every site's document breaking
 * at its next build. `parseContent()` (src/lib/schema.ts) runs the chain first, so the editor, the build, the
 * upgrade check and every script that parses a document pass through it.
 *
 * To add a step (the version bump recipe, also in docs/developer/DEVELOPER-GUIDE/):
 *   1. write `src/lib/migrations/v2-to-v3.ts` exporting a `Migration` whose `migrate` returns a NEW object;
 *   2. append it to `MIGRATIONS` below, in order;
 *   3. raise `CURRENT_SCHEMA_VERSION` to 3 (schema.ts follows it);
 *   4. add an old-shape document to `src/lib/test-fixtures/` and a test next to this file.
 * The dropped-key check (`src/lib/dropped-keys.ts`) compares the parsed document with the MIGRATED one, so a key the
 * step renames or removes on purpose is not reported; any key the step forgets to carry over and the schema strips is.
 *
 * Pure and dependency-free, so the schema can import it without a cycle.
 */
import { migratePartTrees } from "./parts";

/** The `schemaVersion` the schema (src/lib/schema.ts) accepts. */
export const CURRENT_SCHEMA_VERSION = 2 as const;

type RawDocument = Record<string, unknown>;

export interface Migration {
  /** The version this step reads. */
  readonly from: number;
  /** The version it writes: always `from + 1`, so a chain has no gaps. */
  readonly to: number;
  /** Returns the document in the next version's shape. Never changes `raw` itself. */
  readonly migrate: (raw: RawDocument) => RawDocument;
}

/** The registered steps, oldest first. Empty until the first version bump. */
export const MIGRATIONS: readonly Migration[] = [];

function isRawDocument(value: unknown): value is RawDocument {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `raw` brought to the current schema version, step by step. A document already at the current version, one
 * newer than this engine knows, or one with no numeric `schemaVersion` is returned as it is: the schema then
 * accepts it or names the problem. A document older than the chain's first step cannot be read and throws.
 */
export function migrateContent(
  raw: unknown,
  migrations: readonly Migration[] = MIGRATIONS,
  latest: number = CURRENT_SCHEMA_VERSION,
): unknown {
  if (!isRawDocument(raw) || typeof raw.schemaVersion !== "number") return raw;
  let document: RawDocument = raw;
  let version = raw.schemaVersion;
  while (version < latest) {
    const step = migrations.find((candidate) => candidate.from === version);
    if (!step) throw new Error(`No migration from schemaVersion ${version} to ${latest}: this engine cannot read that document.`);
    document = { ...step.migrate(document), schemaVersion: step.to };
    version = step.to;
  }
  // Then every «Σύνθεση» tree by its own `partsVersion` (`./parts.ts`); today the same object comes back.
  return migratePartTrees(document);
}
