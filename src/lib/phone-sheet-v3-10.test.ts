import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SETTINGS_PANEL_QUERY, SETTINGS_PANEL_WIDTH, SETTINGS_PANEL_WIDTH_CSS, SETTINGS_PANEL_WIDTH_NARROW } from "./admin-layout";
import { sheetCarriesEditNote } from "./inspector-sheet";
import {
  CanvasOverlay,
  INLINE_HINT_RECHECK_MS,
  INLINE_HINT_SHOWN_MS,
  inlineHintStillShown,
  narrowNotePlace,
  TOOLBAR_WORDS,
} from "../app/admin/preview/preview-overlay";

function source(path: string): string {
  return readFileSync(path, "utf8");
}

test("V3-10 (B3-31): the settings panel sits beside the preview from 1100 px: 400 px wide up to 1279 px, 480 px from 1280 px", () => {
  assert.match(SETTINGS_PANEL_QUERY, /min-width: 1100px/);
  assert.match(SETTINGS_PANEL_QUERY, /min-height: 561px/, "UXF-14's height rule stays");
  assert.equal(SETTINGS_PANEL_WIDTH_NARROW, 400);
  assert.equal(SETTINGS_PANEL_WIDTH, 480);
  // The rules that really set the width: 400 px by default, 480 px from 1280 px.
  assert.match(SETTINGS_PANEL_WIDTH_CSS, /^:root \{ --settings-panel-w: 400px; \}/);
  assert.match(SETTINGS_PANEL_WIDTH_CSS, /@media \(min-width: 1280px\) \{ :root \{ --settings-panel-w: 480px; \} \}/);
});

test("V3-10 (B3-31): the panel's width and the preview's margin both read the one width variable", () => {
  const dialogs = source("src/app/admin/dialogs.tsx");
  const sheet = source("src/app/admin/panels/site-settings-sheet.tsx");
  assert.match(dialogs, /\n\$\{SETTINGS_PANEL_WIDTH_CSS\}\r?\n/, "the dialog styles draw the width rules");
  assert.match(dialogs, /width: min\(var\(\$\{SETTINGS_PANEL_WIDTH_VAR\}/);
  assert.doesNotMatch(dialogs, /width: min\(\$\{SETTINGS_PANEL_WIDTH\}px/);
  assert.match(sheet, /@media \(min-width: \$\{SETTINGS_PANEL_FROM\}px\)[^]*margin-right: var\(\$\{SETTINGS_PANEL_WIDTH_VAR\}/);
  assert.doesNotMatch(sheet, /margin-right: \$\{SETTINGS_PANEL_WIDTH\}px/);
});

test("V3-10 (B3-13): the once-only note is said by the sheet only over a bottom sheet with the phone preview, else by the preview", () => {
  // The frame: under 900 px (the parent's controls-at-top flag) the sheet takes it.
  assert.equal(narrowNotePlace(true), "sheet");
  assert.equal(narrowNotePlace(false), "preview");
  // The sheet: a bottom sheet over a phone-width preview on a site that can be written.
  assert.equal(sheetCarriesEditNote({ bottomSheet: true, phoneFrame: true, readOnly: false, hasInlineText: true }), true);
  assert.equal(sheetCarriesEditNote({ bottomSheet: false, phoneFrame: true, readOnly: false, hasInlineText: true }), false, "a computer's window: the preview says it");
  assert.equal(sheetCarriesEditNote({ bottomSheet: true, phoneFrame: false, readOnly: false, hasInlineText: true }), false, "the computer device on a phone: text edits in place");
  assert.equal(sheetCarriesEditNote({ bottomSheet: true, phoneFrame: true, readOnly: true, hasInlineText: true }), false);
  assert.equal(sheetCarriesEditNote({ bottomSheet: true, phoneFrame: true, readOnly: false, hasInlineText: false }), false, "a section without in-place text has nothing to redirect (as the preview's rule)");
  const overlay = source("src/app/admin/preview/preview-overlay.tsx");
  assert.match(overlay, /narrowNotePlace\(document\.documentElement\.hasAttribute\("data-editor-controls-top"\)\)/);
  const inspector = source("src/app/admin/panels/section-inspector.tsx");
  assert.match(inspector, /editNoteFor=\{sheetCarriesEditNote\(\{ bottomSheet, phoneFrame, readOnly, hasInlineText \}\) \? selectedKey/);
  assert.match(inspector, /const phoneFrame = DEVICE_WIDTH\[effectiveDevice\] < INLINE_EDIT_MIN_WIDTH;/);
});

test("V3-10 (B3-12): a pick or the toolbar's «Ρυθμίσεις» in the preview says so; the inspector opens the sheet by it", () => {
  const wiring = source("src/app/admin/shell/use-preview-wiring.ts");
  assert.match(wiring, /select\(\{ key: sectionKey\(entry\), field: pick\.field, item: pick\.item, scroll: false, from: "preview",/);
  assert.match(wiring, /scroll: false, focus: true, from: "preview" \}\)/);
  assert.doesNotMatch(source("src/app/admin/shell/use-navigation.ts"), /from: "preview"/, "Ctrl K, «Μετάβαση» and the outline open it at 62 dvh");
  assert.match(source("src/app/admin/panels/section-inspector.tsx"), /openedFrom=\{selection\?\.from \?\? "panel"\}/);
  assert.doesNotMatch(source("src/app/admin/ui-kit/inspector-frame.tsx"), /activeElement/, "not guessed from the focus");
});

test("V3-10 (B3-26): the settings button shows its word; the inline hint goes after 6 s or at the first edit, not under a resting pointer", () => {
  assert.deepEqual(TOOLBAR_WORDS, ["open-settings"]);
  const html = renderToStaticMarkup(
    createElement(CanvasOverlay, {
      selected: { index: 0, label: "Κεντρική εικόνα", first: true, last: false, hasData: false, editable: true },
      field: undefined,
      onAction: () => undefined,
    }),
  ).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
  assert.match(html, /<button type="button" class="editor-toolbar-with-word" aria-label="Ρυθμίσεις ενότητας"[^>]*><svg[^]*?<\/svg><span aria-hidden="true">Ρυθμίσεις<\/span><\/button>/);
  assert.equal(html.match(/editor-toolbar-with-word/g)?.length, 1, "one button carries a word");
  assert.equal(INLINE_HINT_SHOWN_MS, 6000);
  assert.equal(INLINE_HINT_RECHECK_MS, 1000);
  assert.equal(inlineHintStillShown({ shownAt: null, now: 100, edited: false }), true, "not drawn yet: nothing has run out");
  assert.equal(inlineHintStillShown({ shownAt: 1000, now: 6999, edited: false }), true);
  assert.equal(inlineHintStillShown({ shownAt: 1000, now: 7000, edited: false }), false);
  assert.equal(inlineHintStillShown({ shownAt: 1000, now: 9000, edited: false, pointerOnHint: true }), true, "someone is reading it");
  assert.equal(inlineHintStillShown({ shownAt: 1000, now: 2000, edited: true, pointerOnHint: true }), false, "the first edit ends it");
});
