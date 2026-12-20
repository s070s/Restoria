import assert from "node:assert/strict";
import { test } from "node:test";
import { type ComponentProps, createElement } from "react";
import { MediaPathField } from "@/app/admin/field-kit";
import { MediaProvider } from "@/app/admin/media-context";
import { saveCropAndChoose, type UploadFiles } from "@/app/admin/media-library";
import type { CropResult } from "@/app/admin/media-crop-editor";
import { editedMediaPath } from "./staged-media-paths";
import { originalMediaUrl, sizedMediaUrl, THUMB_WIDTH } from "./media-thumb";
import {
  aspectCrop,
  clampCrop,
  croppableType,
  cropOutputType,
  cropPixels,
  dragCrop,
  FULL_CROP,
  MIN_CROP_SIZE,
  previewScale,
  rotatedSize,
  setCropValue,
  type CropRect,
} from "./editor-crop";
import { leavingNumber, typingNumber } from "./number-draft";
import { editorHtml, sourceText } from "./test-fixtures/spec-harness";
import { ENGLISH } from "./ui-text/english";

/** `actual` with every side rounded away from floating-point noise. */
function rounded(rect: CropRect): CropRect {
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  return { x: round(rect.x), y: round(rect.y), w: round(rect.w), h: round(rect.h) };
}

const BOX: CropRect = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };

test("a corner dragged past the image's edge stops there; the opposite edges stay put", () => {
  // The audit's case: top-left dragged 0.5 to the left used to push the right edge from 0.70 to 0.90.
  assert.deepEqual(rounded(dragCrop(BOX, "nw", -0.5, 0)), { x: 0, y: 0.2, w: 0.7, h: 0.5 });
  assert.deepEqual(rounded(dragCrop(BOX, "nw", 0, -0.5)), { x: 0.2, y: 0, w: 0.5, h: 0.7 });
  assert.deepEqual(rounded(dragCrop(BOX, "se", 0.9, 0.9)), { x: 0.2, y: 0.2, w: 0.8, h: 0.8 });
  assert.deepEqual(rounded(dragCrop(BOX, "ne", 0.9, -0.9)), { x: 0.2, y: 0, w: 0.8, h: 0.7 });
  assert.deepEqual(rounded(dragCrop(BOX, "sw", -0.9, 0.9)), { x: 0, y: 0.2, w: 0.7, h: 0.8 });
});

test("a corner dragged past the opposite corner stops at the smallest box, without shoving it", () => {
  // It used to shove the whole box right (the right edge from 0.70 to 0.82).
  assert.deepEqual(rounded(dragCrop(BOX, "nw", 0.8, 0.8)), { x: 0.68, y: 0.68, w: MIN_CROP_SIZE, h: MIN_CROP_SIZE });
  assert.deepEqual(rounded(dragCrop(BOX, "se", -0.8, -0.8)), { x: 0.2, y: 0.2, w: MIN_CROP_SIZE, h: MIN_CROP_SIZE });
});

test("moving the box keeps its size and stops at the image's edges", () => {
  assert.deepEqual(rounded(dragCrop(BOX, "move", 0.1, -0.1)), { x: 0.3, y: 0.1, w: 0.5, h: 0.5 });
  assert.deepEqual(rounded(dragCrop(BOX, "move", 0.9, -0.9)), { x: 0.5, y: 0, w: 0.5, h: 0.5 });
});

