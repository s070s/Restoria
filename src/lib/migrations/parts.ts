import { PARTS_SECTION_TYPE, PARTS_VERSION } from "@/lib/parts/tokens";

/**
 * The part trees' own migration chain (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3): every «Σύνθεση» tree says its
 * format version (`partsVersion`), so a later engine can bring an older tree — in a site's document or in the
 * Owner's library (`data/library/`) — to the shape it draws, without a `schemaVersion` bump of the whole document.
 *
 * Today the format is at version 1 and `PARTS_MIGRATIONS` is empty: every tree is handed back untouched, and so is
 * every document (the same object, so nothing is rewritten). To add a step: write a `PartsMigration` whose
 * `migrate` returns NEW props, append it below, raise `PARTS_VERSION` (`src/lib/parts/tokens.ts`) and add a test
 * with an old-shape tree to `src/lib/migrations.test.ts`.
 *
 * Pure and dependency-free (only the parts' own constants), so the content migration chain can call it.
 */

type RawProps = Record<string, unknown>;

export interface PartsMigration {
  /** The tree format version this step reads. */
  readonly from: number;
  /** The version it writes: always `from + 1`. */
  readonly to: number;
  /** Returns the props (`{partsVersion, root, …}`) in the next version's shape. Never changes `props` itself. */
  readonly migrate: (props: RawProps) => RawProps;
}

/** The registered steps, oldest first. Empty until the tree format changes. */
export const PARTS_MIGRATIONS: readonly PartsMigration[] = [];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A part tree's props brought to `latest`, step by step. Props without a numeric `partsVersion` (no tree yet), at
 * `latest` or newer are returned as they are (the same object); the schema then accepts them or names the problem.
 * A tree older than the chain's first step cannot be read and throws.
 */
export function migratePartsProps(
  props: unknown,
  migrations: readonly PartsMigration[] = PARTS_MIGRATIONS,
  latest: number = PARTS_VERSION,
): unknown {
  if (!isRecord(props) || typeof props.partsVersion !== "number") return props;
  let migrated: RawProps = props;
  let version = props.partsVersion;
  while (version < latest) {
    const step = migrations.find((candidate) => candidate.from === version);
    if (!step) throw new Error(`No migration from partsVersion ${version} to ${latest}: this engine cannot read that part tree.`);
    migrated = { ...step.migrate(migrated), partsVersion: step.to };
    version = step.to;
  }
  return migrated;
}

/** One `{type, props}` (a block, an inline section) or `{$ref, props}` entry with its tree migrated, or itself. */
function migrateEntry(entry: unknown, isPartsCopy: (ref: string) => boolean, migrations: readonly PartsMigration[], latest: number): unknown {
  if (!isRecord(entry)) return entry;
  const holdsTree = entry.type === PARTS_SECTION_TYPE || (typeof entry.$ref === "string" && isPartsCopy(entry.$ref));
  if (!holdsTree) return entry;
  const props = migratePartsProps(entry.props, migrations, latest);
  return props === entry.props ? entry : { ...entry, props };
}

/** A list of section entries with their trees migrated; the same array when none changed. */
function migrateEntries(entries: unknown, isPartsCopy: (ref: string) => boolean, migrations: readonly PartsMigration[], latest: number): unknown {
  if (!Array.isArray(entries)) return entries;
  const migrated = entries.map((entry) => migrateEntry(entry, isPartsCopy, migrations, latest));
  return migrated.every((entry, index) => entry === entries[index]) ? entries : migrated;
}

/**
 * A raw document with every part tree migrated: its `parts` blocks, its inline `parts` sections (on the pages and
 * among the unassigned) and the own props of a copied `$ref` to a `parts` block. The same object when no tree
 * needed a step (today: always).
 */
export function migratePartTrees(
  raw: RawProps,
  migrations: readonly PartsMigration[] = PARTS_MIGRATIONS,
  latest: number = PARTS_VERSION,
): RawProps {
  const blocks = isRecord(raw.blocks) ? raw.blocks : {};
  const isPartsCopy = (ref: string) => isRecord(blocks[ref]) && blocks[ref].type === PARTS_SECTION_TYPE;
  let changed = false;
  const nextBlocks: RawProps = {};
  for (const [blockId, block] of Object.entries(blocks)) {
    nextBlocks[blockId] = migrateEntry(block, isPartsCopy, migrations, latest);
    if (nextBlocks[blockId] !== block) changed = true;
  }
  const pages = Array.isArray(raw.pages) ? raw.pages : null;
  const nextPages = pages?.map((page) => {
    if (!isRecord(page)) return page;
    const sections = migrateEntries(page.sections, isPartsCopy, migrations, latest);
    return sections === page.sections ? page : { ...page, sections };
  });
  if (pages && nextPages?.some((page, index) => page !== pages[index])) changed = true;
  const unassigned = migrateEntries(raw.unassigned, isPartsCopy, migrations, latest);
  if (unassigned !== raw.unassigned) changed = true;
  if (!changed) return raw;
  return { ...raw, ...(isRecord(raw.blocks) ? { blocks: nextBlocks } : {}), ...(pages ? { pages: nextPages } : {}), ...(unassigned !== undefined ? { unassigned } : {}) };
}
