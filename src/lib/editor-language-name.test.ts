import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { EDITOR_GLOSSARY, retiredNameIn } from "./editor-glossary";

/** UXF2-B12-I (B1-13): the editor's language has one name, «Γλώσσα επεξεργαστή», in the header switch and in the settings dialog. */
const RETIRED_NAME = "Γλώσσα περιβάλλοντος";
const APP_FOLDER = join(process.cwd(), "src", "app");

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) && !name.endsWith(".test.ts") && !name.endsWith(".test.tsx") ? [path] : [];
  });
}

test("UXF2-B12-I B1-13: no screen of the app still calls the editor language «Γλώσσα περιβάλλοντος»", () => {
  const offenders = sourceFiles(APP_FOLDER).filter((path) => readFileSync(path, "utf8").includes(RETIRED_NAME));
  assert.deepEqual(offenders, []);
});

test("UXF2-B12-I review: the glossary retires «Γλώσσα περιβάλλοντος» for «Γλώσσα επεξεργαστή», so the lint stops it in every text", () => {
  assert.deepEqual(retiredNameIn(RETIRED_NAME), { retired: RETIRED_NAME, use: "Γλώσσα επεξεργαστή" });
  const entry = EDITOR_GLOSSARY.find((candidate) => candidate.name === "Γλώσσα επεξεργαστή");
  assert.equal(entry?.english, "Editor language");
});

test("UXF2-B12-I B1-13: the settings dialog's field is «Γλώσσα επεξεργαστή»", () => {
  const dialog = readFileSync(join(APP_FOLDER, "admin", "editor-settings-dialog.tsx"), "utf8");
  assert.match(dialog, /const LANGUAGE_LABEL = "Γλώσσα επεξεργαστή";/);
});
