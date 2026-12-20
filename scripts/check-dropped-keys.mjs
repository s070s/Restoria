/**
 * Fails the site build when this engine would silently lose part of the site's document (plan 39 A5).
 *
 * `parseContent` strips every key the schema does not know. A site built by an OLDER engine than the editor that
 * saved its document would then ship without the new fields and say nothing. This compares the raw
 * `content/content.json` with its parsed form (`findDroppedKeys`, the same check the editor runs before a publish)
 * and stops the build, naming the keys and the fix.
 *
 *   npx tsx scripts/check-dropped-keys.mjs [<repo-root>]   (the tests use the root argument)
 *
 * Runs as the first `prebuild` step, through tsx so it can import the schema.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DROPPED_KEYS_IGNORE, findDroppedKeys } from "../src/lib/dropped-keys.ts";
import { parseContent } from "../src/lib/schema.ts";

const MAX_LISTED = 20;

const root = process.argv[2] ? resolve(process.argv[2]) : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const raw = JSON.parse(readFileSync(join(root, "content", "content.json"), "utf8"));
const parsed = parseContent(raw);
const dropped = findDroppedKeys(raw, parsed, { ignore: DROPPED_KEYS_IGNORE });

if (dropped.length === 0) {
  console.log("check-dropped-keys: content.json uses only fields this engine knows.");
  process.exit(0);
}

const listed = dropped.slice(0, MAX_LISTED).map((key) => `  ${key}`);
const more = dropped.length > MAX_LISTED ? [`  … and ${dropped.length - MAX_LISTED} more`] : [];
console.error(
  [
    `check-dropped-keys: content.json has ${dropped.length} field(s) this version of the engine does not know,`,
    "so the build would publish the site WITHOUT them:",
    ...listed,
    ...more,
    "Upgrade the site's engine to the version of the editor that saved the document (editor menu: «Αναβάθμιση μηχανής…»),",
    "or remove the fields. The build is stopped on purpose.",
  ].join("\n"),
);
process.exit(1);
