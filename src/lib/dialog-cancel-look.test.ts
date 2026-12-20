import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";

/** Reads every non-test `.tsx` file under `src/app`. */
function appSources(directory: string): { file: string; source: string }[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return appSources(path);
    if (!entry.name.endsWith(".tsx") || entry.name.includes(".test.")) return [];
    return [{ file: path, source: readFileSync(path, "utf8") }];
  });
}

// A `<button>` whose text is the plain cancel label; the tempered pattern stops at the button's own closing tag.
const CANCEL_BUTTON = /<button\b(?:(?!<\/button>|<button\b)[\s\S])*?\{ui\((?:"Άκυρο"|CANCEL|CANCEL_LABEL)\)\}/g;

test("AUD-11-g-001: every dialog «Άκυρο» is the quiet button (transparent border and background)", () => {
  const sources = appSources(resolve(process.cwd(), "src/app"));
  const dialogCancels = sources.flatMap(({ file, source }) =>
    [...source.matchAll(CANCEL_BUTTON)].map((match) => ({ file, button: match[0] })).filter(({ button }) => button.includes("admin-dialog-button")),
  );
  assert.ok(dialogCancels.length >= 15, `found only ${dialogCancels.length} dialog cancel buttons`);
  const loud = dialogCancels.filter(({ button }) => !button.includes("admin-dialog-quiet")).map(({ file }) => file);
  assert.deepEqual(loud, [], "a dialog «Άκυρο» without admin-dialog-quiet");
});
