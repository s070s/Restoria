import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DRAG_THRESHOLD_PX, WHEEL_GESTURE_GAP_MS, isDrag, startsWheelGesture, wheelDirection, type WheelInput } from "@/lib/carousel-pointer";

/**
 * The shared carousel's desktop pointer behaviour: mouse drag-to-scroll (every carousel) and the slideshow's wheel.
 * The rules are pure (`src/lib/carousel-pointer.ts`); the listeners live in a chunk the carousel loads after
 * hydration on fine-pointer devices only (`src/components/shared/carousel-pointer.ts`), pinned here by its source.
 */

test("drag vs click: a press that moves less than 6 px is a click, from 6 px on (any direction) it is a drag", () => {
  assert.equal(DRAG_THRESHOLD_PX, 6);
  for (const [x, y] of [[0, 0], [5, 0], [-5, 0], [0, 5], [3, 4.9], [-4, -4]] as const) assert.equal(isDrag(x, y), false, `${x},${y}`);
  for (const [x, y] of [[6, 0], [-6, 0], [0, 6], [3, 5.2], [-40, 2], [200, -90]] as const) assert.equal(isDrag(x, y), true, `${x},${y}`);
  assert.equal(isDrag(Number.NaN, 0), false, "a broken event is never a drag");
});

const wheel = (over: Partial<WheelInput>): WheelInput => ({ deltaX: 0, deltaY: 0, ctrlKey: false, scrollLeft: 500, maxScroll: 2000, ...over });

test("wheel direction: a vertical turn over the slideshow moves it, down = next, up = previous", () => {
  assert.equal(wheelDirection(wheel({ deltaY: 100 })), 1);
  assert.equal(wheelDirection(wheel({ deltaY: -100 })), -1);
  assert.equal(wheelDirection(wheel({ deltaY: 3 })), 1, "a line-mode or trackpad delta is just as much a turn");
  assert.equal(wheelDirection(wheel({ deltaY: 40, deltaX: 10 })), 1, "mostly vertical");
});

test("wheel direction: the page keeps the wheel at the slideshow's ends, for a sideways swipe, a zoom and no movement", () => {
  assert.equal(wheelDirection(wheel({ deltaY: 100, scrollLeft: 2000 })), 0, "at the last slide, down scrolls the page");
  assert.equal(wheelDirection(wheel({ deltaY: 100, scrollLeft: 1999.4 })), 0, "a pixel of rounding is the end");
  assert.equal(wheelDirection(wheel({ deltaY: -100, scrollLeft: 0 })), 0, "at the first slide, up scrolls the page");
  assert.equal(wheelDirection(wheel({ deltaY: -100, scrollLeft: 0.6 })), 0);
  assert.equal(wheelDirection(wheel({ deltaY: 100, scrollLeft: 0 })), 1, "at the first slide, down still moves on");
  assert.equal(wheelDirection(wheel({ deltaY: -100, scrollLeft: 2000 })), -1, "at the last slide, up still moves back");
  assert.equal(wheelDirection(wheel({ deltaX: 80, deltaY: 20 })), 0, "a sideways trackpad swipe is the track's own native scroll");
  assert.equal(wheelDirection(wheel({ deltaX: 50, deltaY: 50 })), 0, "a tie is not vertical");
  assert.equal(wheelDirection(wheel({ deltaY: 100, ctrlKey: true })), 0, "Ctrl + wheel / pinch is the browser's zoom");
  assert.equal(wheelDirection(wheel({ deltaY: 0 })), 0);
  assert.equal(wheelDirection(wheel({ deltaY: 100, maxScroll: 0, scrollLeft: 0 })), 0, "a track that does not scroll never takes the wheel");
});

test("wheel gestures: one slide per gesture — a turn starts a new one only after a 200 ms pause", () => {
  assert.equal(WHEEL_GESTURE_GAP_MS, 200);
  assert.equal(startsWheelGesture(1000, Number.NEGATIVE_INFINITY), true, "the first turn ever");
  assert.equal(startsWheelGesture(1000, 950), false, "a notch 50 ms after the last one is the same spin");
  assert.equal(startsWheelGesture(1000, 800), false, "exactly 200 ms is still the same gesture");
  assert.equal(startsWheelGesture(1000, 799), true);
});

test("the pointer chunk: loaded with import() after hydration on fine pointers only, mouse-only, the click after a drag swallowed", () => {
  const carousel = readFileSync("src/components/shared/carousel.tsx", "utf8");
  const pointer = readFileSync("src/components/shared/carousel-pointer.ts", "utf8");
  assert.ok(/import\("\.\/carousel-pointer"\)/.test(carousel), "a dynamic import() of the chunk");
  assert.ok(!/^import [^;]*from "\.\/carousel-pointer"/m.test(carousel), "no static import: no page's first load carries it");
  assert.ok(carousel.includes('"(any-pointer: fine)"'), "only devices with a mouse or trackpad download it");
  assert.ok(!carousel.includes('from "next/dynamic"'));
  assert.ok(pointer.includes('event.pointerType !== "mouse"'), "touch keeps the browser's own swipe");
  assert.ok(pointer.includes("isDrag(") && pointer.includes("wheelDirection(") && pointer.includes("startsWheelGesture("), "the pure rules decide");
  assert.ok(/addEventListener\("click", onClick, true\)/.test(pointer), "the click after a drag is swallowed in the capture phase");
  assert.ok(pointer.includes('scrollSnapType = "none"') && pointer.includes("options.settle(0)"), "snapping is off while dragging, and the release snaps to a page");
  assert.ok(/passive: false/.test(pointer) && /options\.wheel \? attachWheel\(track, options\) : null/.test(pointer), "the wheel listener exists for the slideshow only, and may cancel");
  assert.ok(!/overscroll-behavior|overscroll-contain|overscroll-y/.test(pointer), "nothing traps the page's scroll");
  assert.ok(!/scrollIntoView/.test(pointer + carousel), "never scrollIntoView: it would move the page");
});
