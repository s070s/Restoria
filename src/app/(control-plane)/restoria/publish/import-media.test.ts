import assert from "node:assert/strict";
import nodeFs, { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, type PathLike } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { importRepoMedia } from "./publish-checkout";

/**
 * «Λήψη αλλαγών» copies the owner's uploads from the working copy into the site folder (plan 40, L8): every file
 * is written through a temp file and a rename, and a local file that GitHub's version replaces is kept first in
 * `.history/media/<stamp>/`. Plain temp folders, no git, no network.
 */

const NOW = new Date("2026-10-07T09:00:00.123Z");
const KEPT = ".history/media/2026-10-07T09-00-00-123Z";

/** A working copy folder and a site folder, both empty and removed when the test ends. */
function folders(t: TestContext): { repo: string; site: string } {
  const base = mkdtempSync(join(tmpdir(), "restoria-import-media-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return { repo: join(base, "repo"), site: join(base, "site") };
}

function put(root: string, path: string, text: string): void {
  const file = join(root, ...path.split("/"));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function read(root: string, path: string): string {
  return readFileSync(join(root, ...path.split("/")), "utf8");
}

/** Every file below `root`, as forward-slash paths. */
function filesUnder(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length + 1).split("\\").join("/"))
    .sort();
}

test("a new file is added, a changed one replaces the local copy that is kept first, any other local file stays", (t) => {
  const { repo, site } = folders(t);
  put(repo, "public/images/new.jpg", "new on GitHub");
  put(repo, "public/images/hero.jpg", "hero on GitHub");
  put(repo, "content/media/gallery/same.png", "the same");
  put(repo, "content/media/mine.png", "older on GitHub");
  put(repo, "content/media/added.png", "added on GitHub");
  put(site, "public/images/hero.jpg", "my hero");
  put(site, "content/media/gallery/same.png", "the same");
  put(site, "content/media/mine.png", "my own copy");

  const changedOnline = ["public/images/hero.jpg", "content/media/gallery/same.png", "content/media/added.png"];
  const copied = importRepoMedia(repo, site, changedOnline, NOW);

  assert.equal(copied, 3, "the new file, the added one and the replaced one");
  assert.equal(read(site, "public/images/new.jpg"), "new on GitHub");
  assert.equal(read(site, "content/media/added.png"), "added on GitHub", "changed online but missing here: simply added");
  assert.equal(read(site, "public/images/hero.jpg"), "hero on GitHub");
  assert.equal(read(site, `${KEPT}/public/images/hero.jpg`), "my hero", "the replaced local file, under its own path in the site");
  assert.equal(read(site, "content/media/mine.png"), "my own copy", "not changed online: never replaced");
  assert.deepEqual(
    filesUnder(site).filter((file) => file.startsWith(".history/")),
    [`${KEPT}/public/images/hero.jpg`],
    "only the replaced file is kept: not the unchanged one, not the added ones",
  );
  assert.deepEqual(filesUnder(site).filter((file) => file.includes(".tmp-")), [], "no temp file is left");
});

test("a second import in the same state copies nothing and keeps nothing more", (t) => {
  const { repo, site } = folders(t);
  put(repo, "public/images/hero.jpg", "hero on GitHub");
  put(site, "public/images/hero.jpg", "my hero");
  const changedOnline = ["public/images/hero.jpg"];
  assert.equal(importRepoMedia(repo, site, changedOnline, NOW), 1);
  assert.equal(importRepoMedia(repo, site, changedOnline, new Date("2026-10-07T10:00:00.000Z")), 0);
  assert.deepEqual(readdirSync(join(site, ".history", "media")), ["2026-10-07T09-00-00-123Z"]);
});

test("when the new file cannot be written the local one is intact, kept as well, and no half file is left", (t) => {
  const { repo, site } = folders(t);
  put(repo, "public/images/hero.jpg", "hero on GitHub");
  put(site, "public/images/hero.jpg", "my hero");
  const realRename = nodeFs.renameSync;
  // The disk fills up when the new file is moved into place (not a transient error, so no retry waits).
  t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    if (String(to) === join(site, "public", "images", "hero.jpg")) throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    return realRename(from, to);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => importRepoMedia(repo, site, ["public/images/hero.jpg"], NOW), /disk full/);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.equal(read(site, "public/images/hero.jpg"), "my hero", "never half-written");
  assert.equal(read(site, `${KEPT}/public/images/hero.jpg`), "my hero");
  assert.deepEqual(filesUnder(site).filter((file) => file.includes(".tmp-")), [], "the temp file is removed");
});

test("a new file that cannot be written leaves no half file for the next import to mistake for a finished one", (t) => {
  const { repo, site } = folders(t);
  put(repo, "content/media/photo.png", "photo on GitHub");
  mkdirSync(join(site, "content", "media"), { recursive: true });
  const realRename = nodeFs.renameSync;
  t.mock.method(nodeFs, "renameSync", (from: PathLike, to: PathLike) => {
    if (String(to).endsWith("photo.png")) throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    return realRename(from, to);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => importRepoMedia(repo, site, [], NOW), /disk full/);
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  assert.equal(existsSync(join(site, "content", "media", "photo.png")), false);
  assert.deepEqual(filesUnder(site), []);
  assert.equal(importRepoMedia(repo, site, [], NOW), 1, "the next import copies it");
  assert.equal(read(site, "content/media/photo.png"), "photo on GitHub");
});

test("when the local file cannot be kept, nothing is replaced", (t) => {
  const { repo, site } = folders(t);
  put(repo, "public/images/hero.jpg", "hero on GitHub");
  put(site, "public/images/hero.jpg", "my hero");
  put(site, ".history", "this is a file, so no folder can be made inside it");
  assert.throws(() => importRepoMedia(repo, site, ["public/images/hero.jpg"], NOW));
  assert.equal(read(site, "public/images/hero.jpg"), "my hero", "the local file is untouched");
});
