import assert from "node:assert/strict";
import { test } from "node:test";
import { buildPhases } from "./build-phases";

const FULL_LOG: unknown[] = [
  [1000, "Initializing build environment..."],
  [3000, "Success: Finished initializing build environment"],
  [4000, "Cloning repository..."],
  [9000, "Success: Finished cloning repository files"],
  [10000, "Installing project dependencies: npm clean-install --progress=false"],
  [40000, "added 900 packages"],
  [50000, "Executing user build command: npm run build"],
  [110000, "Build complete"],
  [112500, "Executing user deploy command: npx wrangler deploy"],
  [120000, "Success: Build completed"],
];

test("buildPhases: each phase lasts until the next phase's first line, in seconds", () => {
  assert.deepEqual(buildPhases(FULL_LOG), {
    initializing: 3,
    cloning: 6,
    installing: 40,
    building: 62.5,
    deploying: 7.5,
    total: 119,
  });
});

test("buildPhases: a missing phase is null and the one before it runs to the next found phase", () => {
  const log = [
    [0, "initializing build environment"],
    [2000, "Executing user build command"],
    [12000, "done"],
  ];
  assert.deepEqual(buildPhases(log), {
    initializing: 2,
    cloning: null,
    installing: null,
    building: 10,
    deploying: null,
    total: 12,
  });
});

test("buildPhases: an empty log gives all null", () => {
  assert.deepEqual(buildPhases([]), {
    initializing: null,
    cloning: null,
    installing: null,
    building: null,
    deploying: null,
    total: null,
  });
});

test("buildPhases: date-text times work and lines without a readable time are ignored", () => {
  const log = [
    ["2026-11-28T10:00:00.000Z", "Cloning repository..."],
    "a plain line",
    { message: "no time" },
    ["not a date", "Installing dependencies"],
    ["2026-11-28T10:00:05.000Z", "Executing user build command"],
  ];
  const phases = buildPhases(log);
  assert.equal(phases.cloning, 5);
  assert.equal(phases.installing, null);
  assert.equal(phases.building, 0);
  assert.equal(phases.total, 5);
});
