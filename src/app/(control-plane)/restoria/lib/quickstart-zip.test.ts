import assert from "node:assert/strict";
import { crc32, deflateRawSync } from "node:zlib";
import { test } from "node:test";
import { isSafeZipName, openZip, writeZip } from "./quickstart-zip";
import { QUICKSTART_LIMITS, QuickstartRefusal } from "./quickstart-types";

/**
 * The safe zip reader and writer (plan §4.3): round trip, and one hostile input per guard (zip slip, bombs, too
 * many entries, encrypted, zip64, damaged data, legacy-encoded names).
 */

const FAR = Date.now() + 60_000;
const encoder = new TextEncoder();

type RawEntry = {
  name: Uint8Array | string;
  data: Uint8Array;
  method?: number;
  flags?: number;
  declaredSize?: number;
  declaredCompressed?: number;
  crc?: number;
  extra?: Uint8Array;
};

/** A zip built by hand so a test can lie in any header field. */
function rawZip(entries: RawEntry[], overrides: { entryCount?: number; diskNumber?: number } = {}): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = typeof entry.name === "string" ? Buffer.from(entry.name, "utf8") : Buffer.from(entry.name);
    const method = entry.method ?? 8;
    const body = method === 8 ? deflateRawSync(entry.data) : Buffer.from(entry.data);
    const extra = Buffer.from(entry.extra ?? []);
    const flags = entry.flags ?? 0x0800;
    const checksum = entry.crc ?? crc32(entry.data);
    const size = entry.declaredSize ?? entry.data.length;
    const compressed = entry.declaredCompressed ?? body.length;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(extra.length, 28);
    parts.push(local, nameBytes, extra, body);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(flags, 8);
    header.writeUInt16LE(method, 10);
    header.writeUInt32LE(checksum, 16);
    header.writeUInt32LE(compressed, 20);
    header.writeUInt32LE(size, 24);
    header.writeUInt16LE(nameBytes.length, 28);
    header.writeUInt16LE(extra.length, 30);
    header.writeUInt32LE(offset, 42);
    central.push(header, nameBytes, extra);
    offset += local.length + nameBytes.length + extra.length + body.length;
  }
  const directorySize = central.reduce((sum, chunk) => sum + chunk.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(overrides.diskNumber ?? 0, 4);
  end.writeUInt16LE(overrides.entryCount ?? entries.length, 8);
  end.writeUInt16LE(overrides.entryCount ?? entries.length, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, ...central, end]));
}

function refusalCode(action: () => unknown): string {
  try {
    action();
  } catch (error) {
    assert.ok(error instanceof QuickstartRefusal, `expected a QuickstartRefusal, got ${String(error)}`);
    return error.problems[0].code;
  }
  assert.fail("expected a refusal");
}

test("round trip: Greek names, stored and deflated entries, byte-identical output", () => {
  const files = [
    { name: "mimetype", data: encoder.encode("application/vnd.oasis.opendocument.text"), store: true },
    { name: "photos/πορτρέτο.jpg", data: new Uint8Array([1, 2, 3, 4]) },
    { name: "content/long.xml", data: encoder.encode("Θεοδώρα ".repeat(500)) },
    { name: "empty.txt", data: new Uint8Array(0) },
  ];
  const first = writeZip(files);
  assert.deepEqual(first, writeZip(files));
  const zip = openZip(first, FAR);
  assert.deepEqual(zip.entries.map((entry) => entry.name), files.map((file) => file.name));
  assert.equal(zip.entries[0].method, 0);
  assert.equal(zip.entries.every((entry) => entry.utf8), true);
  for (const file of files) assert.deepEqual(zip.read(file.name), file.data);
  assert.equal(zip.has("nope"), false);
  assert.equal(first[0], 0x50);
  assert.equal(Buffer.from(first.subarray(30, 38)).toString(), "mimetype");
});

test("writeZip refuses an unsafe or repeated name", () => {
  assert.throws(() => writeZip([{ name: "../x", data: new Uint8Array(0) }]));
  assert.throws(() => writeZip([{ name: "a", data: new Uint8Array(0) }, { name: "a", data: new Uint8Array(0) }]));
});

test("zip slip and odd names refuse the whole zip", () => {
  const hostile = ["../evil.txt", "a/../../evil.txt", "/etc/passwd", "C:/Windows/x.txt", "C:\\x.txt", "..\\x", "a\\..\\..\\x", "\\\\server\\share\\x", "a\0b.txt", "CON.txt", "photos/aux", "dir/.", "x".repeat(201), "name.", "a:b.txt", "a//b"];
  for (const name of hostile) {
    assert.equal(refusalCode(() => openZip(rawZip([{ name, data: encoder.encode("x") }]), FAR)), "unsafe_name", `name ${JSON.stringify(name)}`);
  }
  for (const good of ["[Content_Types].xml", "word/document.xml", "photos/Φωτο 1.jpg", "a/b/"]) assert.equal(isSafeZipName(good), true, good);
});

test("L6: a backslash separator written by a Windows tool is read as `/`; the same checks then apply", () => {
  const zip = openZip(rawZip([{ name: "photos\\a.jpg", data: encoder.encode("x") }]), FAR);
  assert.deepEqual(zip.entries.map((entry) => entry.name), ["photos/a.jpg"]);
  assert.equal(zip.has("photos/a.jpg"), true);
  assert.equal(zip.read("photos/a.jpg")[0], "x".charCodeAt(0));
  // `a\b` and `a/b` are one name after the change: a repeat, as for any repeated name.
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "a\\b", data: encoder.encode("x") }, { name: "a/b", data: encoder.encode("y") }]), FAR)), "bad_syntax");
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "..\\x", data: encoder.encode("x") }]), FAR)), "unsafe_name");
});