test("the percentage boxes: a position stops where the box fits, a size stops at the edge without moving the box", () => {
  assert.deepEqual(rounded(setCropValue(BOX, "x", 0.9)), { x: 0.5, y: 0.2, w: 0.5, h: 0.5 });
  assert.deepEqual(rounded(setCropValue(BOX, "w", 0.95)), { x: 0.2, y: 0.2, w: 0.8, h: 0.5 });
  assert.deepEqual(rounded(setCropValue(BOX, "h", 0)), { x: 0.2, y: 0.2, w: 0.5, h: MIN_CROP_SIZE });
  assert.deepEqual(rounded(setCropValue(BOX, "y", -1)), { x: 0.2, y: 0, w: 0.5, h: 0.5 });
  // A box can be emptied and retyped: «» and «5» wait (5 is applied only when the box is left), «50» is taken.
  const bounds = { min: MIN_CROP_SIZE * 100, max: 100 };
  assert.deepEqual(typingNumber("", false, bounds), { kind: "empty" });
  assert.equal(typingNumber("1", false, bounds).kind, "wait", "a «1» is below the smallest size");
  assert.deepEqual(typingNumber("50", false, bounds), { kind: "store", value: 50 });
  assert.equal(leavingNumber("1", false, bounds).store, MIN_CROP_SIZE * 100, "leaving the box moves it inside the range");
  assert.match(sourceText("src/app/admin/media-crop-editor.tsx"), /<DraftNumberInput\s+label=\{ui\(label\)\}\s+bounds=\{bounds\}\s+commitOnLeave/);
});

test("aspect buttons centre the biggest box of that ratio; «Ελεύθερο» takes the whole image", () => {
  assert.deepEqual(aspectCrop(null, 400, 300), FULL_CROP);
  assert.deepEqual(rounded(aspectCrop(1, 400, 200)), { x: 0.25, y: 0, w: 0.5, h: 1 });
  assert.deepEqual(rounded(aspectCrop(16 / 9, 400, 400)), { x: 0, y: 0.21875, w: 1, h: 0.5625 });
  assert.deepEqual(clampCrop({ x: -1, y: 2, w: 0, h: 3 }), { x: 0, y: 0, w: MIN_CROP_SIZE, h: 1 });
});

test("rotation, preview size and saved pixels", () => {
  assert.deepEqual(rotatedSize(6000, 4000, 90), { w: 4000, h: 6000 });
  assert.deepEqual(rotatedSize(6000, 4000, 180), { w: 6000, h: 4000 });
  assert.equal(previewScale(6000, 4000), 0.16, "a 24 MP photo is previewed at 960 px, never at full size");
  assert.equal(previewScale(800, 600), 1, "a small image is never scaled up");
  assert.deepEqual(cropPixels(FULL_CROP, { w: 640, h: 480 }), { sx: 0, sy: 0, sw: 640, sh: 480 });
  assert.deepEqual(cropPixels({ x: 0.5, y: 0.5, w: 0.02, h: 0.02 }, { w: 10, h: 10 }), { sx: 5, sy: 5, sw: 1, sh: 1 });
  assert.deepEqual(cropPixels({ x: 0.995, y: 0, w: 0.005, h: 1 }, { w: 100, h: 100 }), { sx: 99, sy: 0, sw: 1, sh: 100 });
});

// MEDIA-14: WebP now stays WebP and a GIF is saved as a still PNG (WebP was JPEG before, and neither could be cropped).
test("the saved format: PNG and GIF become PNG, WebP stays WebP, anything else is JPEG at 0.92, encoded once", () => {
  assert.equal(cropOutputType("image/png"), "image/png");
  assert.equal(cropOutputType("image/gif"), "image/png");
  assert.equal(cropOutputType("image/jpeg"), "image/jpeg");
  assert.equal(cropOutputType("image/webp"), "image/webp");
  const source = sourceText("src/app/admin/media-crop-editor.tsx");
  assert.doesNotMatch(source, /toDataURL/, "no full-size base64 encode on open, rotate or save");
  assert.match(source, /canvasBlob\(canvas, requestedType, CROP_JPEG_QUALITY\)/);
});

