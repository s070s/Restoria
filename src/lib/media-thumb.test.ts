import assert from "node:assert/strict";
import { test } from "node:test";
import { mediaUrlWith } from "@/lib/content-resolve";
import { pickableMedia } from "@/lib/media-pick";
import { isResizableMedia, MEDIA_THUMB_WIDTHS, parseThumbWidth, PREVIEW_WIDTH, sizedMediaUrl, THUMB_WIDTH } from "@/lib/media-thumb";

/** Audit 37 B-2/E-10: small copies of a local site's photos for tiles, previews and the local preview. */

const LOCAL = "/restoria/sites/dr-a/media/services/photo.jpg";

test("parseThumbWidth: no ?w= is the original; only the listed widths are accepted", () => {
  assert.equal(parseThumbWidth(null), null);
  for (const width of MEDIA_THUMB_WIDTHS) assert.equal(parseThumbWidth(String(width)), width);
  for (const raw of ["", "0", "321", "99999", "320.0", " 320", "320px", "-320", "1e3", "0320", "NaN"]) {
    assert.equal(parseThumbWidth(raw), "invalid", JSON.stringify(raw));
  }
});

test("sizedMediaUrl: only a photo under the local media route gets a width", () => {
  assert.equal(sizedMediaUrl(LOCAL, THUMB_WIDTH), `${LOCAL}?w=${THUMB_WIDTH}`);
  assert.equal(sizedMediaUrl("/restoria/sites/dr-a/media/a%20b.PNG", PREVIEW_WIDTH), `/restoria/sites/dr-a/media/a%20b.PNG?w=${PREVIEW_WIDTH}`);
  for (const unchanged of [
    "/media/services/photo.jpg", // the published site: served as it is
    "data:image/jpeg;base64,AAAA", // a file not saved yet
    "blob:preview/1",
    "/restoria/sites/dr-a/media/logo.svg", // needs no copy
    "/restoria/sites/dr-a/media/anim.gif", // would lose its motion
    `${LOCAL}?w=320`, // already asked for a size
    "/restoria/sites/dr-a/public/images/x.jpg", // the public route does not resize
    "https://evil.example/restoria/sites/dr-a/media/x.jpg",
  ]) {
    assert.equal(sizedMediaUrl(unchanged, THUMB_WIDTH), unchanged, unchanged);
  }
});

test("isResizableMedia: jpg, jpeg, png and webp, in any case", () => {
  for (const name of ["a.jpg", "a.JPEG", "a.png", "a.webp"]) assert.ok(isResizableMedia(name), name);
  for (const name of ["a.svg", "a.gif", "a.avif", "a.jpg.txt", "jpg"]) assert.ok(!isResizableMedia(name), name);
});

test("the picker's tiles use a small copy on the local host and the file itself elsewhere", () => {
  const items = pickableMedia([
    { path: "content/media/services/photo.jpg", url: LOCAL },
    { path: "content/media/logo.png", url: "/media/logo.png" },
  ]);
  assert.deepEqual(
    items.map((item) => item.thumbUrl),
    [`${LOCAL}?w=${THUMB_WIDTH}`, "/media/logo.png"],
  );
});

test("the local preview asks for photos at the preview width; the built site keeps its own URLs", () => {
  const bases = { mediaBase: "/restoria/sites/dr-a/media/", publicBase: "/restoria/sites/dr-a/public/" };
  assert.equal(mediaUrlWith(undefined, "content/media/services/photo.jpg", bases), `${LOCAL}?w=${PREVIEW_WIDTH}`);
  assert.equal(mediaUrlWith(undefined, "content/media/logo.svg", bases), "/restoria/sites/dr-a/media/logo.svg");
  assert.equal(mediaUrlWith(undefined, "content/media/services/photo.jpg"), "/media/services/photo.jpg");
});
