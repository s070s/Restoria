import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { test, type TestContext } from "node:test";
import { createSite, listSites, listTrash, trashSite } from "./sites";
import { filesReadBy } from "./test-kit";

/**
 * `listSites` keeps each folder's entry in memory and reads it again only when its files changed (audit 37, L-3):
 * the dashboard of a workspace with hundreds of sites must not read every document on each load. Every case runs
 * in a temp sites root (`RESTORIA_SITES_DIR`).
 */

function workspace(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-list-"));
  const root = join(base, "sites");
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = root;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return root;
}

function blankSite(slug: string, displayName: string): void {
  createSite({ slug, displayName, source: { kind: "blank", vertical: "doctor" } });
}

test("a second listing reads no file of a site that did not change, and gives the same list", (t) => {
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  blankSite("dr-b", "Ιατρείο Β");
  const first = listSites();
  let second: ReturnType<typeof listSites> = [];
  const read = filesReadBy(root, () => {
    second = listSites();
  });
  assert.deepEqual(read, [], "everything came from memory");
  assert.deepEqual(second, first);
});

test("a site whose site.json or document changed is read again, and only that site", (t) => {
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  blankSite("dr-b", "Ιατρείο Β");
  listSites();

  // A hand edit of site.json, in place (not the editor's atomic write), to a name of the same length.
  const metaFile = join(root, "dr-b", "site.json");
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  writeFileSync(metaFile, `${JSON.stringify({ ...meta, displayName: "Ιατρείο Γ" }, null, 2)}\n`);
  let listed: ReturnType<typeof listSites> = [];
  const read = filesReadBy(root, () => {
    listed = listSites();
  });
  assert.ok(read.length > 0);
  assert.ok(read.every((path) => path.includes(`${sep}dr-b${sep}`)), `only dr-b is read again: ${read.join(", ")}`);
  assert.equal(listed.find((site) => site.slug === "dr-b")?.displayName, "Ιατρείο Γ");

  // A broken document shows at once, and so does its repair.
  const documentFile = join(root, "dr-a", "content", "content.json");
  const document = readFileSync(documentFile, "utf8");
  writeFileSync(documentFile, "{ not json");
  assert.match(listSites().find((site) => site.slug === "dr-a")?.broken ?? "", /κατεστραμμένο/);
  writeFileSync(documentFile, document);
  assert.equal(listSites().find((site) => site.slug === "dr-a")?.broken, null);
});

test("a folder that leaves or comes back is listed as it is now", (t) => {
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  blankSite("dr-b", "Ιατρείο Β");
  assert.equal(listSites().length, 2);
  const entry = trashSite("dr-a");
  assert.deepEqual(
    listSites().map((site) => site.slug),
    ["dr-b"],
  );
  // A new site under the trashed one's folder name is a new folder: never the old entry from memory.
  blankSite("dr-a", "Νέο Α");
  assert.equal(listSites().find((site) => site.slug === "dr-a")?.displayName, "Νέο Α");
  rmSync(join(root, "dr-b"), { recursive: true });
  assert.deepEqual(
    listSites().map((site) => site.slug),
    ["dr-a"],
  );
  assert.equal(listTrash()[0].entry, entry.entry);
});

test("what a caller changes in the list never reaches the next listing", (t) => {
  workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  const listed = listSites();
  listed[0].displayName = "Αλλαγμένο";
  listed[0].source.kind = "link";
  assert.equal(listSites()[0].displayName, "Ιατρείο Α");
  assert.equal(listSites()[0].source.kind, "blank");
});

test("the trash says which entries were set up for publishing (a deploy block in their site.json)", (t) => {
  const root = workspace(t);
  blankSite("dr-pub", "Δημοσιευμένος");
  blankSite("dr-plain", "Απλός");
  const metaFile = join(root, "dr-pub", "site.json");
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  writeFileSync(metaFile, `${JSON.stringify({ ...meta, deploy: { mode: "operator" } }, null, 2)}\n`);
  trashSite("dr-pub");
  trashSite("dr-plain");
  const trash = listTrash();
  assert.equal(trash.find((entry) => entry.slug === "dr-pub")?.published, true);
  assert.equal("published" in (trash.find((entry) => entry.slug === "dr-plain") ?? {}), false, "absent, not false");
});
