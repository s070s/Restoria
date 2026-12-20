import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, before, test } from "node:test";
import { driftedEnglish, EDITOR_GLOSSARY, retiredNameIn } from "@/lib/editor-glossary";
import { setUiLanguage } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";
import { TEMPLATE_DIALOG_TITLE } from "../components/quickstart-dialogs";
import { FILE_FOLD_LABEL } from "./client-wizard-copy";
import { TEMPLATE_DOWNLOAD_BUTTON } from "./clients-copy";
import { siteCardActions } from "./dashboard-copy";
import {
  arrangeUpload,
  BATCH_FILES_NOTE,
  BODY_TOO_LARGE,
  clearKeys,
  CONVERT_BUTTON_LABEL,
  CONVERT_COMMAND_LABEL,
  DATA_FILE_ACCEPT,
  appliedOutcome,
  designSentence,
  DESIGN_LOOK_KEYS,
  diffIsEmpty,
  diffRowId,
  emptiedGroups,
  EXPORT_DATA_LABEL,
  fieldTitle,
  FILE_TOO_LARGE,
  FILE_UNREADABLE,
  FOLDER_EXISTS,
  folderExistsProblem,
  FORMAT_CHOICES,
  formatLabel,
  answerIsCurrent,
  autoCheckDue,
  formatSize,
  GROUP_LABELS,
  IMPORT_COMMAND_LABEL,
  IMPORT_DATA_COMMAND_HINT,
  IMPORT_DATA_LABEL,
  problemLine,
  REFUSAL_TEMPLATE_BUTTON,
  REFUSAL_TEMPLATE_HINT,
  TEMPLATE_COMMAND_HINT,
  TEMPLATE_COMMAND_KEYWORDS,
  TEMPLATE_SAVED_AS,
  QUICKSTART_NAME,
  quickstartCommands,
  severityWord,
  startAutoCheck,
  summaryRows,
  TEMPLATE_BUTTON_LABEL,
  TEMPLATE_COMMAND_LABEL,
  TOO_MANY_PHOTOS,
  updatableSites,
  uploadReady,
  type PickedItem,
  type SiteChoice,
} from "./quickstart-copy";
import { QUICKSTART_FORMATS, QUICKSTART_LIMITS, type DiffField, type QuickstartFormat } from "./quickstart-types";

/** RS-QUICKSTART-FILE Stream D: the screens' words and rules (copy, commands, picking, summary, review). */

before(() => setUiLanguage("el"));
afterEach(() => setUiLanguage("el"));

const MIB = 1024 * 1024;
const item = (name: string, size = 1000, webkitRelativePath?: string): PickedItem => ({ name, size, ...(webkitRelativePath ? { webkitRelativePath } : {}) });
const site = (slug: string, overrides: Partial<SiteChoice> = {}): SiteChoice => ({ slug, displayName: slug, broken: null, readOnly: false, ...overrides });

test("every text of the screens has its English entry, and the glossary names the feature once", () => {
  const texts = [
    QUICKSTART_NAME,
    TEMPLATE_BUTTON_LABEL,
    CONVERT_BUTTON_LABEL,
    EXPORT_DATA_LABEL,
    IMPORT_DATA_LABEL,
    TEMPLATE_COMMAND_LABEL,
    IMPORT_COMMAND_LABEL,
    CONVERT_COMMAND_LABEL,
    FILE_TOO_LARGE,
    TOO_MANY_PHOTOS,
    BODY_TOO_LARGE,
    FOLDER_EXISTS,
    FILE_UNREADABLE,
    ...Object.values(GROUP_LABELS),
  ];
  for (const text of texts) assert.ok(ENGLISH[text] && ENGLISH[text] !== text, `no English for «${text}»`);
  const entry = EDITOR_GLOSSARY.find((candidate) => candidate.name === QUICKSTART_NAME);
  assert.equal(entry?.english, "Quickstart file");
  assert.deepEqual(driftedEnglish(ENGLISH).map((drifted) => drifted.name), []);
  for (const text of texts) assert.equal(retiredNameIn(text), null, `«${text}» uses a retired name`);
});

test("the format choices are the 14 formats, each with its own name and the picker accepts every extension and .zip", () => {
  assert.deepEqual([...FORMAT_CHOICES], [...QUICKSTART_FORMATS]);
  const names = FORMAT_CHOICES.map(formatLabel);
  assert.equal(new Set(names).size, 14);
  assert.equal(formatLabel("docx"), "Word (.docx)");
  assert.equal(formatLabel("csv"), "CSV (.csv)");
  for (const format of QUICKSTART_FORMATS as readonly QuickstartFormat[]) assert.ok(DATA_FILE_ACCEPT.includes(`.${format}`), format);
  assert.ok(DATA_FILE_ACCEPT.includes(".yml"));
  assert.ok(DATA_FILE_ACCEPT.includes(".zip"));
});

