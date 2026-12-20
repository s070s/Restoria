import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SitesDashboard } from "../components/sites-dashboard";

/**
 * RS-NO-PRACTICE (Owner 2026-11-21): the «Εξάσκηση» practice site is gone: to practise, make a site from the example in
 * «Νέος ιστότοπος…» and try it with a test publish. Sites already named «Εξάσκηση N» are ordinary sites.
 */

const SRC = resolve("src");
/** Every source of the editor and the control plane (the glossary and the editor's help included) and the message files. */
const SOURCE_FILE = /\.tsx?$/;
const MESSAGES_FOLDER = join(SRC, "messages");

// Built from pieces so this test does not match itself.
const PRACTICE_WORD = new RegExp(["Εξ", "άσκηση|εξ", "άσκησης|Εξ", "ασκ"].join(""), "i");
const PRACTICE_CODE = /startPractice|practiceSiteRequest|PRACTICE_(?:BUTTON|HINT|SITE)|data-start-button="practice"/;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const THIS_FILE = "no-practice-start.test.ts";
const isScanned = (file: string) => (SOURCE_FILE.test(file) || (file.startsWith(MESSAGES_FOLDER) && file.endsWith(".json"))) && !file.endsWith(THIS_FILE);
const sourceFiles = walk(SRC).filter(isScanned);

test("RS-NO-PRACTICE (review): the scan reaches the glossary, the control plane, the English texts and the messages", () => {
  const scanned = new Set(sourceFiles.map((file) => relative(SRC, file).split(sep).join("/")));
  for (const file of ["lib/editor-glossary.ts", "app/(control-plane)/restoria/lib/words-copy.ts", "lib/ui-text/en/control-plane.ts", "messages/el.json"]) {
    assert.ok(scanned.has(file), file);
  }
});

test("RS-NO-PRACTICE: no Greek source of the editor, the control plane or their English texts names a practice site", () => {
  const hits = sourceFiles.filter((file) => PRACTICE_WORD.test(readFileSync(file, "utf8")));
  assert.deepEqual(hits.map((file) => relative(SRC, file).split(sep).join("/")), []);
});

test("RS-NO-PRACTICE: no code of the practice start is left", () => {
  const hits = sourceFiles.filter((file) => PRACTICE_CODE.test(readFileSync(file, "utf8")));
  assert.deepEqual(hits.map((file) => relative(SRC, file).split(sep).join("/")), []);
});

test("RS-NO-PRACTICE: the empty dashboard offers the client, the file, the blank form for the doctor and the help, and no practice start", () => {
  const markup = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: new Date("2026-11-21T10:00:00Z").getTime() }));
  const starts = [...markup.matchAll(/data-start-button="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(starts, ["client", "fromFile", "template", "help"]);
  assert.doesNotMatch(markup, PRACTICE_WORD);
});
