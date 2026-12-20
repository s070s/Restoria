import assert from "node:assert/strict";
import fs, { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { createSite, listSites, prefetchSiteListing, readSiteDeployAndHandoff, SWEEP_DELAY_MS, updateSiteDeploy } from "./sites";
import { filesReadBy } from "./test-kit";

/**
 * The first dashboard open after the editor starts (RS-SCALE-12): the leftovers sweep runs after the first answer,
 * the list hands each site's `deploy` block to the overview, and `prefetchSiteListing` reads the files of many
 * folders at once — all with the same list as the plain synchronous listing.
 */

function workspace(t: TestContext, name = "sites"): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-cold-"));
  const root = join(base, name);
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

/**
 * A folder without a `site.json` is listed with its own folder times, which a copy of the folder does not keep: those
 * are left out, and the list is put in slug order (the order of the real sites is checked on its own).
 */
function withoutFolderTimes(sites: ReturnType<typeof listSites>): unknown[] {
  const stripped = sites.map((site) => (site.siteId === "" ? { ...site, createdAt: "", updatedAt: "" } : site));
  return stripped.sort((a, b) => a.slug.localeCompare(b.slug));
}

const OLD =new Date(Date.now() - 2 * 60 * 60 * 1000);

test("the leftovers of stopped runs are still removed: a little after the first listing, not before", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  const leftover = join(root, "dr-a", "content", "content.json.tmp-1234-abcdef01");
  const staging = join(root, ".restore-dr-b-0123abcd");
  writeFileSync(leftover, "x");
  mkdirSync(staging);
  for (const path of [leftover, staging]) utimesSync(path, OLD, OLD);

  const listed = listSites();
  assert.equal(listed.length, 1);
  assert.equal(existsSync(leftover), true, "the first answer did not wait for the sweep");
  t.mock.timers.tick(SWEEP_DELAY_MS - 1);
  assert.equal(existsSync(leftover), true, "the sweep waits for its delay");

  t.mock.timers.tick(1);
  assert.equal(existsSync(leftover), false, "the temp file is gone");
  assert.equal(existsSync(staging), false, "the staging folder is gone");
  assert.equal(listSites().length, 1);
});

test("the sweep walks the site folders in slices, so the editor's other work can run between them", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const root = workspace(t);
  mkdirSync(root, { recursive: true });
  const folders = Array.from({ length: 60 }, (_, index) => `site-${String(index).padStart(2, "0")}`);
  const leftovers = folders.map((name) => {
    mkdirSync(join(root, name));
    const file = join(root, name, "site.json.tmp-1234-abcdef01");
    writeFileSync(file, "x");
    utimesSync(file, OLD, OLD);
    return file;
  });
  listSites();
  t.mock.timers.tick(SWEEP_DELAY_MS);
  const gone = () => leftovers.filter((file) => !existsSync(file)).length;
  assert.ok(gone() > 0 && gone() < folders.length, `the first slice only: ${gone()} of ${folders.length}`);
  for (let turn = 0; turn < 5; turn += 1) await new Promise((resolve) => setImmediate(resolve));
  assert.equal(gone(), folders.length, "every folder is swept in the end");
});

test("a listing makes the overview's read of every site.json unnecessary, and a deploy change still shows", (t) => {
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  blankSite("dr-b", "Ιατρείο Β");
  updateSiteDeploy("dr-a", { github: { repo: "fleet/dr-a" } });
  // Another process-like start: the memory of what was read is empty for a new sites folder.
  const second = workspace(t, "sites-2");
  cpSync(root, second, { recursive: true });

  listSites();
  const read = filesReadBy(second, () => {
    for (const slug of ["dr-a", "dr-b"]) readSiteDeployAndHandoff(slug);
  });
  assert.deepEqual(read, [], "the deploy blocks came from the listing's read");
  assert.equal(readSiteDeployAndHandoff("dr-b").deploy, null);

  const changed = updateSiteDeploy("dr-b", { github: { repo: "fleet/dr-b" } });
  assert.deepEqual(readSiteDeployAndHandoff("dr-b").deploy, changed, "a write is seen at once");
});

test("a prefetched first listing is the same list as the plain one, and reads no file afterwards", async (t) => {
  const plainRoot = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  blankSite("dr-b", "Ιατρείο Β");
  blankSite("dr-broken", "Χαλασμένο");
  blankSite("dr-nometa", "Χωρίς site.json");
  writeFileSync(join(plainRoot, "dr-broken", "content", "content.json"), "{ not json");
  rmSync(join(plainRoot, "dr-nometa", "site.json"));
  mkdirSync(join(plainRoot, ".trash"));
  mkdirSync(join(plainRoot, "stray-empty-folder"));
  const plain = listSites();
  assert.equal(plain.length, 5);

  const prefetchedRoot = workspace(t, "sites-prefetched");
  cpSync(plainRoot, prefetchedRoot, { recursive: true });
  await prefetchSiteListing();
  let listed: ReturnType<typeof listSites> = [];
  const read = filesReadBy(prefetchedRoot, () => {
    listed = listSites();
  });
  assert.deepEqual(withoutFolderTimes(listed), withoutFolderTimes(plain));
  const realSites = (list: typeof plain) => list.filter((site) => site.siteId !== "").map((site) => site.slug);
  assert.deepEqual(realSites(listed), realSites(plain), "the same order");
  assert.deepEqual(read, [], "the prefetch had read everything the list needed");
  assert.match(listed.find((site) => site.slug === "dr-broken")?.broken ?? "", /κατεστραμμένο/);
});

