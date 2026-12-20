import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { ClientSiteSheet } from "../components/client-dialog";
import {
  base64Of,
  buildUpload,
  checkImportRequest,
  convertRequest,
  createImportRequest,
  exportRequest,
  fileNameFromDisposition,
  problemsOf,
  readUpload,
  templateRequest,
  updateApplyRequest,
  updatePreviewRequest,
} from "../components/quickstart-api";
import { PickedFilesField, ProblemsList, QuickstartConvertDialog, QuickstartImportDialog, QuickstartTemplateDialog, StatusLine } from "../components/quickstart-dialogs";
import { QuickstartPanel } from "../components/quickstart-panel";
import { QuickstartExportDialog, QuickstartUpdateDialog, UpdateReview } from "../components/quickstart-site-dialogs";
import { appliedOutcome, arrangeUpload, BATCH_FILES_NOTE, BATCH_FILES_NOTE_ONE } from "./quickstart-copy";
import { downloadResponse } from "./quickstart-download";
import { FORMAT_MIME, QUICKSTART_FORMATS, type QuickstartDiff, type QuickstartProblem } from "./quickstart-types";

/**
 * RS-QUICKSTART-FILE Stream D: the screens as the server renders them (the panel's place and buttons, each dialog's first
 * state, the review's tables and ticks) and the browser wrapper against a stubbed `fetch`. Real clicks, `showModal()`
 * and the dialogs' later states are the browser check's (`scripts/e2e-editor.mjs`).
 */

before(() => setUiLanguage("el"));
afterEach(() => setUiLanguage("el"));

const noop = () => undefined;
const draw = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
const buttonTags = (markup: string) => markup.match(/<button\b[^>]*>/g) ?? [];

const SITE = { slug: "dr-a", displayName: "Δρ. Α", broken: null, readOnly: false };
const LINKED = { slug: "linked", displayName: "Συνδεδεμένος", broken: null, readOnly: true };

const refusal: QuickstartProblem = { code: "required_missing", severity: "refusal", message: "Λείπει υποχρεωτικό στοιχείο: Ονοματεπώνυμο ιατρού.", where: "Φύλλο «Ιατρός», γραμμή 4" };
const warning: QuickstartProblem = { code: "photo_missing", severity: "warning", message: "Η φωτογραφία portrait.jpg δεν βρέθηκε." };

test("the panel sits above the form of «Νέος πελάτης…», outside it, with the three buttons and the two choices", () => {
  const markup = draw(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: noop, onCreated: noop }));
  const panelStart = markup.indexOf('class="cp-qs-panel"');
  const panelEnd = markup.indexOf("</section>", panelStart);
  const formStart = markup.indexOf("<form");
  assert.ok(panelStart >= 0, "the panel is drawn");
  assert.ok(panelEnd > panelStart && panelEnd < formStart, "the panel closes before the form opens");
  assert.ok(markup.indexOf("cp-wizard-steps", formStart) > panelEnd, "the panel is above the step navigation");
  const panel = markup.slice(panelStart, panelEnd);
  assert.doesNotMatch(panel, /<form/);
  // UXF3-C14-O (C1-09, C1-10): the blank file's one name, and no second «Εισαγωγή αρχείου…» door beside the sheet's «Επιλογή αρχείου…».
  for (const label of ["Λήψη κενού αρχείου", "Μετατροπή…"]) assert.ok(panel.includes(label), label);
  assert.ok(!panel.includes("Εισαγωγή αρχείου") && !panel.includes("Κενό πρότυπο"), "no import button, no old name");
  assert.match(panel, /<h3[^>]*>Αρχείο γρήγορης έναρξης<\/h3>/);
});

test("every button of the panel is type=button, the format choice has 14 options with Word selected, and a status line is always there", () => {
  const panel = draw(createElement(QuickstartPanel));
  const buttons = buttonTags(panel);
  assert.equal(buttons.length, 2); // UXF3-C14-O: the download and «Μετατροπή…»
  assert.ok(buttons.every((tag) => tag.includes('type="button"')));
  assert.equal((panel.match(/<option\b/g) ?? []).length, 14);
  assert.match(panel, /<option value="docx" selected="">Word \(\.docx\)<\/option>/);
  assert.match(panel, /role="status" aria-live="polite"/);
});

