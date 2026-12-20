/**
 * When `npm run editor` rebuilds the editor (`scripts/editor-build-stamp.mjs`, plan 37 A-1, content fingerprint plan
 * 54): only after the content of a source file or a build variable changed, on a temp folder that stands in for the
 * repository.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  clearStamp,
  environmentEntries,
  needsBuild,
  sourceEntries,
  sourcesFingerprint,
  writeStamp,
} from "../../scripts/editor-build-stamp.mjs";

const EDITOR_ENVIRONMENT = { RESTORIA_EDITOR: "1", RESTORIA_EDITOR_BUILD: "1" };
const LATER_TIME = new Date(Date.now() + 60_000);

let root = "";
let buildFolder = "";

function writeSource(relativePath: string, text = "x") {
  const path = join(root, relativePath);
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
}

/** A finished build made from the current sources. */
function finishBuild(environment: Record<string, string> = EDITOR_ENVIRONMENT) {
  mkdirSync(buildFolder, { recursive: true });
  writeFileSync(join(buildFolder, "BUILD_ID"), "test");
  writeStamp(buildFolder, sourcesFingerprint(root, environment));
}

function rebuildNeeded(environment: Record<string, string> = EDITOR_ENVIRONMENT) {
  return needsBuild(buildFolder, sourcesFingerprint(root, environment));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "editor-stamp-"));
  buildFolder = join(root, ".next-editor");
  writeSource("src/app/page.tsx");
  writeSource("src/generated/fonts.ts", "fonts");
  writeSource("content/content.json", "{}");
  writeSource("next.config.ts");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("editor build stamp", () => {
  it("builds when there is no build, and not again when nothing changed", () => {
    assert.equal(rebuildNeeded(), true);
    finishBuild();
    assert.equal(rebuildNeeded(), false);
  });

  it("builds again when a source file's content changes, or a file is added, removed or renamed", () => {
    const changes = [
      () => writeSource("src/app/page.tsx", "changed"),
      () => writeSource("src/lib/new.ts"),
      () => rmSync(join(root, "src/lib/new.ts")),
      () => renameSync(join(root, "src/app/page.tsx"), join(root, "src/app/other.tsx")),
      () => writeSource("content/content.json", "{\"changed\":true}"),
      () => writeSource("package-lock.json"),
      () => writeSource("src/generated/fonts.ts", "other fonts"),
    ];
    for (const change of changes) {
      finishBuild();
      change();
      assert.equal(rebuildNeeded(), true, change.toString());
    }
  });

  it("does not rebuild when files are only touched or rewritten with the same text", () => {
    finishBuild();
    utimesSync(join(root, "src/app/page.tsx"), LATER_TIME, LATER_TIME);
    writeSource("src/generated/fonts.ts", "fonts");
    writeSource("content/content.json", "{}");
    assert.equal(rebuildNeeded(), false);
  });

  it("does not rebuild for the client build's media copies and output folders", () => {
    finishBuild();
    writeSource("public/media/photo.jpg");
    writeSource("public/media-optimized/photo.webp");
    writeSource("out/index.html");
    writeSource(".next/BUILD_ID");
    assert.equal(rebuildNeeded(), false);
  });

  it("rebuilds when a build variable or a browser variable changes, not for other variables", () => {
    finishBuild();
    assert.equal(rebuildNeeded({ ...EDITOR_ENVIRONMENT, PATH: "elsewhere", RESTORIA_SITES_DIR: "x" }), false);
    assert.equal(rebuildNeeded({ RESTORIA_EDITOR: "1" }), true);
    assert.equal(rebuildNeeded({ ...EDITOR_ENVIRONMENT, NODE_ENV: "development" }), true);
    assert.equal(rebuildNeeded({ ...EDITOR_ENVIRONMENT, NEXT_PUBLIC_SITE_URL: "https://example.test" }), true);
  });

  it("lists the counted variables sorted, without the ones left unset", () => {
    const entries = environmentEntries({ RESTORIA_EDITOR_BUILD: "1", NEXT_PUBLIC_A: "a", RESTORIA_EDITOR: undefined, HOME: "h" });
    assert.deepEqual(entries, ["NEXT_PUBLIC_A=a", "RESTORIA_EDITOR_BUILD=1"]);
  });

  it("rebuilds when the build folder lost its BUILD_ID or its stamp", () => {
    finishBuild();
    rmSync(join(buildFolder, "BUILD_ID"));
    assert.equal(rebuildNeeded(), true);
    finishBuild();
    writeFileSync(join(buildFolder, "restoria-editor-sources.json"), "not json");
    assert.equal(rebuildNeeded(), true);
  });

  it("never reuses a build that failed or stopped halfway (the stamp is cleared before every build)", () => {
    finishBuild();
    clearStamp(buildFolder);
    // The failed build left a BUILD_ID of its own but no stamp.
    writeFileSync(join(buildFolder, "BUILD_ID"), "partial");
    assert.equal(rebuildNeeded(), true);
    clearStamp(buildFolder);
  });

  it("lists forward-slash paths in a stable order", () => {
    const paths = sourceEntries(root).map((entry: string) => entry.split("\t")[0]);
    assert.deepEqual(paths, ["content/content.json", "next.config.ts", "src/app/page.tsx", "src/generated/fonts.ts"]);
  });
});
