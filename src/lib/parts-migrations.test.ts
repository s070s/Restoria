import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { migrateContent } from "@/lib/migrations";
import { migratePartsProps, migratePartTrees, PARTS_MIGRATIONS, type PartsMigration } from "@/lib/migrations/parts";
import { PARTS_VERSION } from "@/lib/parts/tokens";

/*
 * The part trees' migration hook (plan 42 phase 4, DESIGN-PHASES-2-5 §4.3): today a no-op that hands every
 * document back as the same object, and a chain that would bring an older tree to the current format.
 */

const EXAMPLE = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
const tree = (version: number) => ({ partsVersion: version, root: { id: "r", kind: "box" } });

test("parts migration: version 1 needs no step, and every document comes back as the same object", () => {
  assert.equal(PARTS_VERSION, 1);
  assert.deepEqual(PARTS_MIGRATIONS, []);
  const props = tree(1);
  assert.equal(migratePartsProps(props), props);
  const raw = structuredClone(EXAMPLE);
  raw.blocks = { c: { type: "parts", props: tree(1) } };
  raw.pages[0].sections.push({ type: "parts", props: tree(1) }, { $ref: "c", mode: "copy", props: tree(1) });
  assert.equal(migratePartTrees(raw), raw);
  assert.equal(migrateContent(raw), raw);
});

test("parts migration: an older tree goes through the chain everywhere a tree is stored", () => {
  // A pretend step 1 → 2 that renames the root's id, to show where the chain reaches.
  const step: PartsMigration = { from: 1, to: 2, migrate: (props) => ({ ...props, root: { ...(props.root as object), id: "migrated" } }) };
  const raw = structuredClone(EXAMPLE);
  raw.blocks = { c: { type: "parts", props: tree(1) }, other: { type: "prose", props: { partsVersion: 1 } } };
  raw.pages[0].sections.push({ type: "parts", props: tree(1) }, { $ref: "c", mode: "copy", props: tree(1) }, { $ref: "c", mode: "synced", props: null });
  raw.unassigned = [{ type: "parts", props: tree(1) }];
  const migrated = migratePartTrees(raw, [step], 2) as typeof raw;
  assert.notEqual(migrated, raw);
  assert.deepEqual(migrated.blocks.c.props, { partsVersion: 2, root: { id: "migrated", kind: "box" } });
  // Another section type is never touched, even when its props happen to hold the same key.
  assert.equal(migrated.blocks.other, raw.blocks.other);
  const added = migrated.pages[0].sections.slice(-3);
  assert.equal(added[0].props.root.id, "migrated");
  assert.equal(added[1].props.root.id, "migrated");
  assert.equal(added[2], raw.pages[0].sections.at(-1));
  assert.equal(migrated.unassigned[0].props.root.id, "migrated");
  // The input is never changed, and a gap in the chain is refused.
  assert.equal(raw.blocks.c.props.root.id, "r");
  assert.throws(() => migratePartsProps(tree(1), [], 2), /No migration from partsVersion 1/);
});