test("the plain-text format is named in the editor language", async () => {
  assert.equal(formatLabel("txt"), "Κείμενο (.txt)");
  await setUiLanguage("en");
  assert.equal(formatLabel("txt"), "Text (.txt)");
});

test("Ctrl K has the five commands, each once, in the plan's words", () => {
  const opened: string[] = [];
  const commands = quickstartCommands([site("a")], (kind) => opened.push(kind));
  assert.deepEqual(
    commands.map((command) => command.label),
    [TEMPLATE_COMMAND_LABEL, IMPORT_COMMAND_LABEL, CONVERT_COMMAND_LABEL, EXPORT_DATA_LABEL, IMPORT_DATA_LABEL],
  );
  assert.equal(new Set(commands.map((command) => command.label)).size, 5);
  assert.ok(commands.every((command) => !command.disabled));
  for (const command of commands) command.onSelect();
  assert.deepEqual(opened, ["quickstartTemplate", "quickstartImport", "quickstartConvert", "siteExport", "siteUpdate"]);
});

// UXF2-B8-A (B8-01): one name for the file everywhere; the update is not the new-site import.
test("UXF2-B8-A: no shown text of the quickstart screens calls the file «αρχείο δεδομένων»; the update has its own verb", () => {
  const retiredName = /αρχεί(?:ο|ου|α|ων) δεδομένων/i;
  const sources = ["./quickstart-copy.ts", "./quickstart-read.ts", "../components/quickstart-site-dialogs.tsx", "./dashboard-copy.ts"];
  for (const file of sources) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    const holder = source.split(/\r?\n/).find((line) => !/^\s*(\*|\/\/|\/\*)/.test(line) && retiredName.test(line));
    assert.equal(holder, undefined, `${file} still shows the retired name: ${holder}`);
  }
  assert.equal(EXPORT_DATA_LABEL, "Εξαγωγή αρχείου γρήγορης έναρξης…");
  assert.equal(IMPORT_DATA_LABEL, "Ενημέρωση από αρχείο γρήγορης έναρξης…");
  assert.notEqual(IMPORT_DATA_LABEL, IMPORT_COMMAND_LABEL);
  for (const hint of [IMPORT_DATA_COMMAND_HINT, TEMPLATE_COMMAND_HINT, BATCH_FILES_NOTE]) assert.doesNotMatch(hint, retiredName);
  assert.match(TEMPLATE_COMMAND_HINT, /κενό αρχείο γρήγορης έναρξης/);
});

test("a read-only site offers export only: the update command waits for a site that can be written", () => {
  const readOnly = site("linked", { readOnly: true });
  const commands = quickstartCommands([readOnly], () => undefined);
  assert.equal(commands.find((command) => command.id === "siteExport")?.disabled, false);
  assert.equal(commands.find((command) => command.id === "siteUpdate")?.disabled, true);
  assert.deepEqual(updatableSites([readOnly, site("local"), site("bad", { broken: "x" })]).map((choice) => choice.slug), ["local"]);
  const none = quickstartCommands([], () => undefined);
  assert.equal(none.find((command) => command.id === "siteExport")?.disabled, true);
  assert.equal(none.find((command) => command.id === "quickstartImport")?.disabled, undefined);
  assert.ok(siteCardActions({ broken: null, readOnly: true }).includes("exportData"));
  assert.ok(!siteCardActions({ broken: null, readOnly: true }).includes("importData"));
  assert.deepEqual(siteCardActions({ broken: "x" }), ["delete"]);
});

test("picking: a data file alone, a zip alone (it holds the data file), a zip beside a data file", () => {
  assert.deepEqual(arrangeUpload({ main: item("a.docx"), folder: [], photos: [] }).file?.name, "a.docx");
  const zipOnly = arrangeUpload({ main: item("pack.zip"), folder: [], photos: [] });
  assert.equal(zipOnly.file?.name, "pack.zip");
  assert.equal(zipOnly.zip, null);
  const both = arrangeUpload({ main: item("a.csv"), folder: [item("more.zip", 10, "f/more.zip")], photos: [] });
  assert.equal(both.file?.name, "a.csv");
  assert.equal(both.zip?.name, "more.zip");
  assert.equal(arrangeUpload({ main: null, folder: [], photos: [item("a.jpg")] }).file, null);
});