test("the panel has no label-language choice (labels follow the editor) and one «Επιλογές εμφάνισης» tick, unticked and labelled", () => {
  const panel = draw(createElement(QuickstartPanel));
  assert.doesNotMatch(panel, /type="radio"|<fieldset|Γλώσσα ετικετών/);
  const ticks = panel.match(/<input[^>]*type="checkbox"[^>]*>/g) ?? [];
  assert.equal(ticks.length, 1);
  assert.doesNotMatch(ticks[0], /checked/);
  assert.match(panel, /<label[^>]*><input[^>]*type="checkbox"[^>]*\/><span>Επιλογές εμφάνισης<\/span><\/label>/);
});

test("the template dialog offers the same tick; the convert and export dialogs, which keep the file's design, do not", () => {
  assert.equal((draw(createElement(QuickstartTemplateDialog, { open: true, onClose: noop })).match(/type="checkbox"/g) ?? []).length, 1);
  assert.doesNotMatch(draw(createElement(QuickstartConvertDialog, { open: true, onClose: noop })), /type="checkbox"/);
  assert.doesNotMatch(draw(createElement(QuickstartExportDialog, { open: true, sites: [SITE], site: SITE, onClose: noop })), /type="checkbox"/);
});

const folderItem = (name: string) => ({ name, size: 5, webkitRelativePath: `f/${name}` }) as unknown as File;

test("the import dialog given a folder is «Εισαγωγή φακέλου» with the batch note, even for one file; without a folder it is as before", async () => {
  const two = draw(createElement(QuickstartImportDialog, { open: true, sites: [], onClose: noop, initialFolder: [folderItem("dr-a.json"), folderItem("dr-b.csv")] }));
  assert.match(two, /<h2[^>]*>Εισαγωγή φακέλου<\/h2>/);
  assert.ok(two.includes("αποεπιλέξτε"), "the folder's own description");
  assert.ok(two.includes(ui(BATCH_FILES_NOTE, { count: 2 })), "the batch note");
  const one = draw(createElement(QuickstartImportDialog, { open: true, sites: [], onClose: noop, initialFolder: [folderItem("dr-a.json")] }));
  assert.ok(one.includes(ui(BATCH_FILES_NOTE_ONE)), "a folder of one file is a batch too, with the one-file note");
  assert.ok(!one.includes(ui(BATCH_FILES_NOTE, { count: 1 })), "never «1 αρχεία»");
  const plain = draw(createElement(QuickstartImportDialog, { open: true, sites: [], onClose: noop }));
  assert.ok(plain.includes("Εισαγωγή αρχείου γρήγορης έναρξης") && !plain.includes("Εισαγωγή φακέλου<"));
  await setUiLanguage("en");
  assert.match(draw(createElement(QuickstartImportDialog, { open: true, sites: [], onClose: noop, initialFolder: [folderItem("dr-a.json")] })), /<h2[^>]*>Import a folder<\/h2>/);
});

test("the folder dialog checks its folder once: a ref guards the effect that calls the batch check", () => {
  const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "quickstart-dialogs.tsx"), "utf8").replace(/\s+/g, " ");
  assert.ok(source.includes("const folderChecked = useRef(false);"));
  assert.ok(source.includes("if (!initialFolder || folderChecked.current || !isBatch || busy) return; folderChecked.current = true; void check();"));
  assert.ok(source.includes("if (isBatch) return batch.check(arranged.batch);"), "check() routes a batch to the batch check");
});