test("prefetching is only for the first listing: a later call changes nothing, and an edit after it is read", async (t) => {
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  await prefetchSiteListing();
  const before = listSites();
  await prefetchSiteListing();
  assert.deepEqual(listSites(), before);

  const metaFile = join(root, "dr-a", "site.json");
  const meta = JSON.parse(readFileSync(metaFile, "utf8"));
  // A longer name, so the file's size changes: Windows may leave its modified time as it was for a write right after a save.
  writeFileSync(metaFile, `${JSON.stringify({ ...meta, displayName: "Ιατρείο Βήτα" }, null, 2)}\n`);
  assert.equal(listSites()[0]?.displayName, "Ιατρείο Βήτα");
});

test("one entry the sweep cannot read does not stop it from the entries after it", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const logged = t.mock.method(console, "error", () => undefined);
  const root = workspace(t);
  mkdirSync(root, { recursive: true });
  const leftovers = ["site-a", "site-b", "site-c"].map((name) => {
    mkdirSync(join(root, name));
    const file = join(root, name, "site.json.tmp-1234-abcdef01");
    writeFileSync(file, "x");
    utimesSync(file, OLD, OLD);
    return file;
  });
  listSites();

  const original = fs.readdirSync;
  const failing = ((path: fs.PathLike, options?: unknown) => {
    if (String(path).endsWith("site-b")) throw new Error("locked");
    return original(path, options as never);
  }) as typeof fs.readdirSync;
  fs.readdirSync = failing;
  syncBuiltinESMExports();
  try {
    t.mock.timers.tick(SWEEP_DELAY_MS);
  } finally {
    fs.readdirSync = original;
    syncBuiltinESMExports();
  }
  assert.equal(existsSync(leftovers[0]), false, "the entry before it is swept");
  assert.equal(existsSync(leftovers[1]), true, "the failing entry stays");
  assert.equal(existsSync(leftovers[2]), false, "the entry after it is swept");
  assert.equal(logged.mock.callCount(), 1, "the failure is logged once");
});

test("a site whose content folder is a link is listed as without read-ahead, not from what the link leads to", async (t) => {
  const plainRoot = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  const outside = join(dirname(plainRoot), "outside");
  renameSync(join(plainRoot, "dr-a", "content"), outside);
  try {
    symlinkSync(outside, join(plainRoot, "dr-a", "content"), "junction");
  } catch {
    t.skip("links cannot be made here");
    return;
  }
  const plain = listSites();

  const prefetchedRoot = workspace(t, "sites-prefetched");
  cpSync(plainRoot, prefetchedRoot, { recursive: true, verbatimSymlinks: true });
  // The copy may follow the link into a real folder: make the link again, so the prefetched folder holds a link.
  const copiedContent = join(prefetchedRoot, "dr-a", "content");
  rmSync(copiedContent, { recursive: true, force: true });
  symlinkSync(outside, copiedContent, "junction");
  assert.ok(lstatSync(copiedContent).isSymbolicLink(), "the content folder is a link");
  // The listing reads through the link anyway, so what proves the read-ahead skips it is the read-ahead's own reads.
  const original = fs.promises.readFile;
  const read: string[] = [];
  const recording = ((path: unknown, ...rest: unknown[]) => {
    read.push(String(path));
    return (original as (...args: unknown[]) => Promise<unknown>)(path, ...rest);
  }) as typeof fs.promises.readFile;
  fs.promises.readFile = recording;
  syncBuiltinESMExports();
  try {
    await prefetchSiteListing();
  } finally {
    fs.promises.readFile = original;
    syncBuiltinESMExports();
  }
  assert.ok(read.some((path) => path.includes("dr-a") && path.endsWith("site.json")), "the spy sees the read-ahead's reads");
  assert.deepEqual(
    // A read through the link names the link's path, not its target's.
    read.filter((path) => path.startsWith(outside) || path.includes(join("dr-a", "content"))),
    [],
    "nothing under the link or its target is read ahead",
  );
  assert.deepEqual(withoutFolderTimes(listSites()), withoutFolderTimes(plain));
});

test("a site whose content folder is a link to a broken document is listed without a broken reason", (t) => {
  const root = workspace(t);
  blankSite("dr-a", "Ιατρείο Α");
  const outside = join(dirname(root), "outside");
  renameSync(join(root, "dr-a", "content"), outside);
  writeFileSync(join(outside, "content.json"), "{ not json");
  try {
    symlinkSync(outside, join(root, "dr-a", "content"), "junction");
  } catch {
    t.skip("links cannot be made here");
    return;
  }
  const listed = listSites().find((site) => site.slug === "dr-a");
  assert.ok(listed, "the site is listed");
  assert.equal(listed.broken ?? null, null, "the document outside the site is not read for the listing");
});

test("a prefetch of a sites folder that does not exist answers nothing and fails nothing", async (t) => {
  workspace(t);
  await prefetchSiteListing();
  assert.deepEqual(listSites(), []);
});
