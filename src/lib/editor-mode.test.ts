/**
 * The editor's two server modes and the client export (plan 37, A-1/L-4/D-5): which `next.config.ts` each one gets.
 * `npm run editor` builds with `RESTORIA_EDITOR_BUILD=1` into its own folder; `npm run editor:dev` is `next dev`;
 * the client build (`npm run build`) must stay the static export it always was.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";
import nextConfig from "../../next.config";
import {
  EDITOR_BUILD_FLAG,
  EDITOR_DIST_DIR,
  EDITOR_FLAG,
  EDITOR_TSCONFIG,
  editorFrameHeaders,
  editorMarkerHeaders,
  SITE_BUILD_ROOT_VARIABLE,
} from "./editor-mode";
import { skipInSiteRepository } from "./test-fixtures/site-repository";

/** The editor's own tsconfig is not in a site repository (plan 45, E7). */
const EDITOR_FILES_SKIP = skipInSiteRepository("tsconfig.editor.json is the local editor's own (RESTORIA_ONLY_PATHS)");

const savedEnvironment = { editor: process.env[EDITOR_FLAG], editorBuild: process.env[EDITOR_BUILD_FLAG] };

function setFlags(editor: string | undefined, editorBuild: string | undefined) {
  if (editor === undefined) delete process.env[EDITOR_FLAG];
  else process.env[EDITOR_FLAG] = editor;
  if (editorBuild === undefined) delete process.env[EDITOR_BUILD_FLAG];
  else process.env[EDITOR_BUILD_FLAG] = editorBuild;
}

afterEach(() => setFlags(savedEnvironment.editor, savedEnvironment.editorBuild));

const headerValue = (source: string, key: string) =>
  editorFrameHeaders()
    .filter((rule) => rule.source === source)
    .flatMap((rule) => rule.headers)
    .findLast((header) => header.key === key)?.value;

describe("next.config.ts per mode", () => {
  it("keeps the client build a static export without headers, in .next, even with RESTORIA_EDITOR left set", () => {
    setFlags("1", undefined);
    const config = nextConfig(PHASE_PRODUCTION_BUILD);
    assert.equal(config.output, "export");
    assert.equal(config.headers, undefined);
    assert.equal(config.distDir, undefined);
    assert.equal(config.devIndicators, undefined);
    assert.equal(config.turbopack?.ignoreIssue, undefined);
  });

  it("names Turbopack's root only for the editor's check build of an engine upgrade (plan 45, E2)", () => {
    setFlags(undefined, undefined);
    assert.equal(nextConfig(PHASE_PRODUCTION_BUILD).turbopack?.root, undefined, "Cloudflare's build sets nothing");
    process.env[SITE_BUILD_ROOT_VARIABLE] = "/site-build-root";
    try {
      const config = nextConfig(PHASE_PRODUCTION_BUILD);
      assert.equal(config.output, "export", "still the static export");
      assert.equal(config.turbopack?.root, "/site-build-root");
    } finally {
      delete process.env[SITE_BUILD_ROOT_VARIABLE];
    }
  });

  it("makes the editor build a server build in its own folder, with the frame headers and its own tsconfig", async () => {
    setFlags("1", "1");
    for (const phase of [PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER]) {
      const config = nextConfig(phase);
      assert.equal(config.output, undefined, phase);
      assert.equal(config.distDir, EDITOR_DIST_DIR, phase);
      assert.equal(config.reactStrictMode, false, phase);
      assert.equal(config.typescript?.tsconfigPath, EDITOR_TSCONFIG, phase);
      assert.equal(config.turbopack?.ignoreIssue?.length, 1, phase);
      assert.deepEqual(await config.headers?.(), [...editorMarkerHeaders(), ...editorFrameHeaders()], phase);
    }
  });

  it("gives `npm run editor:dev` the frame headers and no development indicator", async () => {
    setFlags("1", undefined);
    const config = nextConfig(PHASE_DEVELOPMENT_SERVER);
    assert.equal(config.output, undefined);
    assert.equal(config.distDir, undefined);
    assert.equal(config.devIndicators, false);
    assert.deepEqual(await config.headers?.(), [...editorMarkerHeaders(), ...editorFrameHeaders()]);
  });

  it("leaves a plain `npm run dev` its development indicator", () => {
    setFlags(undefined, undefined);
    assert.equal(nextConfig(PHASE_DEVELOPMENT_SERVER).devIndicators, undefined);
  });

  it("ignores the build flag under `next dev`", () => {
    setFlags("1", "1");
    assert.equal(nextConfig(PHASE_DEVELOPMENT_SERVER).distDir, undefined);
  });
});

describe("editorFrameHeaders", () => {
  it("refuses every frame for the dashboard, the editor, its routes and /admin", () => {
    for (const source of ["/restoria/:path*", "/admin/:path*"]) {
      assert.equal(headerValue(source, "X-Frame-Options"), "DENY", source);
      assert.equal(headerValue(source, "Content-Security-Policy"), "frame-ancestors 'none'", source);
    }
  });

  it("lets only the editor itself frame the live preview, as the last matching rule", () => {
    const rules = editorFrameHeaders();
    assert.equal(rules.at(-1)?.source, "/admin/preview");
    assert.equal(headerValue("/admin/preview", "X-Frame-Options"), "SAMEORIGIN");
    assert.equal(headerValue("/admin/preview", "Content-Security-Policy"), "frame-ancestors 'self'");
  });
});

describe("editorMarkerHeaders", () => {
  it("marks the dashboard, so the launcher opens only Restoria's own editor", () => {
    assert.deepEqual(editorMarkerHeaders(), [{ source: "/restoria/:path*", headers: [{ key: "X-Restoria-Editor", value: "1" }] }]);
  });
});

describe("the editor's files", () => {
  it("removes the build flag before the client build's `next build`", () => {
    const script = readFileSync("scripts/build-client.mjs", "utf8");
    assert.match(script, /delete buildEnvironment\[EDITOR_BUILD_FLAG\]/);
    assert.match(script, /env: buildEnvironment/);
  });

  it("keeps the editor tsconfig a pure `extends`, so Next never rewrites tsconfig.json", { skip: EDITOR_FILES_SKIP }, () => {
    const text = readFileSync(EDITOR_TSCONFIG, "utf8").replace(/^\s*\/\/.*$/gm, "");
    assert.deepEqual(JSON.parse(text), { extends: "./tsconfig.json" });
  });

  it("gitignores the editor's build folder and offers both editor scripts", () => {
    assert.match(readFileSync(".gitignore", "utf8"), new RegExp(`^/${EDITOR_DIST_DIR.replace(".", "\\.")}/\\r?$`, "m"));
    const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;
    assert.equal(scripts.editor, "node scripts/editor.mjs");
    assert.equal(scripts["editor:dev"], "node scripts/editor.mjs --dev");
  });
});
