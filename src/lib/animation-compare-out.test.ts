import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { buildIdOf, compareOut, normalise, report } from "../../scripts/compare-out.mjs";

/*
 * RS-ANIM-02, FR-008: `scripts/compare-out.mjs`, the check that a change left a site's `out/` as it was: byte for byte (strict), or with
 * the build id and the chunk names replaced and the JS sizes reported (placeholders).
 */

const root = mkdtempSync(join(tmpdir(), "compare-out-"));
after(() => rmSync(root, { recursive: true, force: true }));

type Tree = Record<string, string>;
let counter = 0;

/** A folder holding `files` (relative path -> text). */
function folder(files: Tree): string {
  const path = join(root, `out-${(counter += 1)}`);
  for (const [relative, text] of Object.entries(files)) {
    mkdirSync(dirname(join(path, relative)), { recursive: true });
    writeFileSync(join(path, relative), text);
  }
  return path;
}

/** One built export: a page naming a build id and two chunks. */
function build(buildId: string, chunk: string, extra: Tree = {}): Tree {
  return {
    "index.html": `<link rel="stylesheet" href="/_next/static/chunks/style0.css"/><script src="/_next/static/chunks/${chunk}.js"></script><script src="/_next/static/${buildId}/_buildManifest.js"></script><p>Hello</p>`,
    "_next/static/chunks/style0.css": "p{color:red}",
    [`_next/static/chunks/${chunk}.js`]: "console.log('app')",
    [`_next/static/${buildId}/_buildManifest.js`]: `self.__BUILD_MANIFEST={"chunk":"${chunk}"}`,
    "build-info.json": `{"commitSha":"${buildId}"}`,
    "images/a.svg": "<svg/>",
    ...extra,
  };
}

test("strict: two folders with the same bytes are identical, and the build's own commit file is left out", () => {
  const first = folder(build("buildA", "abc"));
  const second = folder(build("buildA", "abc", { "build-info.json": '{"commitSha":"other"}' }));
  const result = compareOut(first, second);
  assert.equal(result.same, true);
  assert.deepEqual(result.ignored, ["build-info.json"]);
  assert.equal(result.compared, result.identical);
  assert.ok(result.compared >= 5);
  assert.match(report(result, first, second).join("\n"), /RESULT: identical/);
});

test("strict: a changed byte, a missing file, an extra file and a renamed chunk are each reported; the build id alone is not a difference (it is random in every build)", () => {
  const base = folder(build("buildA", "abc"));
  assert.deepEqual(compareOut(base, folder(build("buildA", "abc", { "index.html": "<p>Hello!</p>" }))).different, ["index.html"]);
  const missing = build("buildA", "abc");
  delete missing["images/a.svg"];
  assert.deepEqual(compareOut(base, folder(missing)).onlyA, ["images/a.svg"]);
  assert.deepEqual(compareOut(folder(missing), base).onlyB, ["images/a.svg"]);
  const otherId = compareOut(base, folder(build("buildB", "abc")));
  assert.equal(otherId.same, true, JSON.stringify(otherId));
  assert.equal(otherId.compared, otherId.identical);
  const renamed = compareOut(base, folder(build("buildB", "xyz")));
  assert.equal(renamed.same, false, "a renamed chunk is a difference in strict mode");
  assert.ok(renamed.different.includes("index.html"));
});

test("placeholders: a different build id and different chunk names with the same content are identical; JS sizes are reported, never failed", () => {
  const first = folder(build("buildA", "abc"));
  const second = folder(build("buildB", "xyz", { "_next/static/chunks/xyz.js": "console.log('app, a little longer')" }));
  const result = compareOut(first, second, { mode: "placeholders" });
  assert.equal(result.same, true, JSON.stringify(result));
  assert.ok(result.scripts);
  assert.equal(result.scripts.onlyA.length, 1, "the app chunk is only in A (the build manifest meets under the placeholder id)");
  assert.equal(result.scripts.onlyB.length, 1);
  assert.equal(result.scripts.matched, 1, "the build manifest");
  assert.ok(result.scripts.bytesB > result.scripts.bytesA, "the delta is positive");
  const lines = report(result, first, second).join("\n");
  assert.match(lines, /JS total: A \d+ B, B \d+ B, delta \+\d+ B/);
  assert.match(lines, /RESULT: identical/);
});

