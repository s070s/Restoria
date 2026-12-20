import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import {
  hasLanguage,
  languagesToCommit,
  otherLanguages,
  shownOtherLanguages,
  withCommittedLanguages,
  withTypedLanguages,
} from "./practice-languages";

/** The «Γλώσσες» field's rows while typing (EDITOR-PANELS-08): `LanguagesField` keeps the typed rows until the keyboard leaves. */

/** What the field does for one keystroke: the stored list after it, and the rows it then shows. */
function type(stored: string[], rows: string[]): { stored: string[]; typed: string[]; shown: string[] } {
  const next = withTypedLanguages(stored, rows);
  return { stored: next, typed: rows, shown: shownOtherLanguages(next, rows) };
}

test("EDITOR-PANELS-08: typing «english» in a row keeps the row on «en» and ticks nothing until it is left", () => {
  let state = { stored: [] as string[], typed: [""], shown: [""] };
  for (const text of ["e", "en", "eng", "english"]) {
    state = type(state.stored, [text]);
    assert.deepEqual(state.shown, [text], `the row still shows «${text}»`);
    assert.equal(hasLanguage(state.stored, "en"), false, "«Αγγλικά» is not ticked by a half-typed row");
  }
  assert.deepEqual(state.stored, ["english"], "the finished name is stored as typed");
});

test("EDITOR-PANELS-08: a row left as «en» becomes the ticked language; other rows stay, in order", () => {
  assert.deepEqual(withTypedLanguages(["el"], ["en"]), ["el"], "waiting rows are not stored");
  assert.deepEqual(withCommittedLanguages(["el"], ["en"]), ["el", "en"]);
  assert.deepEqual(withCommittedLanguages([], ["Γερμανικά", " el "]), ["el", "Γερμανικά"]);
  assert.deepEqual(withCommittedLanguages(["en", "Γερμανικά"], ["Γερμανικά", ""]), ["en", "Γερμανικά", ""]);
});

test("EDITOR-PANELS-08: the typed rows are shown only while they still stand for the stored languages", () => {
  assert.deepEqual(shownOtherLanguages(["Γερμανικά"], null), ["Γερμανικά"]);
  assert.deepEqual(shownOtherLanguages(["el"], ["en"]), ["en"], "a waiting «en» row is shown");
  // An undo changed the document under the typed rows: the stored languages win.
  assert.deepEqual(shownOtherLanguages(["Γερμανικά"], ["Γαλλικά"]), ["Γερμανικά"]);
  assert.deepEqual(otherLanguages(["en", "Γερμανικά"]), ["Γερμανικά"]);
});

test("EDITOR-PANELS-08: leaving the rows commits a pending «en», writes nothing when none waits", () => {
  assert.deepEqual(languagesToCommit(["el"], ["en"]), ["el", "en"], "a pending «en» ticks «Αγγλικά»");
  assert.deepEqual(languagesToCommit(["Γερμανικά"], ["Γερμανικά", " el "]), ["el", "Γερμανικά"]);
  assert.equal(languagesToCommit(["Γερμανικά"], ["Γερμανικά"]), null, "no code row: nothing is written, so no empty undo step");
  assert.equal(languagesToCommit(["Γερμανικά"], [""]), null);
  assert.equal(languagesToCommit(["el"], null), null, "no typed rows: nothing is written");
});

test("EDITOR-PANELS-08: after an undo changed the document the stale typed rows are not written back", () => {
  // «en» was typed (waiting), then an undo inside the group moved the stored languages to «Γερμανικά».
  assert.equal(languagesToCommit(["Γερμανικά"], ["en"]), null);
  assert.equal(languagesToCommit(["Γερμανικά"], ["Γαλλικά", "en"]), null);
});

test("EDITOR-PANELS-08: LanguagesField stores through the typing rule and commits through languagesToCommit", () => {
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/practice-forms.tsx"), "utf8");
  assert.match(source, /value=\{shownOtherLanguages\(value, typedRows\)\}/);
  assert.match(source, /onChange\(withTypedLanguages\(value, rows\)\);/);
  assert.match(source, /const committed = languagesToCommit\(value, typedRows\);/);
  assert.match(source, /languagesToCommit\(pending\.value, pending\.typedRows\)/, "the unmount commits too (Esc)");
});
