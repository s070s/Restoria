import assert from "node:assert/strict";
import { test } from "node:test";
import { closePageSettings, keepPageSettingsFor, openPageSettings, snapshot } from "@/app/admin/panels/page-settings-state";
import { sourceText } from "@/lib/test-fixtures/spec-harness";

/**
 * The page settings the inspector shows (plan 62 Phase 5) are one module value; leaving the page they belong to, or
 * the editor, must not leave them open for the day the page is chosen again (EDITOR-PANELS-11).
 */

test("settings open for a page close when the editor stands on another page, and stay closed on return", () => {
  closePageSettings();
  openPageSettings("home");
  keepPageSettingsFor("home");
  assert.equal(snapshot(), "home", "the page they belong to keeps them");
  keepPageSettingsFor("about");
  assert.equal(snapshot(), null, "another page is chosen: they close");
  keepPageSettingsFor("home");
  assert.equal(snapshot(), null, "back on the first page they stay closed");
});

test("settings opened for the page being chosen survive the choice, and a page that is gone closes them", () => {
  closePageSettings();
  openPageSettings("about");
  keepPageSettingsFor("about");
  assert.equal(snapshot(), "about");
  keepPageSettingsFor(null);
  assert.equal(snapshot(), null);
});

test("the inspector applies the rule when its page changes and the shell closes the settings when the editor goes away", () => {
  const inspector = sourceText("src/app/admin/panels/section-inspector.tsx");
  assert.match(inspector, /useEffect\(\(\) => keepPageSettingsFor\(activeSlug\), \[activeSlug\]\);/);
  assert.doesNotMatch(inspector, /useEffect\(\(\) => closePageSettings, \[\]\);/, "a language switch redraws the inspector and must not close the settings");
  const shell = sourceText("src/app/admin/editor-shell.tsx");
  assert.match(shell, /useEffect\(\(\) => closePageSettings, \[\]\);/);
});
