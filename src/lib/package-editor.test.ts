/**
 * `npm run package-editor` (plan 39 task 7): which tracked files go into the colleague's zip, the marker file, and the
 * zip itself — read back with a small reader, with a Greek file name, so a mangled name or a wrong checksum fails.
 */
import assert from "node:assert/strict";
import { crc32, inflateRawSync } from "node:zlib";
import { describe, it } from "node:test";
import {
  ALLOW_DIRTY_FLAG,
  branchRefusal,
  ciRefusal,
  dirtyRefusal,
  isPackagedFile,
  packageFileName,
  packagedMarkerText,
  selectPackagedFiles,
  withPackageLineEndings,
} from "../../scripts/package-editor-files.mjs";
import { assertSafeName, buildZip, toDosDateTime } from "../../scripts/zip-writer.mjs";

describe("the engine bundle's preconditions (OPS-001)", () => {
  it("packages main only, because the bundle carries main", () => {
    assert.equal(branchRefusal("main"), null);
    assert.match(branchRefusal("fix/p53-ops") ?? "", /"fix\/p53-ops".*main/);
  });

  it("packages a commit only once CI passed on it (plan 45 E1)", () => {
    assert.equal(ciRefusal("green"), null);
    for (const state of ["pending", "failed", "missing", "unknown"]) assert.ok(ciRefusal(state), state);
  });
});

describe("which tracked files are packaged", () => {
  it("keeps the program, its docs and Greek names", () => {
    for (const path of [
      "package.json",
      "Restoria.cmd",
      "scripts/launch-editor.ps1",
      "public/restoria.ico",
      "docs/owner/ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ.md",
      "src/app/(control-plane)/restoria/publish/secrets.ts",
      "src/app/(control-plane)/restoria/publish/secrets.test.ts",
      "src/app/(control-plane)/restoria/lib/data-folder.ts",
    ]) {
      assert.equal(isPackagedFile(path), true, path);
    }
  });

  it("drops data, builds, secrets, env files and the developer's settings", () => {
    for (const path of [
      ".git/config",
      ".claude/launch.json",
      ".github/workflows/ci.yml",
      "node_modules/next/package.json",
      ".next-editor/BUILD_ID",
      "data/sites/dr-x/content/content.json",
      "dist/Restoria-Editor-2026-10-06.zip",
      ".env",
      ".env.local",
      ".env.example",
      ".dev.vars",
      "secrets.json",
      "some/folder/secrets.json",
      "cert.pem",
      "data/control-plane.db",
      "restoria-packaged.json",
      "CLAUDE.md",
      "AGENTS.md",
      "src/app/CLAUDE.md",
      ".claude/settings.json",
    ]) {
      assert.equal(isPackagedFile(path), false, path);
    }
  });

  it("refuses uncommitted changes unless --allow-dirty is passed, with a message that names the way out", () => {
    assert.equal(dirtyRefusal(false, []), null);
    assert.equal(dirtyRefusal(true, [ALLOW_DIRTY_FLAG]), null);
    const refusal = dirtyRefusal(true, []) ?? "";
    assert.match(refusal, /uncommitted changes/);
    assert.ok(refusal.includes("npm run package-editor -- --allow-dirty"), refusal);
  });

  it("selects and sorts", () => {
    assert.deepEqual(selectPackagedFiles(["b.txt", ".env", "a.txt", "data/x"]), ["a.txt", "b.txt"]);
  });
});

describe("line endings", () => {
  it("gives .cmd and .ps1 files Windows line endings, once", () => {
    const plain = Buffer.from("a\nb\r\nc\n", "utf8");
    assert.equal(withPackageLineEndings("Restoria.cmd", plain).toString("utf8"), "a\r\nb\r\nc\r\n");
    assert.equal(withPackageLineEndings("scripts/x.PS1", plain).toString("utf8"), "a\r\nb\r\nc\r\n");
  });

  it("leaves other files alone, byte for byte", () => {
    const bytes = Buffer.from([0, 10, 255, 13, 10]);
    assert.equal(withPackageLineEndings("public/restoria.ico", bytes), bytes);
    assert.equal(withPackageLineEndings("README.md", bytes), bytes);
  });

  it("keeps the BOM of a .ps1 file", () => {
    const withBom = Buffer.from("﻿Write-Host 'Καλημέρα'\n", "utf8");
    const result = withPackageLineEndings("scripts/launch-editor.ps1", withBom);
    assert.equal(result.toString("utf8"), "﻿Write-Host 'Καλημέρα'\r\n");
  });
});

