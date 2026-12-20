import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { docFilesAt, GREEK_MANUALS, isGreekDoc, MANUALS, readDocsAt } from "./docs-map";
import { sectionOf } from "./test-fixtures/docs-check";

/** A temp repo with one file manual and one folder manual (README.md, 01-a.md, 02-b/README.md, 02-b/01-c.md). */
function withTempRepo(run: (root: string) => void): void {
  const root = mkdtempSync(join(process.env.TEMP ?? tmpdir(), "docs-map-"));
  try {
    mkdirSync(join(root, "docs", "folder", "02-b"), { recursive: true });
    writeFileSync(join(root, "docs", "one.md"), "one\r\nfile\r\n");
    writeFileSync(join(root, "docs", "folder", "01-a.md"), "a");
    writeFileSync(join(root, "docs", "folder", "README.md"), "readme");
    writeFileSync(join(root, "docs", "folder", "notes.txt"), "not a doc");
    writeFileSync(join(root, "docs", "folder", "02-b", "01-c.md"), "c");
    writeFileSync(join(root, "docs", "folder", "02-b", "README.md"), "b readme");
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("a file manual reads as its text, CRLF becomes LF", () => {
  withTempRepo((root) => {
    assert.deepEqual(docFilesAt(root, "docs/one.md"), ["docs/one.md"]);
    assert.equal(readDocsAt(root, "docs/one.md"), "one\nfile\n");
  });
});

test("a folder manual reads as its .md files, each folder's README.md first, joined with a newline", () => {
  withTempRepo((root) => {
    assert.deepEqual(docFilesAt(root, "docs/folder"), [
      "docs/folder/README.md",
      "docs/folder/01-a.md",
      "docs/folder/02-b/README.md",
      "docs/folder/02-b/01-c.md",
    ]);
    assert.equal(readDocsAt(root, "docs/folder"), "readme\na\nb readme\nc");
  });
});

test("isGreekDoc is true for the Greek manuals and docs/doctor/, false for the rest", () => {
  assert.deepEqual([...GREEK_MANUALS], ["greekGuide", "doctorGuide"]);
  assert.ok(isGreekDoc(MANUALS.greekGuide));
  assert.ok(isGreekDoc(`${MANUALS.doctorGuide}/01-a.md`));
  assert.ok(isGreekDoc("docs/doctor/README.md"));
  assert.ok(!isGreekDoc(MANUALS.editorGuide));
});

test("sectionOf finds '### 2a.' and '# 2a.', stops at the next heading of the same or a higher level", () => {
  const text = "# Title\n### 2a. First\nbody\n#### deeper\nmore\n### 2b. Next\nother\n";
  assert.equal(sectionOf(text, "2a."), "### 2a. First\nbody\n#### deeper\nmore\n");
  assert.equal(sectionOf("# 2a. Top\nx\n## sub\ny\n# 3. End\nz", "2a."), "# 2a. Top\nx\n## sub\ny\n");
  assert.equal(sectionOf("## Publishing from the editor\nlast line", "Publishing from the editor"), "## Publishing from the editor\nlast line");
});

test("sectionOf never matches '10.' for '1.' and throws when the heading is absent", () => {
  assert.throws(() => sectionOf("## 10. Ten\ntext", "1."), /missing heading 1\./);
  assert.throws(() => sectionOf("## 2b. x\n", "2a."), /missing heading 2a\./);
  assert.match(sectionOf("## 10. Ten\n## 1. One\nbody", "1."), /^## 1\. One/);
});
