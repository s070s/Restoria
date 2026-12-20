import assert from "node:assert/strict";
import { test } from "node:test";
import { readStoredChoice, writeStoredChoice, type ChoiceStorage } from "@/app/admin/shell/frame-hooks";
import { sourceText } from "./test-fixtures/spec-harness";

// UXF3-J (C2-15): the preview device and «Περιγράμματα ενοτήτων» are kept per browser, as «Για προχωρημένους» is.

const DEVICES = ["desktop", "tablet", "phone"] as const;

/** A `localStorage` with the given entries, remembering what is written. */
function fakeStorage(entries: Record<string, string> = {}): ChoiceStorage & { entries: Record<string, string> } {
  return {
    entries,
    getItem: (key) => entries[key] ?? null,
    setItem: (key, value) => {
      entries[key] = value;
    },
  };
}

const throwingStorage: ChoiceStorage = {
  getItem() {
    throw new Error("storage disabled");
  },
  setItem() {
    throw new Error("storage disabled");
  },
};

test("UXF3-J: a stored device comes back, an unknown value falls back to the start device", () => {
  assert.equal(readStoredChoice(fakeStorage({ "restoria-admin:device": "phone" }), "restoria-admin:device", DEVICES, "desktop"), "phone");
  assert.equal(readStoredChoice(fakeStorage({ "restoria-admin:device": "watch" }), "restoria-admin:device", DEVICES, "tablet"), "tablet");
  assert.equal(readStoredChoice(fakeStorage(), "restoria-admin:device", DEVICES, "desktop"), "desktop");
});

test("UXF3-J: a storage that throws (disabled, or none at all) falls back, and writing to it does not throw", () => {
  assert.equal(readStoredChoice(throwingStorage, "restoria-admin:device", DEVICES, "desktop"), "desktop");
  assert.equal(readStoredChoice(null, "restoria-admin:device", DEVICES, "phone"), "phone");
  assert.doesNotThrow(() => writeStoredChoice(throwingStorage, "restoria-admin:device", "phone"));
  assert.doesNotThrow(() => writeStoredChoice(null, "restoria-admin:device", "phone"));
});

test("UXF3-J: writing stores the value under the key", () => {
  const storage = fakeStorage();
  writeStoredChoice(storage, "restoria-admin:outlines", "0");
  assert.deepEqual(storage.entries, { "restoria-admin:outlines": "0" });
});

test("UXF3-J: the panes read both choices from the browser and store only what the operator sets", () => {
  const panes = sourceText("src/app/admin/shell/use-panes.ts");
  assert.match(panes, /"restoria-admin:device"/);
  assert.match(panes, /"restoria-admin:outlines"/);
  assert.match(panes, /useState<PreviewDevice>\(readStoredDevice\)/);
  assert.match(panes, /useState\(readStoredOutlines\)/);
  // The start device of a narrow window is not stored as if it were a choice: only `setDevice` writes.
  assert.equal(panes.match(/writeStoredChoice\(/g)?.length, 2);
});
