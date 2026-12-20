import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { INDEX_END, INDEX_START, indexedReadmes, indexRegion, regionOf, withRegion } from "../../scripts/docs-index.mjs";

/*
 * The "In this folder" lists of the docs READMEs are generated (`scripts/docs-index.mjs`): this test fails when a list is
 * stale, so a file added, renamed or retitled without running the script is caught. The check of the repository's own
 * lists runs only in the engine: a site gets the engine's READMEs, which also name files it does not carry.
 */

const REPO_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");

/** Only the Restoria repository has the control plane. */
const IN_ENGINE = existsSync(join(REPO_ROOT, "src", "app", "(control-plane)"));

if (IN_ENGINE) test("every README under docs/ with the markers holds exactly what indexRegion computes", () => {
  const stale = indexedReadmes(REPO_ROOT).filter((readme) => regionOf(readFileSync(join(REPO_ROOT, readme), "utf8")) !== indexRegion(REPO_ROOT, readme));
  assert.deepEqual(stale, [], "run: node scripts/docs-index.mjs");
});

function fixtureRoot(): string {
  const root = mkdtempSync(join(tmpdir(), "docs-index-"));
  const write = (path: string, text: string) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  write("docs/developer/README.md", `# Set\r\n\r\n${INDEX_START}\r\nold\r\n${INDEX_END}\r\n`);
  write("docs/developer/B-GUIDE.md", "# The B guide\n");
  write("docs/developer/A-FOLDER/README.md", `# A folder\n\n${INDEX_START}\n${INDEX_END}\n`);
  write("docs/developer/A-FOLDER/01-first.md", "# First `part`\n");
  write("docs/developer/A-FOLDER/02-sub/README.md", `# Sub folder\n\n${INDEX_START}\n${INDEX_END}\n`);
  write("docs/developer/A-FOLDER/02-sub/01-deep.md", "```\n# not a heading\n```\n\n## Deep\n");
  write("docs/developer/OWNER-COMMANDS/README.md", "# Owner commands\n");
  write("docs/developer/z-notes.md", "No heading here.\n");
  return root;
}

test("a set README lists every file below it, nested by folder, with the first heading as the text", () => {
  const root = fixtureRoot();
  try {
    assert.equal(
      indexRegion(root, "docs/developer/README.md"),
      [
        "- [A folder](A-FOLDER/README.md)",
        "  - [First `part`](A-FOLDER/01-first.md)",
        "  - [Sub folder](A-FOLDER/02-sub/README.md)",
        "    - [Deep](A-FOLDER/02-sub/01-deep.md)",
        "- [The B guide](B-GUIDE.md)",
        "- `README.md` (Restoria repository only)",
        "- [z-notes.md](z-notes.md)",
      ].join("\n"),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a folder README lists its direct files and its sub-folders by their README.md", () => {
  const root = fixtureRoot();
  try {
    assert.equal(indexRegion(root, "docs/developer/A-FOLDER/README.md"), ["- [First `part`](01-first.md)", "- [Sub folder](02-sub/README.md)"].join("\n"));
    assert.equal(indexRegion(root, "docs/developer/A-FOLDER/02-sub/README.md"), "- [Deep](01-deep.md)");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("withRegion replaces only what is between the markers and keeps the README's line endings", () => {
  const crlf = `# Set\r\n\r\n${INDEX_START}\r\nold\r\n${INDEX_END}\r\nafter\r\n`;
  const filled = withRegion(crlf, "- [a](a.md)\n- [b](b.md)");
  assert.equal(filled, `# Set\r\n\r\n${INDEX_START}\r\n- [a](a.md)\r\n- [b](b.md)\r\n${INDEX_END}\r\nafter\r\n`);
  assert.equal(regionOf(filled), "- [a](a.md)\n- [b](b.md)");
  assert.equal(withRegion(filled, ""), `# Set\r\n\r\n${INDEX_START}\r\n${INDEX_END}\r\nafter\r\n`);
  assert.equal(regionOf(withRegion(filled, "")), "");
  assert.equal(regionOf("no markers"), null);
});
