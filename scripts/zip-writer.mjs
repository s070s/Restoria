/**
 * A small zip writer: bytes in, bytes out, no dependency (plan 39 task 7).
 *
 * Why not `git archive | tar` or Windows PowerShell's Compress-Archive: they mangle Greek file names (the
 * names are stored in a legacy encoding or with backslashes). Here every name is UTF-8 and flagged as such
 * (general-purpose flag bit 11), which Windows Explorer, 7-Zip and `unzip` all read correctly.
 *
 * Layout: for each file a local header + its data, then the central directory (one record per file), then one
 * end-of-directory record. No zip64: a package is a few megabytes, and the limits below are checked.
 */
import { crc32, deflateRawSync } from "node:zlib";

const LOCAL_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_HEADER_SIGNATURE = 0x02014b50;
const END_RECORD_SIGNATURE = 0x06054b50;
const VERSION_NEEDED = 20;
const UTF8_NAME_FLAG = 0x0800;
const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;
const MAXIMUM_ENTRIES = 0xffff;
const MAXIMUM_BYTES = 0xffffffff;
const FIRST_DOS_YEAR = 1980;

/** The two 16-bit fields a zip keeps a modification time in (local time, 2-second steps, 1980 or later). */
export function toDosDateTime(date) {
  const year = Math.max(date.getFullYear(), FIRST_DOS_YEAR);
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((year - FIRST_DOS_YEAR) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosTime, dosDate };
}

/** A zip name is relative, uses `/`, and never climbs out of the folder it is extracted to. */
export function assertSafeName(name) {
  const parts = name.split("/");
  const isUnsafe = name === "" || name.startsWith("/") || name.includes("\\") || parts.includes("..") || parts.includes("");
  if (isUnsafe) throw new Error(`Not a safe zip entry name: "${name}"`);
}

/** Deflates the data, or keeps it as it is when that is not smaller (empty and already-compressed files). */
function compress(data) {
  const deflated = deflateRawSync(data, { level: 9 });
  if (deflated.length < data.length) return { method: METHOD_DEFLATED, bytes: deflated };
  return { method: METHOD_STORED, bytes: data };
}

function buildLocalHeader(entry) {
  const header = Buffer.alloc(30);
  header.writeUInt32LE(LOCAL_HEADER_SIGNATURE, 0);
  header.writeUInt16LE(VERSION_NEEDED, 4);
  header.writeUInt16LE(UTF8_NAME_FLAG, 6);
  header.writeUInt16LE(entry.method, 8);
  header.writeUInt16LE(entry.dosTime, 10);
  header.writeUInt16LE(entry.dosDate, 12);
  header.writeUInt32LE(entry.crc, 14);
  header.writeUInt32LE(entry.compressedSize, 18);
  header.writeUInt32LE(entry.size, 22);
  header.writeUInt16LE(entry.nameBytes.length, 26);
  header.writeUInt16LE(0, 28); // no extra field
  return header;
}

function buildCentralHeader(entry) {
  const header = Buffer.alloc(46);
  header.writeUInt32LE(CENTRAL_HEADER_SIGNATURE, 0);
  header.writeUInt16LE(VERSION_NEEDED, 4); // made by
  header.writeUInt16LE(VERSION_NEEDED, 6); // needed to extract
  header.writeUInt16LE(UTF8_NAME_FLAG, 8);
  header.writeUInt16LE(entry.method, 10);
  header.writeUInt16LE(entry.dosTime, 12);
  header.writeUInt16LE(entry.dosDate, 14);
  header.writeUInt32LE(entry.crc, 16);
  header.writeUInt32LE(entry.compressedSize, 20);
  header.writeUInt32LE(entry.size, 24);
  header.writeUInt16LE(entry.nameBytes.length, 28);
  // extra field, comment, disk number, internal and external attributes: all 0
  header.writeUInt32LE(entry.offset, 42);
  return header;
}

/**
 * @param {ReadonlyArray<{ name: string, data: Buffer, modified: Date }>} files
 * @returns {Buffer}
 */
export function buildZip(files) {
  if (files.length > MAXIMUM_ENTRIES) throw new Error(`Too many files for a zip without zip64: ${files.length}`);

  const chunks = [];
  const entries = [];
  let offset = 0;
  for (const file of files) {
    assertSafeName(file.name);
    const { method, bytes } = compress(file.data);
    const { dosTime, dosDate } = toDosDateTime(file.modified);
    const entry = {
      nameBytes: Buffer.from(file.name, "utf8"),
      method,
      dosTime,
      dosDate,
      crc: crc32(file.data),
      compressedSize: bytes.length,
      size: file.data.length,
      offset,
    };
    entries.push(entry);
    const localHeader = buildLocalHeader(entry);
    chunks.push(localHeader, entry.nameBytes, bytes);
    offset += localHeader.length + entry.nameBytes.length + bytes.length;
  }

  const directoryOffset = offset;
  let directorySize = 0;
  for (const entry of entries) {
    const centralHeader = buildCentralHeader(entry);
    chunks.push(centralHeader, entry.nameBytes);
    directorySize += centralHeader.length + entry.nameBytes.length;
  }
  if (directoryOffset + directorySize > MAXIMUM_BYTES) throw new Error("The package is too big for a zip without zip64.");

  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(END_RECORD_SIGNATURE, 0);
  endRecord.writeUInt16LE(entries.length, 8); // entries on this disk
  endRecord.writeUInt16LE(entries.length, 10); // entries in all
  endRecord.writeUInt32LE(directorySize, 12);
  endRecord.writeUInt32LE(directoryOffset, 16);
  chunks.push(endRecord);
  return Buffer.concat(chunks);
}