test("picking a folder: its data file and every photo at any depth, by file name only", () => {
  const arranged = arrangeUpload({
    main: null,
    folder: [item("client.xlsx", 5, "dr/client.xlsx"), item("portrait.jpg", 5, "dr/portrait.jpg"), item("a.png", 5, "dr/photos/a.png"), item("notes.exe", 5, "dr/notes.exe")],
    photos: [item("extra.webp")],
  });
  assert.equal(arranged.file?.name, "client.xlsx");
  assert.deepEqual(arranged.photos.map((photo) => photo.name), ["portrait.jpg", "a.png", "extra.webp"]);
  assert.deepEqual(arranged.problems, []);
  assert.ok(uploadReady(arranged));
});

test("picking: a second data file in the folder and a duplicate photo name are notes, not problems; a missing data file is not ready", () => {
  const second = arrangeUpload({ main: null, folder: [item("a.docx", 5, "f/a.docx"), item("b.docx", 5, "f/b.docx")], photos: [] });
  assert.equal(second.file?.name, "a.docx");
  assert.deepEqual(second.problems, []);
  assert.equal(second.notes.length, 1);
  assert.ok(uploadReady(second), "a note does not stop the upload");
  const same = arrangeUpload({ main: item("a.docx"), folder: [], photos: [item("p.jpg", 1), item("p.jpg", 2)] });
  assert.equal(same.photos.length, 1);
  assert.deepEqual(same.problems, []);
  assert.equal(same.notes.length, 1);
  assert.ok(uploadReady(same));
  assert.equal(uploadReady(arrangeUpload({ main: null, folder: [], photos: [item("p.jpg")] })), false);
});

test("picking: a data file chosen by hand beats the folder's, so the folder's second data file is not mentioned", () => {
  const arranged = arrangeUpload({ main: item("mine.docx"), folder: [item("a.docx", 5, "f/a.docx"), item("b.docx", 5, "f/b.docx")], photos: [] });
  assert.equal(arranged.file?.name, "mine.docx");
  assert.deepEqual(arranged.notes, []);
  assert.deepEqual(arranged.problems, []);
});

const dataItems = (...names: string[]) => names.map((name) => item(name, 5, `f/${name}`));
const BATCH = { allowBatch: true };

test("batch: two or more top-level data files of a folder, none picked by hand, are one entry each, by name; the single path stays", () => {
  const arranged = arrangeUpload({ main: null, folder: dataItems("b.json", "a.json", "c10.json", "c2.json"), photos: [] }, BATCH);
  assert.deepEqual(arranged.batch.map((entry) => entry.file.name), ["a.json", "b.json", "c2.json", "c10.json"]);
  assert.equal(arranged.file, null);
  assert.ok(uploadReady(arranged));
  assert.deepEqual(arranged.problems, []);
  assert.ok(arranged.notes.some((note) => note.includes("4 αρχεία γρήγορης έναρξης")), arranged.notes.join(" | "));
  assert.ok(!arranged.notes.some((note) => note.includes("χρησιμοποιείται")), "the single-file note is not said in a batch");
  // One data file is the single path as ever, and so is a folder without the option (convert, update).
  const one = arrangeUpload({ main: null, folder: dataItems("a.json"), photos: [] }, BATCH);
  assert.equal(one.file?.name, "a.json");
  assert.deepEqual(one.batch, []);
  const plain = arrangeUpload({ main: null, folder: dataItems("a.json", "b.json"), photos: [] });
  assert.equal(plain.file?.name, "a.json");
  assert.deepEqual(plain.batch, []);
  assert.equal(plain.notes.length, 1);
});

test("batch: a data file picked by hand makes it the single path, and data files deeper in the folder are not counted", () => {
  const byHand = arrangeUpload({ main: item("mine.json"), folder: dataItems("a.json", "b.json"), photos: [] }, BATCH);
  assert.equal(byHand.file?.name, "mine.json");
  assert.deepEqual(byHand.batch, []);
  assert.deepEqual(byHand.notes, []);
  const nested = [item("a.json", 5, "f/a.json"), item("b.json", 5, "f/sub/b.json"), item("c.json", 5, "f/sub/deeper/c.json")];
  const arranged = arrangeUpload({ main: null, folder: nested, photos: [] }, BATCH);
  assert.equal(arranged.file?.name, "a.json");
  assert.deepEqual(arranged.batch, []);
  const twoAndNested = arrangeUpload({ main: null, folder: [...nested, item("d.json", 5, "f/d.json")], photos: [] }, BATCH);
  assert.deepEqual(twoAndNested.batch.map((entry) => entry.file.name), ["a.json", "d.json"]);
});

