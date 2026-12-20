import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { compareDir, differencesHash, livePictureDir, picturePath, readCompare, saveCompare, startCompare, type SavedCompare } from "./compare-store";
import type { CompareView } from "./page-compare";

/** One site's saved page compare, in a temp data folder. */

function dataFolder(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "compare-store-"));
  const previous = process.env.RESTORIA_DATA_DIR;
  process.env.RESTORIA_DATA_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_DATA_DIR;
    else process.env.RESTORIA_DATA_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

const VIEWS: CompareView[] = [
  { path: "/el", width: 390, scheme: "dark" },
  { path: "/en", width: 1280, scheme: "light" },
];

test("the differences hash: the same views in any order give it again; another view or engine does not", () => {
  const hash = differencesHash("sha-1", VIEWS);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(differencesHash("sha-1", [...VIEWS].reverse()), hash);
  assert.notEqual(differencesHash("sha-2", VIEWS), hash);
  assert.notEqual(differencesHash("sha-1", [VIEWS[0], { ...VIEWS[1], scheme: "dark" }]), hash);
  assert.notEqual(differencesHash("sha-1", [VIEWS[0]]), hash);
});

test("a new compare empties only the site's folder; a result is saved and read back", (t) => {
  const data = dataFolder(t);
  const profile = join(data, "compare", ".browser-profile");
  const other = join(data, "compare", "dr-b", "result.json");
  mkdirSync(profile, { recursive: true });
  mkdirSync(join(data, "compare", "dr-b"), { recursive: true });
  writeFileSync(other, "{}");
  const first = startCompare("dr-a");
  writeFileSync(join(first.pictureDir, "000-390-light-before.png"), "PNG");
  mkdirSync(first.afterOut);
  assert.equal(readCompare("dr-a"), null);
  const saved: SavedCompare = { kind: "before_push", engineSha: "sha-1", at: "2026-11-28T10:00:00.000Z", result: { views: 4, identical: 4, differences: [], allowed: [], unloaded: [] }, differencesHash: differencesHash("sha-1", []) };
  saveCompare("dr-a", saved);
  assert.deepEqual(readCompare("dr-a"), saved);

  const again = startCompare("dr-a");
  assert.equal(again.pictureDir, join(compareDir("dr-a"), "pictures"));
  assert.ok(existsSync(again.pictureDir));
  assert.ok(!existsSync(join(again.pictureDir, "000-390-light-before.png")));
  assert.ok(!existsSync(again.afterOut));
  assert.equal(readCompare("dr-a"), null);
  assert.ok(existsSync(profile) && existsSync(other), "the browser profile and other sites stay");
});

test("the live compare keeps its own result and pictures when a later upgrade starts its compare", (t) => {
  dataFolder(t);
  const live: SavedCompare = { kind: "live", engineSha: "sha-1", at: "2026-11-28T10:00:00.000Z", result: { views: 1, identical: 0, differences: [], allowed: [], unloaded: [] }, differencesHash: differencesHash("sha-1", []) };
  mkdirSync(livePictureDir("dr-a"), { recursive: true });
  writeFileSync(join(livePictureDir("dr-a"), "000-390-light-before.png"), "PNG");
  saveCompare("dr-a", live);
  assert.equal(readCompare("dr-a"), null, "the compare before a push is not the live one");

  const { pictureDir } = startCompare("dr-a");
  writeFileSync(join(pictureDir, "000-390-light-before.png"), "OTHER");
  const before: SavedCompare = { ...live, kind: "before_push" };
  saveCompare("dr-a", before);
  assert.deepEqual(readCompare("dr-a", "live"), live, "the live result survives the new compare");
  assert.deepEqual(readCompare("dr-a"), before);
  assert.equal(readFileSync(picturePath("dr-a", "000-390-light-before.png", "live") ?? "", "utf8"), "PNG");
  assert.equal(readFileSync(picturePath("dr-a", "000-390-light-before.png") ?? "", "utf8"), "OTHER");
});

test("a picture is found only by a name the compare writes", (t) => {
  dataFolder(t);
  const { pictureDir } = startCompare("dr-a");
  writeFileSync(join(pictureDir, "003-1280-dark-after.png"), "PNG");
  assert.equal(picturePath("dr-a", "003-1280-dark-after.png"), join(pictureDir, "003-1280-dark-after.png"));
  // Past 250 pages the views' numbers have four digits.
  for (const name of ["1000-390-light-before.png", "12345-1280-dark-after.png"]) {
    writeFileSync(join(pictureDir, name), "PNG");
    assert.equal(picturePath("dr-a", name), join(pictureDir, name), name);
  }
  const refused = ["004-1280-dark-after.png", "../result.json", "x-1280-dark-after.png", "003-1280-dark-after.png.txt", "03-1280-dark-after.png", "../pictures/003-1280-dark-after.png", "003/../003-1280-dark-after.png", "003-1280-dark-after.png\n"];
  for (const name of refused) {
    assert.equal(picturePath("dr-a", name), null, name);
  }
  assert.throws(() => compareDir(".browser-profile"));
  assert.throws(() => compareDir("../repos"));
});
