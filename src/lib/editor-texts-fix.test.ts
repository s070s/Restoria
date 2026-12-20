import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ADMIN_STYLES } from "@/app/admin/admin-styles";
import { MANUALS } from "./docs-map";
import { readManual } from "./test-fixtures/docs-check";
import { ENGLISH } from "./ui-text/english";

/**
 * UXF-40 fix round (review of e1f01204): the leftovers of the editor glossary, the contrast helper, the keyboard tooltips
 * and the touch targets of the new icon buttons. Source-reading tests, like the other UXF-40 ones.
 */

const root = process.cwd();
const read = (file: string) => readFileSync(join(root, file), "utf8");

/** The body of the `@media (pointer: coarse)` block of a style string. */
function coarseBlock(styles: string): string {
  const start = styles.indexOf("@media (pointer: coarse) {");
  assert.ok(start >= 0, "no coarse-pointer block");
  return styles.slice(start, styles.indexOf("\n}", start));
}

test("L1, L2: the duplicate is called a duplicate where the menu says «Διπλότυπο» (handle hint, page dialog)", () => {
  const outline = read("src/app/admin/outline.tsx");
  assert.ok(!outline.includes("μετακίνηση, αντίγραφο"), "the handle hint still says «αντίγραφο»");
  assert.ok(outline.includes("μετακίνηση, διπλότυπο, απόκρυψη"));
  assert.ok(!read("src/app/admin/page-settings.tsx").includes("Το αντίγραφο παίρνει"));
  assert.ok(read("src/app/admin/page-settings.tsx").includes("Το διπλότυπο παίρνει"));
  assert.match(ENGLISH["Το διπλότυπο παίρνει τις ενότητες της σελίδας «{name}» και μπαίνει στο μενού με τον δικό του τίτλο."], /^The duplicate takes the sections/);
});

test("L3: the dark value of a colour is «Σκούρο», like the «Σκούρο θέμα» of the same panel", () => {
  assert.ok(!read("src/app/admin/style-editor.tsx").includes('label="Σκοτεινό"'));
  assert.equal(ENGLISH["Σκούρο"], "Dark");
  assert.equal(ENGLISH["Σκούρο χρώμα"], "Dark color");
  assert.equal(ENGLISH["Σκοτεινό"], undefined);
});

test("L4: the `intro` field has one name, «Πρόλογος», in every section", () => {
  for (const file of ["src/lib/field-specs/media.ts", "src/lib/field-specs/people.ts"]) {
    assert.ok(!read(file).includes("Εισαγωγικό κείμενο"), `${file} still says «Εισαγωγικό κείμενο»`);
  }
  assert.equal(ENGLISH["Εισαγωγικό κείμενο"], undefined);
  assert.equal(ENGLISH["Πρόλογος"], "Introduction");
});

test("L5, L6: «Κινητό» is Mobile and the part button is Duplicate in the English text and the guides", () => {
  assert.ok(!ENGLISH["Κινητό"].includes("Phone"));
  const stale: string[] = [];
  for (const id of ["editorGuide", "editorQuickstart", "greekGuide"] as const) {
    const file = MANUALS[id];
    const text = readManual(root, id);
    if (/Phone \(«Κινητό»\)|«Κινητό» \(Phone\)/.test(text)) stale.push(`${file}: Phone for «Κινητό»`);
    if (text.includes("Copy («Αντίγραφο»)")) stale.push(`${file}: Copy («Αντίγραφο»)`);
  }
  assert.deepEqual(stale, []);
  for (const [greek, english] of Object.entries(ENGLISH)) {
    if (greek.includes("«Κινητό»")) assert.ok(!/“Phone”|«Phone»/.test(english), `${greek.slice(0, 50)} → ${english.slice(0, 60)}`);
  }
});

test("L7: the comments name the button «Άλλη παραλλαγή» and write the ratios with the decimal comma", () => {
  for (const file of ["src/app/admin/variation-dialog.tsx", "src/lib/variation.ts"]) {
    assert.ok(!read(file).includes("«Ξανά»"), `${file} names the old button «Ξανά»`);
  }
  assert.ok(!read("src/app/admin/parts-editor.tsx").includes("2.10:1, χρειάζεται 4.5:1"));
});

test("L8: one ratio helper; a failing ratio is never rounded up to the number it falls short of", async () => {
  const { formatRatio } = await import("./number-format");
  assert.equal(formatRatio(4.499, "el"), "4,49");
  assert.equal(formatRatio(4.499, "en"), "4.49");
  assert.equal(formatRatio(2.999999, "en"), "2.99");
  assert.equal(formatRatio(4.5, "el"), "4,50");
  assert.equal(formatRatio(21, "en"), "21.00");
  const styleEditor = read("src/app/admin/style-editor.tsx");
  assert.ok(!styleEditor.includes("function ratioText"), "the style editor keeps its own ratio helper");
  assert.ok(styleEditor.includes("formatRatio("), "the style editor does not use formatRatio");
});

test("L9: the icon-only buttons show their tooltip on keyboard focus and are 44 px wide on touch", () => {
  assert.match(ADMIN_STYLES, /\[data-row-action="up"\]:focus-visible:not\(:hover\)::after/);
  assert.match(ADMIN_STYLES, /content: attr\(title\)/);
  assert.match(coarseBlock(ADMIN_STYLES), /\.button-ghost:has\(> svg:only-child\) \{ min-width: 44px; \}/);
  // The composition's movers carry the same hook as the other two lists.
  const parts = read("src/app/admin/parts-editor.tsx");
  assert.ok(parts.includes('data-row-action="up"') && parts.includes('data-row-action="down"'));
  const pageTabs = read("src/app/admin/panels/page-tabs.tsx");
  assert.match(coarseBlock(pageTabs.slice(pageTabs.indexOf(".page-tab-menu {"))), /\.page-tab-menu, \.page-tab-add \{ min-width: 44px; \}/);
  assert.match(ADMIN_STYLES, /\.page-tab-menu:focus-visible:not\(:hover\)::after/);
});
