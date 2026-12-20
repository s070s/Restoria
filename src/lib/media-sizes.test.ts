import assert from "node:assert/strict";
import { test } from "node:test";
import { mediaSizesOf } from "./media-sizes";

test("mediaSizesOf keeps the files whose width and height are both known and positive", () => {
  const sizes = mediaSizesOf([
    { path: "content/media/a.png", width: 240, height: 300 },
    { path: "content/media/b.png", width: null, height: 300 },
    { path: "content/media/c.png", width: 240, height: null },
    { path: "content/media/d.png", width: 0, height: 10 },
  ]);
  assert.deepEqual(sizes, { "content/media/a.png": { width: 240, height: 300 } });
  assert.deepEqual(mediaSizesOf([]), {});
});