test("the import dialog opens on its first step: three pickers behind buttons, no «Έλεγχος αρχείου» step (the file is checked when picked, UXF-02), nothing to create yet", () => {
  const markup = draw(createElement(QuickstartImportDialog, { open: true, sites: [], onClose: noop }));
  for (const label of ["Επιλογή αρχείου…", "Επιλογή φακέλου…", "Προσθήκη φωτογραφιών…", "Άκυρο"]) assert.ok(markup.includes(label), label);
  assert.ok(!markup.includes("Έλεγχος αρχείου"), "no manual check button before a file is picked");
  assert.equal((markup.match(/type="file"/g) ?? []).length, 3);
  assert.equal((markup.match(/data-quickstart="(file|folder|photos)"/g) ?? []).length, 3);
  assert.match(markup, /webkitdirectory/);
  assert.doesNotMatch(markup, /Δημιουργία ιστότοπου/);
  assert.match(markup, /role="status" aria-live="polite"/);
  assert.ok(buttonTags(markup).every((tag) => tag.includes('type="button"') || tag.includes('type="submit"')));
  assert.equal(draw(createElement(QuickstartImportDialog, { open: false, sites: [], onClose: noop })), "");
});

test("the convert, template and export dialogs show their choices and their one action", () => {
  const convert = draw(createElement(QuickstartConvertDialog, { open: true, onClose: noop }));
  assert.ok(convert.includes("Μορφή") && !convert.includes("Γλώσσα ετικετών"));
  assert.match(convert, /<button[^>]*disabled=""[^>]*>Μετατροπή<\/button>/);
  const template = draw(createElement(QuickstartTemplateDialog, { open: true, onClose: noop }));
  assert.ok(template.includes("Λήψη"));
  assert.equal((template.match(/<select/g) ?? []).length, 1);
  const withSelect = draw(createElement(QuickstartExportDialog, { open: true, sites: [SITE, LINKED], site: null, onClose: noop }));
  assert.ok(withSelect.includes("Ιστότοπος"));
  assert.ok(withSelect.includes("Συνδεδεμένος"), "a linked read-only site can be exported");
  const fixed = draw(createElement(QuickstartExportDialog, { open: true, sites: [SITE], site: SITE, onClose: noop }));
  assert.doesNotMatch(fixed, /<select[^>]*-site"/);
  assert.ok(fixed.includes("Δρ. Α"));
});

test("the update dialog from Ctrl K offers only the sites that can be written; from a row it names the site and asks for none", () => {
  const asked = draw(createElement(QuickstartUpdateDialog, { open: true, sites: [SITE, LINKED], site: null, onClose: noop }));
  assert.ok(asked.includes("Δρ. Α"));
  assert.ok(!asked.includes("Συνδεδεμένος"), "a read-only site is not offered");
  const fixed = draw(createElement(QuickstartUpdateDialog, { open: true, sites: [SITE], site: SITE, onClose: noop }));
  assert.doesNotMatch(fixed, /<select/);
  assert.doesNotMatch(fixed, /Έλεγχος αρχείου/, "the file is checked when picked (UXF2-B12-C, B2-14): no dead button before a file");
  assert.doesNotMatch(fixed, />Εφαρμογή</);
});

test("problems are a list under a heading, each with its word, its sentence and its place, and each can take the focus", () => {
  const markup = draw(createElement(ProblemsList, { problems: [refusal, warning], heading: "Τι πρέπει να διορθωθεί" }));
  assert.match(markup, /<h3[^>]*>Τι πρέπει να διορθωθεί<\/h3>/);
  assert.match(markup, /<ul role="list"/);
  assert.equal((markup.match(/<li tabindex="-1"/g) ?? []).length, 2, "focusable by the list, but no tab stop (UXF2-B12-C, B2-21)");
  assert.ok(markup.includes("Σφάλμα") && markup.includes("Προειδοποίηση"));
  assert.ok(markup.includes("Φύλλο «Ιατρός», γραμμή 4"));
  assert.equal(draw(createElement(ProblemsList, { problems: [], heading: "x" })), "");
});

const DIFF: QuickstartDiff = {
  changed: [{ key: "contact.phone", label: "Τηλέφωνο", locale: null, before: "2310 555 012", after: "2310 555 013" }],
  added: [{ key: "doctor.title", label: "Τίτλος", locale: "el", before: "", after: "Διευθύντρια" }],
  emptied: [
    { key: "doctor.bio", label: "Βιογραφικό σημείωμα", locale: "el", before: "Κείμενο", after: "" },
    { key: "doctor.bio", label: "Βιογραφικό σημείωμα", locale: "en", before: "Text", after: "" },
  ],
  removedPlaces: [{ page: "gallery", label: "Σελίδα «Φωτογραφίες»" }],
  addedPlaces: [{ page: "home", sectionType: "faq", label: "Συχνές ερωτήσεις στην αρχική" }],
  ignored: [{ key: "design.style", label: "Στυλ", reason: "Δεν αλλάζει με την εισαγωγή." }],
  warnings: [warning],
  base: { siteId: "s1", revision: 3 },
};

test("the review: real tables with column and row headers, a labelled tick per emptied row off by default, every group under its heading", () => {
  const markup = draw(createElement(UpdateReview, { id: "r", diff: DIFF, ticked: new Set<string>(), onTick: noop, disabled: false }));
  for (const heading of ["Θα αλλάξουν", "Θα προστεθούν", "Κενά στο αρχείο", "Θα προστεθούν σελίδες/ενότητες", "Θα αφαιρεθούν σελίδες/ενότητες", "Δεν αλλάζουν από αρχείο", "Προειδοποιήσεις"]) {
    assert.match(markup, new RegExp(`<h3[^>]*>${heading.replace("/", "\\/")}</h3>`), heading);
  }
  assert.equal((markup.match(/<table/g) ?? []).length, 3);
  assert.ok((markup.match(/<th scope="col">/g) ?? []).length >= 8);
  assert.match(markup, /<th scope="row"><label for="r-clear-doctor\.bio">Βιογραφικό σημείωμα \(EL, EN\)<\/label><\/th>/, "the row title is the tick's label");
  assert.ok(markup.includes('id="r-clear-doctor.bio"'));
  assert.ok(markup.includes('aria-label="Διαγραφή: Βιογραφικό σημείωμα (EL, EN)"'));
  assert.equal((markup.match(/type="checkbox"/g) ?? []).length, 2, "one tick per key (both languages of the biography) and «Επιλογή όλων»");
  assert.ok(markup.includes("EL: Κείμενο") && markup.includes("EN: Text"));
  assert.doesNotMatch(markup, /checked=""/);
  assert.ok(markup.includes("Επιλογή όλων"));
  assert.ok(markup.includes("2310 555 012") && markup.includes("2310 555 013"));
});

test("the review: ticked rows show ticked, «Επιλογή όλων» is ticked when all are, and the ticks wait while a save runs", () => {
  const all = new Set(["doctor.bio"]);
  const markup = draw(createElement(UpdateReview, { id: "r", diff: DIFF, ticked: all, onTick: noop, disabled: true }));
  assert.equal((markup.match(/checked=""/g) ?? []).length, 2);
  assert.equal((markup.match(/disabled=""/g) ?? []).length, 2);
  const none = draw(createElement(UpdateReview, { id: "r", diff: { ...DIFF, changed: [], added: [], emptied: [], removedPlaces: [], addedPlaces: [], ignored: [], warnings: [] }, ticked: new Set<string>(), onTick: noop, disabled: false }));
  assert.doesNotMatch(none, /<table|<h3/);
});

// ---- the browser wrapper ----
test("base64 in chunks is the same text as one base64, around the chunk edges", () => {
  for (const length of [0, 1, 2, 3, 32_765, 32_766, 32_767, 32_768, 100_000]) {
    const bytes = Uint8Array.from({ length }, (_, index) => (index * 31 + 7) % 256);
    assert.equal(base64Of(bytes), Buffer.from(bytes).toString("base64"), `length ${length}`);
  }
});

test("the upload carries the data file, the zip and the photos by file name, as base64", async () => {
  const file = (name: string, text: string) => ({ name, arrayBuffer: async () => new TextEncoder().encode(text).buffer as ArrayBuffer });
  const upload = await buildUpload({ file: file("a.csv", "k;v"), zip: file("pack.zip", "PK"), photos: [file("p.jpg", "JPG")] });
  assert.deepEqual(upload, { file: { name: "a.csv", data: "azt2" }, zip: { name: "pack.zip", data: "UEs=" }, photos: [{ name: "p.jpg", data: "SlBH" }] });
  assert.deepEqual(await buildUpload({ file: file("a.csv", "k"), zip: null, photos: [] }), { file: { name: "a.csv", data: "aw==" } });
});

test("a file name comes from Content-Disposition, the starred UTF-8 form first", () => {
  assert.equal(fileNameFromDisposition('attachment; filename="dr-a-2026-11-12.docx"'), "dr-a-2026-11-12.docx");
  assert.equal(fileNameFromDisposition("attachment; filename=quickstart.csv"), "quickstart.csv");
  assert.equal(fileNameFromDisposition("attachment; filename=\"x.csv\"; filename*=UTF-8''%CE%B1.csv"), "α.csv");
  assert.equal(fileNameFromDisposition(null), null);
  assert.equal(fileNameFromDisposition("inline"), null);
});

test("problems are read from a body, and anything else is ignored", () => {
  assert.deepEqual(problemsOf({ problems: [refusal, { nonsense: true }, warning] }), [refusal, warning]);
  assert.deepEqual(problemsOf({ problems: "x" }), []);
  assert.deepEqual(problemsOf(null), []);
});

type Call = { url: string; method: string | undefined; body: unknown };

/** Stubs `fetch` with one JSON answer; returns the calls it saw. */
function answer(status: number, body: unknown): { calls: Call[]; restore: () => void } {
  const calls: Call[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method, body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { calls, restore: () => void (globalThis.fetch = original) };
}

const UPLOAD = { file: { name: "a.csv", data: "aw==" } };

test("the import check posts to the import route with check:true and reads the summary; a refused file keeps its problems", async () => {
  const check = { ok: true, problems: [warning], proposed: { folder: "dr-a", listName: "Δρ. Α", folderExists: false } };
  const good = answer(200, check);
  try {
    const result = await checkImportRequest(UPLOAD);
    assert.ok(result.ok);
    assert.equal(result.ok && result.value.proposed.folder, "dr-a");
    assert.deepEqual(good.calls[0], { url: "/restoria/api/quickstart/import", method: "POST", body: { upload: UPLOAD, check: true } });
  } finally {
    good.restore();
  }
  const refused = answer(422, { ok: false, error: "refused", message: "Το αρχείο δεν μπορεί να εισαχθεί.", problems: [refusal] });
  try {
    const result = await checkImportRequest(UPLOAD);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, "refused");
      assert.equal(result.status, 422);
      assert.deepEqual(result.problems, [refusal]);
      assert.equal(result.message, "Το αρχείο δεν μπορεί να εισαχθεί.");
    }
  } finally {
    refused.restore();
  }
});