test("the crop editor opens JPEG, PNG, WebP and GIF files, by extension, and nothing else (MEDIA-14)", () => {
  assert.equal(croppableType("content/media/a.JPG"), "image/jpeg");
  assert.equal(croppableType("content/media/a.jpeg"), "image/jpeg");
  assert.equal(croppableType("content/media/a.png"), "image/png");
  assert.equal(croppableType("content/media/a.webp"), "image/webp");
  assert.equal(croppableType("content/media/a.gif"), "image/gif");
  for (const path of ["content/media/a.svg", "content/media/icons/favicon.ico", "content/media/a.avif", "content/media/noext"]) {
    assert.equal(croppableType(path), null, path);
  }
});

test("MEDIA-08: a corner dragged with a kept shape keeps its ratio, and the opposite corner stays", () => {
  // An 800×600 image, 1:1 chosen: the biggest centred square is 0.75 wide and the whole height.
  const square: CropRect = aspectCrop(1, 800, 600);
  const lock = { ratio: 1, imageWidth: 800, imageHeight: 600 };
  const pixels = (rect: CropRect) => ({ w: rect.w * 800, h: rect.h * 600 });
  // The audit's drag: the bottom-right handle up and left.
  const dragged = dragCrop(square, "se", -0.2, -0.2, lock);
  assert.ok(Math.abs(pixels(dragged).w - pixels(dragged).h) < 1e-6, "still square");
  assert.ok(dragged.w < square.w, "smaller");
  assert.deepEqual({ x: rounded(dragged).x, y: rounded(dragged).y }, { x: rounded(square).x, y: rounded(square).y }, "the top-left corner stays");
  // Dragging out is stopped by the image's edge, the shape unchanged.
  const grown = dragCrop(dragged, "se", 0.9, 0.9, lock);
  assert.ok(grown.x + grown.w <= 1 + 1e-9 && grown.y + grown.h <= 1 + 1e-9);
  assert.ok(Math.abs(pixels(grown).w - pixels(grown).h) < 1e-6);
  // The other corners keep their opposite corner too.
  const nw = dragCrop(square, "nw", 0.1, 0.1, lock);
  assert.ok(Math.abs(nw.x + nw.w - (square.x + square.w)) < 1e-9 && Math.abs(nw.y + nw.h - (square.y + square.h)) < 1e-9);
  // 16:9: a huge inward drag never goes under the smallest side.
  const wide = dragCrop(aspectCrop(16 / 9, 800, 600), "se", -5, -5, { ratio: 16 / 9, imageWidth: 800, imageHeight: 600 });
  assert.ok(wide.w >= MIN_CROP_SIZE - 1e-9 && wide.h >= MIN_CROP_SIZE - 1e-9);
  // No lock: the free drag as before.
  assert.deepEqual(rounded(dragCrop(BOX, "se", 0.9, 0.9, null)), rounded(dragCrop(BOX, "se", 0.9, 0.9)));
});

test("«Αποθήκευση ως νέα εικόνα» stays disabled until the save has finished", () => {
  const source = sourceText("src/app/admin/media-crop-editor.tsx");
  assert.match(source, /await onSave\(result\);/);
  assert.match(source, /onSave: \(result: CropResult\) => void \| Promise<void>;/);
  assert.match(source, /disabled=\{!image \|\| saving\}/);
});

