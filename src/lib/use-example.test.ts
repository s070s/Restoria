import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { listExamples, switchToExample, UNDO_COMMAND } from "../../scripts/use-example.mjs";

/**
 * `scripts/use-example.mjs` (engine-doctor-parity spec §4.1): swaps `content/content.json` and
 * `content/media/` for an example's. The switch is destructive by design, so it is exercised on a
 * throwaway tree here — never on the real `content/`, which other test files are reading in parallel.
 */

const repoRoot = resolve(import.meta.dirname, "..", "..");

/** A tree with another site's document already in `content/` and the given examples under `content/examples/`. */
function fixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "use-example-"));
  const seed: Record<string, string> = {
    "content/content.json": '{"vertical":"doctor","identity":"previous"}',
    "content/media/_index.json": "{}",
    "content/media/photos/waiting-room.jpg": "previous photo",
    "content/media/old.svg": "left over",
    ...files,
  };
  for (const [rel, body] of Object.entries(seed)) {
    const file = join(root, ...rel.split("/"));
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, body);
  }
  return root;
}

const read = (root: string, rel: string) => readFileSync(join(root, ...rel.split("/")), "utf8");
const filesUnder = (dir: string, prefix = ""): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name), `${prefix}${entry.name}/`) : [`${prefix}${entry.name}`],
  );

test("switchToExample replaces the document and the WHOLE media folder: nothing of the previous one survives", () => {
  const root = fixture({
    "content/examples/doctor.content.json": '{"vertical":"doctor"}',
    "content/examples/doctor/media/logo.svg": "<svg/>",
    "content/examples/doctor/media/icons/favicon.ico": "ico",
    "content/examples/doctor/media/_index.json": '{"logo.svg":{"alt":"Logo"}}',
  });
  try {
    const result = switchToExample(root, "doctor");
    assert.equal(read(root, "content/content.json"), '{"vertical":"doctor"}');
    assert.deepEqual(filesUnder(join(root, "content", "media")).sort(), ["_index.json", "icons/favicon.ico", "logo.svg"]);
    assert.equal(read(root, "content/media/_index.json"), '{"logo.svg":{"alt":"Logo"}}', "the example's own media index is kept");
    assert.deepEqual(result, {
      name: "doctor",
      document: "content/examples/doctor.content.json",
      media: "content/examples/doctor/media/",
      mediaFiles: 3,
    });
    // The example itself is only read.
    assert.equal(read(root, "content/examples/doctor.content.json"), '{"vertical":"doctor"}');
    assert.equal(existsSync(join(root, "content", "examples", "doctor", "media", "logo.svg")), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an example whose media has no _index.json gets an empty one — src/lib/content.ts imports that file statically", () => {
  const root = fixture({
    "content/examples/doctor.content.json": "{}",
    "content/examples/doctor/media/logo.svg": "<svg/>",
  });
  try {
    switchToExample(root, "doctor");
    assert.deepEqual(JSON.parse(read(root, "content/media/_index.json")), {});
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an example with no media folder leaves an empty content/media/ (plus the index), not the previous photos", () => {
  const root = fixture({ "content/examples/bare.content.json": '{"vertical":"doctor"}' });
  try {
    assert.deepEqual(switchToExample(root, "bare"), {
      name: "bare",
      document: "content/examples/bare.content.json",
      media: "content/examples/bare/media/",
      mediaFiles: 1,
    });
    assert.deepEqual(filesUnder(join(root, "content", "media")), ["_index.json"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("switching twice is the same as switching once", () => {
  const root = fixture({
    "content/examples/doctor.content.json": '{"vertical":"doctor"}',
    "content/examples/doctor/media/logo.svg": "<svg/>",
  });
  try {
    switchToExample(root, "doctor");
    const once = filesUnder(join(root, "content")).sort();
    switchToExample(root, "doctor");
    assert.deepEqual(filesUnder(join(root, "content")).sort(), once);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an unknown or malformed name is refused before anything is touched, and the error lists the examples there are", () => {
  const root = fixture({ "content/examples/doctor.content.json": "{}", "content/examples/dentist.content.json": "{}" });
  try {
    assert.throws(() => switchToExample(root, "nurse"), /no example "nurse".*Available: dentist, doctor\./);
    for (const bad of ["../etc", "doctor/media", "Doctor", "", "a b", ".hidden"]) {
      assert.throws(() => switchToExample(root, bad), /is not an example name/, JSON.stringify(bad));
    }
    assert.throws(() => switchToExample(root, undefined as unknown as string), /is not an example name/);
    assert.equal(read(root, "content/content.json"), '{"vertical":"doctor","identity":"previous"}');
    assert.equal(read(root, "content/media/photos/waiting-room.jpg"), "previous photo");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("listExamples names each <name>.content.json under content/examples/, sorted, and nothing else", () => {
  const root = fixture({
    "content/examples/doctor.content.json": "{}",
    "content/examples/dentist.content.json": "{}",
    "content/examples/doctor/media/logo.svg": "x",
    "content/examples/README.md": "notes",
  });
  try {
    assert.deepEqual(listExamples(root), ["dentist", "doctor"]);
    assert.deepEqual(listExamples(join(root, "nowhere")), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the repository has a doctor example, and switchToExample would find it", () => {
  assert.ok(listExamples(repoRoot).includes("doctor"));
});

test("the undo line restores content/ (documents and photos), only the one tracked file materialize-icons overwrites in src/app, and the fonts module", () => {
  assert.match(UNDO_COMMAND, /^git restore content\/ src\/app\/favicon\.ico && /);
  assert.ok(UNDO_COMMAND.includes("git clean -fd content/"), "the example's untracked media go");
  assert.ok(UNDO_COMMAND.includes('"src/app/icon.*" "src/app/apple-icon.*"'), "the icons a build adds go, by name");
  assert.ok(UNDO_COMMAND.endsWith("npm run generate-fonts"), "ensure-generated-fonts never overwrites a stale module");
  assert.ok(!/git (restore|clean)[^&]*\bsrc\/app\/(\s|$)/.test(UNDO_COMMAND), "the rest of src/app is left alone");
});

test("the CLI: no name prints usage and the examples, an unknown name says so — both exit 1 and touch nothing", () => {
  const script = join(repoRoot, "scripts", "use-example.mjs");
  const before = readFileSync(join(repoRoot, "content", "content.json"), "utf8");
  const bare = spawnSync(process.execPath, [script], { cwd: repoRoot, encoding: "utf8" });
  assert.equal(bare.status, 1);
  assert.match(bare.stderr, /usage: node scripts\/use-example\.mjs <name>.*doctor/);
  const unknown = spawnSync(process.execPath, [script, "nosuchexample"], { cwd: repoRoot, encoding: "utf8" });
  assert.equal(unknown.status, 1);
  assert.match(unknown.stderr, /no example "nosuchexample".*Available: .*doctor/);
  assert.equal(readFileSync(join(repoRoot, "content", "content.json"), "utf8"), before);
});
