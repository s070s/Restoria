import assert from "node:assert/strict";
import { test } from "node:test";
import { sniffVideoType, VIDEO_SNIFF_BYTES } from "./video-sniff";

const ftyp = (brand: string) => new Uint8Array([0, 0, 0, 0x14, ...Buffer.from(`ftyp${brand}`)]);

test("a video is told apart by its first bytes", () => {
  assert.equal(sniffVideoType(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4])), "video/webm");
  assert.equal(sniffVideoType(ftyp("qt  ")), "video/quicktime");
  for (const brand of ["isom", "mp42", "avc1"]) assert.equal(sniffVideoType(ftyp(brand)), "video/mp4", brand);
  assert.equal(ftyp("qt  ").length, VIDEO_SNIFF_BYTES);
});

test("anything else is no video", () => {
  assert.equal(sniffVideoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])), null, "a PNG");
  assert.equal(sniffVideoType(new Uint8Array()), null);
  assert.equal(sniffVideoType(new Uint8Array([9, 4, 77, 31, 200, 2, 18, 66, 5, 90, 13, 41])), null);
});
