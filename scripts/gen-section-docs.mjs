// Writes docs/developer/SECTION-PROPS.md from the field specs (plan 34, DESIGN §2.5): every section prop the editor
// edits, its Greek label, widget, variants and defaults. Run it after changing a spec in src/lib/field-specs/:
//
//   npx tsx scripts/gen-section-docs.mjs
//
// src/lib/section-docs.test.ts fails while the file and the specs differ. The file keeps the line endings it
// already has (a Windows checkout with core.autocrlf has CRLF), so regenerating an unchanged spec changes no byte.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MANUALS } from "../src/lib/docs-map.ts";
import { renderSectionDocs } from "../src/lib/section-docs.ts";

const target = fileURLToPath(new URL(`../${MANUALS.sectionProps}`, import.meta.url));
const text = renderSectionDocs();
const crlf = existsSync(target) && readFileSync(target, "utf8").includes("\r\n");
writeFileSync(target, crlf ? text.replace(/\n/g, "\r\n") : text);
console.log(`gen-section-docs: wrote ${target}`);