test("zip bomb: a ratio over the limit, a declared size over the cap, a lie about the size", () => {
  const zeros = new Uint8Array(4 * 1024 * 1024);
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "bomb.xml", data: zeros }]), FAR)), "zip_bomb");

  const small = encoder.encode("hello hello hello");
  const huge = QUICKSTART_LIMITS.maxEntryBytes + 1;
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "big.xml", data: small, declaredSize: huge }]), FAR)), "zip_bomb");

  const noisy = Uint8Array.from({ length: 1024 * 1024 }, (_, index) => (index * 2654435761) >>> 24);
  const tenStored = Array.from({ length: 10 }, (_, index) => ({ name: `part${index}.bin`, data: noisy, method: 0 }));
  // Ten stored 1 MiB entries are fine: the total is far below the cap.
  assert.doesNotThrow(() => openZip(rawZip(tenStored), FAR));

  const lying = rawZip([{ name: "lie.xml", data: zeros.subarray(0, 100_000), declaredSize: 10 }]);
  const lyingZip = openZip(lying, FAR);
  assert.equal(refusalCode(() => lyingZip.read("lie.xml")), "zip_bomb");
});

test("the running total of inflated bytes is capped across reads", () => {
  const entry = Uint8Array.from({ length: 2 * 1024 * 1024 }, (_, index) => (index * 2654435761) >>> 24);
  const zip = openZip(rawZip([{ name: "a.bin", data: entry, method: 0 }]), FAR);
  const readsToExceed = Math.floor(QUICKSTART_LIMITS.maxInflatedBytes / entry.length) + 1;
  assert.equal(
    refusalCode(() => {
      for (let count = 0; count < readsToExceed; count++) zip.read("a.bin");
    }),
    "zip_bomb",
  );
});

test("more entries than the cap", () => {
  const files = Array.from({ length: QUICKSTART_LIMITS.maxZipEntries + 1 }, (_, index) => ({ name: `f${index}.txt`, data: new Uint8Array(0) }));
  assert.equal(refusalCode(() => openZip(writeZip(files), FAR)), "too_many_entries");
  assert.doesNotThrow(() => openZip(writeZip(files.slice(0, QUICKSTART_LIMITS.maxZipEntries)), FAR));
});

test("encrypted, zip64 and multi-disk zips are refused as unsupported", () => {
  const data = encoder.encode("secret");
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "a.txt", data, flags: 0x0801 }]), FAR)), "unsupported_zip");
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "a.txt", data, flags: 0x0841 }]), FAR)), "unsupported_zip");
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "a.txt", data }], { entryCount: 0xffff }), FAR)), "unsupported_zip");
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "a.txt", data }], { diskNumber: 1 }), FAR)), "unsupported_zip");
  assert.equal(refusalCode(() => openZip(rawZip([{ name: "a.txt", data, method: 99 }]), FAR)), "unsupported_zip");
});

test("damaged data and a wrong checksum are refused, not crashed on", () => {
  assert.equal(refusalCode(() => openZip(new Uint8Array([1, 2, 3]), FAR)), "bad_syntax");
  assert.equal(refusalCode(() => openZip(encoder.encode("not a zip at all, just some text of some length"), FAR)), "bad_syntax");
  const wrongChecksum = openZip(rawZip([{ name: "a.txt", data: encoder.encode("hello"), crc: 1234 }]), FAR);
  assert.equal(refusalCode(() => wrongChecksum.read("a.txt")), "bad_syntax");
  const truncated = rawZip([{ name: "a.txt", data: encoder.encode("hello world hello world") }]);
  assert.throws(() => openZip(truncated.subarray(0, truncated.length - 30), FAR));
});

test("legacy names: DOS Greek (cp737) is guessed, and the Unicode-path extra wins", () => {
  // «Φωτο.jpg» in cp737: Φ 0x94, ω 0xE0, τ 0xAB, ο 0xA6.
  const legacy = Uint8Array.from([0x94, 0xe0, 0xab, 0xa6, 0x2e, 0x6a, 0x70, 0x67]);
  const zip = openZip(rawZip([{ name: legacy, data: encoder.encode("x"), flags: 0 }]), FAR);
  assert.equal(zip.entries[0].name, "Φωτο.jpg");
  assert.equal(zip.entries[0].utf8, false);

  const unicodeName = encoder.encode("Πορτρέτο.jpg");
  const fallback = Buffer.from("Portreto.jpg");
  const extra = Buffer.alloc(4 + 5 + unicodeName.length);
  extra.writeUInt16LE(0x7075, 0);
  extra.writeUInt16LE(5 + unicodeName.length, 2);
  extra[4] = 1;
  extra.writeUInt32LE(crc32(fallback), 5);
  extra.set(unicodeName, 9);
  const withExtra = openZip(rawZip([{ name: fallback, data: encoder.encode("x"), flags: 0, extra }]), FAR);
  assert.equal(withExtra.entries[0].name, "Πορτρέτο.jpg");
});

test("the deadline is honoured", () => {
  const bytes = writeZip([{ name: "a.txt", data: encoder.encode("x") }]);
  assert.equal(refusalCode(() => openZip(bytes, Date.now() - 1)), "too_slow");
  const zip = openZip(bytes, Date.now() + 15);
  const end = Date.now() + 40;
  while (Date.now() < end) {
    // wait for the deadline to pass
  }
  assert.equal(refusalCode(() => zip.read("a.txt")), "too_slow");
});
