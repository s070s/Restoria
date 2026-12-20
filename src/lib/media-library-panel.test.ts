import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NoFiles, pathsInUse, prepareFile, uploadChosenFiles, writtenSentence } from "@/app/admin/media-library";
import TabMedia, { DELETE_PHOTO_MESSAGE } from "@/app/admin/tab-media";
import { editorHtml, loadContent, DOCTOR_EXAMPLE } from "@/lib/test-fixtures/spec-harness";
import { editedMediaPath, stagedUploadPath } from "@/lib/staged-media-paths";

/**
 * Audit 37 B-17: the media panel names each new file against the frame's taken paths AND the ones it named itself,
 * which the frame may not list yet — so a second upload or crop started before the first answered gets a name of
 * its own instead of a 409 «Υπάρχει ήδη αρχείο».
 */

test("two crops of the same photo in a row get two names, not the same one twice", () => {
  const taken = new Set(["content/media/doctor/portrait.jpg"]);
  const namedHere = new Set<string>();
  const first = editedMediaPath("content/media/doctor/portrait.jpg", "image/jpeg", pathsInUse(taken, namedHere));
  namedHere.add(first);
  // The frame has not learnt of the first one yet: `taken` is unchanged.
  const second = editedMediaPath("content/media/doctor/portrait.jpg", "image/jpeg", pathsInUse(taken, namedHere));
  assert.equal(first, "content/media/doctor/portrait-edit.jpg");
  assert.notEqual(second, first);
});

test("an upload started while another is still on its way names its file apart from it", () => {
  const taken = new Set<string>();
  const namedHere = new Set([stagedUploadPath("photo.jpg", "image/jpeg", taken)!]);
  const again = stagedUploadPath("photo.jpg", "image/jpeg", pathsInUse(taken, namedHere));
  assert.ok(again && !namedHere.has(again), again ?? "null");
});

test("pathsInUse never changes the sets it is given", () => {
  const taken = new Set(["a"]);
  const namedHere = new Set(["b"]);
  const all = pathsInUse(taken, namedHere);
  all.add("c");
  assert.deepEqual([...taken], ["a"]);
  assert.deepEqual([...namedHere], ["b"]);
  assert.deepEqual([...all].sort(), ["a", "b", "c"]);
});

/** The browser parts `prepareFile` needs, standing in for the ones Node does not have: a reader that gives the file's bytes and an image that always draws. */
function withBrowserStubs<T>(run: () => Promise<T>): Promise<T> {
  const globals = globalThis as Record<string, unknown>;
  const saved = { FileReader: globals.FileReader, Image: globals.Image };
  class StubReader {
    result: string | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(file: File) {
      void file.arrayBuffer().then((buffer) => {
        this.result = `data:${file.type};base64,${Buffer.from(buffer).toString("base64")}`;
        this.onload?.();
      });
    }
  }
  class StubImage {
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      queueMicrotask(() => this.onload?.());
    }
  }
  globals.FileReader = StubReader;
  globals.Image = StubImage;
  return run().finally(() => {
    globals.FileReader = saved.FileReader;
    globals.Image = saved.Image;
  });
}

const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0]);

test("a real image the browser gives no type is read by its bytes, not refused (EDITOR-PANELS-10)", async () => {
  const prepared = await withBrowserStubs(() => prepareFile(new File([JPEG_BYTES], "photo", { type: "" }), new Set()));
  assert.equal(prepared.error, null);
  assert.match(prepared.file?.path ?? "", /\.jpg$/);
  assert.ok(prepared.file?.dataUrl.startsWith("data:image/jpeg;base64,"), "the bytes' own type is written into the data URL");
});

/** «Πολυμέσα» as the sheet draws it (`TabMedia`), one croppable photo on the site. */
function mediaTab(readOnly: boolean, files: readonly string[] = ["content/media/doctor/portrait.jpg"]): string {
  const committed = files.map((path) => ({ path, url: `/${path.slice("content/".length)}`, sizeBytes: 1000, alt: null, width: 10, height: 10 }));
  const noop = () => undefined;
  const context = { readOnly, announce: noop };
  const props = {
    committed,
    takenPaths: new Set<string>(),
    onUpload: async () => ({ written: 0, failure: null }),
    content: loadContent(DOCTOR_EXAMPLE),
    onRename: async () => null,
    onDelete: async () => null,
    onRestore: async () => null,
  };
  return editorHtml(createElement(TabMedia, props), context);
}

/** The opening tag of the first button whose text (or label) contains `text`. */
function buttonTag(html: string, text: string): string {
  const tag = html.match(new RegExp(`<button[^>]*>(?:(?!</button>).)*${text}`))?.[0];
  assert.ok(tag, `a button «${text}»`);
  return tag.slice(0, tag.indexOf(">") + 1);
}

