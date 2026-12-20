// Fills the "In this folder" lists of the docs READMEs (RS-DOCS-SPLIT). A README holds a region between two markers; this
// script writes into it the list of the files below its folder, so the list is never edited by hand and a test
// (`src/lib/docs-index.test.ts`) fails when one is stale.
//   node scripts/docs-index.mjs            writes every region
//   node scripts/docs-index.mjs --check    writes nothing; exit 1 and the names of the stale READMEs when a region is not current
// The lists are generated and checked only in Restoria: a site gets the engine's READMEs, which also name files it does
// not carry, so the script refuses to run in a repository without the control plane.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { headingsOf } from "../src/lib/docs-links.ts";
import { docFilesAt } from "../src/lib/docs-map.ts";
import { RESTORIA_ONLY_PATHS } from "../src/lib/site-repo-paths.ts";

export const INDEX_START = "<!-- docs-index:start -->";
export const INDEX_END = "<!-- docs-index:end -->";

const SET_README = /^docs\/[^/]+\/README\.md$/;
const README_NAME = "README.md";
const INDENT = "  ";

function isRestoriaOnly(repoPath) {
  return RESTORIA_ONLY_PATHS.some((only) => repoPath === only || repoPath.startsWith(`${only}/`));
}

/** The text of the first heading of a markdown file, or the file name when it has none. */
function titleOf(root, repoPath) {
  const heading = headingsOf(fs.readFileSync(path.join(root, repoPath), "utf8"))[0];
  return heading === undefined ? path.posix.basename(repoPath) : heading.text;
}

/**
 * The files a README lists, as paths below its folder, in the reading order of `docFilesAt`: a set README (docs/<set>/README.md)
 * lists every .md below it; the README of a folder inside a set lists its direct children, a sub-folder by its README.md.
 */
function listedFiles(root, readmePath) {
  const folder = path.posix.dirname(readmePath);
  const below = docFilesAt(root, folder)
    .filter((file) => file !== readmePath)
    .map((file) => file.slice(folder.length + 1));
  if (SET_README.test(readmePath)) return below;
  return below.filter((file) => {
    const parts = file.split("/");
    return parts.length === 1 || (parts.length === 2 && parts[1] === README_NAME);
  });
}

/**
 * The lines between the two markers of a README: `- [<first heading>](<path>)` for each file, two spaces deeper for each folder
 * level of a set README. A file only the Restoria repository carries is named without a link (the README of a site
 * repository must not link to a file that is not there); a README that is itself Restoria-only links to everything.
 * @param {string} root
 * @param {string} readmePath repo-relative, posix
 * @returns {string} the lines joined with "\n", without a final newline
 */
export function indexRegion(root, readmePath) {
  const folder = path.posix.dirname(readmePath);
  const readmeIsRestoriaOnly = isRestoriaOnly(readmePath);
  const isSetReadme = SET_README.test(readmePath);
  return listedFiles(root, readmePath)
    .map((file) => {
      const parts = file.split("/");
      const depth = isSetReadme ? parts.length - (parts[parts.length - 1] === README_NAME ? 2 : 1) : 0;
      const indent = INDENT.repeat(depth);
      if (!readmeIsRestoriaOnly && isRestoriaOnly(`${folder}/${file}`)) return `${indent}- \`${parts[parts.length - 1]}\` (Restoria repository only)`;
      return `${indent}- [${titleOf(root, `${folder}/${file}`)}](${file})`;
    })
    .join("\n");
}

/** The text between the markers of a README, with LF line endings and without the line break after the start marker and before the end marker. */
export function regionOf(readmeText) {
  const start = readmeText.indexOf(INDEX_START);
  const end = readmeText.indexOf(INDEX_END);
  if (start < 0 || end < start) return null;
  return readmeText
    .slice(start + INDEX_START.length, end)
    .replace(/\r\n/g, "\n")
    .replace(/^\n/, "")
    .replace(/\n$/, "");
}

/** The README text with `region` between the markers, in the line endings of the README. */
export function withRegion(readmeText, region) {
  const lineEnding = readmeText.includes("\r\n") ? "\r\n" : "\n";
  const start = readmeText.indexOf(INDEX_START) + INDEX_START.length;
  const body = region === "" ? "" : `${region.replace(/\n/g, lineEnding)}${lineEnding}`;
  return `${readmeText.slice(0, start)}${lineEnding}${body}${readmeText.slice(readmeText.indexOf(INDEX_END))}`;
}

/** Every README.md below docs/ that holds the markers (repo-relative, posix); `archive` folders are left out. */
export function indexedReadmes(root) {
  const found = [];
  const walk = (folder) => {
    for (const entry of fs.readdirSync(path.join(root, folder), { withFileTypes: true })) {
      const child = `${folder}/${entry.name}`;
      if (entry.isDirectory()) {
        if (entry.name !== "archive") walk(child);
      } else if (entry.name === README_NAME && fs.readFileSync(path.join(root, child), "utf8").includes(INDEX_START)) found.push(child);
    }
  };
  if (fs.existsSync(path.join(root, "docs"))) walk("docs");
  return found;
}

function main(argv) {
  const check = argv.includes("--check");
  const unknown = argv.filter((argument) => argument !== "--check");
  if (unknown.length > 0) throw new Error(`unknown argument ${unknown[0]} (usage: node scripts/docs-index.mjs [--check])`);
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  if (!fs.existsSync(path.join(root, "src", "app", "(control-plane)"))) {
    throw new Error("run it in the Restoria repository: a site's READMEs come from the engine and are never rewritten here");
  }
  const stale = [];
  for (const readmePath of indexedReadmes(root)) {
    const file = path.join(root, readmePath);
    const text = fs.readFileSync(file, "utf8");
    const region = indexRegion(root, readmePath);
    if (regionOf(text) === region) continue;
    stale.push(readmePath);
    if (!check) fs.writeFileSync(file, withRegion(text, region));
  }
  process.stdout.write(`${check ? "stale" : "updated"} ${stale.length} READMEs\n${stale.map((readme) => `${readme}\n`).join("")}`);
  if (check && stale.length > 0) process.exitCode = 1;
}

// Run only as the entry script, so the tests can import the functions above.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`docs-index: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
