import assert from "node:assert/strict";
import { test } from "node:test";
import { DOCTOR_KEY_NEEDED, DOCTOR_TOKENS_URL } from "../publish/doctor-build-key";
import { ENGLISH } from "@/lib/ui-text/english";
import { buildKeySheetHtml, buildKeySheets, type BuildKeySheet } from "./build-key-sheet";

const BUILD_KEY_SHEETS = buildKeySheets(ENGLISH);

/** Every text of a sheet (title, intro, steps, permissions, warning), for the checks of what the sheet says. */
function sheetLines(sheet: BuildKeySheet): string[] {
  return [sheet.title, sheet.intro, ...sheet.steps, ...sheet.permissions, sheet.warning];
}

/** RS-SCALE-08: the one-page sheet the Doctor follows to make a new build key, in Greek and in English. */

/** A run of letters, digits, `_` and `-` as long as a Cloudflare key (the repair dialog accepts 30 to 200). */
const KEY_SHAPED_RUN = /\b[A-Za-z0-9_-]{30,}\b/;

test("the sheet exists in Greek and in English, each with the same number of steps", () => {
  assert.equal(BUILD_KEY_SHEETS.el.language, "el");
  assert.equal(BUILD_KEY_SHEETS.en.language, "en");
  assert.equal(BUILD_KEY_SHEETS.el.steps.length, BUILD_KEY_SHEETS.en.steps.length);
  assert.ok(BUILD_KEY_SHEETS.el.steps.length >= 6, "log in, open the page, create, permissions, copy, hand over");
  assert.match(BUILD_KEY_SHEETS.el.title, /κλειδ/);
  assert.match(BUILD_KEY_SHEETS.en.title, /key/i);
});

test("the click paths and the four permissions are the ones the repair dialog names", () => {
  for (const sheet of Object.values(BUILD_KEY_SHEETS)) {
    const text = sheetLines(sheet).join("\n");
    assert.ok(text.includes(DOCTOR_TOKENS_URL), `${sheet.language}: the page address`);
    for (const word of ["My Profile", "API Tokens", "Create Token", "Start from scratch", "Continue to summary", "Copy"]) {
      assert.ok(text.includes(word), `${sheet.language}: «${word}»`);
    }
    assert.ok(text.includes("restoria-build"), `${sheet.language}: the token name`);
    for (const permission of sheet.permissions) assert.ok(text.includes(permission), `${sheet.language}: ${permission}`);
  }
  assert.equal(BUILD_KEY_SHEETS.el.permissions.length, 4);
  assert.deepEqual(BUILD_KEY_SHEETS.el.permissions, BUILD_KEY_SHEETS.en.permissions, "Cloudflare's page is in English for both");
});

test("UXF3-L (C3-01): the dialog's instruction is short and points at the printed guide; the click path lives only in the sheet", () => {
  const words = DOCTOR_KEY_NEEDED.split(/\s+/).filter(Boolean).length;
  assert.ok(words < 60, `${words} words`);
  assert.ok(DOCTOR_KEY_NEEDED.includes("«Εκτύπωση οδηγίας κλειδιού κατασκευής…»"));
  assert.ok(DOCTOR_KEY_NEEDED.includes("«Έλεγχος κλειδιού»"));
  for (const permission of BUILD_KEY_SHEETS.el.permissions) {
    assert.ok(!DOCTOR_KEY_NEEDED.includes(permission), `the click path is not repeated: ${permission}`);
  }
});

test("the Greek sheet says «ιατρείο», the English one «office», and neither says practice", () => {
  const greek = sheetLines(BUILD_KEY_SHEETS.el).join("\n");
  const english = sheetLines(BUILD_KEY_SHEETS.en).join("\n");
  assert.doesNotMatch(`${greek}\n${english}`, /practice/i);
  assert.match(greek, /ιατρείο/);
  assert.match(english, /office/i);
  assert.doesNotMatch(english, /[Α-Ωα-ω]/, "the English page has no Greek");
});

test("the sheet never holds a key value and tells the Doctor not to send the key by message (AC-003)", () => {
  for (const sheet of Object.values(BUILD_KEY_SHEETS)) {
    const text = sheetLines(sheet).join("\n");
    assert.doesNotMatch(text, KEY_SHAPED_RUN);
    assert.match(text, sheet.language === "el" ? /email|μήνυμα/i : /email|message/i);
  }
});

test("the printable page holds both sheets, one page each", () => {
  const html = buildKeySheetHtml(ENGLISH);
  assert.match(html, /<html lang="el">/);
  assert.match(html, /<section class="sheet" lang="el">/);
  assert.match(html, /<section class="sheet" lang="en">/);
  assert.equal(html.split('class="sheet"').length - 1, 2);
  assert.match(html, /break-after:\s*page/);
  assert.doesNotMatch(html, /<script/i);
  assert.ok(html.includes("restoria-build"));
  assert.ok(!html.includes("&amp;amp;"), "text is escaped once");
});