test("batch: a photo goes with the one data file whose name starts its name or names its subfolder, and with no other", () => {
  const arranged = arrangeUpload(
    {
      main: null,
      folder: [
        ...dataItems("dr-a.json", "dr-a-b.json", "dr-c.json"),
        item("dr-a-portrait.jpg", 5, "f/dr-a-portrait.jpg"),
        item("dr-a-b-portrait.jpg", 5, "f/dr-a-b-portrait.jpg"),
        item("DR-C.PNG", 5, "f/DR-C.PNG"),
        item("logo.png", 5, "f/dr-c/logo.png"),
        item("shared.jpg", 5, "f/shared.jpg"),
        item("dr-aa.jpg", 5, "f/dr-aa.jpg"),
      ],
      photos: [item("dr-a_1.webp")],
    },
    BATCH,
  );
  const photosOf = (name: string) => arranged.batch.find((entry) => entry.file.name === name)?.photos.map((photo) => photo.name);
  assert.deepEqual(photosOf("dr-a.json"), ["dr-a-portrait.jpg", "dr-a_1.webp"]);
  assert.deepEqual(photosOf("dr-a-b.json"), ["dr-a-b-portrait.jpg"], "the longer name wins over its prefix");
  assert.deepEqual(photosOf("dr-c.json"), ["DR-C.PNG", "logo.png"], "a name match, case ignored, and a subfolder match");
  const sent = arranged.batch.flatMap((entry) => entry.photos.map((photo) => photo.name));
  assert.ok(!sent.includes("shared.jpg") && !sent.includes("dr-aa.jpg"), "a photo no data file claims is not sent");
  assert.equal(new Set(sent).size, sent.length, "no photo goes twice");
  assert.ok(arranged.notes.some((note) => note.includes("δεν στέλνονται")), "the photo rule is said");
});

test("batch: a folder of mixed formats is one entry each, with the .zip named like its file and the photos of its name or sub-folder", () => {
  const folder = [
    ...dataItems("dr-a.json", "dr-b.xlsx", "dr-c.docx", "dr-d.csv"),
    item("dr-b.zip", 5, "f/dr-b.zip"),
    item("portrait.jpg", 5, "f/dr-c/portrait.jpg"),
    item("dr-a-logo.png", 5, "f/dr-a-logo.png"),
  ];
  const arranged = arrangeUpload({ main: null, folder, photos: [] }, BATCH);
  assert.deepEqual(arranged.batch.map((entry) => entry.file.name), ["dr-a.json", "dr-b.xlsx", "dr-c.docx", "dr-d.csv"]);
  const entryOf = (name: string) => arranged.batch.find((entry) => entry.file.name === name);
  assert.equal(entryOf("dr-b.xlsx")?.zip?.name, "dr-b.zip");
  assert.deepEqual(entryOf("dr-c.docx")?.photos.map((photo) => photo.name), ["portrait.jpg"]);
  assert.deepEqual(entryOf("dr-a.json")?.photos.map((photo) => photo.name), ["dr-a-logo.png"]);
  assert.equal(entryOf("dr-a.json")?.zip, null);
  assert.equal(entryOf("dr-d.csv")?.zip, null);
  assert.ok(arranged.notes.some((note) => note.includes("dr-a.zip")), "the note names the .zip rule");
  // A .zip no data file is named like, and one deeper in the folder, is not sent.
  const other = arrangeUpload({ main: null, folder: [...dataItems("dr-a.json", "dr-b.json"), item("other.zip", 5, "f/other.zip"), item("dr-a.zip", 5, "f/sub/dr-a.zip")], photos: [] }, BATCH);
  assert.ok(other.batch.every((entry) => entry.zip === null));
});

test("batch: minBatchFiles 1 makes a folder of one data file a batch; without it the same folder is a single import as ever", () => {
  const folder = dataItems("dr-a.json");
  const one = arrangeUpload({ main: null, folder, photos: [] }, { allowBatch: true, minBatchFiles: 1 });
  assert.equal(one.batch.length, 1);
  assert.equal(one.file, null);
  assert.ok(uploadReady(one));
  const plain = arrangeUpload({ main: null, folder, photos: [] }, BATCH);
  assert.deepEqual(plain.batch, []);
  assert.equal(plain.file?.name, "dr-a.json");
});

test("a single folder import still sends its .zip as the zip", () => {
  const arranged = arrangeUpload({ main: null, folder: [...dataItems("dr-a.json"), item("photos.zip", 5, "f/photos.zip")], photos: [] }, BATCH);
  assert.equal(arranged.file?.name, "dr-a.json");
  assert.equal(arranged.zip?.name, "photos.zip");
  assert.deepEqual(arranged.batch, []);
});

