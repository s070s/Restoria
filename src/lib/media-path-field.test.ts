import assert from "node:assert/strict";
import { test } from "node:test";
import { type ComponentProps, createElement } from "react";
import { MediaPathField, MediaPicker } from "@/app/admin/field-kit";
import { MediaProvider } from "@/app/admin/media-context";
import { uploadAndChoose } from "@/app/admin/media-library";
import { MANUALS } from "@/lib/docs-map";
import { readManual } from "@/lib/test-fixtures/docs-check";
import { editorHtml, sourceText } from "@/lib/test-fixtures/spec-harness";

// An image field's thumbnail (live test 2026-10-04): only a file the media library holds gets one. A missing file's
// `/media/…` address is the published site's, so on the local editor it was a slow 404 on the wrong route.

const LIBRARY = [{ path: "content/media/logo.png", url: "/restoria/sites/dr-a/media/logo.png" }];

function fieldHtml(value: string | null, path = "identity.logo"): string {
  const field = createElement(MediaPathField, { path, value, onChange: () => {} });
  // MediaProvider types `children` as required, but react/no-children-prop forbids it in a props literal: the child goes
  // in as createElement's third argument and the props are cast (the recipe of desktop-nav.test.ts).
  const library = { committed: LIBRARY, staged: [] } as unknown as ComponentProps<typeof MediaProvider>;
  return editorHtml(createElement(MediaProvider, library, field));
}

test("an image field shows the library's own thumbnail address for a file it holds", () => {
  assert.match(fieldHtml("content/media/logo.png"), /<img src="\/restoria\/sites\/dr-a\/media\/logo\.png\?w=320"/, "a small copy (audit 37 B-2)");
});

// UXF2-B4-G (B4-19): the buttons name what the field holds.
test("the buttons of an icon, the logo and the share image say icon, logo and image; a photo field keeps «φωτογραφίας»", () => {
  const holding = (path: string) => fieldHtml("content/media/logo.png", path);
  assert.match(holding("practice.services.icon"), /Αλλαγή εικονιδίου…[\s\S]*Αφαίρεση εικονιδίου/);
  assert.match(holding("identity.logo"), /Αλλαγή λογοτύπου…[\s\S]*Αφαίρεση λογοτύπου/);
  assert.match(holding("pages.seo.ogImage"), /Αλλαγή εικόνας…[\s\S]*Αφαίρεση εικόνας/);
  assert.doesNotMatch(holding("practice.services.icon"), /φωτογραφίας/);
  assert.match(fieldHtml(null, "practice.services.icon"), /Επιλογή εικονιδίου…/);
});

// UXF3-C14-W (C4-04, WCAG 2.5.3): the picker's spoken name starts with the words its button shows, empty and filled.
test("the picker's aria-label starts with its visible «Επιλογή …» / «Αλλαγή …» for a photo, an icon, the logo and the share image", () => {
  for (const path of ["practice.services.image", "practice.services.icon", "identity.logo", "pages.seo.ogImage"]) {
    for (const value of [null, "content/media/logo.png"]) {
      const button = /<button [^>]*aria-label="([^"]+)"[^>]*>([^<]+…)<\/button>/.exec(fieldHtml(value, path));
      assert.ok(button, `${path} ${value}: no picker button`);
      const [, name, visible] = button;
      assert.ok(name.startsWith(`${visible.replace("…", "")}: `), `${path} ${value}: «${name}» does not start with «${visible}»`);
      assert.match(visible, value ? /^Αλλαγή / : /^Επιλογή /, `${path} ${value}`);
    }
  }
});

