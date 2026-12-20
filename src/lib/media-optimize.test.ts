import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildSrcSet,
  canPlaceholder,
  isOptimizableRaster,
  mediaDimensionsFrom,
  mediaExt,
  mediaPathStem,
  mergeMediaDimensions,
  optimizedVariantUrl,
  svgDimensionsFrom,
  RESPONSIVE_WIDTHS,
  serializeMediaDimensions,
  variantFileSuffix,
  widthsFor,
} from "./media-optimize";

test("mediaPathStem strips the content/media/ prefix and the extension", () => {
  assert.equal(mediaPathStem("content/media/menu/gyros.jpg"), "menu/gyros");
  assert.equal(mediaPathStem("content/media/logo.png"), "logo");
});

test("canPlaceholder: images only — a missing video or caption file gets no placeholder picture (BUILD-04)", () => {
  for (const image of ["a.jpg", "a.JPEG", "a.png", "a.webp", "a.gif", "a.avif", "a.svg", "sub/a.png"]) {
    assert.equal(canPlaceholder(`content/media/${image}`), true, image);
  }
  for (const other of ["intro.mp4", "intro.webm", "intro.mov", "intro.el.vtt", "doc.pdf", "sound.mp3"]) {
    assert.equal(canPlaceholder(`content/media/${other}`), false, other);
  }
});

test("mediaExt reads the lowercased extension", () => {
  assert.equal(mediaExt("content/media/menu/gyros.JPG"), "jpg");
  assert.equal(mediaExt("content/media/logo.png"), "png");
});

test("isOptimizableRaster accepts jpg/jpeg/png, rejects svg and anything else", () => {
  assert.equal(isOptimizableRaster("content/media/a.jpg"), true);
  assert.equal(isOptimizableRaster("content/media/a.jpeg"), true);
  assert.equal(isOptimizableRaster("content/media/a.png"), true);
  assert.equal(isOptimizableRaster("content/media/a.svg"), false);
  assert.equal(isOptimizableRaster("content/media/a.webp"), false);
});

test("widthsFor caps at the native width — a 600px source never gets an 800px variant, but gets its own 600", () => {
  assert.deepEqual(widthsFor(600), [400, 600]);
  assert.deepEqual(widthsFor(700), [400, 700], "audit I28: the 700 px Rezūm photo is no longer served at 400 px at most");
});

test("widthsFor includes every step at or under the native width", () => {
  assert.deepEqual(widthsFor(6000), [...RESPONSIVE_WIDTHS]);
  assert.deepEqual(widthsFor(2000), [400, 800, 1200, 1600, 2000], "a source narrower than 2400 gets its own width as the largest");
  assert.deepEqual(widthsFor(1600), [400, 800, 1200, 1600]);
  assert.deepEqual(widthsFor(1200), [400, 800, 1200]);
});

test("widthsFor: a source smaller than the smallest step still gets exactly one variant, its own width", () => {
  assert.deepEqual(widthsFor(200), [200]);
});

test("optimizedVariantUrl: the extension is the format's, whatever the source's own (p30-04: no same-format variants)", () => {
  assert.equal(optimizedVariantUrl("content/media/logo.png", 400, "webp"), "/media-optimized/logo-400.webp");
  assert.equal(optimizedVariantUrl("content/media/logo.png", 400, "avif"), "/media-optimized/logo-400.avif");
  // A `.jpeg` source used to name a same-format `.jpeg` file, but the script wrote `.jpg` for it.
  assert.equal(optimizedVariantUrl("content/media/menu/Gyros.JPEG", 800, "webp"), "/media-optimized/menu/Gyros-800.webp");
  assert.equal(optimizedVariantUrl("content/media/menu/gyros.jpeg", 800, "avif"), "/media-optimized/menu/gyros-800.avif");
});

test("variantFileSuffix is how every variant's name ends: the script, the build cache and the URLs share it (p30-05)", () => {
  assert.equal(variantFileSuffix(400, "webp"), "400.webp");
  assert.equal(variantFileSuffix(1600, "avif"), "1600.avif");
  assert.ok(optimizedVariantUrl("content/media/a/b.png", 800, "avif").endsWith(`/a/b-${variantFileSuffix(800, "avif")}`));
  const script = readFileSync("scripts/media-encode.mjs", "utf8");
  assert.ok(script.includes('variantFileSuffix(width, "webp")') && script.includes('variantFileSuffix(width, "avif")'), "the script writes the names the URLs point at");
});

test("buildSrcSet lists one entry per width, ascending, each tagged with its own width descriptor", () => {
  const srcset = buildSrcSet("content/media/menu/gyros.jpg", 1200, "webp");
  assert.equal(
    srcset,
    "/media-optimized/menu/gyros-400.webp 400w, /media-optimized/menu/gyros-800.webp 800w, /media-optimized/menu/gyros-1200.webp 1200w",
  );
});

test("buildSrcSet in webp format", () => {
  const srcset = buildSrcSet("content/media/menu/gyros.jpg", 400, "webp");
  assert.equal(srcset, "/media-optimized/menu/gyros-400.webp 400w");
});

test("buildSrcSet in avif format: the same widths, every entry ending in .avif (plan 36 task 5)", () => {
  assert.equal(
    buildSrcSet("content/media/services/scan.png", 800, "avif"),
    "/media-optimized/services/scan-400.avif 400w, /media-optimized/services/scan-800.avif 800w",
  );
});

// --- intrinsic dimensions (the responsive-image wiring, 2026-09-12) ----------

test("mediaDimensionsFrom keeps a decoded pair, rounded to whole pixels", () => {
  assert.deepEqual(mediaDimensionsFrom({ width: 1200, height: 800 }), { width: 1200, height: 800 });
  assert.deepEqual(mediaDimensionsFrom({ width: 1200.4, height: 799.6 }), { width: 1200, height: 800 });
});

