import assert from "node:assert/strict";
import { test } from "node:test";
import { renameMediaEverywhere, rewriteMediaRefsInHistory } from "@/app/admin/media-rename";
import { UndoHistory, type UndoTimers } from "@/app/admin/undo-stack";
import { collectMediaRefs } from "@/lib/media-refs";
import { sourceText } from "@/lib/test-fixtures/spec-harness";

/**
 * UXF-05 review M2: renaming a photo is ONE undoable step that never leaves the site pointing at a missing file. The
 * real `UndoHistory` and the real hand-over the editor uses (`media-rename.ts`), not a pure plan nobody calls.
 */

const OLD = "content/media/uploads/logo.png";
const NEW = "content/media/uploads/brand.png";

type Doc = { title: string; identity: { logo: string | null }; pages: { slug: string; photo: string | null }[] };

const START: Doc = { title: "A", identity: { logo: OLD }, pages: [{ slug: "home", photo: OLD }] };

function history(initial: Doc) {
  const pending: (() => void)[] = [];
  const timers: UndoTimers = { set: (fn) => pending.push(fn), clear: () => undefined };
  const instance = new UndoHistory<Doc>(initial, () => undefined, timers);
  return { instance, settle: () => instance.settleBurst() };
}

/** Every document the history can reach with Ctrl+Z / Ctrl+Shift+Z, the live one first. */
function reachable(instance: UndoHistory<Doc>): Doc[] {
  const documents = [instance.view().content];
  while (instance.view().canUndo) {
    instance.undo();
    documents.push(instance.view().content);
  }
  return documents;
}

test("a rename rewrites the live document AND every undo step, so Ctrl+Z never brings back the missing old name", () => {
  const { instance, settle } = history(START);
  instance.set((doc) => ({ ...doc, title: "B" }));
  settle();
  instance.set((doc) => ({ ...doc, title: "C" }));
  settle();
  const saved: Doc[] = [];
  const done = rewriteMediaRefsInHistory(instance, async (doc) => { saved.push(doc); return true; }, OLD, NEW);
  assert.equal(instance.view().content.identity.logo, NEW);
  const documents = reachable(instance);
  assert.equal(documents.length, 3, "the rename added no step of its own");
  for (const doc of documents) assert.deepEqual(collectMediaRefs(doc), [NEW], `titled «${doc.title}»`);
  assert.deepEqual(documents.map((doc) => doc.title), ["C", "B", "A"], "the text edits are still undone one by one");
  return done;
});

test("an edit still in its pause is rewritten too (undo goes back to the state before it, with the new name)", async () => {
  const { instance } = history(START);
  instance.set((doc) => ({ ...doc, title: "typing" }));
  await rewriteMediaRefsInHistory(instance, async () => true, OLD, NEW);
  instance.undo();
  assert.equal(instance.view().content.title, "A");
  assert.deepEqual(collectMediaRefs(instance.view().content), [NEW]);
  instance.redo();
  assert.deepEqual(collectMediaRefs(instance.view().content), [NEW], "redo too");
});

test("the rewritten document is saved at once, and what is saved never holds the old name", async () => {
  const { instance } = history(START);
  const saved: Doc[] = [];
  await rewriteMediaRefsInHistory(instance, async (doc) => { saved.push(doc); return true; }, OLD, NEW);
  assert.equal(saved.length, 1);
  assert.equal(saved[0], instance.view().content, "the very document the editor shows, so it is not dirty again");
  assert.deepEqual(collectMediaRefs(saved[0]), [NEW]);
});

test("a photo no document uses changes nothing and saves nothing", async () => {
  const { instance } = history({ title: "A", identity: { logo: null }, pages: [] });
  let saves = 0;
  await rewriteMediaRefsInHistory(instance, async () => { saves += 1; return true; }, OLD, NEW);
  assert.equal(saves, 0);
  assert.equal(instance.view().canUndo, false);
});

test("renameMediaEverywhere moves the references only after the file moved, and not at all when the file could not move", async () => {
  const refusedCalls: string[] = [];
  const refused = await renameMediaEverywhere(OLD, NEW, {
    renameFile: async () => "Υπάρχει ήδη αρχείο με αυτό το όνομα.",
    rewriteReferences: async () => { refusedCalls.push("rewrite"); },
  });
  assert.equal(refused, "Υπάρχει ήδη αρχείο με αυτό το όνομα.");
  assert.deepEqual(refusedCalls, []);
  const calls: string[] = [];
  const worked = await renameMediaEverywhere(OLD, NEW, {
    renameFile: async () => { calls.push("file"); return null; },
    rewriteReferences: async (from, to) => { calls.push(`rewrite ${from} ${to}`); },
  });
  assert.equal(worked, null);
  assert.deepEqual(calls, ["file", `rewrite ${OLD} ${NEW}`]);
});

// The editor's own wiring (no browser here): the Media tab goes through this flow, never through a plain `setContent`.
test("the Media tab renames through the shared flow and saves before it deletes; the shell hands it the real history", () => {
  const tab = sourceText("src/app/admin/tab-media.tsx");
  assert.match(tab, /renameMediaEverywhere\(path, renamed\.newPath, \{ renameFile: onRename, rewriteReferences: renameMediaReferences \}\)/);
  assert.doesNotMatch(tab, /setContent\(/, "a plain edit would leave the undo steps with the old name");
  assert.ok(tab.indexOf("await saveNow()") > 0 && tab.indexOf("await saveNow()") < tab.indexOf("await onDelete(path)"), "the pending save goes first");
  const shell = sourceText("src/app/admin/editor-shell.tsx");
  assert.match(shell, /rewriteMediaRefsInHistory\(\{ rewriteAll \}, \(doc\) => controller\.save\("manual", doc\), path, newPath\)/);
});
