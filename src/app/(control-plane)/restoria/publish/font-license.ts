/**
 * The license of a stored Google font, made from the font file itself (AUD-24-a-001). The SIL Open Font License
 * asks the copyright line and the license text to travel with every copy of the font (OFL §2). Google removes the
 * license text from the files it serves but leaves the copyright line (name ID 0) and the license's web address
 * (name ID 14) in the name table, so both are read from the woff2 file the editor has just downloaded: no extra
 * request, and the same code serves a font stored earlier. A font whose address is not the OFL's is not stored.
 */
import { brotliDecompressSync } from "node:zlib";

const NAME_ID_COPYRIGHT = 0;
const NAME_ID_LICENSE_URL = 14;
/** The name table's platform for Unicode text (UTF-16, big-endian). */
const PLATFORM_WINDOWS = 3;
const WOFF2_HEADER_BYTES = 48;
/** The 32-bit number of a table directory entry takes at most five bytes (UIntBase128). */
const MAX_BASE128_BYTES = 5;
/** A font's tables decompress to a few hundred kB; this stops a file that expands without end. */
const MAX_DECOMPRESSED_BYTES = 16 * 1024 * 1024;
/** The directory's flag value meaning "the tag follows as four bytes". */
const CUSTOM_TAG_INDEX = 63;
/** The WOFF2 table directory's known tags, by index (W3C WOFF2 §5.1). */
const KNOWN_TAGS = [
  "cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep", "CFF ",
  "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS",
  "GSUB", "EBSC", "JSTF", "MATH", "CBDT", "CBLC", "COLR", "CPAL", "SVG ", "sbix", "acnt", "avar", "bdat", "bloc",
  "bsln", "cvar", "fdsc", "feat", "fmtx", "fvar", "gvar", "hsty", "just", "lcar", "mort", "morx", "opbd", "prop",
  "trak", "Zapf", "Silf", "Glat", "Gloc", "Feat", "Sill",
];

/** The SIL Open Font License 1.1, as in `public/fonts/unageo/OFL.txt` from its third line on (the copyright line is each font's own). */
const OFL_TEXT = `This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
https://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
`;

export interface FontNotice {
  readonly copyright: string;
  readonly licenseUrl: string;
}

/** The copyright line and the license address in a woff2 file's name table; `null` when the file cannot be read. */
export function readFontNotice(bytes: Uint8Array): FontNotice | null {
  try {
    const nameTable = readNameTable(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    const copyright = nameString(nameTable, NAME_ID_COPYRIGHT);
    const licenseUrl = nameString(nameTable, NAME_ID_LICENSE_URL);
    if (!copyright || !licenseUrl) return null;
    return { copyright, licenseUrl };
  } catch {
    // A short or damaged file: every read past its end throws.
    return null;
  }
}

/** Whether `url` is the address of the SIL Open Font License, in either of the two forms fonts carry. */
export function isOflAddress(url: string): boolean {
  let address: URL;
  try {
    address = new URL(url.trim());
  } catch {
    return false;
  }
  if (address.protocol !== "http:" && address.protocol !== "https:") return false;
  if (address.hostname === "openfontlicense.org") return true;
  return address.hostname === "scripts.sil.org" && address.pathname.replace(/\/+$/, "") === "/OFL";
}

/** The text of `<family>-ofl.txt` for a font file: its copyright line, then the license; `null` when it is not under the OFL. */
export function fontLicenseText(bytes: Uint8Array): string | null {
  const notice = readFontNotice(bytes);
  if (notice === null || !isOflAddress(notice.licenseUrl)) return null;
  return `${notice.copyright}\n\n${OFL_TEXT}`;
}

/** The decompressed `name` table of a woff2 file. */
function readNameTable(file: Buffer): Buffer {
  if (file.toString("latin1", 0, 4) !== "wOF2") throw new Error("not a woff2 file");
  const tableCount = file.readUInt16BE(12);
  const compressedSize = file.readUInt32BE(20);
  let position = WOFF2_HEADER_BYTES;
  let offsetInStream = 0;
  let nameOffset = -1;
  let nameLength = 0;
  for (let index = 0; index < tableCount; index += 1) {
    const flags = file.readUInt8(position);
    position += 1;
    const tagIndex = flags & 0x3f;
    const transformVersion = flags >> 6;
    let tag: string;
    if (tagIndex === CUSTOM_TAG_INDEX) {
      tag = file.toString("latin1", position, position + 4);
      position += 4;
    } else {
      tag = KNOWN_TAGS[tagIndex];
    }
    const original = readBase128(file, position);
    position = original.next;
    // glyf and loca are transformed with version 0; every other table with a version above 0.
    const isGlyphTable = tag === "glyf" || tag === "loca";
    const isTransformed = isGlyphTable ? transformVersion === 0 : transformVersion !== 0;
    let lengthInStream = original.value;
    if (isTransformed) {
      const transformed = readBase128(file, position);
      position = transformed.next;
      lengthInStream = transformed.value;
    }
    if (tag === "name") {
      nameOffset = offsetInStream;
      nameLength = lengthInStream;
    }
    offsetInStream += lengthInStream;
  }
  if (nameOffset < 0) throw new Error("no name table");
  const tables = brotliDecompressSync(file.subarray(position, position + compressedSize), { maxOutputLength: MAX_DECOMPRESSED_BYTES });
  return tables.subarray(nameOffset, nameOffset + nameLength);
}

/** A WOFF2 variable-length number: seven bits a byte, the high bit set on every byte but the last. */
function readBase128(buffer: Buffer, start: number): { value: number; next: number } {
  let value = 0;
  for (let step = 0; step < MAX_BASE128_BYTES; step += 1) {
    const byte = buffer.readUInt8(start + step);
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, next: start + step + 1 };
  }
  throw new Error("a number longer than five bytes");
}

/** The first Windows (UTF-16) string of the name table with this ID; `null` when there is none. */
function nameString(table: Buffer, nameId: number): string | null {
  const recordCount = table.readUInt16BE(2);
  const stringsStart = table.readUInt16BE(4);
  for (let index = 0; index < recordCount; index += 1) {
    const record = 6 + index * 12;
    if (table.readUInt16BE(record) !== PLATFORM_WINDOWS || table.readUInt16BE(record + 6) !== nameId) continue;
    const length = table.readUInt16BE(record + 8);
    const start = stringsStart + table.readUInt16BE(record + 10);
    const raw = Buffer.from(table.subarray(start, start + length));
    if (raw.length !== length || length % 2 !== 0) throw new Error("a string past the end of the table");
    const text = raw.swap16().toString("utf16le").trim();
    return text === "" ? null : text;
  }
  return null;
}
