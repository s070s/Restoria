import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, test, type TestContext } from "node:test";
import { ContentSchema } from "@/lib/schema";
import { setUiLanguage } from "@/lib/ui-text";
import { assignBatchFolders, isCreatable, rowFromCheck } from "./quickstart-batch";
import { arrangeUpload, isQuickstartJsonText } from "./quickstart-copy";
import { checkImport, createImport } from "./quickstart-server";
import type { ImportRequest } from "./quickstart-types";
import { readSite, sitesRoot } from "./sites";

/**
 * RS-QS-FOLDER-17: the 17 invented doctors of `scripts/e2e-fixtures/quickstart-folder-17/` (the folder the editor run
 * points the import at) read with the real readers: each is accepted and yields its own site, and the batch rules give
 * the 17 sites 17 distinct folders.
 */

before(() => setUiLanguage("el"));

const FIXTURE_FOLDER = join(process.cwd(), "scripts", "e2e-fixtures", "quickstart-folder-17");
const FIXTURE_COUNT = 17;
const fixtureNames = readdirSync(FIXTURE_FOLDER).filter((name) => name.endsWith(".json")).sort();

const textOf = (name: string) => readFileSync(join(FIXTURE_FOLDER, name), "utf8");
const requestOf = (name: string, check: boolean): ImportRequest => ({ upload: { file: { name, data: Buffer.from(readFileSync(join(FIXTURE_FOLDER, name))).toString("base64") } }, check });

function workspace(t: TestContext): void {
  const base = mkdtempSync(join(tmpdir(), "restoria-qs-folder-17-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
}

test("the fixture folder holds 17 quick-start .json files with plain ASCII names and nothing else", () => {
  assert.equal(readdirSync(FIXTURE_FOLDER).length, FIXTURE_COUNT, "only the 17 files");
  assert.equal(fixtureNames.length, FIXTURE_COUNT);
  for (const name of fixtureNames) {
    assert.match(name, /^[a-z0-9][a-z0-9-]*\.json$/, name);
    assert.ok(isQuickstartJsonText(textOf(name)), `${name} is not a quick-start file`);
  }
});

test("picked as a folder the 17 files are a batch of 17 with no photo to send", () => {
  const picked = fixtureNames.map((name) => ({ name, size: statSync(join(FIXTURE_FOLDER, name)).size, webkitRelativePath: `quickstart-folder-17/${name}` }));
  const arranged = arrangeUpload({ main: null, folder: picked, photos: [] }, { allowBatch: true });
  assert.equal(arranged.batch.length, FIXTURE_COUNT);
  assert.deepEqual(arranged.batch.map((entry) => entry.file.name), fixtureNames);
  assert.ok(arranged.batch.every((entry) => entry.photos.length === 0 && entry.problems.length === 0));
  assert.deepEqual(arranged.problems, []);
});

test("every fixture passes the real check with no refusal and no warning, and proposes its own site", async (t) => {
  workspace(t);
  const rows = [];
  const doctors = new Set<string>();
  const listNames = new Set<string>();
  const proposedFolders = new Set<string>();
  for (const name of fixtureNames) {
    const check = await checkImport(requestOf(name, true));
    assert.deepEqual(check.problems, [], `${name} has problems`);
    assert.ok(check.ok && check.summary, name);
    assert.equal(check.proposed.folderExists, false, name);
    doctors.add(check.summary.doctorName);
    listNames.add(check.proposed.listName);
    proposedFolders.add(check.proposed.folder);
    rows.push(rowFromCheck(name, check));
  }
  assert.equal(doctors.size, FIXTURE_COUNT, "17 distinct doctors");
  assert.equal(listNames.size, FIXTURE_COUNT, "17 distinct list names");
  assert.equal(proposedFolders.size, FIXTURE_COUNT, "17 distinct proposed folders");
  const assigned = assignBatchFolders(rows, new Set());
  assert.ok(assigned.every(isCreatable));
  assert.equal(new Set(assigned.map((row) => row.folder)).size, FIXTURE_COUNT);
});

test("every fixture makes a hidden draft site of its own doctor, sequentially, as a single import would", async (t) => {
  workspace(t);
  const made: { folder: string; doctor: string }[] = [];
  for (const name of fixtureNames) {
    const check = await checkImport(requestOf(name, true));
    const folder = check.proposed.folder;
    const created = await createImport({ ...requestOf(name, false), site: { folder, listName: check.proposed.listName } }, { scheduleBackup: () => undefined });
    assert.equal(created.slug, folder);
    const { content } = readSite(folder);
    assert.doesNotThrow(() => ContentSchema.parse(content), name);
    assert.equal(content.identity.noindex, true, `${name}: nothing is published`);
    assert.ok(JSON.stringify(content).includes(check.summary?.doctorName ?? "no doctor"), `${name}: the site holds its doctor's name`);
    made.push({ folder, doctor: check.summary?.doctorName ?? "" });
  }
  assert.equal(new Set(made.map((site) => site.folder)).size, FIXTURE_COUNT);
  assert.equal(readdirSync(sitesRoot()).filter((entry) => !entry.startsWith(".")).length, FIXTURE_COUNT, "17 sites and no staging folder left");
});
