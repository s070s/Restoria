import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { listMediaLibrary } from "./media-library";

/** A throwaway `content/media/`-shaped directory, isolated per test — never
 * the real content/media/, so these tests can't leave litter there. */
function fixtureDir(files: Record<string, string | object>): string {
  const dir = mkdtempSync(join(tmpdir(), "media-library-test-"));
  for (const [name, contents] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, typeof contents === "string" ? contents : JSON.stringify(contents));
  }
  return dir;
}

test("listMediaLibrary returns every file, nested folders included, sorted by path", () => {
  const dir = fixtureDir({
    "logo.png": "logo-bytes",
    "menu/gyros.jpg": "gyros-bytes",
    "menu/souvlaki.jpg": "souvlaki-bytes",
  });
  try {
    const entries = listMediaLibrary(dir);
    assert.deepEqual(
      entries.map((e) => e.path),
      ["content/media/logo.png", "content/media/menu/gyros.jpg", "content/media/menu/souvlaki.jpg"],
    );
    assert.equal(entries[0].url, "/media/logo.png");
    assert.ok(entries[0].sizeBytes && entries[0].sizeBytes > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("_index.json itself never appears as a listed media file", () => {
  const dir = fixtureDir({ "logo.png": "logo-bytes", "_index.json": {} });
  try {
    const entries = listMediaLibrary(dir);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].path, "content/media/logo.png");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("_index.json metadata (alt/dimensions) merges onto the matching entry", () => {
  const dir = fixtureDir({
    "logo.png": "logo-bytes",
    "_index.json": {
      "content/media/logo.png": {
        alt: { el: "Λογότυπο", en: "Logo" },
        width: 200,
        height: 80,
      },
    },
  });
  try {
    const [entry] = listMediaLibrary(dir);
    assert.deepEqual(entry.alt, { el: "Λογότυπο", en: "Logo" });
    assert.equal(entry.width, 200);
    assert.equal(entry.height, 80);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a malformed _index.json degrades to no metadata rather than throwing", () => {
  const dir = fixtureDir({ "logo.png": "logo-bytes", "_index.json": "not json {" });
  try {
    const entries = listMediaLibrary(dir);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].alt, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a missing content/media/ directory returns an empty list, not a throw", () => {
  const dir = join(tmpdir(), "media-library-test-does-not-exist-" + Date.now());
  assert.deepEqual(listMediaLibrary(dir), []);
});
