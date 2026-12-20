/**
 * The safe zip reader and the zip writer of the quick-start file (plan §4.3).
 *
 * Reading never extracts to disk. The central directory is read first and checked whole (entry count, names,
 * encryption, zip64, declared sizes); an entry is inflated only when asked for, under `maxOutputLength`, and the
 * real size must match the declared one, the checksum must match, the ratio and the running total must stay inside
 * the limits. Names are decoded as UTF-8 (flag bit 11 or the Unicode-path extra) or else guessed as DOS cp737 (Greek)
 * or cp437. A hostile name (absolute, drive letter, `..`, backslash, NUL, reserved Windows name, over 200 characters)
 * refuses the whole file.
 *
 * Writing: UTF-8 names with the flag set, a fixed modification time (the same input gives the same bytes), and
 * entries may be stored without compression (`store`, needed for the ODF `mimetype` entry).
 */
import { crc32, deflateRawSync, inflateRawSync } from "node:zlib";
import { ui } from "@/lib/ui-text";
import { checkDeadline, refusal } from "./quickstart-xml-safe";
import {
  QUICKSTART_LIMITS,
  type SafeZip,
  type ZipEntry,
  type ZipFileInput,
} from "./quickstart-types";

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const END_RECORD_SIZE = 22;
const LOCAL_HEADER_SIZE = 30;
const CENTRAL_HEADER_SIZE = 46;
const MAXIMUM_COMMENT = 0xffff;
const FLAG_ENCRYPTED = 0x0001;
const FLAG_UTF8 = 0x0800;
const FLAG_STRONG_ENCRYPTION = 0x0040;
const METHOD_STORED = 0;
const METHOD_DEFLATED = 8;
const UNICODE_PATH_EXTRA = 0x7075;
const MAXIMUM_NAME_LENGTH = 200;
/** A tiny file with a huge ratio is no threat; the ratio is only judged for entries past this many bytes. */
const RATIO_FLOOR_BYTES = 1024 * 1024;
const WRITE_VERSION = 20;
/** 2000-01-01 00:00:00 in DOS date and time: a fixed stamp keeps the output reproducible. */
const FIXED_DOS_TIME = 0;
const FIXED_DOS_DATE = ((2000 - 1980) << 9) | (1 << 5) | 1;
const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
const DRIVE_LETTER = /^[a-zA-Z]:/;

const CP437_HIGH =
  // ui-text-keep: a DOS code page table is data, not interface text.
  "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ";
const CP737_HIGH =
  // ui-text-keep: see above.
  "ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩαβγδεζηθικλμνξοπρσςτυφχψ░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀ωάέήϊίόύϋώΆΈΉΊΌΎΏ±≥≤ΪΫ÷≈°∙·√ⁿ²■ ";
const GREEK_LETTER = /[Α-ωά-ώΆ-Ώ]/;
const BOX_OR_SYMBOL = /[░-▟∞∩≡±≥≤⌠⌡≈√ⁿ■]/;

function decodeLegacyName(bytes: Uint8Array): string {
  const decode = (table: string): string =>
    Array.from(bytes, (byte) => (byte < 0x80 ? String.fromCharCode(byte) : table[byte - 0x80])).join("");
  const greek = decode(CP737_HIGH);
  // Greek Windows writes DOS cp737 names; a result with Greek letters and no box-drawing noise is that.
  if (GREEK_LETTER.test(greek) && !BOX_OR_SYMBOL.test(greek)) return greek;
  return decode(CP437_HIGH);
}

function isAscii(bytes: Uint8Array): boolean {
  return bytes.every((byte) => byte < 0x80);
}