test("placeholders: a changed page, a changed stylesheet and a different set of chunks still fail", () => {
  const first = folder(build("buildA", "abc"));
  assert.deepEqual(compareOut(first, folder(build("buildB", "xyz", { "index.html": "<p>Other</p>" })), { mode: "placeholders" }).different, ["index.html"]);
  const css = compareOut(first, folder(build("buildB", "xyz", { "_next/static/chunks/style0.css": "p{color:blue}" })), { mode: "placeholders" });
  assert.deepEqual(css.different, ["_next/static/chunks/style0.css"]);
  const extraChunk = build("buildB", "xyz");
  extraChunk["index.html"] += '<script src="/_next/static/chunks/more.js"></script>';
  assert.deepEqual(compareOut(first, folder(extraChunk), { mode: "placeholders" }).different, ["index.html"], "a new chunk reference is a difference");
});

test("strict compares bytes, not decoded text: two files that differ only in an invalid UTF-8 byte are different", () => {
  const first = folder({});
  const second = folder({});
  mkdirSync(first, { recursive: true });
  mkdirSync(second, { recursive: true });
  writeFileSync(join(first, "page.html"), Buffer.from([0x3c, 0xff, 0x3e]));
  writeFileSync(join(second, "page.html"), Buffer.from([0x3c, 0xfe, 0x3e]));
  assert.deepEqual(compareOut(first, second).different, ["page.html"], "both bytes would decode to the same replacement character as UTF-8");
});

test("normalise: the build id and the chunk names are replaced, numbered by first appearance, keeping the folder and the extension", () => {
  const text = '<script src="/_next/static/chunks/aaa.js"></script><link href="/_next/static/css/bbb.css"/><script src="/_next/static/chunks/aaa.js?dpl=1"></script>/_next/static/idX/_buildManifest.js';
  assert.equal(
    normalise(text, "idX"),
    '<script src="/_next/static/chunks/[chunk 1].js"></script><link href="/_next/static/css/[chunk 2].css"/><script src="/_next/static/chunks/[chunk 1].js?dpl=1"></script>/_next/static/[BUILD_ID]/_buildManifest.js',
  );
  assert.equal(normalise("no chunks here", null), "no chunks here");
  assert.equal(buildIdOf(new Map([["_next/static/chunks/a.js", ""], ["_next/static/xYz123/_buildManifest.js", ""]])), "xYz123");
  assert.equal(buildIdOf(new Map([["_next/static/chunks/a.js", ""]])), null);
});

test("the command line: exit 0 for identical folders, 1 for different ones, 2 for bad usage", () => {
  const script = join(process.cwd(), "scripts", "compare-out.mjs");
  const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  const first = folder(build("buildA", "abc"));
  const same = folder(build("buildA", "abc"));
  const different = folder(build("buildA", "abc", { "index.html": "<p>x</p>" }));
  assert.equal(run("--strict", first, same).status, 0);
  assert.equal(run(first, same).status, 0, "strict is the default");
  assert.equal(run("--strict", first, different).status, 1);
  assert.match(run("--strict", first, different).stdout, /different \(1\):\s+index\.html/);
  assert.equal(run("--placeholders", first, same).status, 0);
  assert.equal(run("--strict", first).status, 2);
  assert.equal(run("--help").status, 0, "--help is not an error");
  assert.match(run("--help").stdout, /usage:/);
  assert.equal(run("--strict", first, join(root, "missing")).status, 2);
  assert.equal(run("--strict", "--placeholders", first, same).status, 2);
});