test("on a read-only site only the upload and the crop lock; the search stays usable (EDITOR-PANELS-14; UXF2-B4-G: the card has no «Αντιγραφή διαδρομής» any more)", () => {
  const html = mediaTab(true);
  assert.ok(!html.includes("<fieldset"), "the whole panel is no longer one locked fieldset");
  assert.match(buttonTag(html, "Ανέβασμα φωτογραφίας"), /disabled/);
  assert.match(buttonTag(html, "Περικοπή / περιστροφή"), /disabled/);
  assert.doesNotMatch(html.match(/<input[^>]*placeholder="Αναζήτηση με όνομα αρχείου…"[^>]*>/)?.[0] ?? "", /disabled/);
});

// UXF2-B4-G (B4-14): nothing in the editor consumes a copied path, and the search box has one name, which says what it searches.
test("UXF2-B4-G B4-14: no card offers «Αντιγραφή διαδρομής», and the search box's placeholder is its accessible name", () => {
  const html = mediaTab(false);
  assert.doesNotMatch(html, /Αντιγραφή διαδρομής/);
  const search = html.match(/<input[^>]*placeholder="Αναζήτηση με όνομα αρχείου…"[^>]*>/)?.[0] ?? "";
  assert.match(search, /aria-label="Αναζήτηση με όνομα αρχείου…"/);
});

// UXF2-B4-G (B4-28): undo covers the document, not files, and the sentence says so.
test("UXF2-B4-G B4-28: the delete question says «Αναίρεση» cannot bring the file back", () => {
  assert.match(DELETE_PHOTO_MESSAGE, /Αναίρεση/);
  assert.match(DELETE_PHOTO_MESSAGE, /«\{name\}»/);
  // UXF3-E (C2-09): the file is moved to `.history/media`, not erased, and the done line offers «Επαναφορά».
  assert.match(DELETE_PHOTO_MESSAGE, /αμέσως μετά μπορείτε να πατήσετε «Επαναφορά»\.$/);
});

test("UXF3-E2 review F2: «Επαναφορά» takes the keyboard the deleted card dropped, names its photo, and hands the keyboard on", () => {
  const panel = readFileSync("src/app/admin/media-library.tsx", "utf8") + readFileSync("src/app/admin/media-library-parts.tsx", "utf8");
  const tab = readFileSync("src/app/admin/tab-media.tsx", "utf8");
  // The status line names the photo, so the button's description does too.
  assert.match(panel, /<p id=\{statusId\} className=\{written \? "save-status save-status-ok" : "visually-hidden"\} role="status">/);
  assert.match(panel, /<button ref=\{restoreRef\} type="button" className="button-ghost" aria-describedby=\{statusId\}/);
  // The deleted card's button is gone: focus that fell to the page goes to «Επαναφορά».
  assert.match(panel, /if \(written\?\.undo && focusLost\(\)\) restoreRef\.current\?\.focus\(\);/);
  // After the restore the photo's card is shown and focused; after a refusal, the refusal's line.
  assert.match(tab, /failed: false, reveal: path \}/);
  assert.match(panel, /if \(outcome\.reveal\) setRevealPath\(outcome\.reveal\);/);
  assert.match(panel, /if \(outcome\.failed\) errorRef\.current\?\.focus\(\);/);
  assert.match(panel, /<p ref=\{errorRef\} tabIndex=\{-1\} className=\{uploadError/);
});

test("an editable site keeps every control of «Πολυμέσα» enabled (EDITOR-PANELS-14)", () => {
  const html = mediaTab(false);
  for (const text of ["Ανέβασμα φωτογραφίας", "Περικοπή / περιστροφή"]) assert.doesNotMatch(buttonTag(html, text), /disabled/);
});