test("a drag ends however the pointer goes: let go, taken over by the browser, or capture lost", () => {
  const source = sourceText("src/app/admin/media-crop-editor.tsx");
  for (const handler of ["onPointerUp", "onPointerCancel", "onLostPointerCapture"]) assert.ok(source.includes(`${handler}={endDrag}`), handler);
  const styles = sourceText("src/app/admin/admin-styles.ts");
  assert.match(styles, /\n\.crop-box \{.*touch-action: none; \}\n/);
  assert.match(styles, /@media \(pointer: coarse\) \{[^@]*\.crop-handle \{ width: 32px; height: 32px; \}/);
});

// UXF2-B4-F: the crop starts from the photo field, and the new file goes into the field.

const FIELD_SOURCE = "content/media/hero/portrait.jpg";
const FIELD_LIBRARY = [
  { path: FIELD_SOURCE, url: "/restoria/sites/dr-a/media/hero/portrait.jpg" },
  { path: "content/media/logo.svg", url: "/restoria/sites/dr-a/media/logo.svg" },
];

function cropField(value: string | null, upload: UploadFiles | null): string {
  const field = createElement(MediaPathField, { path: "identity.logo", value, onChange: () => {} });
  const library = { committed: FIELD_LIBRARY, upload } as unknown as ComponentProps<typeof MediaProvider>;
  return editorHtml(createElement(MediaProvider, library, field));
}

const FAKE_RESULT: CropResult = { dataUrl: "data:image/jpeg;base64,AAAA", mimeType: "image/jpeg", width: 10, height: 10, sizeBytes: 4 };

test("a crop made from the field writes a new file and chooses it; the original path stays in the list", async () => {
  const written: string[] = [];
  const chosen: string[] = [];
  const taken = new Set([FIELD_SOURCE]);
  const upload: UploadFiles = async (files) => {
    written.push(...files.map((file) => file.path));
    return { written: files.length, failure: null };
  };
  const failure = await saveCropAndChoose(FIELD_SOURCE, FAKE_RESULT, taken, upload, (path) => chosen.push(path));
  const expected = editedMediaPath(FIELD_SOURCE, "image/jpeg", taken);
  assert.equal(failure, null);
  assert.deepEqual(written, [expected]);
  assert.deepEqual(chosen, [expected], "the field's value becomes the new file, in one change");
  assert.notEqual(expected, FIELD_SOURCE);
  assert.ok(!written.includes(FIELD_SOURCE), "the original is never written over");
});

test("a crop that could not be written is said and chooses nothing", async () => {
  const chosen: string[] = [];
  const upload: UploadFiles = async () => ({ written: 0, failure: "Δεν αποθηκεύτηκε." });
  const failure = await saveCropAndChoose(FIELD_SOURCE, FAKE_RESULT, new Set([FIELD_SOURCE]), upload, (path) => chosen.push(path));
  assert.equal(failure, "Δεν αποθηκεύτηκε.");
  assert.deepEqual(chosen, []);
});

test("originalMediaUrl undoes sizedMediaUrl: the editor opens the full-size photo, not the small copy", () => {
  const local = "/restoria/sites/dr-a/media/hero/portrait.jpg";
  assert.equal(originalMediaUrl(sizedMediaUrl(local, THUMB_WIDTH)), local);
  assert.equal(originalMediaUrl(local), local);
  assert.equal(originalMediaUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
});

test("UXF2-B8-D B8-37: a photo that does not load says what to do next; its English entry follows", () => {
  // The review: the editor is a panel whose way out is «Άκυρο», so the sentence names that button, not a window.
  const message = "Η εικόνα δεν φορτώθηκε. Πατήστε «Άκυρο» και δοκιμάστε ξανά.";
  const source = sourceText("src/app/admin/media-crop-editor.tsx");
  assert.ok(source.includes(`ui("${message}")`), "the crop editor draws it");
  assert.ok(source.includes('{ui("Άκυρο")}'), "the button the sentence names is the editor's own");
  assert.equal(ENGLISH[message], "The image did not load. Press “Cancel” and try again.");
});

test("the photo field offers «Περικοπή / περιστροφή…» for a croppable photo of a site that can write", () => {
  const upload: UploadFiles = async () => ({ written: 0, failure: null });
  assert.match(cropField(FIELD_SOURCE, upload), />Περικοπή \/ περιστροφή…</);
  assert.doesNotMatch(cropField(FIELD_SOURCE, null), /Περικοπή \/ περιστροφή/, "a read-only site writes nothing");
  assert.doesNotMatch(cropField("content/media/logo.svg", upload), /Περικοπή \/ περιστροφή/, "an SVG cannot be cropped");
  assert.doesNotMatch(cropField(null, upload), /Περικοπή \/ περιστροφή/, "no photo chosen");
  assert.doesNotMatch(cropField("content/media/missing.jpg", upload), /Περικοπή \/ περιστροφή/, "a file the library does not hold");
});

test("the crop opened from a field saves with «Αποθήκευση και χρήση»; the library's keeps «Αποθήκευση ως νέα εικόνα»", () => {
  const editor = sourceText("src/app/admin/media-crop-editor.tsx");
  assert.match(editor, /saveLabel = "Αποθήκευση ως νέα εικόνα"/);
  const field = sourceText("src/app/admin/field-kit.tsx");
  assert.match(field, /saveLabel="Αποθήκευση και χρήση"/);
  assert.match(field, /Η νέα εικόνα μπήκε στο πεδίο· η αρχική μένει στα «Πολυμέσα»\./);
});

// UXF3-C (C2-04, C2-05, C2-06): the crop editor's loading line, shapes, box names and rotate notice.
test("UXF3-C: the crop editor offers a portrait shape, names the boxes from where they count, and says when a rotation starts over", () => {
  const source = sourceText("src/app/admin/media-crop-editor.tsx");
  assert.match(source, /\{ label: "3:4", ratio: 3 \/ 4 \}/);
  assert.ok(source.indexOf('label: "4:3"') < source.indexOf('label: "3:4"'), "3:4 follows 4:3");
  assert.doesNotMatch(source, /label: "[XY] %"/);
  assert.match(source, /label: "Από αριστερά %"/);
  assert.match(source, /label: "Από πάνω %"/);
  // «Φόρτωση…» only while nothing failed: a failed load already says so above.
  assert.match(source, /error === null \? \(\s*<p className="field-desc">\{ui\("Φόρτωση…"\)\}<\/p>/);
  assert.match(source, /role="status"/);
  assert.match(source, /Η περικοπή ξεκίνησε από την αρχή\./);
  assert.match(source.slice(source.indexOf("function rotateBy"), source.indexOf("function applyAspect")), /setResetNotice\(true\)/);
  assert.equal(ENGLISH["Από αριστερά %"], "From left %");
  assert.equal(ENGLISH["Από πάνω %"], "From top %");
  assert.equal(ENGLISH["Η περικοπή ξεκίνησε από την αρχή."], "The crop was reset.");
  assert.match(sourceText("src/app/admin/admin-styles.ts"), /\.crop-handle \{ position: absolute; width: 20px; height: 20px;/);
});

// UXF3-C14-W (C4-05, C4-06): a failed crop save is announced; the other silent status lines get live regions. The regions
// are in the page before their text (a live region inserted together with its text is often not read).
test("UXF3-C14-W: a failed crop save is an alert; the contrast banner, the new-copy mark and the animation warnings are status lines", () => {
  assert.match(sourceText("src/app/admin/media-crop-editor.tsx"), /<p role="alert" className=\{error \? "save-status save-status-error" : "visually-hidden"\}>\s*\{error \?\? ""\}/);
  const style = sourceText("src/app/admin/style-editor.tsx");
  assert.match(style, /<p role="status" className=\{failing \? "save-status save-status-error" : "save-status save-status-ok"\}>/);
  assert.doesNotMatch(style, /if \(failures\.length === 0\) \{\s*return/, "the banner keeps one status line for both states");
  assert.match(sourceText("src/app/admin/media-library.tsx"), /<p role="status" className="save-status save-status-ok">\{ui\("✓ Νέα εικόνα"\)\}<\/p>/);
  const animation = sourceText("src/app/admin/animation-panel.tsx");
  assert.match(animation, /<div role="status" className=\{warnings === null \? "visually-hidden" : undefined\}>\s*\{warnings\}/);
  assert.match(animation, /<ul className="admin-anim-warnings">/, "the list keeps its list role");
});
