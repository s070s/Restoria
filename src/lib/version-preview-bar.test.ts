import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { historyRetryShown } from "@/app/admin/history-panel";
import type { Notice } from "@/app/admin/shell/shell-types";
import { visibleNotice } from "@/app/admin/shell/use-notice";
import { Z_LAYERS } from "@/lib/admin-layout";
import type { Content } from "@/lib/schema";
import * as uiText from "@/lib/ui-text";

/** UXF-17 review round: the version bar, the leaving sign and the history list's retry. */

const source = (...parts: string[]) => readFileSync(join(process.cwd(), ...parts), "utf8");

const DOC = { id: "now" } as unknown as Content;
const OTHER_DOC = { id: "later" } as unknown as Content;
const PREVIEW_BAR: Notice = { kind: "info", text: "Προβολή έκδοσης", previewedVersion: "2026-09-10T14:05:00Z", doc: DOC };
const PLAIN_NOTICE: Notice = { kind: "info", text: "Έγινε", doc: DOC };

test("L1: the bar of a looked-at version is gone once that version is saved, e.g. after Ctrl+S", () => {
  assert.equal(visibleNotice(PREVIEW_BAR, DOC, true), PREVIEW_BAR, "still looking at it: the bar shows");
  assert.equal(visibleNotice(PREVIEW_BAR, DOC, false), null, "saved: no «Επαναφορά», no «Η αυτόματη αποθήκευση είναι σε παύση»");
});

test("L1: every other notice still follows the document alone", () => {
  assert.equal(visibleNotice(PLAIN_NOTICE, DOC, false), PLAIN_NOTICE);
  assert.equal(visibleNotice(PLAIN_NOTICE, OTHER_DOC, false), null, "a later edit hides it");
  assert.equal(visibleNotice(null, DOC, true), null);
});

test("L2: the leaving sign sits on the shared layer list, above the activity tray, with no inline z-index", () => {
  assert.ok(Z_LAYERS.leavingSign > Z_LAYERS.tray);
  const siteEditor = source("src", "app", "(control-plane)", "restoria", "sites", "[slug]", "site-editor.tsx");
  assert.doesNotMatch(siteEditor, /zIndex/);
  assert.match(siteEditor, /z-index: \$\{Z_LAYERS\.leavingSign\}/);
  assert.doesNotMatch(siteEditor, /above its dialogs/, "modal dialogs sit in the top layer, above any z-index");
});

test("L3: the status region is always drawn, empty until the sign's text is set", () => {
  const siteEditor = source("src", "app", "(control-plane)", "restoria", "sites", "[slug]", "site-editor.tsx");
  assert.doesNotMatch(siteEditor, /leavingSave \? \(\s*<p role="status"/, "the region is not inserted with its text already in it");
  assert.match(siteEditor, /<p role="status"[^>]*>\s*\{leavingSave \? ui\(LEAVING_SAVE_SENTENCE\) : ""\}\s*<\/p>/);
});

test("L4: the keyboard goes to «Επαναφορά» after a preview and to «Αναίρεση» after a restore", () => {
  const history = source("src", "app", "admin", "shell", "use-version-history.tsx");
  assert.match(history, /setNoticeFocus: Dispatch<SetStateAction<number>>/);
  assert.equal(history.match(/setNoticeFocus\(\(n\) => n \+ 1\);/g)?.length, 2, "after the preview bar and after the restore notice");
  const shell = source("src", "app", "admin", "editor-shell.tsx");
  assert.match(shell, /useVersionHistory\(\{[^}]*setNoticeFocus/);
});

test("L9: «Δοκιμή ξανά» shows after any failed load, also while the old rows are on screen", () => {
  assert.equal(historyRetryShown({ error: "Δεν ήρθε απάντηση.", loading: false }), true);
  assert.equal(historyRetryShown({ error: null, loading: false }), false);
  assert.equal(historyRetryShown({ error: "x", loading: true }), false, "a load is running");
});

test("L7: the unused uiDateLocale is gone", () => {
  assert.equal("uiDateLocale" in uiText, false);
});
