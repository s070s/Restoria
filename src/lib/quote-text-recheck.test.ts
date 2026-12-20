import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * AUD-12-e-001: a zoom, rotate, font load or text-spacing change after load can clip a review quote that fitted, so the
 * clamp is measured again whenever the quote's box changes, and the observer is released when the effect ends.
 */
const source = readFileSync(resolve(process.cwd(), "src/components/home/quote-text.tsx"), "utf8");

test("a long review measures its clamp again through a ResizeObserver created inside the effect", () => {
  const effect = /useLayoutEffect\(\(\) => \{([\s\S]*?)\}, \[text, isOpen\]\);/.exec(source)?.[1] ?? "";
  assert.ok(effect.includes("new ResizeObserver(measure)"), "the effect creates the observer");
  assert.ok(effect.includes("resizeObserver?.observe(paragraph)"), "it observes the quote's own element");
  assert.ok(/typeof ResizeObserver === "undefined"/.test(effect), "it skips the observer where none exists");
});

test("a style added after load (letter spacing alone keeps the clamped box) measures again (AUD-12 re-audit)", () => {
  const effect = /useLayoutEffect\(\(\) => \{([\s\S]*?)\}, \[text, isOpen\]\);/.exec(source)?.[1] ?? "";
  assert.ok(effect.includes("new MutationObserver(measure)"), "the effect watches for new styles");
  assert.ok(effect.includes("styleObserver?.observe(document.head, { childList: true, subtree: true, characterData: true })"));
  assert.ok(effect.includes('attributeFilter: ["style", "class"]'), "and for a style or class set on the page");
});

test("both observers are disconnected when the effect is cleaned up", () => {
  assert.ok(source.includes("resizeObserver?.disconnect();"));
  assert.ok(source.includes("styleObserver?.disconnect();"));
});