test("batch: the size rules are checked per entry, so a big file skips only itself and the body limit counts the entry's own photos", () => {
  const { maxTextBytes, maxBodyBytes } = QUICKSTART_LIMITS;
  const photo = 10 * MIB;
  const folder = [item("a.json", maxTextBytes + 1, "f/a.json"), item("b.json", 5, "f/b.json"), item("b-1.png", photo, "f/b-1.png"), item("b-2.png", photo, "f/b-2.png"), item("a-1.png", photo, "f/a-1.png")];
  const arranged = arrangeUpload({ main: null, folder, photos: [] }, BATCH);
  assert.deepEqual(arranged.problems, [], "no problem stops the whole batch");
  assert.ok(uploadReady(arranged));
  const [first, second] = arranged.batch;
  assert.ok(first.problems.length === 1 && first.problems[0].includes("a.json"), first.problems.join(" | "));
  assert.deepEqual(second.problems, [], "b.json with two 10 MB photos is under the body limit");
  // The folder's five photos together would break the body limit; sent one file at a time they do not.
  assert.ok(Math.ceil((5 * photo * 4) / 3) > maxBodyBytes);
  const five = [item("b.json", 5, "f/b.json"), ...[1, 2, 3, 4, 5].map((number) => item(`b-${number}.png`, photo, `f/b-${number}.png`)), item("c.json", 5, "f/c.json")];
  const heavy = arrangeUpload({ main: null, folder: five, photos: [] }, BATCH);
  assert.equal(heavy.batch[0].problems.length, 1, "five photos of one file break the body limit");
  assert.deepEqual(heavy.batch[1].problems, []);
  // 17 files each with its own small photo send 17 photos in all, one per body.
  const seventeen = Array.from({ length: 17 }, (_unused, index) => [item(`d${index}.json`, 5, `f/d${index}.json`), item(`d${index}-p.jpg`, 1000, `f/d${index}-p.jpg`)]).flat();
  const many = arrangeUpload({ main: null, folder: seventeen, photos: [] }, BATCH);
  assert.equal(many.batch.length, 17);
  assert.ok(many.batch.every((entry) => entry.photos.length === 1 && entry.problems.length === 0));
});

test("picking: a text format has the 4 MB limit, an office format the 25 MB one", () => {
  const { maxTextBytes, maxFileBytes } = QUICKSTART_LIMITS;
  for (const name of ["a.csv", "a.tsv", "a.txt", "a.md", "a.json", "a.yaml", "a.yml", "a.toml", "a.xml"]) {
    assert.equal(arrangeUpload({ main: item(name, maxTextBytes), folder: [], photos: [] }).problems.length, 0, `${name} at the limit`);
    const over = arrangeUpload({ main: item(name, maxTextBytes + 1), folder: [], photos: [] });
    assert.equal(over.problems.length, 1, name);
    assert.ok(over.problems[0].includes(name) && over.problems[0].includes("4 MB"), over.problems[0]);
  }
  for (const name of ["a.docx", "a.xlsx", "a.pdf", "a.odt", "a.ods", "a.xls"]) {
    assert.equal(arrangeUpload({ main: item(name, maxTextBytes + 1), folder: [], photos: [] }).problems.length, 0, `${name} may be bigger than a text file`);
    assert.equal(arrangeUpload({ main: item(name, maxFileBytes + 1), folder: [], photos: [] }).problems.length, 1, name);
  }
});

test("picking: the size rules the server has are said before anything is read", () => {
  const { maxFileBytes, maxZipBytes, maxPhotoBytes, maxPhotos } = QUICKSTART_LIMITS;
  assert.equal(arrangeUpload({ main: item("a.docx", maxFileBytes), folder: [], photos: [] }).problems.length, 0);
  assert.match(arrangeUpload({ main: item("a.docx", maxFileBytes + 1), folder: [], photos: [] }).problems[0], /a\.docx/);
  assert.match(arrangeUpload({ main: item("a.zip", maxZipBytes + 1), folder: [], photos: [] }).problems[0], /a\.zip/);
  assert.equal(arrangeUpload({ main: item("a.zip", maxZipBytes), folder: [], photos: [] }).problems.length, 0);
  assert.match(arrangeUpload({ main: item("a.csv"), folder: [], photos: [item("p.jpg", maxPhotoBytes + 1)] }).problems[0], /p\.jpg/);
  const many = Array.from({ length: maxPhotos + 1 }, (_, index) => item(`p${index}.jpg`, 10));
  assert.equal(arrangeUpload({ main: item("a.csv"), folder: [], photos: many }).problems.length, 1);
  // Three photos of 20 MiB: each is allowed, but the JSON body with base64 (a third larger) is over 60 MiB.
  const heavy = [item("a.jpg", 20 * MIB), item("b.jpg", 20 * MIB), item("c.jpg", 20 * MIB)];
  assert.equal(arrangeUpload({ main: item("a.csv"), folder: [], photos: heavy }).problems.length, 1);
});

