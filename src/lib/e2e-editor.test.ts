/**
 * The pure parts of the editor E2E script (`scripts/e2e-editor.mjs`, plan 34 DESIGN §8.4/§8.6): the browser run
 * itself needs a dev server and is not in CI, so its safety rules are pinned here — which requests fail the run,
 * which folders the cleanup may remove, and how the dr-deigmatias fingerprint is compared.
 */
import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import sharp from "sharp";
import { describe, it } from "node:test";
import {
  compareFingerprints,
  e2eOutDir,
  gitText,
  isBlockedNavigation,
  isOwnSlug,
  parseArgs,
  parseHashList,
  requestVerdict,
  runStamp,
  separatorProblems,
  sitesDirEnvProblem,
  sitesDirProblem,
  solidPng,
  testSlug,
  trashEntrySlug,
} from "../../scripts/e2e-editor.mjs";

describe("e2e-editor menu checks", () => {
  it("finds a separator first, last or doubled, and accepts the ones between items", () => {
    assert.deepEqual(separatorProblems(["a", "---", "b"]), []);
    assert.deepEqual(separatorProblems([]), []);
    assert.deepEqual(separatorProblems(["---", "a"]), ["a separator first"]);
    assert.deepEqual(separatorProblems(["a", "---"]), ["a separator last"]);
    assert.deepEqual(separatorProblems(["a", "---", "---", "b"]), ["two separators in a row"]);
  });
});

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

describe("e2e-editor request policy", () => {
  const verdict = (url: string, extra: Partial<{ method: string; resourceType: string; fromPreviewFrame: boolean }> = {}) =>
    requestVerdict({ url, method: "GET", resourceType: "document", fromPreviewFrame: false, ...extra }).action;

  it("lets the local editor through, any method", () => {
    assert.equal(verdict("http://127.0.0.1:3200/restoria"), "continue");
    assert.equal(verdict("http://127.0.0.1:3200/restoria/sites/x/api/draft", { method: "PUT" }), "continue");
    assert.equal(verdict("http://127.0.0.1:3200/_next/static/x.js", { resourceType: "script", fromPreviewFrame: true }), "continue");
  });

  it("lets Google Fonts answer GETs and aborts every other host", () => {
    assert.equal(verdict("https://fonts.googleapis.com/css2?family=Inter", { resourceType: "stylesheet" }), "continue");
    assert.equal(verdict("https://fonts.gstatic.com/s/inter.woff2", { resourceType: "font" }), "continue");
    assert.equal(verdict("https://www.google.com/maps/embed?pb=1", { resourceType: "document" }), "abort");
    assert.equal(verdict("http://localhost:3200/restoria"), "abort");
  });

  it("fails the run on a non-GET to another host and on a third-party script in the preview", () => {
    assert.equal(verdict("https://example.com/api", { method: "POST" }), "fail");
    assert.equal(verdict("https://fonts.googleapis.com/x", { method: "POST" }), "fail");
    assert.equal(verdict("https://app.cal.com/embed.js", { resourceType: "script", fromPreviewFrame: true }), "fail");
    assert.equal(verdict("https://challenges.cloudflare.com/turnstile/v0/api.js", { resourceType: "script", fromPreviewFrame: true }), "fail");
    // The same script asked by the editor itself (not the preview) is only aborted.
    assert.equal(verdict("https://app.cal.com/embed.js", { resourceType: "script" }), "abort");
  });

  it("fails on tel:/mailto: and lets data:/blob: through", () => {
    assert.equal(verdict("tel:+302100000000"), "fail");
    assert.equal(verdict("mailto:a@example.com"), "fail");
    assert.equal(verdict("data:image/png;base64,AAAA"), "continue");
    assert.equal(verdict("not a url"), "fail");
    assert.equal(isBlockedNavigation("tel:+30210"), true);
    assert.equal(isBlockedNavigation("viber://chat?number=1"), true);
    assert.equal(isBlockedNavigation("http://127.0.0.1:3200/admin/preview"), false);
  });
});

describe("e2e-editor folder names and cleanup", () => {
  it("stamps with digits only and names folders e2e-<letter>-<stamp>", () => {
    const stamp = runStamp(new Date(2026, 9, 3, 7, 5, 9));
    assert.equal(stamp, "20261003070509");
    assert.equal(testSlug("a", stamp), "e2e-a-20261003070509");
    assert.match(testSlug("drk", stamp), /^[a-z][a-z0-9-]{0,62}$/);
  });

  it("removes only this run's own sites", () => {
    const stamp = "20261003070509";
    assert.equal(isOwnSlug("e2e-a-20261003070509", stamp), true);
    assert.equal(isOwnSlug("e2e-drk-20261003070509", stamp), true);
    assert.equal(isOwnSlug("e2e-a-20261003070510", stamp), false);
    assert.equal(isOwnSlug("dr-deigmatias", stamp), false);
    assert.equal(isOwnSlug("dokimi-e2e-a-20261003070509", stamp), false);
    assert.equal(isOwnSlug(null, stamp), false);
  });

  it("reads the slug of a trash entry and nothing else", () => {
    assert.equal(trashEntrySlug("e2e-a-20261003070509--20261003T070612123Z"), "e2e-a-20261003070509");
    assert.equal(trashEntrySlug("e2e-a-20261003070509"), null);
    assert.equal(trashEntrySlug("../x--20261003T070612123Z"), null);
  });
});

