import assert from "node:assert/strict";
import { test } from "node:test";
import { assertListComplete } from "./types";

test("assertListComplete: a response that carries every entry the provider reports passes, and so does one with no reported total", () => {
  assert.doesNotThrow(() => assertListComplete("list", 3, 3));
  assert.doesNotThrow(() => assertListComplete("list", 0, 0));
  assert.doesNotThrow(() => assertListComplete("list", 3, undefined));
});

test("assertListComplete: a partial page throws, naming both counts — creating from it could duplicate an existing entry", () => {
  assert.throws(() => assertListComplete("list", 20, 45), /list: the provider reports 45 entries but this response carries only 20/);
});
