import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { ImageFrameChoice } from "@/app/admin/field-kit";
import { mediaWords } from "./media-noun";
import { editorHtml, sourceText } from "./test-fixtures/spec-harness";
import { ENGLISH } from "./ui-text/english";

// UXF3-D (C2-07, C2-08): one word for a photo in the editor, and a frame hint that is one line with the rest behind «Περισσότερα».

test("UXF3-D C2-08: the upload button, the picker and the empty-library sentence all say «φωτογραφία», never «εικόνα»", () => {
  assert.doesNotMatch(sourceText("src/app/admin/media-library.tsx"), /ui\("\+ Ανέβασμα εικόνας"\)/);
  assert.match(sourceText("src/app/admin/media-library.tsx") + sourceText("src/app/admin/media-library-parts.tsx"), /ui\("\+ Ανέβασμα φωτογραφίας"\)/);
  const kit = sourceText("src/app/admin/field-kit.tsx");
  assert.doesNotMatch(kit, /label = "Επιλογή εικόνας"/);
  assert.match(kit, /label = "Επιλογή φωτογραφίας"/);
  const palette = sourceText("src/app/admin/parts-palette.tsx");
  assert.match(palette, /της επιλογής φωτογραφίας/);
  assert.doesNotMatch(palette, /της επιλογής εικόνας/);
  assert.equal(ENGLISH["+ Ανέβασμα φωτογραφίας"], "+ Upload photo");
  assert.equal(ENGLISH["Επιλογή φωτογραφίας"], "Choose a photo");
});

test("UXF3-D C2-07: the frame choice shows one line, today's paragraph sits behind «Περισσότερα»", () => {
  const kit = sourceText("src/app/admin/field-kit.tsx");
  assert.match(kit, /Με πλαίσιο, Ελεύθερη ή Χωρίς φόντο: πώς φαίνεται η φωτογραφία στη θέση της\./);
  assert.match(kit, /<MoreHint hint=\{PHOTO_FRAME_HINT\}/);
  assert.equal(ENGLISH["Με πλαίσιο, Ελεύθερη ή Χωρίς φόντο: πώς φαίνεται η φωτογραφία στη θέση της."], "Framed, Free or No background: how the photo shows in its place.");
});

test("UXF3-D C2-07: the gallery photo's description names no file path, and the gallery description lists the types the library takes", () => {
  const specs = sourceText("src/lib/field-specs/media.ts");
  assert.doesNotMatch(specs, /content\/media\//);
  assert.match(specs, /Το αρχείο της φωτογραφίας· διαλέξτε το από τα «Πολυμέσα»\. Μια γραμμή χωρίς φωτογραφία δεν εμφανίζεται στη σελίδα\./);
  assert.match(specs, /Ταιριάζουν αρχεία JPG, PNG, WebP ή GIF/);
  assert.doesNotMatch(specs, /αρχεία \.jpg ή \.png/);
});

test("UXF3-D review: a photo's frame group is described by its one line only, not by the «Περισσότερα» button too", () => {
  const html = editorHtml(createElement(ImageFrameChoice, { noun: "photo", value: undefined, onChange: () => {} }));
  const described = html.match(/<fieldset class="field admin-frame-choice" aria-describedby="([^"]+)"/)?.[1];
  assert.ok(described, "the group names its description");
  assert.ok(html.includes(`<span id="${described}">Με πλαίσιο, Ελεύθερη ή Χωρίς φόντο: πώς φαίνεται η φωτογραφία στη θέση της.</span>`));
});

test("UXF3-D review: a photo field's picker is spoken «Επιλογή φωτογραφίας», as its button reads; the share image keeps «εικόνας»", () => {
  assert.equal(mediaWords("photo").chooseNamed("Πορτρέτο"), "Επιλογή φωτογραφίας: Πορτρέτο");
  assert.equal(mediaWords("image").chooseNamed("Εικόνα κοινοποίησης"), "Επιλογή εικόνας: Εικόνα κοινοποίησης");
  assert.equal(ENGLISH["Επιλογή φωτογραφίας: {name}"], "Choose photo: {name}");
});
