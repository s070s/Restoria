import assert from "node:assert/strict";
import { test } from "node:test";
import { languageLabels, type LanguageNames } from "@/lib/language-names";

/** A catalogue like the site's `languageNames` messages: `el` and `en` only. */
const CATALOGUE: Record<string, string> = { el: "Ελληνικά", en: "Αγγλικά" };
const names: LanguageNames = Object.assign((code: string) => CATALOGUE[code] ?? `languageNames.${code}`, {
  has: (code: string) => Object.hasOwn(CATALOGUE, code),
});

test("languageLabels names the codes the catalogue knows and keeps every other entry as typed", () => {
  assert.deepEqual(languageLabels(["el", "Γερμανικά", "en", "Français"], names), [
    "Ελληνικά",
    "Γερμανικά",
    "Αγγλικά",
    "Français",
  ]);
});

test("languageLabels drops blank and whitespace-only entries, and trims the rest before looking them up", () => {
  assert.deepEqual(languageLabels(["", "  ", "\t", " en ", " Ιταλικά "], names), ["Αγγλικά", "Ιταλικά"]);
  assert.deepEqual(languageLabels([], names), []);
  assert.deepEqual(languageLabels([" ", ""], names), []);
});
