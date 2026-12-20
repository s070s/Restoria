/**
 * third-party-notices.mjs: writes public/third-party-notices.txt, the license notices of the code and fonts that
 * Restoria copies from other people (audit RS-AUD-24, AUD-24-a-002 and AUD-24-b-002).
 *
 * USAGE (plain Node, no packages)
 *   node scripts/third-party-notices.mjs            writes public/third-party-notices.txt
 *   node scripts/third-party-notices.mjs --check    writes nothing; exits 1 when the file is out of date
 *
 * Run it again after any change to the dependencies in package.json (npm install, update or removal).
 *
 * The file is served at /third-party-notices.txt beside the page bundles and is kept in every site repo
 * (DECIDED_KEEP in scripts/site-keep-set.mjs), so each copy of the code carries the notices the licenses ask for.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputFile = path.join(rootDirectory, "public", "third-party-notices.txt");
const checkOnly = process.argv.includes("--check");

const LICENSE_FILE_NAME = /^(licen[sc]e|copying)(\..*)?$/i;
const SEPARATOR = "=".repeat(78);

const SHADCN_MIT_TEXT = `MIT License

Copyright (c) 2023 shadcn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

/** Text with LF line endings and no trailing blank lines, so the output is the same on every PC. */
function normalizeText(text) {
  return text.replace(/\r\n?/g, "\n").trimEnd();
}

/** Finds the package folder the Node way: the nearest node_modules from the requiring folder upward. */
function resolvePackageDirectory(fromDirectory, packageName) {
  let current = fromDirectory;
  for (;;) {
    const candidate = path.join(current, "node_modules", packageName);
    if (fs.existsSync(path.join(candidate, "package.json"))) return candidate;
    if (path.resolve(current) === rootDirectory) return null;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Walks `dependencies` from the root package.json, and from there only each package's own `dependencies`.
 * Optional dependencies are skipped on purpose: they are platform build binaries (`@next/swc-*`, `@img/sharp-*`)
 * that never reach a page and differ between Windows and the Linux CI, which would make the file differ per PC.
 */
function collectRuntimePackages() {
  const rootManifest = readJson(path.join(rootDirectory, "package.json"));
  const found = new Map(); // "name@version" -> { name, version, license, directory }
  const visitedDirectories = new Set();
  const pending = [];
  for (const dependencyName of Object.keys(rootManifest?.dependencies ?? {})) {
    pending.push({ fromDirectory: rootDirectory, dependencyName });
  }
  while (pending.length > 0) {
    const { fromDirectory, dependencyName } = pending.pop();
    const directory = resolvePackageDirectory(fromDirectory, dependencyName);
    if (!directory || visitedDirectories.has(directory)) continue;
    visitedDirectories.add(directory);
    const manifest = readJson(path.join(directory, "package.json"));
    if (!manifest?.name) continue;
    const key = `${manifest.name}@${manifest.version ?? "?"}`;
    if (!found.has(key)) {
      found.set(key, { name: manifest.name, version: manifest.version ?? "?", license: licenseField(manifest), directory });
    }
    for (const nextName of Object.keys(manifest.dependencies ?? {})) {
      pending.push({ fromDirectory: directory, dependencyName: nextName });
    }
  }
  return [...found.entries()].sort(([keyA], [keyB]) => (keyA < keyB ? -1 : keyA > keyB ? 1 : 0)).map(([, entry]) => entry);
}

function licenseField(manifest) {
  const field = manifest.license ?? manifest.licenses;
  if (typeof field === "string" && field.trim()) return field.trim();
  if (field && typeof field === "object" && !Array.isArray(field) && field.type) return String(field.type);
  if (Array.isArray(field) && field.length > 0) return field.map((entry) => entry.type ?? String(entry)).join(" OR ");
  return "unknown";
}

function readLicenseText(directory) {
  const names = fs.readdirSync(directory).filter((name) => LICENSE_FILE_NAME.test(name)).sort();
  if (names.length === 0) return null;
  return normalizeText(fs.readFileSync(path.join(directory, names[0]), "utf8"));
}

function packageEntry(entry) {
  const heading = `${entry.name} ${entry.version} — ${entry.license}`;
  const text = readLicenseText(entry.directory);
  return `${SEPARATOR}\n${heading}\n${SEPARATOR}\n\n${text ?? "No license file in the package."}`;
}

function fixedSections() {
  return [
    `${SEPARATOR}
shadcn/ui — MIT
${SEPARATOR}

Covers src/app/shadcn-tailwind.css (copied from shadcn 4.19.0, dist/tailwind.css) and the components in
src/components/ui (made from shadcn/ui components).

${SHADCN_MIT_TEXT}`,
    `${SEPARATOR}
Unageo 2.2 — SIL Open Font License 1.1
${SEPARATOR}

Copyright 2023 The Unageo Project Authors (https://github.com/RichardSepsi/Unageo).
The license text is served at /fonts/unageo/OFL.txt and kept in public/fonts/unageo/OFL.txt.`,
    `${SEPARATOR}
Google fonts
${SEPARATOR}

A site may use Google fonts, each under its own license (the SIL Open Font License 1.1 for the stored families).
Each stored family's license is beside its files in the site's content/fonts/ folder.`,
  ];
}

function buildNotices() {
  const header = `Third-party notices for Restoria sites

This file lists the code and fonts made by other people that a Restoria site contains, with their licenses.
It is generated by scripts/third-party-notices.mjs. Do not edit it by hand.`;
  const packages = collectRuntimePackages().map(packageEntry);
  return `${[header, ...fixedSections(), ...packages].join("\n\n")}\n`;
}

const expected = buildNotices();
if (checkOnly) {
  const current = fs.existsSync(outputFile) ? fs.readFileSync(outputFile, "utf8") : null;
  // A Windows checkout with core.autocrlf turns the file's LF into CRLF: compare the text, not the line endings.
  const withLf = (text) => text.replace(/\r\n/g, "\n");
  if (current !== null && withLf(current) === withLf(expected)) {
    console.log("public/third-party-notices.txt is up to date.");
    process.exit(0);
  }
  console.error("public/third-party-notices.txt is out of date. Run: node scripts/third-party-notices.mjs");
  process.exit(1);
}
fs.writeFileSync(outputFile, expected);
console.log(`Wrote ${path.relative(rootDirectory, outputFile)}`);