test("a video's card is a named film tile, never a broken picture, and offers no crop (RS-UI-HERO-VIDEO)", () => {
  const html = mediaTab(false, ["content/media/video/clip.webm"]);
  const card = html.match(/<figure class="media-card"[\s\S]*?<\/figure>/)?.[0] ?? "";
  assert.doesNotMatch(card, /<img/);
  assert.match(card, /<span class="media-thumb media-thumb-video"><svg[^>]*lucide-film[^>]*aria-hidden="true"/);
  assert.match(card, /<figcaption class="media-caption" title="clip.webm">clip.webm<\/figcaption>/);
  assert.doesNotMatch(card, /Περικοπή/);
  assert.match(mediaTab(false).match(/<figure class="media-card"[\s\S]*?<\/figure>/)?.[0] ?? "", /<img[^>]*class="media-thumb"/);
  // Videos go up through the photo field: the library's own upload still takes images only.
  assert.match(html, /<input[^>]*type="file"[^>]*accept="image\//);
});

test("a file that is not an image is still turned away: by its declared type, or by its bytes when it declares none (EDITOR-PANELS-10)", async () => {
  const pdf = await withBrowserStubs(() => prepareFile(new File([JPEG_BYTES], "cv.pdf", { type: "application/pdf" }), new Set()));
  assert.match(pdf.error ?? "", /μόνο αρχεία εικόνας/);
  const untyped = await withBrowserStubs(() => prepareFile(new File(["<svg xmlns="], "logo", { type: "" }), new Set()));
  assert.match(untyped.error ?? "", /αυτή η μορφή εικόνας δεν γίνεται δεκτή/);
});

// UXF-05: the picker's upload is the media card's own (prepare each file, write them, then say which went up).
test("uploadChosenFiles names the files against the site's paths, writes them, and answers the paths that went up", async () => {
  const sent: string[] = [];
  const upload = async (files: readonly { path: string }[]) => {
    sent.push(...files.map((file) => file.path));
    return { written: files.length, failure: null };
  };
  const taken = new Set(["content/media/uploads/photo.jpg"]);
  const outcome = await withBrowserStubs(() => uploadChosenFiles([new File([JPEG_BYTES], "photo.jpg", { type: "image/jpeg" })], taken, upload));
  assert.deepEqual(outcome, { paths: ["content/media/uploads/photo-2.jpg"], error: null });
  assert.deepEqual(sent, ["content/media/uploads/photo-2.jpg"]);
});

test("uploadChosenFiles reports a file it turned away and one the server refused, keeping what went up", async () => {
  const upload = async () => ({ written: 0, failure: "Δεν ανέβηκε." });
  const files = [new File([JPEG_BYTES], "cv.pdf", { type: "application/pdf" }), new File([JPEG_BYTES], "a.jpg", { type: "image/jpeg" })];
  const outcome = await withBrowserStubs(() => uploadChosenFiles(files, new Set(), upload));
  assert.deepEqual(outcome.paths, []);
  assert.match(outcome.error ?? "", /μόνο αρχεία εικόνας.*Δεν ανέβηκε\./);
});

// UXF-05 review m6: the note that the crop works on pictures only is drawn once at the top, not once per file it cannot crop.
test("the «not croppable» note appears exactly once, however many files cannot be cropped", () => {
  const html = mediaTab(false, ["content/media/a.svg", "content/media/b.svg", "content/media/doctor/portrait.jpg"]);
  assert.equal(html.split("Η περικοπή γίνεται μόνο σε JPG").length - 1, 1);
});

// Review m4: no path is shown or spoken where the file's name will do (the copy-path button keeps its path on purpose).
test("a card's crop button, and the sentences after an upload or a crop, speak the file name, not the path", () => {
  const html = mediaTab(false);
  assert.match(buttonTag(html, "Περικοπή / περιστροφή"), /aria-label="Περικοπή \/ περιστροφή: portrait\.jpg"/);
  assert.equal(writtenSentence("upload", ["content/media/doctor/a.jpg"]), "Η εικόνα ανέβηκε: a.jpg. Εμφανίζεται πρώτη στη λίστα.");
  assert.match(writtenSentence("crop", ["content/media/doctor/a-edit.jpg"]), /: a-edit\.jpg\./);
});

test("a media card names the file, not its path, and says whether it is in use; rename and delete are there, locked on a read-only site", () => {
  const html = mediaTab(false);
  assert.match(html, /<figcaption class="media-caption" title="portrait\.jpg">portrait\.jpg<\/figcaption>/);
  assert.match(html, /Δεν χρησιμοποιείται/);
  for (const text of ["Μετονομασία…", "Διαγραφή…"]) assert.doesNotMatch(buttonTag(html, text), /disabled/);
  for (const text of ["Μετονομασία…", "Διαγραφή…"]) assert.match(buttonTag(mediaTab(true), text), /disabled/);
});

test("RS-UI-E04-d: an empty file list and a search with no match are the kit's empty state, with no button of its own", () => {
  const blockOf = (searching: boolean) => renderToStaticMarkup(createElement(NoFiles, { searching })).replace(/<style[^>]*>[\s\S]*?<\/style>/g, "");
  const block = (title: string, text: string) => `<div class="kit-empty"><p class="kit-empty-title">${title}</p><p class="kit-empty-text">${text}</p></div>`;
  assert.equal(blockOf(false), block("Καμία φωτογραφία ακόμη", "Δεν υπάρχουν ακόμη αρχεία."));
  assert.equal(blockOf(true), block("Καμία αντιστοίχιση", "Δοκιμάστε άλλη λέξη."));
});
