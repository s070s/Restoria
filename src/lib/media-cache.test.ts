/**
 * The image variant cache of `scripts/optimize-media.mjs` (`scripts/media-cache.mjs`, plan 40 F4, todo p30-05), run
 * on a temp folder with small stand-in files: no sharp, so it is quick.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  clearNextFolder,
  copyCacheEntry,
  MEDIA_CACHE_FOLDER,
  MEDIA_CACHE_VERSION,
  mediaCacheDir,
  mediaCacheKey,
  pruneCache,
  readCacheEntry,
  storeCacheEntry,
} from "../../scripts/media-cache.mjs";

const SETTINGS = { widths: [400, 800], avifEffort: 2, encoders: { sharp: "0.35.4", vips: "8.18.6" } };
const PHOTO = Buffer.from("pretend these are the bytes of a photo");
const SIZE = { width: 1200, height: 800 };

let root = "";
let cacheDir = "";

function write(path: string, text = "x") {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
}

/** What the encoder leaves in the output folder for a photo: `<stem>-400.webp` and friends. */
function writeVariants(outputStem: string, suffixes: string[]) {
  for (const suffix of suffixes) write(`${outputStem}-${suffix}`, `bytes of ${suffix}`);
}

const SUFFIXES = ["400.webp", "400.avif", "800.webp", "800.avif"];
const entryFor = (files = SUFFIXES, dimensions: typeof SIZE | null = SIZE) => ({ files, dimensions });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "media-cache-"));
  cacheDir = mediaCacheDir(root);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("media cache key", () => {
  it("is the same for the same bytes and settings, 40 hex characters long", () => {
    const key = mediaCacheKey(PHOTO, SETTINGS);
    assert.match(key, /^[0-9a-f]{40}$/);
    assert.equal(mediaCacheKey(Buffer.from(PHOTO), { ...SETTINGS }), key);
  });

  it("changes with the photo's bytes", () => {
    assert.notEqual(mediaCacheKey(Buffer.from("another photo"), SETTINGS), mediaCacheKey(PHOTO, SETTINGS));
  });

  it("changes with every setting: widths, AVIF effort, and the encoders' versions", () => {
    const key = mediaCacheKey(PHOTO, SETTINGS);
    const changed = [
      { ...SETTINGS, widths: [400, 800, 1200] },
      { ...SETTINGS, avifEffort: 4 },
      { ...SETTINGS, encoders: { sharp: "0.36.0", vips: "8.18.6" } },
      { ...SETTINGS, encoders: { sharp: "0.35.4", vips: "8.19.0" } },
    ];
    for (const settings of changed) assert.notEqual(mediaCacheKey(PHOTO, settings), key, JSON.stringify(settings));
  });

  it("starts with the cache version, so bumping it makes every entry miss", () => {
    assert.ok(Number.isInteger(MEDIA_CACHE_VERSION) && MEDIA_CACHE_VERSION >= 1);
    const sameBytesAsVersionOne = createHash("sha1").update(`${MEDIA_CACHE_VERSION}|${JSON.stringify(SETTINGS)}|`).update(PHOTO).digest("hex");
    assert.equal(mediaCacheKey(PHOTO, SETTINGS), sameBytesAsVersionOne);
    const nextVersion = createHash("sha1").update(`${MEDIA_CACHE_VERSION + 1}|${JSON.stringify(SETTINGS)}|`).update(PHOTO).digest("hex");
    assert.notEqual(mediaCacheKey(PHOTO, SETTINGS), nextVersion);
  });
});

