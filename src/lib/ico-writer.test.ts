/** The .ico container of the Desktop shortcut's icon (plan 39 task 7): header, directory entries, then the PNGs. */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildIco } from "../../scripts/ico-writer.mjs";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Not a drawable picture: the writer only copies the bytes, so a signature plus a marker is enough. */
function fakePng(marker: number, length: number) {
  return Buffer.concat([PNG_SIGNATURE, Buffer.alloc(length - PNG_SIGNATURE.length, marker)]);
}

describe("buildIco", () => {
  const small = fakePng(1, 40);
  const large = fakePng(2, 100);
  const ico = buildIco([
    { size: 16, png: small },
    { size: 256, png: large },
  ]);

  it("writes the header: reserved 0, type 1 (icon), picture count", () => {
    assert.equal(ico.readUInt16LE(0), 0);
    assert.equal(ico.readUInt16LE(2), 1);
    assert.equal(ico.readUInt16LE(4), 2);
  });

  it("writes one entry per picture with its size, length and offset", () => {
    const firstOffset = 6 + 16 * 2;
    assert.equal(ico.readUInt8(6), 16);
    assert.equal(ico.readUInt8(7), 16);
    assert.equal(ico.readUInt16LE(6 + 6), 32);
    assert.equal(ico.readUInt32LE(6 + 8), small.length);
    assert.equal(ico.readUInt32LE(6 + 12), firstOffset);

    assert.equal(ico.readUInt8(22), 0, "256 is stored as 0");
    assert.equal(ico.readUInt32LE(22 + 8), large.length);
    assert.equal(ico.readUInt32LE(22 + 12), firstOffset + small.length);
  });

  it("appends the PNG files unchanged", () => {
    const firstOffset = 6 + 16 * 2;
    assert.deepEqual(ico.subarray(firstOffset, firstOffset + small.length), small);
    assert.deepEqual(ico.subarray(firstOffset + small.length), large);
  });

  it("refuses no pictures and sizes outside 1 to 256", () => {
    assert.throws(() => buildIco([]), /at least one/);
    assert.throws(() => buildIco([{ size: 0, png: small }]), /Icon size 0/);
    assert.throws(() => buildIco([{ size: 257, png: small }]), /Icon size 257/);
    assert.throws(() => buildIco([{ size: 16.5, png: small }]), /whole number/);
  });
});