// UXF-11: the size comes from the editor's one size format (`number-format.ts`): a Greek comma in Greek, a no-break space before the unit, bytes below 1 KB.
test("sizes read as MB or KB, in the one format of the editor", () => {
  assert.equal(formatSize(25 * MIB), "25 MB");
  assert.equal(formatSize(1.5 * MIB), "1,5 MB");
  assert.equal(formatSize(2048), "2 KB");
  assert.equal(formatSize(10), "10 B");
});

test("problems: a word besides the colour, and the place after the sentence", () => {
  assert.equal(severityWord({ severity: "refusal" }), "Σφάλμα");
  assert.equal(severityWord({ severity: "warning" }), "Προειδοποίηση");
  assert.equal(problemLine({ message: "Λείπει το όνομα.", where: "Φύλλο «Ιατρός», γραμμή 4" }), "Λείπει το όνομα. (Φύλλο «Ιατρός», γραμμή 4)");
  assert.equal(problemLine({ message: "Λείπει το όνομα." }), "Λείπει το όνομα.");
});

test("UXF-02: the import dialog checks a picked single file by itself, once per pick; a folder of several files keeps its button", () => {
  const picked = { name: "a" };
  assert.equal(autoCheckDue({ ready: true, isBatch: false, busy: false, chosen: picked, lastChecked: null }), true, "a new pick is checked");
  assert.equal(autoCheckDue({ ready: true, isBatch: false, busy: false, chosen: picked, lastChecked: picked }), false, "the same pick is not checked twice");
  assert.equal(autoCheckDue({ ready: true, isBatch: false, busy: false, chosen: { name: "b" }, lastChecked: picked }), true, "another pick is");
  assert.equal(autoCheckDue({ ready: false, isBatch: false, busy: false, chosen: picked, lastChecked: null }), false, "no data file yet");
  assert.equal(autoCheckDue({ ready: true, isBatch: false, busy: true, chosen: picked, lastChecked: null }), false, "a check already runs");
  assert.equal(autoCheckDue({ ready: true, isBatch: true, busy: false, chosen: picked, lastChecked: null }), false, "a batch has its own button");
});

test("UXF-02 review: choosing a file starts the check once, however often the dialog draws again; a new pick starts another", () => {
  const lastChecked: { current: { name: string } | null } = { current: null };
  let checks = 0;
  const check = () => {
    checks += 1;
  };
  const firstPick = { name: "a" };
  const draw = (chosen: { name: string }, busy = false) => startAutoCheck({ ready: true, isBatch: false, busy, chosen }, lastChecked, check);
  assert.equal(draw(firstPick), true, "the chosen file starts the check");
  assert.equal(draw(firstPick, true), false, "a draw while it runs");
  assert.equal(draw(firstPick), false, "a draw after it ran");
  assert.equal(checks, 1, "one pick, one check");
  assert.equal(draw({ name: "b" }), true, "another pick");
  assert.equal(checks, 2);
  assert.equal(startAutoCheck({ ready: false, isBatch: false, busy: false, chosen: { name: "c" } }, lastChecked, check), false, "no data file yet");
  assert.equal(checks, 2);
});

test("UXF-02 review: an answer for an older pick is dropped, the one for the current pick is kept", () => {
  const older = { name: "a" };
  const newer = { name: "a+photos" };
  assert.equal(answerIsCurrent(older, older), true);
  assert.equal(answerIsCurrent(older, newer), false, "the Owner picked again while the check ran");
});

