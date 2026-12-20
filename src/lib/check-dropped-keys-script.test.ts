import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";

/** `scripts/check-dropped-keys.mjs` (plan 39 A5): the build stops when parsing would silently drop fields. */

const REPO = process.cwd();

function runCheck(document: unknown) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "restoria-dropped-"));
  fs.mkdirSync(path.join(root, "content"));
  fs.writeFileSync(path.join(root, "content", "content.json"), JSON.stringify(document));
  try {
    return spawnSync(process.execPath, ["--import", "tsx", path.join("scripts", "check-dropped-keys.mjs"), root], {
      cwd: REPO,
      encoding: "utf8",
      timeout: 120_000,
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("a document the engine fully knows passes", () => {
  const result = runCheck(doctorExample);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /only fields this engine knows/);
});

test("a field this engine does not know stops the build, naming it and the fix", () => {
  const document = JSON.parse(JSON.stringify(doctorExample));
  document.identity.fieldFromANewerEngine = true;
  const result = runCheck(document);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /identity\.fieldFromANewerEngine/);
  assert.match(result.stderr, /Αναβάθμιση μηχανής/);
});