describe("e2e-editor dr-deigmatias fingerprint", () => {
  it("parses sha256sum -b output, escaped names included", () => {
    const hashes = parseHashList(`${HASH_A} *src/a.ts\r\n${HASH_B} *docs/Οδηγός.md\n\\${HASH_A} *odd\\\\name\n`);
    assert.deepEqual([...hashes.entries()], [
      ["src/a.ts", HASH_A],
      ["docs/Οδηγός.md", HASH_B],
      ["odd\\name", HASH_A],
    ]);
  });

  it("reports nothing for identical states and every kind of difference otherwise", () => {
    const git = gitText("main", "0f520b0", "");
    const expected = { git: "main\r\n0f520b0\r\n", hashes: new Map([["a", HASH_A], ["b", HASH_B]]) };
    assert.deepEqual(compareFingerprints(expected, { git, hashes: new Map([["a", HASH_A], ["b", HASH_B]]) }), []);

    const changed = compareFingerprints(expected, {
      git: gitText("main", "0f520b0", " M a\n"),
      hashes: new Map([["a", HASH_B], ["c", HASH_A]]),
    });
    assert.equal(changed.length, 4);
    assert.match(changed[0], /^git state/);
    assert.ok(changed.includes("tracked file changed: a"));
    assert.ok(changed.includes("tracked file missing: b"));
    assert.ok(changed.includes("new tracked file: c"));
  });
});

describe("e2e-editor helpers", () => {
  it("writes its output outside the repository's data folder", () => {
    const home = join("C:", "Users", "someone");
    const tmp = join("tmp");
    assert.equal(e2eOutDir({ E2E_OUT_DIR: "X" }, "win32", home, tmp), resolve("X"));
    assert.equal(e2eOutDir({ E2E_OUT_DIR: "X" }, "linux", home, tmp), resolve("X"));
    assert.equal(e2eOutDir({}, "win32", home, tmp), join(home, "restoria-work", "e2e"));
    assert.equal(e2eOutDir({}, "linux", home, tmp), join(tmp, "restoria-e2e-shots"));
    assert.equal(e2eOutDir({ E2E_OUT_DIR: "" }, "linux", home, tmp), join(tmp, "restoria-e2e-shots"));
  });

  it("refuses a sites folder inside the repository's data folder", () => {
    const repo = resolve("some-repo");
    const home = resolve("some-home");
    assert.match(sitesDirProblem(join(repo, "data", "sites"), repo) ?? "", /^E2E sites folder is inside data\\: start the editor with RESTORIA_SITES_DIR set to a folder under restoria-work/);
    assert.ok(sitesDirProblem(join(repo, "data"), repo));
    assert.equal(sitesDirProblem(join(home, "restoria-work", "e2e-sites"), repo), null);
    assert.equal(sitesDirProblem(join(repo, "other", "sites"), repo), null);
  });

  it("refuses to run when neither sites folder variable is set", () => {
    assert.match(sitesDirEnvProblem({}) ?? "", /^E2E sites folder is not set: give the script the editor's sites folder in E2E_SITES_DIR or RESTORIA_SITES_DIR/);
    assert.match(sitesDirEnvProblem({ E2E_SITES_DIR: "" }) ?? "", /RESTORIA_SITES_DIR/);
    assert.equal(sitesDirEnvProblem({ E2E_SITES_DIR: "X" }), null);
    assert.equal(sitesDirEnvProblem({ RESTORIA_SITES_DIR: "X" }), null);
  });

  it("generates a valid PNG of the asked size and colour", async () => {
    const png = await solidPng(4, 3, [1, 2, 3]);
    assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.format, info.width, info.height, info.channels], ["raw", 4, 3, 3]);
    assert.deepEqual([...data.subarray(0, 3)], [1, 2, 3]);
    assert.deepEqual([...data.subarray(-3)], [1, 2, 3]);
  });

  it("parses its flags and refuses unknown ones", () => {
    assert.deepEqual(parseArgs([]), { runs: 1, only: null, headed: false, keepTrash: false });
    assert.deepEqual(parseArgs(["--runs", "2", "--only", "phone", "--headed", "--keep-trash"]), {
      runs: 2,
      only: "phone",
      headed: true,
      keepTrash: true,
    });
    assert.throws(() => parseArgs(["--run", "2"]), /Unknown argument/);
    assert.throws(() => parseArgs(["--runs", "0"]), /whole number/);
    assert.throws(() => parseArgs(["--only", "tablet"]), /desktop or phone/);
  });
});
