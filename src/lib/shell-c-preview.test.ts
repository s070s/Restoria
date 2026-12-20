import assert from "node:assert/strict";
import { test } from "node:test";
import { previewPaused } from "@/app/admin/editor-context";
import { editorShellSource } from "@/lib/test-fixtures/editor-shell-source";

/**
 * Batch shell-c of RS-AUDIT-COMPONENTS (EDITOR-SHELL-08, EDITOR-SHELL-14): the live preview pauses behind a phone's settings sheet; the shell's header names how AdminApp loads it. This file sits in `src/lib/` because that is
 * where the `npm test` globs run it.
 */

test("EDITOR-SHELL-08: the preview pauses on a phone while a settings sheet covers it, and the shell passes that", () => {
  assert.equal(previewPaused(true, "site"), true);
  assert.equal(previewPaused(true, "pages"), false);
  assert.equal(previewPaused(false, "site"), false, "a wider screen still shows the frame beside the sheet");
  assert.doesNotMatch(editorShellSource(), /paused=\{false\}/);
  assert.doesNotMatch(editorShellSource(), /Loaded by `AdminApp` with `next\/dynamic`/, "EDITOR-SHELL-14: AdminApp imports the shell with import()");
  assert.match(editorShellSource(), /paused=\{previewPaused\(isPhone, panes\.tab\)\}/);
});
