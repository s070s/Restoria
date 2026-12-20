import assert from "node:assert/strict";
import { test } from "node:test";
import { createShowOnce } from "./frame-hints";

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>();
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

test("a hint is claimed once per session and key (UXF-15)", () => {
  const claim = createShowOnce(memoryStorage());
  assert.equal(claim("inline"), true);
  assert.equal(claim("inline"), false);
  assert.equal(claim("phone"), true);
});

test("a later page load of the same session does not show it again", () => {
  const storage = memoryStorage();
  assert.equal(createShowOnce(storage)("inline"), true);
  assert.equal(createShowOnce(storage)("inline"), false);
});

test("with no usable storage the hint is still claimed once in memory", () => {
  const throwing: Pick<Storage, "getItem" | "setItem"> = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  for (const storage of [null, throwing]) {
    const claim = createShowOnce(storage);
    assert.equal(claim("inline"), true);
    assert.equal(claim("inline"), false);
  }
});