test("creating posts check:false with the folder and list name; an existing folder keeps the route's own sentence", async () => {
  const created = answer(200, { ok: true, slug: "dr-a", editorUrl: "/restoria/editor/dr-a", warnings: [] });
  try {
    const result = await createImportRequest(UPLOAD, { folder: "dr-a", listName: "Δρ. Α" });
    assert.ok(result.ok);
    assert.equal(result.ok && result.value.editorUrl, "/restoria/editor/dr-a");
    assert.deepEqual(created.calls[0].body, { upload: UPLOAD, check: false, site: { folder: "dr-a", listName: "Δρ. Α" } });
  } finally {
    created.restore();
  }
  const exists = answer(409, { ok: false, error: "site_exists", message: "Ο φάκελος υπάρχει ήδη.", problems: [] });
  try {
    const result = await createImportRequest(UPLOAD, { folder: "dr-a", listName: "x" });
    assert.ok(!result.ok);
    assert.equal(!result.ok && result.code, "site_exists");
    assert.equal(!result.ok && result.message, "Ο φάκελος υπάρχει ήδη.");
  } finally {
    exists.restore();
  }
});

test("the update's preview and apply: the base and the ticked keys travel back; a stale answer is told by its code and sentence", async () => {
  const preview = answer(200, { ok: true, diff: DIFF, empty: false });
  try {
    const result = await updatePreviewRequest("dr-a", UPLOAD);
    assert.ok(result.ok);
    assert.deepEqual(preview.calls[0], { url: "/restoria/api/sites/dr-a/quickstart", method: "POST", body: { upload: UPLOAD, mode: "preview" } });
  } finally {
    preview.restore();
  }
  const stale = answer(409, { ok: false, error: "stale", message: "Ο ιστότοπος άλλαξε στο μεταξύ. Κάντε ξανά τον έλεγχο.", problems: [] });
  try {
    const result = await updateApplyRequest("dr-a", UPLOAD, DIFF.base, ["doctor.bio"]);
    assert.deepEqual(stale.calls[0].body, { upload: UPLOAD, mode: "apply", base: { siteId: "s1", revision: 3 }, clear: ["doctor.bio"] });
    assert.ok(!result.ok);
    assert.equal(!result.ok && result.code, "stale");
    assert.equal(!result.ok && result.message, "Ο ιστότοπος άλλαξε στο μεταξύ. Κάντε ξανά τον έλεγχο.");
  } finally {
    stale.restore();
  }
  const done = answer(200, { ok: true, revision: 4, changedCount: 2 });
  try {
    const result = await updateApplyRequest("dr-a", UPLOAD, DIFF.base, []);
    assert.ok(result.ok);
    assert.equal(result.ok && appliedOutcome(result.value), "applied");
    assert.equal(result.ok && "revision" in result.value && result.value.revision, 4);
  } finally {
    done.restore();
  }
});

