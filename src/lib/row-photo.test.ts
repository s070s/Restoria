import assert from "node:assert/strict";
import { test } from "node:test";
import { rowPhoto, type RowPhotoReaders } from "@/lib/row-photo";

/** A site that has one file with a known size and one without. */
const STUB: RowPhotoReaders = {
  mediaUrl: (value) => (typeof value === "string" && value.startsWith("content/media/") ? `/media/${value.slice("content/media/".length)}` : null),
  mediaDimensions: (value) => (value === "content/media/a.jpg" ? { width: 1200, height: 900 } : null),
};

test("rowPhoto: a stored path the site has comes out with its URL and size", () => {
  assert.deepEqual(rowPhoto("content/media/a.jpg", STUB), { src: "content/media/a.jpg", url: "/media/a.jpg", width: 1200, height: 900 });
});

test("rowPhoto: no path, a blank one, no text or an unknown file is no photo, and an unknown size is null", () => {
  for (const value of [undefined, null, 3, "", "   ", "elsewhere/a.jpg"]) assert.equal(rowPhoto(value, STUB), null, JSON.stringify(value));
  assert.deepEqual(rowPhoto("content/media/b.jpg", STUB), { src: "content/media/b.jpg", url: "/media/b.jpg", width: null, height: null });
});
