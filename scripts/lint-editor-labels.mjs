/**
 * Fails if any leaf field of `ContentSchema` (src/lib/schema.ts) has no Greek
 * label in `src/lib/editor-labels.el.ts` (plan 15 task 6 / SPEC.md §3.7.2) —
 * a future editor form must never render a raw schema key like "brandLine"
 * or "priceLabel" to an operator. Run via `npm run lint:editor-labels`; also
 * wired into `.github/workflows/ci.yml`.
 *
 * The leaf paths are derived from `z.toJSONSchema(ContentSchema)` — zod v4's
 * public, documented introspection API — rather than its internal `_zod.def`
 * shape, so this script keeps working across zod upgrades. `unrepresentable:
 * "any"` is required because `DayHours`'s `.transform()` has no JSON Schema
 * equivalent; `io: "input"` reads the pre-transform/pre-default shape, which
 * is what an editor form actually submits.
 *
 * Walk rules, applied to the JSON Schema tree:
 * - a `const` (a zod `.literal()`, e.g. `vertical`'s discriminant or
 *   `schemaVersion`) is never a leaf — it's a fixed system value, not
 *   something an editor form renders.
 * - `oneOf`/`anyOf` (a union, or an `.optional()`/`.nullable()`) recurses
 *   into every object/array/map-shaped branch at the SAME path, merging
 *   their fields (this is how every `ContentSchema` branch — today only
 *   `doctor` — contributes fields at the top level); a `{type:"null"}`
 *   branch is skipped; a union with no structural branch (e.g. `string |
 *   number`) is one leaf.
 * - an object appends each key to the path and recurses.
 * - an array recurses into `items` at the SAME path — position isn't a path
 *   segment, every entry in a list shares one label for its fields.
 * - a map (`additionalProperties` on an object with no fixed `properties`,
 *   i.e. a zod `.record()`) recurses into `additionalProperties` at the SAME
 *   path — the key itself is operator-authored content (a theme token name,
 *   a payment-method id), not something to label; an empty
 *   `additionalProperties: {}` (a `.record(z.unknown())`, e.g. a block's or
 *   section's untyped `props`) is itself the leaf, since there's no fixed
 *   sub-shape to decompose further.
 * - anything else (string/number/boolean/integer/enum) is a leaf.
 *
 * Second check (plan 39 W3), `scripts/ui-text-scan.mjs`: every Greek text of the editor's own interface has an
 * English entry (`src/lib/ui-text/en/*.ts`) and no English entry is stale. Third (RS-UX-FIX-08): one name per thing,
 * from the glossary `src/lib/editor-glossary.ts`: no interface text uses a retired name, and each glossary name has
 * its one English.
 * `npm run lint:editor-labels -- --only src/app/admin/` reports one folder's problems.
 */
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ContentSchema } from "../src/lib/schema.ts";
import { editorLabels } from "../src/lib/editor-labels.el.ts";
import { driftedEnglish } from "../src/lib/editor-glossary.ts";
import { ENGLISH, ENGLISH_CONFLICTS } from "../src/lib/ui-text/english.ts";
import { checkRepoUiText, PROBLEM_HINTS } from "./ui-text-scan.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function walk(node, path, leaves) {
  if (!node || typeof node !== "object") {
    leaves.add(path);
    return;
  }
  if ("const" in node) return;

  const options = node.oneOf ?? node.anyOf;
  if (Array.isArray(options)) {
    let structural = false;
    for (const opt of options) {
      if (!opt || opt.type === "null") continue;
      if (opt.properties || opt.additionalProperties !== undefined || opt.items) {
        structural = true;
        walk(opt, path, leaves);
      }
    }
    if (!structural) leaves.add(path);
    return;
  }

  if (node.type === "object" && node.properties) {
    for (const [key, sub] of Object.entries(node.properties)) {
      walk(sub, path ? `${path}.${key}` : key, leaves);
    }
    return;
  }

  if (node.type === "object" && node.additionalProperties !== undefined) {
    const valueSchema = node.additionalProperties;
    const hasShape =
      valueSchema &&
      typeof valueSchema === "object" &&
      (valueSchema.type || valueSchema.properties || valueSchema.oneOf || valueSchema.anyOf);
    if (hasShape) {
      walk(valueSchema, path, leaves);
    } else {
      leaves.add(path);
    }
    return;
  }

  if (node.type === "array" && node.items) {
    walk(node.items, path, leaves);
    return;
  }

  leaves.add(path);
}

const rootSchema = z.toJSONSchema(ContentSchema, { unrepresentable: "any", io: "input" });
const leaves = new Set();
walk(rootSchema, "", leaves);

const missing = [...leaves].filter((leaf) => !(leaf in editorLabels)).sort();
let failed = false;

if (missing.length > 0) {
  console.error(
    `editor-labels: ${missing.length} of ${leaves.size} schema field(s) have no Greek label ` +
      `in src/lib/editor-labels.el.ts:`,
  );
  for (const leaf of missing) console.error(`  - ${leaf}`);
  failed = true;
} else {
  console.log(`editor-labels: all ${leaves.size} schema fields have a Greek label.`);
}

/** `--only <prefix>`: report just that folder or file. */
function onlyArgument() {
  const at = process.argv.indexOf("--only");
  return at === -1 ? null : (process.argv[at + 1] ?? null);
}

const started = performance.now();
const only = onlyArgument();
const { problems, fileCount } = checkRepoUiText(ROOT, ENGLISH, only);
const seconds = ((performance.now() - started) / 1000).toFixed(1);

for (const conflict of ENGLISH_CONFLICTS) {
  console.error(`ui-text: «${conflict.greek}» has different English in ${conflict.areas.join(" and ")} (src/lib/ui-text/en/)`);
  failed = true;
}
for (const entry of driftedEnglish(ENGLISH)) {
  console.error(`glossary: the English of «${entry.name}» must be «${entry.english}» (src/lib/editor-glossary.ts, src/lib/ui-text/en/)`);
  failed = true;
}
if (problems.length > 0) {
  console.error(`ui-text: ${problems.length} problem(s) in the interface texts${only ? ` under ${only}` : ""}:`);
  for (const problem of problems) {
    const place = problem.line > 0 ? `${problem.file}:${problem.line}` : problem.file;
    console.error(`  - ${place}  ${PROBLEM_HINTS[problem.kind]}: «${problem.text}»`);
  }
  failed = true;
} else {
  console.log(`ui-text: ${fileCount} files scanned in ${seconds} s${only ? ` (${only})` : ""}; every shown Greek text has its English.`);
}

process.exit(failed ? 1 : 0);
