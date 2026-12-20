import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITS } from "@/lib/limits";
import { parseStagedMedia } from "./staged-media";

const EBML = [0x1a, 0x45, 0xdf, 0xa3];
const ftyp = (brand: string) => [0, 0, 0, 0x14, ...Buffer.from(`ftyp${brand}`)];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A data URL of the type `mime` whose file starts with `head` and is `size` bytes long. */
const dataUrl = (mime: string, head: number[], size = 64) => {
  const bytes = Buffer.alloc(Math.max(size, head.length));
  bytes.set(head);
  return `data:${mime};base64,${bytes.toString("base64")}`;
};
const accepts = (path: string, url: string) => parseStagedMedia({ stagedMedia: [{ path, dataUrl: url }] }) !== null;

test("a small WebM, MP4 or MOV is accepted under content/media/video/", () => {
  assert.ok(accepts("content/media/video/clip.webm", dataUrl("video/webm", EBML)));
  assert.ok(accepts("content/media/video/clip.mp4", dataUrl("video/mp4", ftyp("isom"))));
  assert.ok(accepts("content/media/video/clip.mov", dataUrl("video/quicktime", ftyp("qt  "))));
  assert.ok(accepts("content/media/video/clip.webm", dataUrl("video/webm", EBML, LIMITS.maxVideoBytes)), "exactly 3 MB");
});

test("a video elsewhere, under another type, with other bytes or too big is refused, as is any other basename", () => {
  const webm = dataUrl("video/webm", EBML);
  for (const path of ["content/media/uploads/clip.webm", "content/media/clip.webm", "content/media/video/more/clip.webm", "content/media/Video/clip.webm"]) {
    assert.equal(accepts(path, webm), false, path);
  }
  assert.equal(accepts("content/media/video/clip.webm", dataUrl("video/mp4", ftyp("isom"))), false, "a .webm carrying video/mp4");
  assert.equal(accepts("content/media/video/clip.webm", dataUrl("video/webm", PNG)), false, "a .webm whose bytes are a PNG");
  assert.equal(accepts("content/media/video/clip.mp4", dataUrl("video/mp4", EBML)), false);
  assert.equal(accepts("content/media/video/clip.webm", dataUrl("video/webm", EBML, LIMITS.maxVideoBytes + 1)), false, "over 3 MB");
  for (const name of ["page.html", "icon.svg", "clip.mkv"]) assert.equal(accepts(`content/media/video/${name}`, webm), false, name);
});

test("the image rules stay: matching type and bytes anywhere under content/media/, past 3 MB too", () => {
  const png = dataUrl("image/png", PNG);
  assert.ok(accepts("content/media/uploads/photo.png", png));
  assert.ok(accepts("content/media/video/poster.png", png));
  assert.ok(accepts("content/media/uploads/big.png", dataUrl("image/png", PNG, LIMITS.maxVideoBytes + 1)));
  assert.equal(accepts("content/media/uploads/photo.png", dataUrl("image/png", EBML)), false);
  assert.equal(accepts("content/media/uploads/photo.png", dataUrl("video/webm", EBML)), false);
  assert.equal(accepts("content/media/video/clip.webm", png), false);
});
