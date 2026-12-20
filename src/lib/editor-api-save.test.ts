import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/**
 * UXF-12 (review L8): `EditorApi.replaceDocument` and `undo` are followed by `flush()` at once (the list's «Άδειασμα όλων»
 * and its «Αναίρεση»). The persistence controller learns the document from an effect after the render, so the api tells
 * it first: the save then sends the new document whatever the order of React's passes (as UXF-05's rename does).
 */

const shell = readFileSync("src/app/admin/editor-shell.tsx", "utf8");
const api = shell.slice(shell.indexOf("const editorApi"), shell.indexOf("const dirtyNow"));

test("UXF-12 L8: replaceDocument tells the persistence controller before it changes the editor's state", () => {
  const member = /replaceDocument: \(next\) => \{([^}]*)\}/.exec(api)?.[1] ?? "";
  const told = member.indexOf("controller.setDoc(");
  const stepped = member.indexOf("setContentStep(");
  assert.ok(told >= 0 && stepped >= 0, member);
  assert.ok(told < stepped, "the controller first");
});

test("UXF-12 L8: undo hands the restored document to the persistence controller", () => {
  const member = /undo: \(\) => \{([^}]*)\}/.exec(api)?.[1] ?? "";
  assert.match(member, /controller\.setDoc\(/);
});
