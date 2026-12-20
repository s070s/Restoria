import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { colleaguesFoldOpen, ColleaguesSection } from "../components/colleagues-section";
import { settingsReturnLabel } from "../components/publish-dialog-parts";
import { leaveShowsProblem } from "../components/publish-settings-dialog";
import { UNPUBLISHED_INFO } from "./publish-copy";

/** UXF3-S: the settings sheet says where «Κλείσιμο» goes back to, says «Ο έλεγχος πέτυχε.» where it is pinned, and folds «Συνεργάτες». */

const COMPONENTS = join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components");
const read = (file: string) => readFileSync(join(COMPONENTS, file), "utf8");
const SITE = { slug: "dr-a", displayName: "Ιατρείο Α" };

test("UXF3-S (C3-08): the settings button names the dialog it goes back to", () => {
  assert.equal(settingsReturnLabel(undefined), null, "opened on its own: «Κλείσιμο»");
  assert.equal(settingsReturnLabel({ kind: "publish", site: SITE, info: UNPUBLISHED_INFO }), "Επιστροφή στην «Πρώτη δημοσίευση»");
  assert.equal(settingsReturnLabel({ kind: "publish", site: SITE, info: { ...UNPUBLISHED_INFO, provisioned: true } }), "Επιστροφή στη «Δημοσίευση»");
  assert.equal(settingsReturnLabel({ kind: "status", site: SITE, info: UNPUBLISHED_INFO }), "Επιστροφή");
});

test("UXF3-S (C3-08): the dialog host hands the label to the sheet, and the sheet's footer shows it and the passed check", () => {
  const host = read("publish-dialogs.tsx");
  assert.match(host, /returnLabel=\{settingsReturnLabel\(returnTo\)\}/);
  const sheet = read("publish-settings-dialog.tsx");
  assert.match(sheet, /ui\(returnLabel \?\? CLOSE\)/);
  assert.match(sheet, /saved \? "Ο έλεγχος πέτυχε\." : SAVE_CHECKS_HINT/);
  // A field changed after the save is not checked: the words go (they describe «Αποθήκευση» too).
  assert.match(sheet, /const edit = [^\n]*\n\s*set\(value\);\r?\n[^\n]*\n\s*setSaved\(false\);/);
});

test("UXF3-S (C3-19): «Συνεργάτες» sit in a fold that is open when the list has rows or unsaved changes", () => {
  assert.equal(colleaguesFoldOpen(null, false), false, "not read yet");
  assert.equal(colleaguesFoldOpen([], false), false, "no colleagues, nothing changed");
  assert.equal(colleaguesFoldOpen([{ name: "Α", email: "a@b.gr", githubLogin: "a" }], false), true);
  assert.equal(colleaguesFoldOpen([], true), true, "an unsaved change stays visible");
  const markup = renderToStaticMarkup(createElement(ColleaguesSection, {}));
  assert.match(markup, /<details(?![^>]*\bopen)[^>]*>\s*<summary[^>]*>Συνεργάτες<\/summary>/);
  assert.match(read("colleagues-section.tsx"), /<details[^>]*open=\{colleaguesFoldOpen\(rows, changed \|\| saved,/, "a list emptied and saved stays open on its «Αποθηκεύτηκε»");
});

test("AUD-01-l-001: leaving an empty settings field shows no problem, a typed one does", () => {
  assert.equal(leaveShowsProblem(""), false);
  assert.equal(leaveShowsProblem("   "), false);
  assert.equal(leaveShowsProblem("x"), true);
});
