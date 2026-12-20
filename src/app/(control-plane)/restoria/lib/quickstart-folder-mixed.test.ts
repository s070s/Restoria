process.env.TZ = "Europe/Athens";

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test, type TestContext } from "node:test";
import { setUiLanguage, ui } from "@/lib/ui-text";
import { assignBatchFolders, isCreatable, rowFromCheck, skippedRow, tickedRows, type BatchRow } from "./quickstart-batch";
import { BATCH_DUPLICATE_SITE, refusals } from "./quickstart-copy";
import { writeQuickstart } from "./quickstart-convert";
import { readQuickstartUpload } from "./quickstart-read";
import { checkImport } from "./quickstart-server";
import type { QuickstartFormat } from "./quickstart-types";

/**
 * RS-QS-FOLDER-UI-g: a folder of mixed quickstart formats (the first four invented doctors of the RS-QS-FOLDER-17
 * fixtures, written as .json, .xlsx, .docx and .csv) read with the real readers becomes the expected creatable and
 * skipped rows: a broken file and a doctor who has a site already are skipped with their reasons, and an unticked row
 * is left out.
 */

before(() => setUiLanguage("el"));

const FIXTURE_FOLDER = join(process.cwd(), "scripts", "e2e-fixtures", "quickstart-folder-17");
const FORMATS: readonly { name: string; format: QuickstartFormat; fixture: string }[] = readdirSync(FIXTURE_FOLDER)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .slice(0, 4)
  .map((fixture, index) => {
    const format = (["json", "xlsx", "docx", "csv"] as const)[index];
    return { name: `dr-${index + 1}.${format}`, format, fixture };
  });

/** The fixture doctor written in the file's format: the real writer, read back by the real reader in the check. */
async function fileBytes(entry: (typeof FORMATS)[number]): Promise<Buffer> {
  const original = readFileSync(join(FIXTURE_FOLDER, entry.fixture));
  if (entry.format === "json") return original;
  const outcome = await readQuickstartUpload({ file: { name: entry.fixture, data: original.toString("base64") } }, { purpose: "convert", uiLanguage: "el" });
  const written = await writeQuickstart(outcome.bundle, { format: entry.format, labels: "el" });
  assert.ok(written.fileName.endsWith(`.${entry.format}`), `${entry.name} is written as ${entry.format}, not as a zip: ${written.fileName}`);
  return Buffer.from(written.bytes);
}

const requestOf = (name: string, bytes: Uint8Array) => ({ upload: { file: { name, data: Buffer.from(bytes).toString("base64") } }, check: true });

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-qs-folder-mixed-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

test("a folder of .json, .xlsx, .docx and .csv doctors, a broken file and a doctor with a site already becomes the expected rows", async (t) => {
  workspace(t);
  assert.deepEqual(FORMATS.map((entry) => entry.format), ["json", "xlsx", "docx", "csv"]);
  const rows: BatchRow[] = [];
  for (const entry of FORMATS) {
    const check = await checkImport(requestOf(entry.name, await fileBytes(entry)));
    assert.deepEqual(check.problems, [], `${entry.name} has problems`);
    rows.push(rowFromCheck(entry.name, check));
  }
  // RS-AUD-03-x-ya: a file with no template value is answered 200 {ok:false, problems} (no failed request), the row the batch screen makes.
  const brokenCheck = await checkImport(requestOf("broken.xlsx", Buffer.from("not a workbook")));
  assert.equal(brokenCheck.ok, false, "a broken file is refused");
  assert.ok(refusals(brokenCheck.problems).length > 0, "with a refusal that says why");
  rows.push(rowFromCheck("broken.xlsx", brokenCheck));

  // Four readable files, one broken: the broken one is skipped with a reason before any folder rule runs.
  assert.deepEqual(rows.map(isCreatable), [true, true, true, true, false]);
  assert.ok(rows[4].problems.length > 0, "the broken file says why");
  assert.equal(new Set(rows.slice(0, 4).map((row) => row.doctorName)).size, 4, "four distinct doctors");

  const assigned = assignBatchFolders(rows, new Set());
  assert.deepEqual(assigned.map(isCreatable), [true, true, true, true, false]);
  assert.equal(new Set(assigned.slice(0, 4).map((row) => row.folder)).size, 4, "four distinct folders");

  // The fourth doctor has a site already: only that file is skipped, with the duplicate sentence naming it.
  const withSite = assignBatchFolders(rows, new Set(), new Set([rows[3].listName]));
  assert.deepEqual(withSite.map(isCreatable), [true, true, true, false, false]);
  assert.deepEqual(withSite[3].problems, [ui(BATCH_DUPLICATE_SITE, { name: rows[3].listName.trim() })]);

  // Unticking one of the three left leaves two to create.
  assert.deepEqual(tickedRows(withSite, new Set()).map((row) => row.fileName), ["dr-1.json", "dr-2.xlsx", "dr-3.docx"]);
  assert.equal(tickedRows(withSite, new Set(["dr-2.xlsx"])).length, 2);
  assert.equal(tickedRows(assigned, new Set(["dr-2.xlsx"])).length, 3, "of the four creatable rows, one unticked leaves three");
});