test("the import's summary: who, what was found, photos, languages and how many design choices were fixed", () => {
  const rows = summaryRows({
    doctorName: "Δρ. Θεοδώρα Μαυρίδη",
    specialty: "Δερματολόγος",
    locales: ["el", "en"],
    counts: { doctor: 5, services: 4, design: 2, faq: 0 },
    photosFound: 3,
    photosMissing: 1,
    design: { style: "classic", seed: 12 },
  });
  const byLabel = Object.fromEntries(rows.map((row) => [row.label, row.value]));
  assert.equal(byLabel["Ιατρός"], "Δρ. Θεοδώρα Μαυρίδη");
  assert.equal(byLabel["Γλώσσες"], "Ελληνικά και Αγγλικά");
  assert.equal(byLabel["Περιεχόμενο"], "Ιατρός: 5 · Υπηρεσίες: 4");
  assert.equal(byLabel["Φωτογραφίες"], "3 βρέθηκαν, 1 λείπουν");
  assert.equal(byLabel["Επιλογές εμφάνισης"], "1 από 8 ορίστηκαν· οι υπόλοιπες γίνονται τυχαία.");
  assert.equal(byLabel["Παραλλαγή εμφάνισης"], "12", "the seed is on its own line, in plain words (UXF-02: was «Αριθμός παραλλαγής»)");
  assert.equal(rows.find((row) => row.label === "Παραλλαγή εμφάνισης")?.hint, "Ίδιος αριθμός, ίδια εμφάνιση.");
  assert.equal(designSentence({}), "Όλες θα γίνουν τυχαία.");
  assert.equal(designSentence({ seed: 5 }), "Όλες θα γίνουν τυχαία.", "the seed is not one of the look choices");
  assert.equal(DESIGN_LOOK_KEYS.length, 8);
  assert.ok(!(DESIGN_LOOK_KEYS as readonly string[]).includes("seed"));
  const everything = Object.fromEntries(DESIGN_LOOK_KEYS.map((key) => [key, "x"]));
  assert.equal(designSentence({ ...everything, seed: 1 }), "8 από 8 ορίστηκαν· οι υπόλοιπες γίνονται τυχαία.");
  const greekOnly = summaryRows({ doctorName: "x", specialty: "y", locales: ["el"], counts: {}, photosFound: 0, photosMissing: 0, design: {} });
  assert.equal(greekOnly.find((row) => row.label === "Γλώσσες")?.value, "Μόνο ελληνικά");
  assert.equal(greekOnly.find((row) => row.label === "Περιεχόμενο")?.value, "—");
  assert.equal(greekOnly.find((row) => row.label === "Παραλλαγή εμφάνισης"), undefined, "no seed, no seed line");
});

test("the review: «Διαγραφή» defaults to nothing, a ticked row sends its key once, an empty diff is empty", () => {
  const emptied: DiffField[] = [
    { key: "doctor.bio", label: "Βιογραφικό σημείωμα", locale: "el", before: "Κείμενο", after: "" },
    { key: "doctor.bio", label: "Βιογραφικό σημείωμα", locale: "en", before: "Text", after: "" },
    { key: "contact.phone", label: "Τηλέφωνο", locale: null, before: "2310 555 012", after: "" },
  ];
  assert.deepEqual(clearKeys(emptied, new Set()), []);
  assert.deepEqual(clearKeys(emptied, new Set(["doctor.bio"])), ["doctor.bio"], "one tick per key, both languages");
  assert.deepEqual(clearKeys(emptied, new Set(["contact.phone"])), ["contact.phone"]);
  assert.deepEqual(clearKeys(emptied, new Set([diffRowId(emptied[0])])), [], "a row id is not a key");
  const groups = emptiedGroups(emptied);
  assert.deepEqual(groups.map((group) => group.key), ["doctor.bio", "contact.phone"]);
  assert.equal(groups[0].title, "Βιογραφικό σημείωμα (EL, EN)");
  assert.deepEqual(groups[0].values, ["EL: Κείμενο", "EN: Text"]);
  assert.equal(groups[1].title, "Τηλέφωνο");
  assert.deepEqual(groups[1].values, ["2310 555 012"]);
  assert.equal(diffRowId(emptied[1]), "doctor.bio@en");
  assert.equal(fieldTitle(emptied[1]), "Βιογραφικό σημείωμα (EN)");
  assert.equal(fieldTitle(emptied[2]), "Τηλέφωνο");
  const none = { changed: [], added: [], emptied: [], addedPlaces: [], removedPlaces: [] };
  assert.equal(diffIsEmpty(none), true);
  assert.equal(diffIsEmpty({ ...none, removedPlaces: [{ page: "about", label: "Σελίδα" }] }), false);
});

test("a folder that already exists is said under the folder field, and only for the proposed name", () => {
  const proposed = { folder: "dr-a", listName: "Δρ. Α", folderExists: true };
  assert.equal(folderExistsProblem(proposed, "dr-a"), FOLDER_EXISTS);
  assert.equal(FOLDER_EXISTS, "Ο φάκελος υπάρχει ήδη.");
  assert.equal(folderExistsProblem(proposed, "dr-a-2"), null, "a changed name is judged by the other rules");
  assert.equal(folderExistsProblem({ ...proposed, folderExists: false }, "dr-a"), null);
});