test("an image field whose file is not in the library shows no thumbnail and asks nothing of /media/", () => {
  const html = fieldHtml("content/media/no-such-photo.png");
  assert.doesNotMatch(html, /<img /);
  assert.doesNotMatch(html, /src="\/media\//);
});

// The frame choice (IMAGE-FRAME-DESIGN §5): drawn under a chosen image, only when the caller passes `frame`.
type FrameProps = ComponentProps<typeof MediaPathField>["frame"];
function frameHtml(value: string | null, frame?: FrameProps): string {
  const field = createElement(MediaPathField, { path: "identity.logo", value, onChange: () => {}, frame });
  const library = { committed: LIBRARY, staged: [] } as unknown as ComponentProps<typeof MediaProvider>;
  return editorHtml(createElement(MediaProvider, library, field));
}
const choice = (noun: "photo" | "icon", value: unknown, note?: string): FrameProps => ({ noun, value, onChange: () => {}, note });

test("the frame choice: two radios under a chosen image, «Με πλαίσιο» checked unless the value is exactly \"free\"", () => {
  const framed = frameHtml("content/media/logo.png", choice("photo", undefined));
  assert.match(framed, /<legend class="field-label">Πλαίσιο φωτογραφίας<\/legend>/);
  assert.match(framed, /<input type="radio" name="[^"]+" checked=""\/><span>Με πλαίσιο<\/span>/);
  assert.match(framed, /<input type="radio" name="[^"]+"\/><span>Ελεύθερη \(χωρίς πλαίσιο\)<\/span>/);
  assert.match(framed, /<input type="radio" name="[^"]+"\/><span>Χωρίς φόντο<\/span>/, "«Χωρίς φόντο» is the third radio, unchecked");
  assert.match(frameHtml("content/media/logo.png", choice("photo", "plain")), /checked=""\/><span>Χωρίς φόντο<\/span>/);
  assert.match(frameHtml("content/media/logo.png", choice("photo", "plain")), /<input type="radio" name="[^"]+"\/><span>Με πλαίσιο<\/span>/);
  assert.doesNotMatch(frameHtml("content/media/logo.png", choice("photo", "plain")), /admin-frame-free/, "plain keeps the frame: no checkerboard");
  assert.doesNotMatch(framed, /admin-frame-free/);
  for (const value of ["framed", "Free", true, null]) {
    assert.match(frameHtml("content/media/logo.png", choice("photo", value)), /checked=""\/><span>Με πλαίσιο/, String(value));
  }
  const free = frameHtml("content/media/logo.png", choice("photo", "free"));
  assert.match(free, /<input type="radio" name="[^"]+"\/><span>Με πλαίσιο<\/span>/);
  assert.match(free, /checked=""\/><span>Ελεύθερη \(χωρίς πλαίσιο\)<\/span>/);
  assert.match(free, /class="media-pick-preview admin-frame-free"/, "the thumbnail shows a checkerboard while free");
});

test("the frame choice: icon wording, a .jpg hint only while free, the caller's note, nothing without an image or without `frame`", () => {
  const icon = frameHtml("content/media/logo.png", choice("icon", "free"));
  assert.match(icon, /Πλαίσιο εικονιδίου/);
  assert.match(icon, /Ελεύθερο \(χωρίς πλαίσιο\)/);
  const jpg = (value: unknown) => frameHtml("content/media/a.JPG", choice("photo", value));
  assert.match(jpg("free"), /δεν έχει διάφανο φόντο/);
  assert.doesNotMatch(jpg(undefined), /δεν έχει διάφανο φόντο/);
  assert.doesNotMatch(frameHtml("content/media/logo.png", choice("photo", "free")), /δεν έχει διάφανο φόντο/);
  assert.match(frameHtml("content/media/logo.png", choice("photo", "free", "Μια σημείωση.")), /Μια σημείωση\./);
  assert.doesNotMatch(frameHtml(null, choice("photo", undefined)), /<fieldset/, "no image, no choice");
  assert.doesNotMatch(frameHtml("content/media/logo.png"), /<fieldset|admin-frame-free/, "a field without `frame` draws no control");
});

// UXF-05: the photo picker uploads, and the image field is a photo with two buttons, its path box kept for the few who need it.
test("a photo field with a photo: «Αλλαγή φωτογραφίας…», «Αφαίρεση φωτογραφίας», the path box inside «Για προχωρημένους» (closed)", () => {
  const html = fieldHtml("content/media/logo.png", "practice.services.image");
  assert.match(html, /Αλλαγή φωτογραφίας…/);
  assert.match(html, /Αφαίρεση φωτογραφίας/);
  assert.doesNotMatch(html, /Καθαρισμός/);
  const advanced = html.match(/<details class="admin-details"[^>]*>.*?<\/details>/)?.[0] ?? "";
  assert.match(advanced, /<summary>Για προχωρημένους<\/summary>/);
  assert.match(advanced, /<input [^>]*value="content\/media\/logo\.png"/, "the path box sits in the disclosure");
  assert.doesNotMatch(advanced, /^<details[^>]* open/, "closed while the path names a file");
});

test("a photo field with no photo offers only «Επιλογή φωτογραφίας…»; a path that names no file opens the path box", () => {
  const empty = fieldHtml(null, "practice.services.image");
  assert.match(empty, /Επιλογή φωτογραφίας…/);
  assert.doesNotMatch(empty, /Αφαίρεση φωτογραφίας/);
  const field = createElement(MediaPathField, { path: "identity.logo", value: "content/media/no-such-photo.png", onChange: () => {} });
  const library = { committed: LIBRARY, known: new Set(LIBRARY.map((file) => file.path)) } as unknown as ComponentProps<typeof MediaProvider>;
  assert.match(editorHtml(createElement(MediaProvider, library, field)), /<details class="admin-details" open=""/);
});

function pickerHtml(upload: ComponentProps<typeof MediaProvider>["upload"], paths: string[]): string {
  const picker = createElement(MediaPicker, { id: "picker", items: paths.map((path) => ({ path, thumbUrl: "/t.png" })), isPicked: () => false, onTile: () => {}, onClose: () => {} });
  const library = { committed: [], upload } as unknown as ComponentProps<typeof MediaProvider>;
  return editorHtml(createElement(MediaProvider, library, picker));
}

test("the photo picker offers «Ανέβασμα φωτογραφίας…» (a file input) when the editor can write, and says how to start when empty", () => {
  const html = pickerHtml(async () => ({ written: 0, failure: null }), []);
  assert.match(html, /Ανέβασμα φωτογραφίας…/);
  assert.match(html, /<input type="file" accept="image\/\*"/);
  assert.match(html, /Δεν υπάρχουν ακόμη φωτογραφίες\. Ανεβάστε την πρώτη\./);
  assert.doesNotMatch(html, /Βιβλιοθήκη πολυμέσων/);
});

test("the photo picker has no upload where the editor cannot write (a read-only site)", () => {
  const html = pickerHtml(null, ["content/media/a.png"]);
  assert.doesNotMatch(html, /Ανέβασμα φωτογραφίας…|type="file"/);
});

// UXF-05 fix round. Review M1: the image field's path box sits in a closed disclosure, where `focus()` does nothing, so the
// visible button is the field's focus target and carries the field's hint and problem.
test("the image field's visible button is its focus mark and its description; the hidden path box is not what a pick focuses", () => {
  const html = fieldHtml("content/media/logo.png");
  const button = html.match(/<button[^>]*data-field-primary[^>]*>/)?.[0] ?? "";
  assert.ok(button, "a button carries data-field-primary");
  assert.match(button, /aria-describedby="/, "the hint and the problem are read from the button the keyboard lands on");
  const beforeDisclosure = html.slice(0, html.indexOf("<details"));
  assert.ok(beforeDisclosure.includes("data-field-primary"), "the marked button is outside the closed disclosure");
  const disclosure = html.match(/<details[^>]*>.*<\/details>/)?.[0] ?? "";
  assert.doesNotMatch(disclosure, /data-field-primary/);
  assert.match(disclosure, /<input [^>]*data-path-box=""/, "the path box is marked, so FIELD_CONTROL skips it");
  assert.doesNotMatch(beforeDisclosure, /<input /, "no other input: the first field control in document order is the button");
});

// Re-review: the label points at the visible button (a click on it opens the picker), the path box has its own id and
// name, and a list row's «control» focus takes the field control FIELD_CONTROL names, not the hidden path box.
test("the label of an image field points at its button; the path box has its own id and name; list rows focus FIELD_CONTROL", () => {
  const html = fieldHtml("content/media/logo.png");
  const labelFor = html.match(/<label[^>]*for="([^"]+)"/)?.[1] ?? "";
  assert.ok(labelFor, "the field has a label");
  const button = html.match(/<button[^>]*data-field-primary[^>]*>/)?.[0] ?? "";
  assert.match(button, new RegExp(`id="${labelFor}"`), "the label's for is the button's id");
  const pathBox = html.match(/<input [^>]*data-path-box=""[^>]*>/)?.[0] ?? "";
  assert.match(pathBox, new RegExp(`id="${labelFor}-path"`));
  assert.match(pathBox, /aria-label="Διαδρομή εικόνας: /);
  const fieldKit = sourceText("src/app/admin/field-kit.tsx");
  const focusListRow = fieldKit.slice(fieldKit.indexOf("function focusListRow"), fieldKit.indexOf("export function useRowFocus"));
  assert.match(focusListRow, /row\.querySelector<HTMLElement>\(FIELD_CONTROL\)/);
  assert.doesNotMatch(focusListRow, /"input, textarea, select"/);
});

// Review M3: the sentence under the field names the button the field really shows (UXF2-B4-G: the logo field shows «Αλλαγή λογοτύπου…»).
test("the problem line under an image field names the button that field shows, and no button that is gone", () => {
  const known = new Set(LIBRARY.map((file) => file.path));
  const library = { committed: LIBRARY, known } as unknown as ComponentProps<typeof MediaProvider>;
  for (const typed of ["content/media/no-such-photo.png", "https://example.com/x.jpg"]) {
    const field = createElement(MediaPathField, { path: "identity.logo", value: typed, onChange: () => {} });
    const html = editorHtml(createElement(MediaProvider, library, field));
    assert.match(html, />Αλλαγή λογοτύπου…<\/button>/, "the field's button");
    assert.match(html, /Πατήστε «Αλλαγή λογοτύπου…»/, typed);
    assert.doesNotMatch(html, /«Επιλογή…»/, typed);
  }
});

test("no visible text or guide names the removed «Επιλογή…» button or sends the Owner to the media card to upload", () => {
  const files = [
    "src/lib/media-path-check.ts",
    "src/lib/editor-labels.el.ts",
    "src/lib/ui-text/en/field-specs.ts",
    "src/lib/ui-text/en/labels.ts",
    "src/app/admin/parts-palette.tsx",
  ];
  for (const file of files) {
    assert.doesNotMatch(sourceText(file), /«Επιλογή…»|“Choose…”/, `${file} names the old button`);
  }
  assert.doesNotMatch(readManual(process.cwd(), "editorGuide"), /«Επιλογή…»|“Choose…”/, `${MANUALS.editorGuide} names the old button`);
  assert.doesNotMatch(sourceText("src/lib/media-path-check.ts"), /ανεβάστε το στις «Ρυθμίσεις ιστότοπου»/, "the picker uploads now");
  assert.doesNotMatch(sourceText("src/app/admin/parts-palette.tsx"), /ανεβάστε μία από τις «Ρυθμίσεις ιστότοπου»/);
});

// Review m1: an empty picker with nothing to upload with does not say "Upload the first one".
test("an empty picker on a read-only site does not tell the Owner to upload", () => {
  const html = pickerHtml(null, []);
  assert.match(html, /Δεν υπάρχουν ακόμη φωτογραφίες\./);
  assert.doesNotMatch(html, /Ανεβάστε την πρώτη/);
});

// Review m6: the file a picker uploads is then chosen, as if its tile had been pressed.
test("uploadAndChoose hands every uploaded path to the field, in order, and answers the sentence of what failed", async () => {
  const globals = globalThis as Record<string, unknown>;
  const saved = { FileReader: globals.FileReader, Image: globals.Image };
  globals.FileReader = class {
    result: string | null = null;
    onload: (() => void) | null = null;
    readAsDataURL(file: File) {
      void file.arrayBuffer().then((buffer) => {
        this.result = `data:${file.type};base64,${Buffer.from(buffer).toString("base64")}`;
        this.onload?.();
      });
    }
  };
  globals.Image = class {
    onload: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  };
  try {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]);
    const chosen: string[] = [];
    const error = await uploadAndChoose(
      [new File([jpeg], "photo.jpg", { type: "image/jpeg" })],
      new Set(),
      async (files) => ({ written: files.length, failure: null }),
      (path) => chosen.push(path),
    );
    assert.equal(error, null);
    assert.equal(chosen.length, 1);
    assert.match(chosen[0], /^content\/media\/.*photo\.jpg$/);
  } finally {
    globals.FileReader = saved.FileReader;
    globals.Image = saved.Image;
  }
});