test("a server that does not answer is the editor's «δεν απαντά» sentence, with no problems", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  try {
    const result = await checkImportRequest(UPLOAD);
    assert.ok(!result.ok);
    assert.equal(!result.ok && result.status, null);
    assert.equal(!result.ok && result.problems.length, 0);
    assert.ok(!result.ok && result.message.length > 0);
  } finally {
    globalThis.fetch = original;
  }
});

// ---- review findings of Stream D ----
const brokenFile = (name: string) => ({
  name,
  arrayBuffer: async (): Promise<ArrayBuffer> => {
    throw new DOMException("The requested file could not be read", "NotReadableError");
  },
});

test("a file that cannot be read (the browser's read rejects) is the «δεν διαβάζεται» sentence, never a thrown error", async () => {
  const good = { name: "a.csv", arrayBuffer: async () => new TextEncoder().encode("k").buffer as ArrayBuffer };
  const refused = await readUpload({ file: brokenFile("a.docx"), zip: null, photos: [] });
  assert.ok(!refused.ok);
  assert.equal(!refused.ok && refused.message, "Το αρχείο δεν διαβάζεται· επιλέξτε το ξανά.");
  const photoBroken = await readUpload({ file: good, zip: null, photos: [good, brokenFile("p.jpg")] });
  assert.ok(!photoBroken.ok, "a photo that cannot be read stops the upload too");
  const fine = await readUpload({ file: good, zip: null, photos: [] });
  assert.ok(fine.ok);
  assert.deepEqual(fine.ok && fine.value, { file: { name: "a.csv", data: "aw==" } });
});

