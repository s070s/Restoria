import assert from "node:assert/strict";
import { test } from "node:test";
import { elementRemovedText, imageFrameProps, imageSrcProps } from "@/app/admin/animations-behaviors";
import { sourceText } from "./test-fixtures/spec-harness";

test("freeform texts, labels and image descriptions are edited in ΕΛ and EN; the gallery is the photo list (FREE-3, FREE-6)", () => {
  const editor = sourceText("src/app/admin/animations-behaviors.tsx");
  for (const path of ["text", "label", "alt"]) {
    assert.match(editor, new RegExp(`<LocalizedField\\s+path="elements\\.props\\.${path}"`), path);
  }
  assert.match(editor, /<GalleryImagesField images=\{el\.props\.images\}/);
  assert.match(editor, /<LinkTargetField/);
  const fields = sourceText("src/app/admin/freeform-fields.tsx");
  assert.match(fields, /<ObjectListField path="elements\.props\.images" field=\{GALLERY_FIELD\}/);
  assert.match(fields, /bulkMedia: "src"/);
});

test("with no hidden block yet, the pop-up field points to the «Κοινές ενότητες» tab (FREE-10)", () => {
  const editor = sourceText("src/app/admin/animations-behaviors.tsx");
  assert.match(editor, /«κρυφή» στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»/);
  assert.doesNotMatch(editor, /«κρυφή» παραπάνω/);
});

test("removing a freeform element is one undoable step with an «Αναίρεση» notice, on a page and in a block", () => {
  assert.equal(elementRemovedText(1, "image"), "Το στοιχείο 2 («Εικόνα») αφαιρέθηκε.");
  const editor = sourceText("src/app/admin/animations-behaviors.tsx");
  assert.match(editor, /onCommit\(next, elementRemovedText\(index, elements\[index\]\.type\)\);/);
  const pages = sourceText("src/app/admin/tab-pages.tsx");
  assert.match(pages, /onCommitProps=\{\(props, text\) => commit\(updateSectionPropsByKey\(content, activePage\.slug, selectedKey, \(\) => props\), text\)\}/);
  assert.match(pages, /onChange=\{onProps\} onCommit=\{onCommitProps\}/);
  assert.match(sourceText("src/app/admin/blocks-library.tsx"), /onCommit=\{onCommit \? \(props, text\) => onCommit\(activeBlockId, \{ \.\.\.active, props \}, text\) : undefined\}/);
  assert.match(sourceText("src/app/admin/tab-blocks.tsx"), /onCommit=\{onCommitBlock\}/);
});

test("a position field stores a whole number inside its limits, null when emptied, nothing while half-typed (FREE-5)", () => {
  // The typing rules are those of every number box (`typingNumber`, tested in number-draft.test.ts); here: the box takes the layout limits and means «not set» when emptied.
  const editor = sourceText("src/app/admin/animations-behaviors.tsx");
  assert.match(editor, /min=\{LAYOUT_LIMITS\[key\]\.min\}/);
  assert.match(editor, /max=\{LAYOUT_LIMITS\[key\]\.max\}/);
  assert.match(editor, /onEmpty=\{\(\) => updateOverride\(index, \{ \[key\]: null \}\)\}/);
  assert.match(editor, /useNumberDraft\(/);
});

test("a freeform picture's frame: «free» is stored, null deletes the key, and clearing the picture removes it in the same write", () => {
  const props = { src: "content/media/a.png", alt: { el: "Α" } };
  assert.deepEqual(imageFrameProps(props, "free"), { ...props, srcFrame: "free" });
  assert.deepEqual(imageFrameProps(props, "plain"), { ...props, srcFrame: "plain" });
  assert.deepEqual(imageFrameProps({ ...props, srcFrame: "free" }, null), props, "«Με πλαίσιο» is the absence of the key");
  assert.deepEqual(imageSrcProps({ ...props, srcFrame: "free" }, null), { src: "", alt: { el: "Α" } }, "no srcFrame is left behind");
  assert.deepEqual(imageSrcProps({ ...props, srcFrame: "free" }, "content/media/b.png"), { ...props, src: "content/media/b.png", srcFrame: "free" }, "another picture keeps the choice");
  // The picker is wired to those two writes.
  const editor = sourceText("src/app/admin/animations-behaviors.tsx");
  assert.match(editor, /onChange=\{\(src\) => update\(index, \{ props: imageSrcProps\(el\.props, src\) \}\)\}/);
  assert.match(editor, /onChange: \(next\) => update\(index, \{ props: imageFrameProps\(el\.props, next\) \}\),/);
});

test("the position fields fit their card: border-box inputs, shrinkable items (FREE-8)", () => {
  const styles = sourceText("src/app/admin/admin-styles.ts");
  assert.match(styles, /\.element-layout-fields \.field \{ flex: 1 1 80px; min-width: 0; \}/);
  assert.match(styles, /\.element-layout-fields input\[type="number"\] \{ width: 100%; box-sizing: border-box; \}/);
});