function utf8OrNull(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** The Unicode-path extra field (0x7075) of a header, when its checksum matches the stored name bytes. */
function unicodePathOf(extra: Buffer, nameBytes: Uint8Array): string | null {
  let offset = 0;
  while (offset + 4 <= extra.length) {
    const id = extra.readUInt16LE(offset);
    const size = extra.readUInt16LE(offset + 2);
    const body = extra.subarray(offset + 4, offset + 4 + size);
    offset += 4 + size;
    if (id !== UNICODE_PATH_EXTRA || body.length < 5 || body[0] !== 1) continue;
    if (body.readUInt32LE(1) !== crc32(nameBytes)) continue;
    return utf8OrNull(body.subarray(5));
  }
  return null;
}

/** Whether a decoded name is safe: relative, `/`-separated, no climbing, no reserved Windows names. */
export function isSafeZipName(name: string): boolean {
  if (name === "" || name.length > MAXIMUM_NAME_LENGTH) return false;
  if (name.includes("\\") || name.includes("\0") || name.startsWith("/") || DRIVE_LETTER.test(name)) return false;
  const parts = name.replace(/\/$/, "").split("/");
  for (const part of parts) {
    if (part === "" || part === "." || part === "..") return false;
    if (part.endsWith(".") || part.endsWith(" ") || /[<>:"|?*]/.test(part) || RESERVED_WINDOWS_NAMES.test(part)) return false;
  }
  return true;
}

function unsupported(): Error {
  return refusal("unsupported_zip", ui("Το αρχείο zip είναι κρυπτογραφημένο ή σε μορφή που δεν υποστηρίζεται."));
}

function brokenZip(): Error {
  return refusal("bad_syntax", ui("Το αρχείο zip είναι κατεστραμμένο."));
}

function bomb(): Error {
  return refusal("zip_bomb", ui("Το αρχείο zip αποσυμπιέζεται σε υπερβολικό μέγεθος και δεν ανοίγει."));
}

function findEndRecord(buffer: Buffer): number {
  const lowest = Math.max(0, buffer.length - END_RECORD_SIZE - MAXIMUM_COMMENT);
  for (let position = buffer.length - END_RECORD_SIZE; position >= lowest; position--) {
    if (buffer.readUInt32LE(position) === END_SIGNATURE) return position;
  }
  return -1;
}

type DirectoryEntry = ZipEntry & { flags: number; crc: number };

/** Reads and checks the central directory. */
function readDirectory(buffer: Buffer, deadline: number): DirectoryEntry[] {
  if (buffer.length < END_RECORD_SIZE) throw brokenZip();
  const endAt = findEndRecord(buffer);
  if (endAt < 0) throw brokenZip();
  const diskNumber = buffer.readUInt16LE(endAt + 4);
  const directoryDisk = buffer.readUInt16LE(endAt + 6);
  const entriesOnDisk = buffer.readUInt16LE(endAt + 8);
  const entryCount = buffer.readUInt16LE(endAt + 10);
  const directorySize = buffer.readUInt32LE(endAt + 12);
  const directoryOffset = buffer.readUInt32LE(endAt + 16);
  const hasZip64Locator = endAt >= 20 && buffer.readUInt32LE(endAt - 20) === ZIP64_LOCATOR_SIGNATURE;
  const hasZip64Marker = entryCount === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff;
  if (diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== entryCount || hasZip64Locator || hasZip64Marker) throw unsupported();
  if (entryCount > QUICKSTART_LIMITS.maxZipEntries) {
    throw refusal("too_many_entries", ui("Το αρχείο zip έχει υπερβολικά πολλά αρχεία."));
  }
  if (directoryOffset + directorySize > endAt) throw brokenZip();

  const entries: DirectoryEntry[] = [];
  const seenNames = new Set<string>();
  let declaredTotal = 0;
  let position = directoryOffset;
  for (let index = 0; index < entryCount; index++) {
    checkDeadline(deadline);
    if (position + CENTRAL_HEADER_SIZE > endAt || buffer.readUInt32LE(position) !== CENTRAL_SIGNATURE) throw brokenZip();
    const flags = buffer.readUInt16LE(position + 8);
    const method = buffer.readUInt16LE(position + 10);
    const crc = buffer.readUInt32LE(position + 16);
    const compressedSize = buffer.readUInt32LE(position + 20);
    const size = buffer.readUInt32LE(position + 24);
    const nameLength = buffer.readUInt16LE(position + 28);
    const extraLength = buffer.readUInt16LE(position + 30);
    const commentLength = buffer.readUInt16LE(position + 32);
    const offset = buffer.readUInt32LE(position + 42);
    const nameStart = position + CENTRAL_HEADER_SIZE;
    const next = nameStart + nameLength + extraLength + commentLength;
    if (next > endAt) throw brokenZip();
    if (flags & (FLAG_ENCRYPTED | FLAG_STRONG_ENCRYPTION)) throw unsupported();
    if (method !== METHOD_STORED && method !== METHOD_DEFLATED) throw unsupported();
    if (size === 0xffffffff || compressedSize === 0xffffffff || offset === 0xffffffff) throw unsupported();

    const nameBytes = buffer.subarray(nameStart, nameStart + nameLength);
    const extra = buffer.subarray(nameStart + nameLength, nameStart + nameLength + extraLength);
    let name = unicodePathOf(extra, nameBytes);
    let utf8 = name !== null;
    if (name === null) {
      const decoded = flags & FLAG_UTF8 || isAscii(nameBytes) ? utf8OrNull(nameBytes) : null;
      utf8 = decoded !== null;
      name = decoded ?? decodeLegacyName(nameBytes);
    }
    // Some Windows tools write `\` as the separator: it becomes `/`, then the usual checks run on the result.
    name = name.replace(/\\/g, "/");
    if (!isSafeZipName(name)) {
      throw refusal("unsafe_name", ui("Το αρχείο zip περιέχει όνομα αρχείου που δεν είναι ασφαλές: {name}", { name: JSON.stringify(name).slice(1, 60) }));
    }
    position = next;
    if (name.endsWith("/")) continue;
    if (seenNames.has(name)) throw brokenZip();
    seenNames.add(name);
    if (size > QUICKSTART_LIMITS.maxEntryBytes) throw bomb();
    declaredTotal += size;
    if (declaredTotal > QUICKSTART_LIMITS.maxInflatedBytes) throw bomb();
    if (method === METHOD_STORED && size !== compressedSize) throw brokenZip();
    if (size > RATIO_FLOOR_BYTES && size / Math.max(compressedSize, 1) > QUICKSTART_LIMITS.maxInflateRatio) throw bomb();
    if (offset + LOCAL_HEADER_SIZE > directoryOffset) throw brokenZip();
    entries.push({ name, compressedSize, size, method: method as 0 | 8, offset, utf8, flags, crc });
  }
  return entries;
}

/**
 * Opens a zip held in memory. Throws a `QuickstartRefusal` when its directory is unsafe; `read` throws one when an
 * entry is a bomb or damaged. `deadline` is an absolute time in milliseconds (`Date.now()` scale).
 */
export function openZip(bytes: Uint8Array, deadline: number): SafeZip {
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const directory = readDirectory(buffer, deadline);
  const byName = new Map(directory.map((entry) => [entry.name, entry]));
  let inflatedTotal = 0;
  const publicEntries: readonly ZipEntry[] = directory.map(({ name, compressedSize, size, method, offset, utf8 }) => ({
    name,
    compressedSize,
    size,
    method,
    offset,
    utf8,
  }));

  return {
    entries: publicEntries,
    has: (name) => byName.has(name),
    read(name) {
      checkDeadline(deadline);
      const entry = byName.get(name);
      if (!entry) throw refusal("bad_syntax", ui("Λείπει το μέρος «{name}» του αρχείου.", { name: snippetName(name) }));
      if (buffer.readUInt32LE(entry.offset) !== LOCAL_SIGNATURE) throw brokenZip();
      const nameLength = buffer.readUInt16LE(entry.offset + 26);
      const extraLength = buffer.readUInt16LE(entry.offset + 28);
      const start = entry.offset + LOCAL_HEADER_SIZE + nameLength + extraLength;
      const end = start + entry.compressedSize;
      if (end > buffer.length) throw brokenZip();
      const stored = buffer.subarray(start, end);
      inflatedTotal += entry.size;
      if (inflatedTotal > QUICKSTART_LIMITS.maxInflatedBytes) throw bomb();
      let data: Buffer;
      if (entry.method === METHOD_STORED) {
        data = stored;
      } else {
        try {
          // One byte over the declared size is allowed so an entry that lies about its size is seen, not truncated.
          data = inflateRawSync(stored, { maxOutputLength: Math.min(entry.size + 1, QUICKSTART_LIMITS.maxEntryBytes + 1) });
        } catch (error) {
          const isTooBig = error instanceof RangeError || (error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE";
          throw isTooBig ? bomb() : brokenZip();
        }
      }
      if (data.length !== entry.size) throw bomb();
      if (crc32(data) !== entry.crc) throw brokenZip();
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    },
  };
}

function snippetName(name: string): string {
  return name.length > 60 ? `${name.slice(0, 60)}…` : name;
}

/** Writes a zip. Names must pass `isSafeZipName`; `store` keeps an entry uncompressed. Same input, same bytes. */
export function writeZip(files: readonly ZipFileInput[]): Uint8Array {
  if (files.length > 0xfffe) throw new Error("Too many files for a zip without zip64.");
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  const seen = new Set<string>();
  let offset = 0;
  for (const file of files) {
    if (!isSafeZipName(file.name)) throw new Error(`Not a safe zip entry name: "${file.name}"`);
    if (seen.has(file.name)) throw new Error(`Duplicate zip entry name: "${file.name}"`);
    seen.add(file.name);
    const data = Buffer.from(file.data.buffer, file.data.byteOffset, file.data.byteLength);
    const deflated = file.store ? null : deflateRawSync(data, { level: 9 });
    const useDeflate = deflated !== null && deflated.length < data.length;
    const body = useDeflate ? deflated : data;
    const method = useDeflate ? METHOD_DEFLATED : METHOD_STORED;
    const nameBytes = Buffer.from(file.name, "utf8");
    const checksum = crc32(data);

    const local = Buffer.alloc(LOCAL_HEADER_SIZE);
    local.writeUInt32LE(LOCAL_SIGNATURE, 0);
    local.writeUInt16LE(WRITE_VERSION, 4);
    local.writeUInt16LE(FLAG_UTF8, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(FIXED_DOS_TIME, 10);
    local.writeUInt16LE(FIXED_DOS_DATE, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    chunks.push(local, nameBytes, body);

    const header = Buffer.alloc(CENTRAL_HEADER_SIZE);
    header.writeUInt32LE(CENTRAL_SIGNATURE, 0);
    header.writeUInt16LE(WRITE_VERSION, 4);
    header.writeUInt16LE(WRITE_VERSION, 6);
    header.writeUInt16LE(FLAG_UTF8, 8);
    header.writeUInt16LE(method, 10);
    header.writeUInt16LE(FIXED_DOS_TIME, 12);
    header.writeUInt16LE(FIXED_DOS_DATE, 14);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(body.length, 20);
    header.writeUInt32LE(data.length, 24);
    header.writeUInt16LE(nameBytes.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, nameBytes);
    offset += local.length + nameBytes.length + body.length;
  }
  const directorySize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  if (offset + directorySize > 0xffffffff) throw new Error("The package is too big for a zip without zip64.");
  const end = Buffer.alloc(END_RECORD_SIZE);
  end.writeUInt32LE(END_SIGNATURE, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...chunks, ...central, end]);
  return new Uint8Array(all.buffer, all.byteOffset, all.byteLength);
}