test("the blank template's request says design=1 when the tick is on and design=0 when it is off or not given", async () => {
  for (const [design, expected] of [[true, "design=1"], [false, "design=0"], [undefined, "design=0"]] as const) {
    const seen = answer(400, { error: "bad" });
    try {
      await templateRequest({ format: "csv", labels: "en", design });
      assert.equal(seen.calls[0].url, `/restoria/api/quickstart/template?format=csv&labels=en&${expected}`);
    } finally {
      seen.restore();
    }
  }
});

test("a download whose body cannot be read is a failure with a sentence, not a thrown error", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => ({
    ok: true,
    status: 200,
    headers: new Headers({ "content-type": "application/octet-stream" }),
    blob: async () => {
      throw new TypeError("network error");
    },
  })) as unknown as typeof fetch;
  try {
    const result = await templateRequest({ format: "docx", labels: "el", design: false });
    assert.ok(!result.ok);
    assert.ok(!result.ok && result.message.length > 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("every format's file answer is saved as a file, the .json one too (it is application/json itself), and a JSON refusal is still a refusal", async () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = (globalThis as { document?: unknown }).document;
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalCreate = URL.createObjectURL;
  const saved: string[] = [];
  (globalThis as { document?: unknown }).document = { createElement: () => ({ set download(name: string) { saved.push(name); }, click() {} }) };
  (globalThis as { window?: unknown }).window = { setTimeout: () => 0 };
  URL.createObjectURL = () => "blob:test";
  try {
    for (const format of QUICKSTART_FORMATS) {
      const fileName = `quickstart.${format}`;
      globalThis.fetch = (async () => downloadResponse({ fileName, mime: FORMAT_MIME[format], bytes: new TextEncoder().encode("{}") })) as typeof fetch;
      for (const request of [
        () => templateRequest({ format, labels: "el", design: false }),
        () => convertRequest({ upload: { file: { name: "a.csv", data: "aw==" } }, format, labels: "el" }),
        () => exportRequest("dr-test", { format, labels: "el", design: false }),
      ]) {
        const result = await request();
        assert.ok(result.ok, `${format}: ${!result.ok && result.message}`);
        assert.equal(result.ok && result.value.fileName, fileName);
      }
    }
    assert.equal(saved.length, QUICKSTART_FORMATS.length * 3);
    for (const status of [400, 200]) {
      const refusal = answer(status, { error: "refused", problems: [] });
      try {
        const result = await templateRequest({ format: "json", labels: "el", design: false });
        assert.ok(!result.ok, `a JSON answer (${status}) with no attachment is the refusal`);
      } finally {
        refusal.restore();
      }
    }
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as { document?: unknown }).document = originalDocument;
    (globalThis as { window?: unknown }).window = originalWindow;
    URL.createObjectURL = originalCreate;
  }
});

