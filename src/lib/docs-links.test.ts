import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { githubSlug } from "./docs-links";
import { headingAnchors, relativeLinks } from "./test-fixtures/docs-check";
import { IN_SITE_REPOSITORY } from "./test-fixtures/site-repository";

/*
 * Every relative markdown link in README.md, CLAUDE.md, AGENTS.md and docs/ names a file or folder that exists, and
 * its #anchor names a heading of the file it points at (as GitHub makes the anchor). One failure lists all of them.
 */

const REPO_ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..");
const ROOT_DOCS = ["README.md", "CLAUDE.md", "AGENTS.md"];

test("githubSlug makes the anchor GitHub makes", () => {
  assert.equal(githubSlug("Upgrade all… («Αναβάθμιση όλων…») stopped"), "upgrade-all-αναβάθμιση-όλων-stopped");
  assert.equal(githubSlug("2a. Roll back a bad deploy"), "2a-roll-back-a-bad-deploy");
  assert.equal(githubSlug("The `npm run editor` [command](x.md)"), "the-npm-run-editor-command");
});

test("headingAnchors numbers a repeated heading and ignores a # line inside a code fence", () => {
  const markdown = ["# Title", "## Same", "text", "## Same", "```sh", "# not a heading", "```", "### Same ###"].join("\n");
  assert.deepEqual([...headingAnchors(markdown)], ["title", "same", "same-1", "same-2"]);
});

test("relativeLinks finds file and anchor links, skips outside addresses, code and fences", () => {
  const markdown = [
    "See [a](docs/A.md#top \"title\") and [b](#here), [site](https://example.com/x), [mail](mailto:a@b.c).",
    "Not a link: `[c](gone.md)`.",
    "```",
    "[d](gone.md)",
    "```",
    "[e](docs/%CE%91.md)",
  ].join("\n");
  assert.deepEqual(relativeLinks(markdown), [
    { target: "docs/A.md", anchor: "top", line: 1 },
    { target: "", anchor: "here", line: 1 },
    { target: "docs/Α.md", anchor: null, line: 6 },
  ]);
});

function markdownFilesBelow(folder: string): string[] {
  return readdirSync(join(REPO_ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "archive" ? [] : markdownFilesBelow(path);
    return entry.name.endsWith(".md") ? [path] : [];
  });
}

test("every relative link in README, CLAUDE, AGENTS and docs/ reaches an existing file, folder and heading", () => {
  const files = [
    ...(IN_SITE_REPOSITORY ? [] : ROOT_DOCS.filter((file) => existsSync(join(REPO_ROOT, file)))),
    ...(existsSync(join(REPO_ROOT, "docs")) ? markdownFilesBelow("docs") : []),
  ];
  const anchorsOf = new Map<string, Set<string>>();
  const broken: string[] = [];
  for (const file of files) {
    for (const { target, anchor, line } of relativeLinks(readFileSync(join(REPO_ROOT, file), "utf8"))) {
      const targetPath = target === "" ? file : relative(REPO_ROOT, join(REPO_ROOT, dirname(file), target)).replace(/\\/g, "/");
      const name = `${file}:${line} → ${target}${anchor === null ? "" : `#${anchor}`}`;
      if (!existsSync(join(REPO_ROOT, targetPath))) {
        broken.push(name);
        continue;
      }
      if (anchor === null) continue;
      if (!statSync(join(REPO_ROOT, targetPath)).isFile() || !targetPath.endsWith(".md")) {
        broken.push(name);
        continue;
      }
      if (!anchorsOf.has(targetPath)) anchorsOf.set(targetPath, headingAnchors(readFileSync(join(REPO_ROOT, targetPath), "utf8")));
      if (!anchorsOf.get(targetPath)?.has(anchor)) broken.push(name);
    }
  }
  assert.deepEqual(broken, []);
});