test("mediaDimensionsFrom records the upright size: EXIF orientations 5-8 swap width and height (plan 53 CODE-001)", () => {
  assert.deepEqual(mediaDimensionsFrom({ width: 400, height: 200, orientation: 6 }), { width: 200, height: 400 });
  assert.deepEqual(mediaDimensionsFrom({ width: 400, height: 200, orientation: 8 }), { width: 200, height: 400 });
  assert.deepEqual(mediaDimensionsFrom({ width: 400, height: 200, orientation: 3 }), { width: 400, height: 200 });
  assert.deepEqual(mediaDimensionsFrom({ width: 400, height: 200, orientation: 1 }), { width: 400, height: 200 });
});

test("mediaDimensionsFrom returns null when either side is missing or unusable", () => {
  assert.equal(mediaDimensionsFrom({ width: 1200 }), null);
  assert.equal(mediaDimensionsFrom({ width: 1200, height: 0 }), null);
  assert.equal(mediaDimensionsFrom({ width: Number.NaN, height: 800 }), null);
  assert.equal(mediaDimensionsFrom(undefined), null);
  assert.equal(mediaDimensionsFrom(null), null);
});

test("serializeMediaDimensions writes {} for an empty run — the exact bytes a media-less build emits", () => {
  assert.equal(serializeMediaDimensions([]), "{}\n");
});

test("serializeMediaDimensions sorts keys and ends in a newline, so an unchanged tree re-emits identical bytes", () => {
  const json = serializeMediaDimensions([
    ["content/media/menu/gyros.jpg", { width: 1200, height: 800 }],
    ["content/media/logo.png", { width: 400, height: 100 }],
  ]);
  assert.equal(
    json,
    `{
  "content/media/logo.png": {
    "width": 400,
    "height": 100
  },
  "content/media/menu/gyros.jpg": {
    "width": 1200,
    "height": 800
  }
}
`,
  );
});

test("mergeMediaDimensions falls back to the decoded pair when nothing is authored", () => {
  assert.deepEqual(
    mergeMediaDimensions({ "content/media/a.jpg": { width: 1200, height: 800 } }, {}, "content/media/a.jpg"),
    { width: 1200, height: 800 },
  );
});

test("mergeMediaDimensions: an authored value wins over the decoder's, per field", () => {
  const generated = { "content/media/a.jpg": { width: 1200, height: 800 } };
  assert.deepEqual(
    mergeMediaDimensions(generated, { "content/media/a.jpg": { width: 1000, height: 500 } }, "content/media/a.jpg"),
    { width: 1000, height: 500 },
  );
  assert.deepEqual(
    mergeMediaDimensions(generated, { "content/media/a.jpg": { width: 1000, height: null } }, "content/media/a.jpg"),
    { width: 1000, height: 800 },
  );
});

test("mergeMediaDimensions ignores an authored value that is not a positive number", () => {
  assert.deepEqual(
    mergeMediaDimensions(
      { "content/media/a.jpg": { width: 1200, height: 800 } },
      { "content/media/a.jpg": { width: 0, height: -5 } },
      "content/media/a.jpg",
    ),
    { width: 1200, height: 800 },
  );
});

test("mergeMediaDimensions returns null for an unknown path, and never reads an inherited key", () => {
  assert.equal(mergeMediaDimensions({}, {}, "content/media/missing.jpg"), null);
  assert.equal(mergeMediaDimensions({}, {}, "constructor"), null);
  assert.equal(mergeMediaDimensions({}, {}, "toString"), null);
});

test("mergeMediaDimensions returns null when only one side of the pair is known anywhere", () => {
  assert.equal(mergeMediaDimensions({}, { "content/media/a.svg": { width: 300 } }, "content/media/a.svg"), null);
});

test("optimize-media encodes AVIF at effort 2 (plan 36 follow-ups: most of the saving, at about webp's speed) and quality 60", () => {
  const script = readFileSync("scripts/media-encode.mjs", "utf8");
  assert.ok(script.includes("const AVIF_EFFORT = 2;"));
  assert.ok(script.includes("const AVIF_QUALITY = 60;"), "sharp's default 50 looks soft on photos (2026-10-28)");
  assert.equal(script.split(".avif(").length - 1, 1, "one AVIF encode");
  assert.ok(script.includes(".avif({ quality: AVIF_QUALITY, effort: AVIF_EFFORT })"));
  const pipeline = readFileSync("scripts/optimize-media.mjs", "utf8");
  assert.ok(pipeline.includes("avifQuality: AVIF_QUALITY"), "the quality is in the cache key, so old variants are encoded again");
});

test("svgDimensionsFrom: the viewBox first, else plain pixel width and height, else nothing (plan 39 A16)", () => {
  assert.deepEqual(svgDimensionsFrom('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.5 40"><path/></svg>'), { width: 121, height: 40 });
  assert.deepEqual(svgDimensionsFrom("<svg viewBox='0,0,300,100' width='50%' height='10'></svg>"), { width: 300, height: 100 }, "commas, single quotes, the viewBox wins");
  assert.deepEqual(svgDimensionsFrom('<?xml version="1.0"?>\n<svg width="64px" height="32"></svg>'), { width: 64, height: 32 });
  assert.equal(svgDimensionsFrom('<svg width="100%" height="100%"></svg>'), null, "a percentage is no size");
  assert.equal(svgDimensionsFrom('<svg viewBox="0 0 0 0"></svg>'), null, "an empty box is no size");
  assert.equal(svgDimensionsFrom("<html></html>"), null);
  assert.equal(svgDimensionsFrom('<g viewBox="0 0 9 9"/><svg></svg>'), null, "only the opening <svg> tag is read");
});
