/**
 * `scripts/clean-e2e-leftovers.mjs` (RS-SIZE-SLIM): it removes only `data/e2e/<14-digit stamp>/` folders and never
 * touches the Owner's `data/sites`, `control-plane.db` or backups.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { leftoverFolders, removeLeftovers } from "../../scripts/clean-e2e-leftovers.mjs";

const SCRIPT = fileURLToPath(new URL("../../scripts/clean-e2e-leftovers.mjs", import.meta.url));
const STAMP = "20261003172100";

let root = "";

/** Every file and folder under `folder` with its bytes, to compare before and after. */
function snapshot(folder: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    if (lstatSync(path).isDirectory()) {
      result[name] = "dir";
      for (const [inner, content] of Object.entries(snapshot(path))) result[`${name}/${inner}`] = content;
    } else {
      result[name] = readFileSync(path, "utf8");
    }
  }
  return result;
}

function write(relativePath: string, content: string) {
  const path = join(root, relativePath);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, content);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "clean-e2e-"));
  write(`data/e2e/${STAMP}/shot.png`, "png");
  write(`data/e2e/${STAMP}/quickstart-files/a.odf`, "odf");
  write("data/e2e/notes.txt", "keep me");
  write("data/e2e/abc/inside.txt", "keep me too");
  write("data/e2e/2026100317210/short.txt", "13 digits");
  write("data/sites/x/content.json", "{}");
  write("data/control-plane.db", "db");
  write("data/repos/x.backup.git/HEAD", "ref");
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("clean-e2e-leftovers", () => {
  it("lists only the 14-digit stamp folders", () => {
    assert.deepEqual(leftoverFolders(root), [join(root, "data", "e2e", STAMP)]);
  });

  it("a dry run lists the stamp folder and removes nothing", () => {
    const before = snapshot(root);
    const result = removeLeftovers(root, { dryRun: true });
    assert.deepEqual(result.removed, [join(root, "data", "e2e", STAMP)]);
    assert.deepEqual(snapshot(root), before);
  });

  it("a real run removes only the stamp folder; everything else stays byte-identical", () => {
    const before = snapshot(root);
    const result = removeLeftovers(root, { dryRun: false });
    assert.deepEqual(result.removed, [join(root, "data", "e2e", STAMP)]);
    assert.deepEqual([...result.kept].sort(), ["2026100317210", "abc", "notes.txt"]);
    const after = snapshot(root);
    for (const key of Object.keys(before)) {
      if (key === `data/e2e/${STAMP}` || key.startsWith(`data/e2e/${STAMP}/`)) {
        assert.ok(!(key in after), `${key} should be gone`);
      } else {
        assert.equal(after[key], before[key], `${key} must be unchanged`);
      }
    }
    assert.equal(Object.keys(after).length, Object.keys(before).length - 4);
  });

  it("a stamp-named junction or symlink is unlinked, never followed", () => {
    const target = join(root, "outside-target");
    mkdirSync(target);
    writeFileSync(join(target, "precious.txt"), "precious");
    symlinkSync(target, join(root, "data", "e2e", "20261003172101"), "junction");
    const result = removeLeftovers(root, { dryRun: false });
    assert.equal(result.removed.length, 2);
    assert.equal(existsSync(join(root, "data", "e2e", "20261003172101")), false);
    assert.equal(readFileSync(join(target, "precious.txt"), "utf8"), "precious");
  });

  it("exits 2 for a root without data/e2e and for a data/e2e that is a link", () => {
    const empty = mkdtempSync(join(tmpdir(), "clean-e2e-empty-"));
    try {
      const noFolder = spawnSync(process.execPath, [SCRIPT, "--root", empty], { encoding: "utf8" });
      assert.equal(noFolder.status, 2);
      assert.match(noFolder.stderr, /does not exist/);

      const outside = mkdtempSync(join(tmpdir(), "clean-e2e-outside-"));
      try {
        mkdirSync(join(outside, "20261003172100"));
        mkdirSync(join(empty, "data"));
        symlinkSync(outside, join(empty, "data", "e2e"), "junction");
        const linked = spawnSync(process.execPath, [SCRIPT, "--root", empty], { encoding: "utf8" });
        assert.equal(linked.status, 2);
        assert.ok(existsSync(join(outside, "20261003172100")));
      } finally {
        rmSync(outside, { recursive: true, force: true });
      }
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("the command line honours --dry-run and --root, and refuses unknown flags", () => {
    const dry = spawnSync(process.execPath, [SCRIPT, "--dry-run", "--root", root], { encoding: "utf8" });
    assert.equal(dry.status, 0);
    assert.match(dry.stdout, /would remove/);
    assert.ok(existsSync(join(root, "data", "e2e", STAMP)));
    const real = spawnSync(process.execPath, [SCRIPT, "--root", root], { encoding: "utf8" });
    assert.equal(real.status, 0);
    assert.match(real.stdout, /removed/);
    assert.equal(existsSync(join(root, "data", "e2e", STAMP)), false);
    assert.equal(spawnSync(process.execPath, [SCRIPT, "--nope"], { encoding: "utf8" }).status, 2);
  });
});
