import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { PAGE_KIND_HINT, PageDialog } from "@/app/admin/page-settings";
import { PAGE_KINDS } from "./page-kinds";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "./test-fixtures/spec-harness";
import { EN } from "./ui-text/en/admin";

/** The hint under «Τύπος σελίδας» (UXF2-B4-K): it names what each type starts with, as `PAGE_KINDS` seeds it. */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

const visibleTypes = (kind: keyof typeof PAGE_KINDS) =>
  PAGE_KINDS[kind]
    .seed("Τίτλος")
    .filter((section) => !("hidden" in section && section.hidden))
    .map((section) => ("type" in section ? section.type : ""));

/** «Νέα σελίδα» as the server renders it. */
function newPageDialog(): string {
  return editorHtml(createElement(PageDialog, { content: DOCTOR, request: { kind: "add" }, onSubmit: () => undefined, onClose: () => undefined }), {
    readOnly: false,
  });
}

test("the page type select is described by the hint paragraph drawn under it", () => {
  const html = newPageDialog();
  const select = html.match(/<select [^>]*aria-describedby="([^"]+)"[^>]*><option value="text"[^>]*>Κείμενο<\/option>/);
  assert.ok(select, "the «Τύπος σελίδας» select names a description");
  const hint = html.match(/<p id="([^"]+)" class="admin-dialog-hint">([^<]+)<\/p>/);
  assert.ok(hint, "a hint paragraph is drawn");
  assert.equal(select[1], hint[1], "the select is described by that paragraph");
  assert.equal(hint[2], PAGE_KIND_HINT);
});

test("the hint names what «Πολυμέσα» starts with: the YouTube videos and the podcast episodes, not the hidden sections", () => {
  assert.deepEqual(visibleTypes("media"), ["video-list", "episode-list"]);
  assert.match(PAGE_KIND_HINT, /Πολυμέσα: βίντεο από το YouTube και επεισόδια podcast\./);
  assert.doesNotMatch(PAGE_KIND_HINT, /ηχητικ|Ακολουθήστε/);
});

test("the hint names what «Κείμενο» starts with: one free-text section", () => {
  assert.deepEqual(visibleTypes("text"), ["prose"]);
  assert.match(PAGE_KIND_HINT, /Κείμενο: ένας τίτλος και ελεύθερο κείμενο\./);
});

test("the hint has its English text", () => {
  assert.equal(EN[PAGE_KIND_HINT], "Text: a heading and free text. Media: YouTube videos and podcast episodes.");
});
