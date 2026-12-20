import assert from "node:assert/strict";
import { before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";
import { BatchTable } from "../components/quickstart-batch";
import { FOLDER_TAKEN } from "./dashboard-copy";
import {
  assignBatchFolders,
  batchCreateLabel,
  finishedStatus,
  foundStatus,
  isCreatable,
  rowFromCheck,
  skippedRow,
  tickedRows,
  wasStopped,
  type BatchOutcome,
  type BatchRow,
} from "./quickstart-batch";
import {
  BATCH_CHECK_BUTTON,
  BATCH_CHECKING,
  BATCH_COLUMN_FILE,
  BATCH_COLUMN_STATUS,
  BATCH_CREATE_BUTTON,
  BATCH_CREATED,
  BATCH_CREATING,
  BATCH_DONE,
  BATCH_DONE_ONE,
  BATCH_DUPLICATE_SITE,
  BATCH_EMPTY_FILE,
  BATCH_FAILED,
  BATCH_FILES_NOTE,
  BATCH_FOUND,
  BATCH_FAILED_SINGLE,
  BATCH_FOUND_ALL,
  BATCH_FOUND_NONE,
  BATCH_FOUND_ONE,
  BATCH_NOT_MADE,
  BATCH_DONE_SINGLE,
  BATCH_PHOTOS_NOTE,
  BATCH_SKIPPED,
  BATCH_STOPPED,
  BATCH_STOPPING,
  BATCH_WILL_CREATE,
  FOLDER_EXISTS,
} from "./quickstart-copy";
import type { ImportCheck, QuickstartProblem } from "./quickstart-types";

/** RS-QS-FOLDER-17: the batch import's rows, folder names and words. */

before(() => setUiLanguage("el"));

const row = (fileName: string, folder: string, overrides: Partial<BatchRow> = {}): BatchRow => ({
  fileName,
  doctorName: `Δρ. ${fileName}`,
  listName: `Ιατρείο ${fileName}`,
  folder,
  folderExists: false,
  problems: [],
  warnings: [],
  ...overrides,
});

const outcome = (fileName: string, ok: boolean): BatchOutcome =>
  ok ? { fileName, listName: "", folder: "", ok, slug: "dr", editorUrl: "/edit" } : { fileName, listName: "", folder: "", ok, message: "Απέτυχε." };

const refusal: QuickstartProblem = { code: "required_missing", severity: "refusal", message: "Λείπει υποχρεωτικό στοιχείο: Ονοματεπώνυμο ιατρού.", where: "values.doctor.name" };
const warning: QuickstartProblem = { code: "photo_missing", severity: "warning", message: "Η φωτογραφία portrait.jpg δεν βρέθηκε." };

test("a check that passes is a creatable row with the site it proposes; a refused one is skipped with its refusals only", () => {
  const passed: ImportCheck = {
    ok: true,
    problems: [warning],
    summary: { doctorName: "Δρ. Άννα", specialty: "Δερματολόγος", locales: ["el"], counts: {}, photosFound: 0, photosMissing: 1, design: {} },
    proposed: { folder: "anna", listName: "Ιατρείο Άννα", folderExists: true },
  };
  assert.deepEqual(rowFromCheck("a.json", passed), {
    fileName: "a.json",
    doctorName: "Δρ. Άννα",
    listName: "Ιατρείο Άννα",
    folder: "anna",
    folderExists: true,
    problems: [],
    warnings: ["Η φωτογραφία portrait.jpg δεν βρέθηκε."],
  });
  const refused = rowFromCheck("b.json", { ok: false, problems: [warning, refusal], proposed: { folder: "", listName: "", folderExists: false } });
  assert.ok(!isCreatable(refused));
  assert.deepEqual(refused.problems, ["Λείπει υποχρεωτικό στοιχείο: Ονοματεπώνυμο ιατρού. (values.doctor.name)"]);
  assert.deepEqual(refused.warnings, [], "a skipped row lists its reasons, not warnings");
  const bare = rowFromCheck("c.json", { ok: false, problems: [], proposed: { folder: "", listName: "", folderExists: false } });
  assert.deepEqual(bare.problems, ["Το αρχείο δεν μπορεί να εισαχθεί."]);
});

test("folders: the k-th file of the batch with one name gets -k by its position; a site or a folder on disk with the name skips the row", () => {
  const rows = [row("a.json", "dr-same"), row("b.json", "dr-same"), row("c.json", "dr-same"), row("d.json", "dr-taken"), row("e.json", "dr-disk", { folderExists: true }), row("f.json", "dr-own")];
  const assigned = assignBatchFolders(rows, new Set(["dr-taken", "dr-same-3"]));
  assert.deepEqual(assigned.map(isCreatable), [true, true, false, false, false, true]);
  assert.deepEqual(assigned.map((entry) => entry.folder), ["dr-same", "dr-same-2", "dr-same-3", "dr-taken", "dr-disk", "dr-own"]);
  assert.deepEqual(assigned[2].problems, [FOLDER_TAKEN], "the third file's numbered name is a site: skipped, never moved to -4");
  assert.deepEqual(assigned[3].problems, [FOLDER_TAKEN], "the single import's sentence for a folder that a site has");
  assert.deepEqual(assigned[4].problems, [FOLDER_EXISTS], "the single import's sentence for a folder on disk");
  assert.equal(assigned[3].folder, "dr-taken", "a skipped row keeps its proposal, never a numbered name");
  assert.deepEqual(rows.map((entry) => entry.folder), ["dr-same", "dr-same", "dr-same", "dr-taken", "dr-disk", "dr-own"], "the input rows are not changed");
});

test("folders: the same folder run again makes only the files whose site is missing", () => {
  const rows = [row("a.json", "dr-a"), row("b.json", "dr-b"), row("c.json", "dr-c")];
  const rerun = assignBatchFolders(rows, new Set(["dr-a", "dr-c"]));
  assert.deepEqual(rerun.map(isCreatable), [false, true, false]);
  assert.equal(rerun[1].folder, "dr-b");
  assert.ok(assignBatchFolders(rows, new Set(["dr-a", "dr-b", "dr-c"])).every((entry) => !isCreatable(entry)), "nothing is left to make");
});

test("folders: a rerun after a failure keeps the names of two files that want one name", () => {
  const rows = [row("a.json", "dr-same"), row("b.json", "dr-same")];
  const firstRun = assignBatchFolders(rows, new Set());
  assert.deepEqual(firstRun.map((entry) => entry.folder), ["dr-same", "dr-same-2"]);
  // a failed, b made as dr-same-2: the rerun makes a as dr-same and skips b (it was not made again as dr-same-3).
  const aFailed = assignBatchFolders(rows, new Set(["dr-same-2"]));
  assert.deepEqual(aFailed.map(isCreatable), [true, false]);
  assert.equal(aFailed[0].folder, "dr-same");
  assert.deepEqual(aFailed[1].problems, [FOLDER_TAKEN]);
  // a made as dr-same, b failed: the rerun skips a and makes b as dr-same-2 (it was not skipped for ever).
  const bFailed = assignBatchFolders(rows, new Set(["dr-same"]));
  assert.deepEqual(bFailed.map(isCreatable), [false, true]);
  assert.deepEqual(bFailed[0].problems, [FOLDER_TAKEN]);
  assert.equal(bFailed[1].folder, "dr-same-2");
});

test("folders: a numbered name that is another file's own proposal goes to the first of the two; the later one is skipped on every run", () => {
  const rows = [row("a.json", "dr-same"), row("b.json", "dr-same"), row("c.json", "dr-same-2")];
  const assigned = assignBatchFolders(rows, new Set());
  assert.deepEqual(assigned.map((entry) => entry.folder), ["dr-same", "dr-same-2", "dr-same-2"]);
  assert.deepEqual(assigned.map(isCreatable), [true, true, false], "two rows never plan one folder");
  assert.deepEqual(assigned[2].problems, [FOLDER_TAKEN]);
  assert.deepEqual(assignBatchFolders(rows, new Set(["dr-same"])).map(isCreatable), [false, true, false], "the same on a rerun");
});

test("folders: a skipped row keeps its place and takes no folder; a name or folder the editor refuses skips only that row", () => {
  const skipped = skippedRow("bad.json", ["Λείπει το όνομα."]);
  const assigned = assignBatchFolders(
    [row("a.json", "dr-a"), skipped, row("short.json", "x"), row("noname.json", "dr-n", { listName: "  " }), row("device.json", "con"), row("empty.json", ""), row("z.json", "dr-a")],
    new Set(),
  );
  assert.deepEqual(assigned.map(isCreatable), [true, false, false, false, false, false, true]);
  assert.equal(assigned[1], skipped);
  assert.deepEqual(assigned[1].problems, ["Λείπει το όνομα."]);
  assert.equal(assigned[0].folder, "dr-a");
  assert.equal(assigned[6].folder, "dr-a-2", "a skipped row did not take a folder from the others");
  for (const index of [2, 3, 4, 5]) assert.equal(assigned[index].problems.length, 1, assigned[index].fileName);
});

test("folders: a file whose list name is an existing site's name is skipped naming it, and later rows are still numbered by position", () => {
  const rows = [row("a.json", "dr-same", { listName: " Δρ. Α " }), row("b.json", "dr-same", { listName: "Δρ. Β" }), row("c.json", "dr-same", { listName: "Δρ. Γ" })];
  const assigned = assignBatchFolders(rows, new Set(), new Set(["Δρ. Α"]));
  assert.deepEqual(assigned.map(isCreatable), [false, true, true]);
  assert.deepEqual(assigned[0].problems, [ui(BATCH_DUPLICATE_SITE, { name: "Δρ. Α" })]);
  assert.ok(assigned[0].problems[0].includes("«Δρ. Α»"));
  assert.deepEqual(assigned.map((entry) => entry.folder), ["dr-same", "dr-same-2", "dr-same-3"], "the skipped file still counted its place");
  assert.deepEqual(assignBatchFolders(rows, new Set()).map(isCreatable), [true, true, true], "no existing names: nothing changes");
});

test("an ok check whose summary has no doctor's name is a skipped row with the empty-file sentence", () => {
  const proposed = { folder: "anna", listName: "Ιατρείο Άννα", folderExists: false };
  const noName: ImportCheck = { ok: true, problems: [], summary: { doctorName: "  ", specialty: "", locales: ["el"], counts: {}, photosFound: 0, photosMissing: 0, design: {} }, proposed };
  const skipped = rowFromCheck("e.json", noName);
  assert.ok(!isCreatable(skipped));
  assert.deepEqual(skipped.problems, [ui(BATCH_EMPTY_FILE)]);
  assert.deepEqual(rowFromCheck("f.json", { ok: true, problems: [], proposed }).problems, [ui(BATCH_EMPTY_FILE)], "no summary at all");
});

test("tickedRows keeps the creatable rows that are not unticked, in order; finishedStatus and the made-of count only those", () => {
  const rows = [row("a.json", "dr-a"), skippedRow("bad.json", ["x"]), row("b.json", "dr-b"), row("c.json", "dr-c")];
  assert.deepEqual(tickedRows(rows, new Set()).map((entry) => entry.fileName), ["a.json", "b.json", "c.json"]);
  assert.deepEqual(tickedRows(rows, new Set(["b.json", "bad.json"])).map((entry) => entry.fileName), ["a.json", "c.json"]);
  assert.ok(finishedStatus(rows, [outcome("a.json", true), outcome("c.json", true)], false, new Set(["b.json"])).startsWith("Δημιουργήθηκαν 2 από τους 2 ιστοτόπους."));
  assert.ok(finishedStatus(rows, [outcome("a.json", true)], false, new Set(["b.json", "c.json"])).startsWith("Δημιουργήθηκε ο ιστότοπος."), "unticked rows never read as stopped or failed");
});

test("finishedStatus adds one sentence with the number of skipped files (not creatable or unticked), none when nothing was skipped", async () => {
  const rows = [row("a.json", "dr-a"), skippedRow("bad.json", ["x"]), row("b.json", "dr-b"), row("c.json", "dr-c")];
  const made = [outcome("a.json", true), outcome("c.json", true)];
  assert.equal(
    finishedStatus(rows, made, false, new Set(["b.json"])),
    "Δημιουργήθηκαν 2 από τους 2 ιστοτόπους. Παραλείφθηκαν 2 αρχεία· ο λόγος για το καθένα είναι στη λίστα.",
  );
  assert.equal(finishedStatus(rows, [...made, outcome("b.json", true)], false), "Δημιουργήθηκαν 3 από τους 3 ιστοτόπους. Παραλείφθηκε 1 αρχείο· ο λόγος είναι στη λίστα.");
  const allMade = [row("a.json", "dr-a"), row("b.json", "dr-b")];
  assert.equal(finishedStatus(allMade, [outcome("a.json", true), outcome("b.json", true)], false), "Δημιουργήθηκαν 2 από τους 2 ιστοτόπους.", "no second sentence");
  assert.equal(
    finishedStatus(rows, [outcome("a.json", true)], true, new Set(["b.json"])),
    "Η δημιουργία σταμάτησε. Δημιουργήθηκε 1 από τους 2 ιστοτόπους. Παραλείφθηκαν 2 αρχεία· ο λόγος για το καθένα είναι στη λίστα.",
    "a stop's line comes first, the skipped count last",
  );
  await setUiLanguage("en");
  try {
    assert.equal(finishedStatus(rows, made, false, new Set(["b.json"])), "2 of 2 sites were created. 2 files were skipped; the reason for each is in the list.");
    assert.equal(finishedStatus(rows, [...made, outcome("b.json", true)], false), "3 of 3 sites were created. 1 file was skipped; the reason is in the list.");
  } finally {
    await setUiLanguage("el");
  }
});

test("BatchTable: a creatable row has a ticked box named «Δημιουργία του <file>», an unticked one reads «Παραλείπεται» and «Δεν επιλέχθηκε.», a skipped row has no box", () => {
  const rows = [row("a.json", "dr-a"), skippedRow("bad.json", ["Σπασμένο."]), row("b.json", "dr-b")];
  const checked = renderToStaticMarkup(createElement(BatchTable, { phase: { kind: "checked", rows } }));
  const boxes = checked.match(/<input\b[^>]*>/g) ?? [];
  assert.equal(boxes.length, 2);
  assert.ok(boxes.every((box) => box.includes('type="checkbox"') && box.includes("checked")));
  assert.ok(checked.includes('aria-label="Δημιουργία του a.json"') && checked.includes('aria-label="Δημιουργία του b.json"'));
  const some = renderToStaticMarkup(createElement(BatchTable, { phase: { kind: "checked", rows }, unticked: new Set(["b.json"]) }));
  const [first = "", second = ""] = some.match(/<input\b[^>]*>/g) ?? [];
  assert.ok(first.includes("checked") && !second.includes("checked"));
  assert.match(some, /Παραλείπεται<\/span>Δεν επιλέχθηκε\./);
  const done = renderToStaticMarkup(createElement(BatchTable, { phase: { kind: "finished", rows, outcomes: [outcome("a.json", true)], stopped: false }, unticked: new Set(["b.json"]) }));
  assert.ok((done.match(/<input\b[^>]*disabled/g) ?? []).length === 2, "the boxes are fixed once the run has started");
});

test("the create button says how many sites; one site uses the single import's words", () => {
  assert.equal(batchCreateLabel(17), "Δημιουργία 17 ιστοτόπων");
  assert.equal(batchCreateLabel(2), "Δημιουργία 2 ιστοτόπων");
  assert.equal(batchCreateLabel(1), "Δημιουργία ιστότοπου");
});

test("the status sentences: all creatable, one made (singular), many made, in both languages", async () => {
  assert.equal(ui(BATCH_FOUND_ALL, { total: 17 }), "Και τα 17 αρχεία γίνονται ιστότοποι.");
  assert.equal(ui(BATCH_DONE_ONE, { total: 17 }), "Δημιουργήθηκε 1 από τους 17 ιστοτόπους.");
  assert.equal(ui(BATCH_DONE, { made: 16, total: 17 }), "Δημιουργήθηκαν 16 από τους 17 ιστοτόπους.");
  assert.equal(foundStatus(17, 17), "Και τα 17 αρχεία γίνονται ιστότοποι.");
  assert.equal(foundStatus(3, 17), "3 από 17 αρχεία γίνονται ιστότοποι· τα υπόλοιπα παραλείπονται.");
  assert.equal(foundStatus(1, 17), "1 από τα 17 αρχεία γίνεται ιστότοπος· τα υπόλοιπα παραλείπονται.");
  assert.equal(foundStatus(0, 17), "Κανένα αρχείο δεν γίνεται ιστότοπος.");
  assert.equal(finishedStatus([row("a.json", "dr-a")], [outcome("a.json", true)], false), "Δημιουργήθηκε ο ιστότοπος.");
  assert.equal(finishedStatus([row("a.json", "dr-a")], [outcome("a.json", false)], false), "Ο ιστότοπος δεν δημιουργήθηκε.");
  const several = [row("a.json", "dr-a"), row("b.json", "dr-b")];
  assert.equal(finishedStatus(several, [outcome("a.json", false), outcome("b.json", false)], false), "Δημιουργήθηκαν 0 από τους 2 ιστοτόπους.", "made 0 of several keeps the plural form");
  await setUiLanguage("en");
  try {
    assert.equal(ui(BATCH_FOUND_ALL, { total: 17 }), "All 17 files become sites.");
    assert.equal(ui(BATCH_DONE_ONE, { total: 17 }), "1 of 17 sites was created.");
    assert.equal(foundStatus(1, 17), "1 of 17 files becomes a site; the rest are skipped.");
    assert.equal(foundStatus(0, 17), "No file becomes a site.");
    assert.equal(finishedStatus([row("a.json", "dr-a")], [outcome("a.json", true)], false), "The site was created.");
    assert.equal(finishedStatus([row("a.json", "dr-a")], [outcome("a.json", false)], false), "The site was not created.");
  } finally {
    await setUiLanguage("el");
  }
});

test("a finished run's sentence: stopped after 3 of 17, the last row finishing after a stop was asked, made 1, total 1", () => {
  const rows = Array.from({ length: 17 }, (_, index) => row(`f${index}.json`, `dr-${index}`));
  const tried = (count: number, okCount = count) => rows.slice(0, count).map((entry, index) => outcome(entry.fileName, index < okCount));
  assert.ok(wasStopped(3, 17));
  assert.equal(finishedStatus(rows, tried(3), true), "Η δημιουργία σταμάτησε. Δημιουργήθηκαν 3 από τους 17 ιστοτόπους.");
  assert.ok(!wasStopped(17, 17), "a stop asked while the last row was made stops nothing");
  assert.equal(finishedStatus(rows, tried(17), wasStopped(17, 17)), "Δημιουργήθηκαν 17 από τους 17 ιστοτόπους.");
  assert.equal(finishedStatus(rows, tried(17, 1), false), "Δημιουργήθηκε 1 από τους 17 ιστοτόπους.");
  assert.equal(finishedStatus([rows[0]], tried(1), false), "Δημιουργήθηκε ο ιστότοπος.");
});

test("every text of the batch import has its English entry", () => {
  const texts = [
    BATCH_FILES_NOTE,
    BATCH_PHOTOS_NOTE,
    BATCH_CHECK_BUTTON,
    BATCH_CHECKING,
    BATCH_CREATING,
    BATCH_FOUND,
    BATCH_FOUND_ALL,
    BATCH_FOUND_ONE,
    BATCH_FOUND_NONE,
    BATCH_CREATE_BUTTON,
    BATCH_DONE,
    BATCH_DONE_ONE,
    BATCH_DONE_SINGLE,
    BATCH_FAILED_SINGLE,
    BATCH_STOPPING,
    BATCH_STOPPED,
    BATCH_NOT_MADE,
    BATCH_COLUMN_FILE,
    BATCH_COLUMN_STATUS,
    BATCH_WILL_CREATE,
    BATCH_SKIPPED,
    BATCH_CREATED,
    BATCH_FAILED,
  ];
  for (const text of texts) assert.ok(ENGLISH[text] && ENGLISH[text] !== text, `no English for «${text}»`);
});
