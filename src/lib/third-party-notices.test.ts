import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/*
 * The generated third-party notices file (AUD-24-a-002, b-002): up to date, and holding what the licenses ask for.
 */

const NOTICES_FILE = "public/third-party-notices.txt";

test("the notices file is up to date with the dependencies", () => {
  const run = spawnSync(process.execPath, ["scripts/third-party-notices.mjs", "--check"], { encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
});

test("the notices file holds the shadcn and React notices", () => {
  const text = readFileSync(NOTICES_FILE, "utf8");
  assert.ok(text.includes("Copyright (c) 2023 shadcn"));
  assert.ok(text.includes("src/components/ui"));
  assert.ok(text.includes("Copyright (c) Meta Platforms, Inc. and affiliates."));
});

test("the notices file lists no platform binaries", () => {
  const text = readFileSync(NOTICES_FILE, "utf8");
  assert.ok(!text.includes("@img/sharp-"));
  assert.ok(!text.includes("@next/swc-"));
});
