import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ProblemList } from "../components/preset-dialog";
import { NewSiteDialog, UNSAVED_DELETE_NOTE, unsavedDeleteDialog } from "../components/site-dialogs";
import { SitesDashboard } from "../components/sites-dashboard";
import { restoreUnlinksNote } from "./dashboard-copy";
import { siteDeleteDialog, UNPUBLISHED_INFO } from "./publish-copy";
import type { TrashEntry } from "./sites";

/**
 * The dashboard's requests and their dialogs (audit 37): a dialog cannot be closed under a running request
 * (E-5/E-6), the editor's deletion after a failed save says so (E-7), a restore under another folder name warns a
 * published site (E-4), a deletion's «Επαναφορά» survives a failed reload (E-8), and the client-file dialog's
 * errors are tied to their fields and spoken politely (E-13).
 */

const NOW = Date.parse("2026-10-04T12:00:00.000Z");
const COMPONENTS = join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components");
const source = (file: string) => readFileSync(join(COMPONENTS, file), "utf8");
const count = (text: string, needle: string) => text.split(needle).length - 1;

test("the editor's delete dialog says when the trash copy lacks the last changes", () => {
  const dialog = siteDeleteDialog({ displayName: "Ιατρείο Α", slug: "dr-a" }, UNPUBLISHED_INFO);
  assert.equal(unsavedDeleteDialog(dialog, true), dialog, "a successful save changes nothing");
  const unsaved = unsavedDeleteDialog(dialog, false);
  assert.equal(unsaved.message, `${dialog.message} ${UNSAVED_DELETE_NOTE}`);
  assert.equal(unsaved.confirmLabel, dialog.confirmLabel, "the question stays the same");
  const rich = unsavedDeleteDialog({ ...dialog, message: createElement("strong", null, "Προσοχή.") }, false);
  assert.equal(renderToStaticMarkup(createElement(Fragment, null, rich.message)), `<strong>Προσοχή.</strong> ${UNSAVED_DELETE_NOTE}`);
});

test("restoring a published site under another folder name says it will no longer be linked, and how to keep it", () => {
  const note = restoreUnlinksNote("dr-a");
  assert.match(note, /δημοσίευση/);
  assert.match(note, /GitHub/);
  assert.ok(note.includes("«dr-a»"), "names the folder to free");
  assert.ok(note.includes("«Άκυρο»"));
  const dashboard = source("sites-dashboard.tsx");
  assert.match(dashboard, /published \? `\$\{ui\(result\.message\)\} \$\{ui\(restoreUnlinksNote\(entry\.slug\)\)\}` : result\.message/);
});

test("every create or attach dialog waits for its request before closing", () => {
  const dialogs = source("site-dialogs.tsx");
  // New, duplicate, link (one shared form) and attach: «Άκυρο» disabled while busy, Esc through the guard.
  assert.equal(count(dialogs, 'disabled={busy} onClick={guard.close}'), 2);
  assert.equal(count(dialogs, "onClose={guard.close}"), 4);
  assert.equal(count(dialogs, "if (!guard.finish("), 2);
  // Nothing runs on arrival: «Άκυρο» starts enabled.
  const markup = renderToStaticMarkup(createElement(NewSiteDialog, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, /<button type="button" class="admin-dialog-button admin-dialog-quiet">Άκυρο<\/button>/);
});

test("the client-file dialog speaks its problems politely, from a region that is always there", () => {
  const markup = renderToStaticMarkup(createElement(ProblemList, { problems: [] }));
  assert.match(markup, /<div role="status"><\/div>/);
  assert.doesNotMatch(markup, /role="alert"/, "no assertive region while the text is checked on every key");
  assert.match(source("site-dialogs.tsx"), /aria-describedby=\{describedBy\(fromError && ids\.fromError\)\}/);
});

test("a deletion's «Επαναφορά» notice and a refusal have regions of their own", () => {
  const entry: TrashEntry = { entry: "dr-a--20261004T110000000Z", slug: "dr-a", displayName: "Ιατρείο Α", trashedAt: "2026-10-04T11:00:00.000Z" };
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [entry], now: NOW, justTrashed: entry }));
  assert.match(markup, /<div class="cp-notice kit-toast" data-tone="ok"><svg[\s\S]*?<\/svg><div class="kit-toast-body"><strong class="kit-toast-title">Έγινε<\/strong><div role="status"><span id="[^"]*">[^<]*<\/span><\/div><\/div><button [^>]*>Επαναφορά<\/button><button type="button" class="cp-button cp-notice-close"[^>]*>Κλείσιμο<\/button><\/div><div><div class="kit-toast-body"><div role="alert"><\/div><\/div><\/div>/);
  assert.doesNotMatch(markup, /role="status"><span[^>]*>[^<]*<\/span><button/, "the buttons sit outside the live region, so they are not read with each message");
  // The trash row's button is enabled until a restore runs.
  assert.match(markup, /<li><span class="cp-trash-text">/);
  assert.match(markup, /<button type="button" class="cp-button" aria-label="Επαναφορά του «Ιατρείο Α»">/);
  const dashboard = source("sites-dashboard.tsx");
  assert.match(dashboard, /const fail = \(text: string\) => setProblem\(text\);/, "a refusal never replaces the notice");
  assert.match(dashboard, /if \(restoringNow\.current\.has\(entry\.entry\)\) return;/, "one restore per entry at a time");
});