describe("package name and marker", () => {
  it("names the zip from the local date", () => {
    assert.equal(packageFileName(new Date(2026, 9, 6, 15, 0, 0)), "Restoria-Editor-2026-10-06.zip");
    assert.equal(packageFileName(new Date(2027, 0, 5)), "Restoria-Editor-2027-01-05.zip");
  });

  it("writes the commit and the time", () => {
    const text = packagedMarkerText({ commit: "abc123", packagedAt: new Date("2026-10-06T12:00:00Z"), dirty: false });
    assert.deepEqual(JSON.parse(text), { commit: "abc123", packagedAt: "2026-10-06T12:00:00.000Z", dirty: false });
  });
});

/** The central directory of a zip, with each entry's name (UTF-8 flag checked) and unpacked bytes. */
function readZip(zip: Buffer) {
  const endOffset = zip.length - 22;
  assert.equal(zip.readUInt32LE(endOffset), 0x06054b50, "end record");
  const count = zip.readUInt16LE(endOffset + 10);
  let position = zip.readUInt32LE(endOffset + 16);

  const files = new Map<string, Buffer>();
  for (let index = 0; index < count; index += 1) {
    assert.equal(zip.readUInt32LE(position), 0x02014b50, "central header");
    const flags = zip.readUInt16LE(position + 8);
    const method = zip.readUInt16LE(position + 10);
    const crc = zip.readUInt32LE(position + 16);
    const compressedSize = zip.readUInt32LE(position + 20);
    const size = zip.readUInt32LE(position + 24);
    const nameLength = zip.readUInt16LE(position + 28);
    const localOffset = zip.readUInt32LE(position + 42);
    const name = zip.subarray(position + 46, position + 46 + nameLength).toString("utf8");
    assert.equal(flags & 0x0800, 0x0800, `${name}: UTF-8 flag`);

    assert.equal(zip.readUInt32LE(localOffset), 0x04034b50, "local header");
    const localNameLength = zip.readUInt16LE(localOffset + 26);
    const dataStart = localOffset + 30 + localNameLength;
    const stored = zip.subarray(dataStart, dataStart + compressedSize);
    const data = method === 8 ? inflateRawSync(stored) : stored;
    assert.equal(data.length, size, `${name}: size`);
    assert.equal(crc32(data), crc, `${name}: checksum`);
    files.set(name, Buffer.from(data));
    position += 46 + nameLength;
  }
  return files;
}

describe("zip writer", () => {
  const modified = new Date(2026, 9, 6, 12, 30, 10);
  const greekName = "docs/owner/ΟΔΗΓΟΣ-ΔΙΑΧΕΙΡΙΣΗΣ.md";
  const greekText = "# Οδηγός\nΚαλημέρα κόσμε. ".repeat(50);
  const zip = buildZip([
    { name: greekName, data: Buffer.from(greekText, "utf8"), modified },
    { name: "empty.txt", data: Buffer.alloc(0), modified },
    { name: "public/restoria.ico", data: Buffer.from([1, 2, 3]), modified },
  ]);
  const files = readZip(zip);

  it("keeps Greek names and contents exactly", () => {
    assert.deepEqual([...files.keys()], [greekName, "empty.txt", "public/restoria.ico"]);
    assert.equal(files.get(greekName)?.toString("utf8"), greekText);
  });

  it("stores empty and tiny files without breaking them", () => {
    assert.equal(files.get("empty.txt")?.length, 0);
    assert.deepEqual([...(files.get("public/restoria.ico") ?? [])], [1, 2, 3]);
  });

  it("compresses text", () => {
    assert.ok(zip.length < Buffer.byteLength(greekText), "the zip is smaller than the text");
  });

  it("writes an empty zip as just the end record", () => {
    const empty = buildZip([]);
    assert.equal(empty.length, 22);
    assert.equal(readZip(empty).size, 0);
  });

  it("refuses names that could escape the folder", () => {
    for (const name of ["", "/etc/passwd", "a/../b", "a\\b", "a//b"]) {
      assert.throws(() => assertSafeName(name), /Not a safe zip entry name/, name);
    }
    assert.doesNotThrow(() => assertSafeName("src/app/(control-plane)/x.ts"));
  });

  it("converts the time to the zip's date fields", () => {
    const { dosTime, dosDate } = toDosDateTime(new Date(2026, 9, 6, 12, 30, 10));
    assert.equal(dosTime, (12 << 11) | (30 << 5) | 5);
    assert.equal(dosDate, ((2026 - 1980) << 9) | (10 << 5) | 6);
  });
});
