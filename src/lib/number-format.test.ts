import assert from "node:assert/strict";
import { test } from "node:test";
import { fileSizeText, formatDecimal, formatRatio } from "./number-format";

const MEGABYTE = 1024 * 1024;

test("UXF-03: a file size uses the decimal sign of the interface language", () => {
  assert.equal(fileSizeText(Math.round(1.2 * MEGABYTE), "el"), "1,2 MB");
  assert.equal(fileSizeText(Math.round(1.2 * MEGABYTE), "en"), "1.2 MB");
});

test("UXF-03: small sizes are bytes, then whole or one-decimal kilobytes", () => {
  assert.equal(fileSizeText(0, "el"), "0 B");
  assert.equal(fileSizeText(1023, "en"), "1023 B");
  assert.equal(fileSizeText(420 * 1024, "el"), "420 KB");
  assert.equal(fileSizeText(1536, "el"), "1,5 KB");
});

test("UXF-03: formatDecimal keeps at most the asked decimals", () => {
  assert.equal(formatDecimal(4.567, "en", 1), "4.6");
  assert.equal(formatDecimal(4.5, "el", 0), "5");
});

test("UXF-40: a contrast ratio always has two decimals, with the decimal sign of the interface language (R-177)", () => {
  assert.equal(formatRatio(4.5, "el"), "4,50");
  assert.equal(formatRatio(4.5, "en"), "4.50");
  assert.equal(formatRatio(2.1049, "el"), "2,10");
  assert.equal(formatRatio(21, "en"), "21.00");
  assert.equal(formatRatio(4.499, "el"), "4,49", "a failing ratio is cut, never rounded up to the minimum");
  assert.equal(formatRatio(4.499, "en"), "4.49");
});