test("an apply answer with no revision is «nothing to change»", () => {
  assert.equal(appliedOutcome({ ok: true, revision: 4, changedCount: 2 }), "applied");
  assert.equal(appliedOutcome({ ok: true, nothingToChange: true, changedCount: 0 }), "nothing");
});

test("the unreadable-file sentence is a full sentence", () => {
  assert.equal(FILE_UNREADABLE, "Το αρχείο δεν διαβάζεται· επιλέξτε το ξανά.");
});

test("UXF3-C14-O (C1-10): one name for the blank file in the menu, the dialog, the panel, the refusal and the e-mail; the old names are search words only", () => {
  assert.equal(TEMPLATE_COMMAND_LABEL, "Κενό αρχείο γρήγορης έναρξης…");
  assert.equal(TEMPLATE_DIALOG_TITLE, "Κενό αρχείο γρήγορης έναρξης");
  assert.equal(`${TEMPLATE_DIALOG_TITLE}…`, TEMPLATE_COMMAND_LABEL);
  assert.equal(TEMPLATE_BUTTON_LABEL, "Λήψη κενού αρχείου");
  assert.equal(REFUSAL_TEMPLATE_BUTTON, "Κενό αρχείο γρήγορης έναρξης…");
  assert.equal(TEMPLATE_DOWNLOAD_BUTTON, "Λήψη κενού αρχείου (.docx)");
  assert.equal(TEMPLATE_SAVED_AS, "Το κενό αρχείο αποθηκεύτηκε στις λήψεις ως «{file}».");
  const visible = [TEMPLATE_COMMAND_LABEL, TEMPLATE_DIALOG_TITLE, TEMPLATE_BUTTON_LABEL, REFUSAL_TEMPLATE_BUTTON, TEMPLATE_DOWNLOAD_BUTTON];
  for (const label of visible) {
    assert.ok(label.includes("κενού αρχείου") || label.includes("Κενό αρχείο"), label);
    assert.notEqual(label, "Φόρμα για τον ιατρό…");
    assert.notEqual(label, "Κενό πρότυπο");
  }
  assert.ok(TEMPLATE_COMMAND_KEYWORDS.includes("Φόρμα για τον ιατρό") && TEMPLATE_COMMAND_KEYWORDS.includes("Κενό πρότυπο"), "Ctrl K still finds the old names");
});

test("UXF3-C14-O (C1-10): the blank file's new names have their English, and the fold says it too", () => {
  const english = new Map<string, string>([
    [TEMPLATE_COMMAND_LABEL, "Blank quickstart file…"],
    [TEMPLATE_DIALOG_TITLE, "Blank quickstart file"],
    [TEMPLATE_BUTTON_LABEL, "Download blank file"],
    [TEMPLATE_DOWNLOAD_BUTTON, "Download the blank file (.docx)"],
    [TEMPLATE_SAVED_AS, "The blank file was saved to Downloads as “{file}”."],
    [FILE_FOLD_LABEL, "Blank quickstart file and convert"],
  ]);
  for (const [greek, twin] of english) assert.equal(ENGLISH[greek], twin, greek);
  assert.equal(FILE_FOLD_LABEL, "Κενό αρχείο γρήγορης έναρξης και μετατροπή");
  for (const stale of ["Φόρμα για τον ιατρό…", "Κενό πρότυπο…", "Λήψη προτύπου (.docx)", "Αρχείο για τον ιατρό: κενό πρότυπο, εισαγωγή, μετατροπή"]) {
    assert.equal(ENGLISH[stale], undefined, `the stale entry «${stale}» is removed`);
  }
});

test("UXF3-C14-O review: the refusal hint and the «making» status name the blank file as the buttons do", () => {
  assert.equal(REFUSAL_TEMPLATE_HINT, "Αν το αρχείο δεν φτιάχτηκε από το κενό αρχείο γρήγορης έναρξης, κατεβάστε το κενό αρχείο και στείλτε το στον ιατρό.");
  assert.equal(ENGLISH[REFUSAL_TEMPLATE_HINT], "If the file was not made from the blank quickstart file, download the blank file and send it to the doctor.");
  assert.equal(ENGLISH["Φτιάχνεται το κενό αρχείο…"], "Making the blank file…");
  for (const file of ["quickstart-panel.tsx", "quickstart-dialogs.tsx", "client-email.tsx"]) {
    const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", file), "utf8");
    assert.doesNotMatch(source, /Φτιάχνεται το πρότυπο/, file);
  }
});