test("a conversion that worked lists what it found as warnings only: a missing detail of a blank file is a note, not an error", async () => {
  const originalFetch = globalThis.fetch;
  const originalDocument = (globalThis as { document?: unknown }).document;
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalCreate = URL.createObjectURL;
  (globalThis as { document?: unknown }).document = { createElement: () => ({ click() {} }) };
  (globalThis as { window?: unknown }).window = { setTimeout: () => 0 };
  URL.createObjectURL = () => "blob:test";
  try {
    globalThis.fetch = (async () => {
      const response = downloadResponse({ fileName: "quickstart.docx", mime: FORMAT_MIME.docx, bytes: new Uint8Array([1]) });
      response.headers.set("X-Quickstart-Problems", encodeURIComponent(JSON.stringify([refusal, warning])));
      return response;
    }) as typeof fetch;
    const result = await convertRequest({ upload: UPLOAD, format: "docx", labels: "el" });
    assert.ok(result.ok);
    const shown = result.ok ? result.value.warnings : [];
    assert.equal(shown.length, 2);
    assert.ok(shown.every((problem) => problem.severity === "warning"), JSON.stringify(shown));
    assert.equal(shown[0].message, refusal.message, "the sentence and its place stay");
    assert.equal(shown[0].where, refusal.where);
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as { document?: unknown }).document = originalDocument;
    (globalThis as { window?: unknown }).window = originalWindow;
    URL.createObjectURL = originalCreate;
  }
});

