/**
 * `scripts/flatten-segment-files.mjs` (postbuild): a Windows export writes a prefetch segment as a folder
 * (`__next.$d$locale/__PAGE__.txt`), the client asks for the flat name (`__next.$d$locale.__PAGE__.txt`).
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  copySegmentFilesWithoutDollar,
  flatSegmentName,
  flattenSegmentFolders,
  patchClientChunks,
  patchClientSegmentNames,
  safeSegmentName,
} from "../../scripts/flatten-segment-files.mjs";

/** The line as Next 16.4's client chunk holds it (minified), between its neighbours. */
const MINIFIED_CHUNK = 'x=1;function f(e){return`__next${e.replace(/\\//g,".")}.txt`},6372,(e,t,r)=>{}';

test("plan 45 C7: Next still builds the file name the way the patch expects (a Next upgrade fails here first)", () => {
  const source = readFileSync(join("node_modules", "next", "dist", "shared", "lib", "segment-cache", "segment-value-encoding.js"), "utf8");
  assert.ok(source.includes("return `__next${segmentPath.replace(/\\//g, '.')}.txt`;"), "convertSegmentPathToStaticExportFilename changed");
});

test("plan 45 C7: the patched client line asks for ~ instead of $, and a second patch changes nothing", () => {
  const { source, count } = patchClientSegmentNames(MINIFIED_CHUNK);
  assert.equal(count, 1);
  const name = source.match(/function f\(e\)\{return(`[^`]+`)\}/)?.[1];
  assert.ok(name, "the patched line is still one template");
  const fileName = new Function("e", `return ${name};`) as (segmentPath: string) => string;
  assert.equal(fileName("/$d$locale/__PAGE__"), "__next.~d~locale.__PAGE__.txt");
  assert.equal(fileName("/_tree"), "__next._tree.txt");
  assert.equal(fileName("/$d$locale/__PAGE__"), `__next.${safeSegmentName("$d$locale.__PAGE__")}.txt`);
  assert.equal(patchClientSegmentNames(source).count, 0);
});

test("plan 45 C7: the chunk is patched and every $ file gets a ~ copy; the $ files stay for cached old chunks", (t) => {
  const out = mkdtempSync(join(tmpdir(), "restoria-segments-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  mkdirSync(join(out, "_next", "static", "chunks"), { recursive: true });
  writeFileSync(join(out, "_next", "static", "chunks", "router.js"), MINIFIED_CHUNK);
  writeFileSync(join(out, "_next", "static", "chunks", "other.js"), "y=2");
  mkdirSync(join(out, "el", "contact"), { recursive: true });
  writeFileSync(join(out, "el", "__next.$d$locale.txt"), "layout");
  writeFileSync(join(out, "el", "contact", "__next.$d$locale.contact.__PAGE__.txt"), "contact");
  writeFileSync(join(out, "el", "__next._tree.txt"), "tree");

  assert.equal(patchClientChunks(out), 1);
  assert.ok(readFileSync(join(out, "_next", "static", "chunks", "router.js"), "utf8").includes('.replace(/\\$/g,"~")'));
  assert.equal(readFileSync(join(out, "_next", "static", "chunks", "other.js"), "utf8"), "y=2");
  assert.equal(copySegmentFilesWithoutDollar(out), 2);
  assert.equal(readFileSync(join(out, "el", "__next.~d~locale.txt"), "utf8"), "layout");
  assert.equal(readFileSync(join(out, "el", "contact", "__next.~d~locale.contact.__PAGE__.txt"), "utf8"), "contact");
  assert.ok(existsSync(join(out, "el", "__next.$d$locale.txt")), "the $ file stays");
  assert.equal(existsSync(join(out, "el", "__next._tree.txt")), true);
  assert.equal(patchClientChunks(out), 0, "a second run changes nothing");
});

test("the flat name joins the folder and every part below it with dots, as the client router names it", () => {
  assert.equal(flatSegmentName("__next.$d$locale", ["__PAGE__.txt"]), "__next.$d$locale.__PAGE__.txt");
  assert.equal(flatSegmentName("__next.$d$locale", ["contact", "__PAGE__.txt"]), "__next.$d$locale.contact.__PAGE__.txt");
});

test("a Windows-style export is flattened in place; flat files and other folders are left alone", (t) => {
  const out = mkdtempSync(join(tmpdir(), "restoria-segments-"));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  mkdirSync(join(out, "el", "__next.$d$locale"), { recursive: true });
  writeFileSync(join(out, "el", "__next.$d$locale", "__PAGE__.txt"), "home");
  mkdirSync(join(out, "el", "contact", "__next.$d$locale", "contact"), { recursive: true });
  writeFileSync(join(out, "el", "contact", "__next.$d$locale", "contact", "__PAGE__.txt"), "contact");
  writeFileSync(join(out, "el", "__next._tree.txt"), "tree");
  mkdirSync(join(out, "media"));
  writeFileSync(join(out, "media", "logo.svg"), "<svg/>");

  assert.equal(flattenSegmentFolders(out), 2);
  assert.equal(readFileSync(join(out, "el", "__next.$d$locale.__PAGE__.txt"), "utf8"), "home");
  assert.equal(readFileSync(join(out, "el", "contact", "__next.$d$locale.contact.__PAGE__.txt"), "utf8"), "contact");
  assert.equal(existsSync(join(out, "el", "__next.$d$locale")), false, "the emptied folder is gone");
  assert.equal(readFileSync(join(out, "el", "__next._tree.txt"), "utf8"), "tree");
  assert.equal(readFileSync(join(out, "media", "logo.svg"), "utf8"), "<svg/>");
  assert.equal(flattenSegmentFolders(out), 0, "a second run (or a Linux build) finds nothing");
});
