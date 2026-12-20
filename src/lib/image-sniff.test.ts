import assert from "node:assert/strict";
import { test } from "node:test";
import { sniffImageType, withDataUrlType } from "./image-sniff";

const bytes = (...values: number[]) => Uint8Array.from(values);

test("the four publishable image types are read from their first bytes", () => {
  assert.equal(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10)), "image/jpeg");
  assert.equal(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
  assert.equal(sniffImageType(bytes(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)), "image/gif");
  assert.equal(sniffImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50)), "image/webp");
});

test("anything else is not an image the site takes: RIFF audio, text, SVG, an empty file", () => {
  assert.equal(sniffImageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)), null);
  assert.equal(sniffImageType(new TextEncoder().encode("<svg xmlns=")), null);
  assert.equal(sniffImageType(bytes()), null);
  assert.equal(sniffImageType(bytes(0xff, 0xd8)), null, "a truncated signature");
});

test("a data URL gets the true type in its header and keeps its data", () => {
  assert.equal(withDataUrlType("data:image/png;base64,/9j/4AAQ", "image/jpeg"), "data:image/jpeg;base64,/9j/4AAQ");
  assert.equal(withDataUrlType("not a data url", "image/jpeg"), "not a data url");
});