test("the route's own sentence of a refused request is shown in the editor's language, English included (it was dropped as «not Greek»)", async () => {
  for (const language of ["el", "en"] as const) {
    await setUiLanguage(language);
    const sentence = ui("Το όνομα του αρχείου δεν είναι έγκυρο.");
    assert.equal(sentence === "Το όνομα του αρχείου δεν είναι έγκυρο.", language === "el", "the English text exists");
    const seen = answer(400, { error: "invalid_request", message: sentence });
    try {
      const converted = await convertRequest({ upload: UPLOAD, format: "docx", labels: language });
      assert.ok(!converted.ok && converted.message === sentence, `${language} convert: ${!converted.ok && converted.message}`);
      const checked = await checkImportRequest(UPLOAD);
      assert.ok(!checked.ok && checked.message === sentence, `${language} check: ${!checked.ok && checked.message}`);
    } finally {
      seen.restore();
    }
  }
  // Without a sentence the code's generic one stays.
  await setUiLanguage("el");
  const bare = answer(400, { error: "invalid_request" });
  try {
    const result = await checkImportRequest(UPLOAD);
    assert.ok(!result.ok && /αίτημα/.test(result.message));
  } finally {
    bare.restore();
  }
});

test("an update that changes nothing answers ok with no revision, and the dialog reads it as «nothing to change»", async () => {
  const nothing = answer(200, { ok: true, nothingToChange: true, changedCount: 0 });
  try {
    const result = await updateApplyRequest("dr-a", UPLOAD, DIFF.base, []);
    assert.ok(result.ok);
    assert.equal(result.ok && "revision" in result.value, false);
    assert.equal(result.ok && appliedOutcome(result.value), "nothing");
  } finally {
    nothing.restore();
  }
});

test("the pick problems of a dialog sit in one alert, so a screen reader hears them together", () => {
  const huge = { name: "big.docx", size: 26 * 1024 * 1024 } as unknown as File;
  const photo = { name: "p.jpg", size: 30 * 1024 * 1024 } as unknown as File;
  const chosen = { main: huge, folder: [], photos: [photo] };
  const arranged = arrangeUpload<File>(chosen);
  assert.ok(arranged.problems.length >= 2);
  const markup = draw(createElement(PickedFilesField, { id: "p", chosen, arranged, onChange: noop, disabled: false }));
  assert.equal((markup.match(/role="alert"/g) ?? []).length, 1);
  const alert = markup.slice(markup.indexOf('role="alert"'));
  for (const sentence of arranged.problems) assert.ok(alert.includes(sentence), sentence);
});

test("a note (a second data file in the folder) is shown without an alert, and does not make the picks unsendable", () => {
  const first = { name: "a.docx", size: 5, webkitRelativePath: "f/a.docx" } as unknown as File;
  const second = { name: "b.docx", size: 5, webkitRelativePath: "f/b.docx" } as unknown as File;
  const chosen = { main: null, folder: [first, second], photos: [] };
  const arranged = arrangeUpload<File>(chosen);
  const markup = draw(createElement(PickedFilesField, { id: "p", chosen, arranged, onChange: noop, disabled: false }));
  assert.ok(markup.includes("Ο φάκελος έχει περισσότερα από ένα αρχεία γρήγορης έναρξης· χρησιμοποιείται το a.docx."));
  assert.doesNotMatch(markup, /role="alert"/);
});

test("RS-UI-E12-d: the status line turns a spinner before its words only while its action runs and there are words", () => {
  const line = (text: string, busy: boolean) => renderToStaticMarkup(createElement(StatusLine, { text, busy }));
  const running = line("Γίνεται μετατροπή…", true);
  assert.ok(running.includes('class="admin-dialog-hint cp-qs-status"') && running.includes("kit-spinner") && running.includes("Γίνεται μετατροπή…"), running);
  assert.ok(!line("Γίνεται μετατροπή…", false).includes("kit-spinner"), "a finished action's words stand alone");
  assert.ok(!line("", true).includes("kit-spinner"), "no words, no spinner");
});
