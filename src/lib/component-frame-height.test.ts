import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_FRAME_HEIGHT_PX, frameHeight, MAX_FRAME_HEIGHT_PX, MIN_FRAME_HEIGHT_PX } from "./component-frame-height";

test("a frame is as tall as its component, scaled", () => {
  assert.equal(frameHeight(120, 1), 120);
  assert.equal(frameHeight(400, 0.5), 200);
  assert.equal(frameHeight(101, 0.5), 51);
});

test("a small component is not given the old fixed height", () => {
  assert.ok(frameHeight(90, 1) < DEFAULT_FRAME_HEIGHT_PX);
});

test("the frame keeps a minimum and a maximum", () => {
  assert.equal(frameHeight(5, 1), MIN_FRAME_HEIGHT_PX);
  assert.equal(frameHeight(5000, 1), MAX_FRAME_HEIGHT_PX);
});

test("until the height is known, or when it is nonsense, the default shows", () => {
  for (const unknown of [null, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(frameHeight(unknown, 1), DEFAULT_FRAME_HEIGHT_PX, String(unknown));
  }
});

test("a reported height of 0 gets the minimum, not the default", () => {
  assert.equal(frameHeight(0, 1), MIN_FRAME_HEIGHT_PX);
});
