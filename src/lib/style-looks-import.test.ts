import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { importBrowserLooks } from "@/app/admin/style-editor";
import type { LibraryAnswer, LookCommands, SavedLook } from "@/app/admin/host";
import { DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";

/**
 * The one-time move of the browser's saved looks into the library (UXF-06 review 8): a look the library refuses must not hold
 * back the ones after it, and the browser keeps only the refused ones.
 */

const KIT_STORAGE_KEY = "restoria-admin-style-kits";
const THEME = loadContent(DOCTOR_EXAMPLE).theme;

let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  const storage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, text: string) => void stored.set(key, text),
    removeItem: (key: string) => void stored.delete(key),
  };
  Object.assign(globalThis, { window: { localStorage: storage } });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
});

/** A library that keeps looks trimmed and refuses a name over 80 characters (as `saveStyleLook` does). */
function fakeLibrary(): { commands: LookCommands; kept: SavedLook[] } {
  const kept: SavedLook[] = [];
  const commands: LookCommands = {
    list: async () => ({ ok: true, value: kept }) as LibraryAnswer<SavedLook[]>,
    save: async (look) => {
      if (look.name.length > 80) return { ok: false, message: "Το όνομα είναι πολύ μακρύ.", code: "invalid_name", details: null };
      const saved = { name: look.name.trim(), theme: look.theme };
      kept.push(saved);
      return { ok: true, value: saved };
    },
  };
  return { commands, kept };
}

test("a refused look is skipped, the later ones are imported, and only the refused one stays in the browser", async () => {
  const tooLong = "x".repeat(81);
  stored.set(KIT_STORAGE_KEY, JSON.stringify([{ name: "Πρώτη", theme: THEME }, { name: tooLong, theme: THEME }, { name: "Τρίτη", theme: THEME }]));
  const library = fakeLibrary();
  const imported = await importBrowserLooks(library.commands, []);
  assert.deepEqual(imported.map((look) => look.name), ["Πρώτη", "Τρίτη"]);
  const left = JSON.parse(stored.get(KIT_STORAGE_KEY) ?? "[]") as { name: string }[];
  assert.deepEqual(left.map((kit) => kit.name), [tooLong]);
});

test("every look imported: the browser's list is forgotten; a name that differs only by spaces counts as the library's own", async () => {
  stored.set(KIT_STORAGE_KEY, JSON.stringify([{ name: " Α", theme: THEME }, { name: "Β", theme: THEME }]));
  const library = fakeLibrary();
  const imported = await importBrowserLooks(library.commands, [{ name: "Α", theme: THEME }]);
  assert.deepEqual(imported.map((look) => look.name), ["Β"], "« Α» is the library's «Α»");
  assert.equal(stored.has(KIT_STORAGE_KEY), false);
});
