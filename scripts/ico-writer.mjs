/**
 * A minimal Windows icon file (.ico) that holds PNG pictures (the format Windows Vista and newer read).
 * Pure: bytes in, bytes out, so `src/lib/ico-writer.test.ts` can check the layout without a disk.
 *
 * Layout: a 6-byte header, one 16-byte directory entry per picture, then the PNG files one after another.
 */

const HEADER_BYTES = 6;
const ENTRY_BYTES = 16;
const ICON_TYPE = 1;
const BITS_PER_PIXEL = 32;
const LARGEST_SIZE = 256;
/** An ICO directory stores 256 as 0 in its one-byte width and height. */
const SIZE_BYTE_FOR_LARGEST = 0;

/**
 * @param {ReadonlyArray<{ size: number, png: Buffer }>} pictures square PNG files, `size` pixels wide and high (1 to 256)
 * @returns {Buffer}
 */
export function buildIco(pictures) {
  if (pictures.length === 0) throw new Error("An icon needs at least one picture.");
  for (const picture of pictures) {
    const sizeIsValid = Number.isInteger(picture.size) && picture.size >= 1 && picture.size <= LARGEST_SIZE;
    if (!sizeIsValid) throw new Error(`Icon size ${picture.size} is not a whole number from 1 to ${LARGEST_SIZE}.`);
  }

  const header = Buffer.alloc(HEADER_BYTES);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(ICON_TYPE, 2);
  header.writeUInt16LE(pictures.length, 4);

  const entries = [];
  let nextOffset = HEADER_BYTES + ENTRY_BYTES * pictures.length;
  for (const picture of pictures) {
    entries.push(buildEntry(picture, nextOffset));
    nextOffset += picture.png.length;
  }

  return Buffer.concat([header, ...entries, ...pictures.map((picture) => picture.png)]);
}

function buildEntry(picture, offset) {
  const sizeByte = picture.size === LARGEST_SIZE ? SIZE_BYTE_FOR_LARGEST : picture.size;
  const entry = Buffer.alloc(ENTRY_BYTES);
  entry.writeUInt8(sizeByte, 0); // width
  entry.writeUInt8(sizeByte, 1); // height
  entry.writeUInt8(0, 2); // colours in the palette (none)
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // colour planes
  entry.writeUInt16LE(BITS_PER_PIXEL, 6);
  entry.writeUInt32LE(picture.png.length, 8);
  entry.writeUInt32LE(offset, 12);
  return entry;
}