describe("media cache entries", () => {
  it("lives in .next/cache/restoria-media of the repository", () => {
    assert.equal(cacheDir, join(root, ".next", "cache", MEDIA_CACHE_FOLDER));
    assert.equal(MEDIA_CACHE_FOLDER, "restoria-media");
  });

  it("keeps the variants of a photo and gives the same bytes back under any name", () => {
    const outputStem = join(root, "public", "media-optimized", "menu", "gyros");
    writeVariants(outputStem, SUFFIXES);
    const key = mediaCacheKey(PHOTO, SETTINGS);
    assert.equal(readCacheEntry(cacheDir, key), null, "nothing is cached before the first store");

    storeCacheEntry(cacheDir, key, entryFor(), outputStem);
    const entry = readCacheEntry(cacheDir, key);
    assert.deepEqual(entry, { files: SUFFIXES, dimensions: SIZE });

    const otherStem = join(root, "public", "media-optimized", "other", "same-photo");
    copyCacheEntry(cacheDir, key, entry!, otherStem);
    for (const suffix of SUFFIXES) {
      assert.equal(readFileSync(`${otherStem}-${suffix}`, "utf8"), `bytes of ${suffix}`, suffix);
    }
  });

  it("remembers that a photo has no known size", () => {
    const outputStem = join(root, "out", "logo");
    writeVariants(outputStem, ["400.webp"]);
    storeCacheEntry(cacheDir, "k1", entryFor(["400.webp"], null), outputStem);
    assert.deepEqual(readCacheEntry(cacheDir, "k1"), { files: ["400.webp"], dimensions: null });
  });

  it("leaves no temporary folder behind, and storing twice keeps the first entry", () => {
    const outputStem = join(root, "out", "a");
    writeVariants(outputStem, SUFFIXES);
    storeCacheEntry(cacheDir, "k1", entryFor(), outputStem);
    write(`${outputStem}-400.webp`, "changed after the first store");
    storeCacheEntry(cacheDir, "k1", entryFor(), outputStem);
    assert.deepEqual(readdirSync(cacheDir), ["k1"]);
    assert.equal(readFileSync(join(cacheDir, "k1", "400.webp"), "utf8"), "bytes of 400.webp");
  });

  it("a failed store throws, caches nothing and leaves no temporary folder", () => {
    const outputStem = join(root, "out", "missing-files");
    writeVariants(outputStem, ["400.webp"]); // the entry lists four files, one exists
    assert.throws(() => storeCacheEntry(cacheDir, "k1", entryFor(), outputStem));
    assert.equal(readCacheEntry(cacheDir, "k1"), null);
    assert.deepEqual(readdirSync(cacheDir), []);
  });

  it("replaces a damaged entry with a whole one", () => {
    const outputStem = join(root, "out", "a");
    writeVariants(outputStem, SUFFIXES);
    storeCacheEntry(cacheDir, "k1", entryFor(), outputStem);
    rmSync(join(cacheDir, "k1", "800.avif"));
    assert.equal(readCacheEntry(cacheDir, "k1"), null, "a listed file is gone");

    storeCacheEntry(cacheDir, "k1", entryFor(), outputStem);
    assert.deepEqual(readCacheEntry(cacheDir, "k1")?.files, SUFFIXES);
    assert.deepEqual(readdirSync(cacheDir), ["k1"]);
  });

  it("does not trust a damaged or odd manifest: no entry, never a file outside the entry", () => {
    const manifests: unknown[] = [
      "not json at all",
      null,
      [],
      {},
      { files: [], dimensions: SIZE },
      { files: ["400.webp"] },
      { files: ["400.webp"], dimensions: { width: 0, height: 5 } },
      { files: ["400.webp"], dimensions: { width: 1.5, height: 5 } },
      { files: ["../400.webp"], dimensions: SIZE },
      { files: ["sub/400.webp"], dimensions: SIZE },
      { files: ["..\\400.webp"], dimensions: SIZE },
      { files: ["manifest.json"], dimensions: SIZE },
      { files: [400], dimensions: SIZE },
    ];
    manifests.forEach((manifest, index) => {
      const entryDir = join(cacheDir, `k${index}`);
      write(join(entryDir, "400.webp"));
      write(join(entryDir, "manifest.json"), typeof manifest === "string" ? manifest : JSON.stringify(manifest));
      assert.equal(readCacheEntry(cacheDir, `k${index}`), null, JSON.stringify(manifest));
    });
    write(join(cacheDir, "no-manifest", "400.webp"));
    assert.equal(readCacheEntry(cacheDir, "no-manifest"), null);
  });
});

describe("media cache clean-up", () => {
  it("removes every entry this run did not use, and a stopped run's leftovers", () => {
    for (const key of ["used-1", "used-2", "swapped-photo", "used-1.tmp-123-0"]) write(join(cacheDir, key, "manifest.json"));
    const removed = pruneCache(cacheDir, new Set(["used-1", "used-2"]));
    assert.equal(removed, 2);
    assert.deepEqual(readdirSync(cacheDir).sort(), ["used-1", "used-2"]);
  });

  it("has nothing to do when there is no cache folder yet", () => {
    assert.equal(pruneCache(cacheDir, new Set()), 0);
    assert.equal(existsSync(cacheDir), false, "it does not create the folder");
  });
});

describe("clearing .next before a client build", () => {
  it("removes everything but the image variants cache, which keeps its entries", () => {
    write(join(root, ".next", "dev", "types", "routes.d.ts"));
    write(join(root, ".next", "types", "validator.ts"));
    write(join(root, ".next", "BUILD_ID"));
    write(join(root, ".next", "cache", "webpack", "chunk.pack"));
    write(join(root, ".next", "cache", ".tsbuildinfo"));
    write(join(cacheDir, "entry-1", "400.webp"), "kept");
    write(join(cacheDir, "entry-1", "manifest.json"), "{}");

    clearNextFolder(root);

    assert.deepEqual(readdirSync(join(root, ".next")), ["cache"]);
    assert.deepEqual(readdirSync(join(root, ".next", "cache")), [MEDIA_CACHE_FOLDER]);
    assert.equal(readFileSync(join(cacheDir, "entry-1", "400.webp"), "utf8"), "kept");
    assert.equal(readFileSync(join(cacheDir, "entry-1", "manifest.json"), "utf8"), "{}");
  });

  it("copes with a .next that has no cache folder, or no .next at all", () => {
    write(join(root, ".next", "dev", "types", "routes.d.ts"));
    clearNextFolder(root);
    assert.deepEqual(readdirSync(join(root, ".next")), []);
    rmSync(join(root, ".next"), { recursive: true });
    clearNextFolder(root);
    assert.equal(existsSync(join(root, ".next")), false);
  });

  it("is what scripts/build-client.mjs calls, instead of deleting .next whole", () => {
    const script = readFileSync("scripts/build-client.mjs", "utf8");
    assert.ok(script.includes("clearNextFolder(root)"));
    assert.ok(!script.includes("rmSync(nextCacheDir"), "a whole-folder delete would take the cache with it");
  });
});
