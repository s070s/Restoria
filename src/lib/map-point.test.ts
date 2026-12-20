import assert from "node:assert/strict";
import { test } from "node:test";
import { mapPointText, mapPointToStore, parseMapPoint } from "./map-point";

test("empty text means no point", () => {
  assert.equal(parseMapPoint(""), null);
  assert.equal(parseMapPoint("   "), null);
});

test("two dot-decimal numbers give the point", () => {
  assert.deepEqual(parseMapPoint("37.97598, 23.73464"), { lat: 37.97598, lng: 23.73464 });
  assert.deepEqual(parseMapPoint("-33.5,151"), { lat: -33.5, lng: 151 });
  assert.deepEqual(parseMapPoint("37.97598 23.73464"), { lat: 37.97598, lng: 23.73464 });
});

test("extra spaces are ignored", () => {
  assert.deepEqual(parseMapPoint("  37.97598 ,   23.73464  "), { lat: 37.97598, lng: 23.73464 });
});

test("a Greek decimal comma is invalid", () => {
  assert.equal(parseMapPoint("37,97598, 23,73464"), "invalid");
  assert.equal(parseMapPoint("37,97598 23,73464"), "invalid");
});

test("out of range is invalid", () => {
  assert.equal(parseMapPoint("91, 23"), "invalid");
  assert.equal(parseMapPoint("-91, 23"), "invalid");
  assert.equal(parseMapPoint("37, 181"), "invalid");
  assert.deepEqual(parseMapPoint("90, 180"), { lat: 90, lng: 180 });
});

test("one number, or text, is invalid", () => {
  assert.equal(parseMapPoint("37.97598"), "invalid");
  assert.equal(parseMapPoint("37.97598, 23.73464, 5"), "invalid");
  assert.equal(parseMapPoint("Αθήνα"), "invalid");
});

test("the stored point is written as the box reads it", () => {
  assert.equal(mapPointText(null), "");
  assert.deepEqual(parseMapPoint(mapPointText({ lat: 37.97598, lng: 23.73464 })), { lat: 37.97598, lng: 23.73464 });
});

test("a keystroke stores an emptied box or a new readable point at once, and nothing for unreadable or unchanged text", () => {
  const stored = { lat: 37.97598, lng: 23.73464 };
  assert.equal(mapPointToStore("", stored), null);
  assert.equal(mapPointToStore("   ", stored), null);
  assert.deepEqual(mapPointToStore("38.1, 23.5", stored), { lat: 38.1, lng: 23.5 });
  assert.equal(mapPointToStore("37.97598,23.73464", stored), undefined);
  assert.equal(mapPointToStore("38.1,", stored), undefined);
  assert.equal(mapPointToStore("", null), undefined);
});
