/**
 * A minimal woff2 file for the tests of the font license (`font-license.test.ts`, `store-fonts.test.ts`): the
 * header, a one-entry table directory and a Brotli stream holding only a `name` table with the copyright line
 * (ID 0) and the license address (ID 14). Not a usable font, but `readFontNotice` reads it as it reads Google's.
 */
import { brotliCompressSync } from "node:zlib";

export const FAKE_COPYRIGHT = "Copyright 2019 The Manrope Project Authors (https://github.com/googlefonts/manrope)";
export const FAKE_OFL_ADDRESS = "https://openfontlicense.org";

const WOFF2_HEADER_BYTES = 48;
/** The directory flag of the `name` table: known tag index 5, no transform. */
const NAME_TABLE_FLAGS = 5;
const WINDOWS_PLATFORM = 3;
const UNICODE_BMP_ENCODING = 1;
const ENGLISH_US = 0x409;

/** A WOFF2 number: seven bits a byte, high bit set on all but the last byte. */
function base128(value: number): Buffer {
  const bytes = [value & 0x7f];
  for (let rest = value >> 7; rest > 0; rest >>= 7) bytes.unshift((rest & 0x7f) | 0x80);
  return Buffer.from(bytes);
}

function nameTable(strings: ReadonlyMap<number, string>): Buffer {
  const header = Buffer.alloc(6 + strings.size * 12);
  header.writeUInt16BE(strings.size, 2);
  header.writeUInt16BE(header.length, 4);
  const texts: Buffer[] = [];
  let offset = 0;
  let record = 6;
  for (const [nameId, text] of strings) {
    const encoded = Buffer.from(text, "utf16le").swap16();
    header.writeUInt16BE(WINDOWS_PLATFORM, record);
    header.writeUInt16BE(UNICODE_BMP_ENCODING, record + 2);
    header.writeUInt16BE(ENGLISH_US, record + 4);
    header.writeUInt16BE(nameId, record + 6);
    header.writeUInt16BE(encoded.length, record + 8);
    header.writeUInt16BE(offset, record + 10);
    texts.push(encoded);
    offset += encoded.length;
    record += 12;
  }
  return Buffer.concat([header, ...texts]);
}

/** A woff2 file with this copyright line and license address (`null`: that name is left out). */
export function fakeWoff2(copyright: string | null = FAKE_COPYRIGHT, licenseUrl: string | null = FAKE_OFL_ADDRESS): Buffer {
  const strings = new Map<number, string>();
  if (copyright !== null) strings.set(0, copyright);
  if (licenseUrl !== null) strings.set(14, licenseUrl);
  const table = nameTable(strings);
  const compressed = brotliCompressSync(table);
  const directory = Buffer.concat([Buffer.from([NAME_TABLE_FLAGS]), base128(table.length)]);
  const header = Buffer.alloc(WOFF2_HEADER_BYTES);
  header.write("wOF2", 0, "latin1");
  header.writeUInt32BE(0x00010000, 4);
  header.writeUInt32BE(WOFF2_HEADER_BYTES + directory.length + compressed.length, 8);
  header.writeUInt16BE(1, 12);
  header.writeUInt32BE(table.length, 16);
  header.writeUInt32BE(compressed.length, 20);
  return Buffer.concat([header, directory, compressed]);
}
