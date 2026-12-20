import assert from "node:assert/strict";
import { test } from "node:test";
import { sameOutlineRow } from "@/app/admin/outline";
import { editorShellSource } from "./test-fixtures/editor-shell-source";

/**
 * A keystroke must not redraw the whole editor frame (audit 37, A-8): the outline's rows, the menubar and the
 * missing-media walk follow only what they show.
 */

const noop = () => {};
const itemsFor = () => [];
const handlersFor = () => ({
  onPointerDown: noop,
  onPointerMove: noop,
  onPointerUp: noop,
  onPointerCancel: noop,
  onLostPointerCapture: noop,
  onClickCapture: noop,
});
const row = {
  sectionKey: "k1",
  index: 0,
  label: "Κεντρική εικόνα — Καλώς ήρθατε",
  current: false,
  hidden: false,
  locked: false,
  dragged: false,
  handleStyle: { cursor: "grab" },
  itemsFor,
  handlersFor,
  onChoose: noop,
  onInsert: noop,
};

test("an outline row is drawn again only when what it shows changed", () => {
  assert.equal(sameOutlineRow(row, { ...row, handleStyle: { cursor: "grab" } }), true, "a new style object with the same look");
  for (const change of [
    { label: "Κεντρική εικόνα — Καλώς ήρθατε!" },
    { current: true },
    { hidden: true },
    { index: 1 },
    { locked: true },
    { dragged: true },
    { handleStyle: { cursor: "grabbing" } },
  ]) {
    assert.equal(sameOutlineRow(row, { ...row, ...change }), false, JSON.stringify(change));
  }
});

test("«Περισσότερα» and the media walk do not follow every keystroke", () => {
  const shell = editorShellSource();
  // The menu's items are built only while it is open (plan 62 Phase 5: the menubar became «Περισσότερα»).
  assert.match(shell, /const items = \(\) => \{\s+const menus = editorMenus\(facts\);/);
  assert.match(shell, /<MenuButton [^>]*items=\{items\}/);
  // The menu gets plain facts and stable callbacks — never the document itself.
  const props = shell.slice(shell.indexOf("export interface EditorMenuFacts"), shell.indexOf("export function editorMenus"));
  assert.ok(props.length > 0, "the facts' interface is found");
  assert.doesNotMatch(props, /\bcontent\b|Content\b/);
  assert.match(shell, /const deferredContent = useDeferredValue\(content\);\s+const missingMedia = useMemo\(\(\) => findMissingMediaRefs\(deferredContent, knownMediaPaths\)/);
});

