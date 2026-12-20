import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { buildCheckPlan } from "../../scripts/check-plan.mjs";
import { test } from "node:test";
import { formatDropped, formatTable, groupRows, siteKeepSet } from "../../scripts/site-keep-set.mjs";
import { importSpecifiers } from "../../scripts/test-impact.mjs";

/*
 * Which tracked files a site repository keeps (RS-SITE-LEAN-FILES), on a small made-up engine tree.
 */

/** Every reason a decision may give, for the files it keeps and for the files it drops. */
const KEEP_REASONS = ["route", "runtime", "config", "npm-script", "imported", "test", "fixture", "not-code", "decided"];
const DROP_REASONS = ["restoria-only", "editor-only", "unreached", "editor-test", "unused-fixture"];

const TEXTS = new Map<string, string>([
  ["src/app/[locale]/page.tsx", 'import { Hero } from "@/components/hero";\nimport type { Shape } from "@/lib/shape-only";'],
  ["src/components/hero.tsx", 'import { title } from "@/lib/title";'],
  ["src/lib/title.ts", "export const title = 1;"],
  ["src/lib/shape-only.ts", "export type Shape = { a: number };"],
  ["src/lib/admin-only.ts", "export const adminOnly = 1;"],
  ["src/lib/helper.ts", 'import { title } from "./title";'],
  ["src/lib/editor-helper.ts", 'import { adminOnly } from "./admin-only";'],
  ["src/app/admin/panel.tsx", 'import { adminOnly } from "@/lib/admin-only";'],
  ["src/worker/index.ts", 'import { title } from "@/lib/title";'],
  ["src/lib/title.test.ts", 'import { title } from "./title";\nimport { helper } from "./test-kit";\nconst dir = "test-fixtures/used";'],
  ["src/lib/test-kit.ts", 'import { title } from "./title";'],
  ["src/lib/admin-only.test.ts", 'import { adminOnly } from "./admin-only";'],
  ["src/lib/mixed.test.ts", 'import { title } from "./title";\nimport { adminOnly } from "./admin-only";'],
  ["src/lib/editor-helper.test.ts", 'import { x } from "./editor-helper";'],
  ["src/lib/helper.test.ts", 'import { helper } from "./helper";'],
  ["src/lib/e2e-editor.test.ts", 'import { title } from "./title";'],
  ["scripts/build-client.mjs", 'import { title } from "../src/lib/title.ts";'],
  ["scripts/used-by-npm.mjs", 'import { helperFn } from "./used-helper.mjs";'],
  ["scripts/used-helper.mjs", "export const helperFn = 1;"],
  ["scripts/editor.mjs", "export {};"],
  ["scripts/lonely.mjs", "export {};"],
  ["next.config.ts", "export default {};"],
  ["scripts/bundle-budget.mjs", "export {};"],
  ["src/app/[locale]/twitter-image.tsx", "export default 1;"],
  ["src/lib/admin-import.test.ts", 'import { panel } from "@/app/admin/panel";'],
  ["src/lib/fixture-user.test.ts", 'import { spec } from "./test-fixtures/bad/spec";'],
  ["src/lib/only-fixture.ts", "export const onlyFixture = 1;"],
  ["src/lib/test-fixtures/used/harness.ts", 'import { onlyFixture } from "../../only-fixture";\nimport { shared } from "../linked/shared";'],
  ["src/lib/test-fixtures/linked/shared.ts", 'import { linkedOnly } from "../../linked-only";'],
  ["src/lib/linked-only.ts", "export const linkedOnly = 1;"],
  ["src/lib/names-bad-fixture.test.ts", 'import { title } from "./title";\nconst dir = "test-fixtures/bad";'],
  ["src/lib/test-fixtures/bad/spec.ts", 'import { panel } from "@/app/admin/panel";'],
  ["src/lib/reads-file.test.ts", 'const panel = readFileSync("src/app/admin/panel.tsx", "utf8");'],
  ["src/lib/reads-segments.test.ts", 'const panel = read("src", "app", "admin", "panel.tsx");'],
  ["src/lib/reads-from-src.test.ts", 'const tree = [join(SRC, "components"), join(SRC, "app", "admin")];'],
  ["src/lib/reads-relative.test.ts", 'const folder = fileURLToPath(new URL("../app/admin", import.meta.url));'],
  ["src/lib/lists-path.test.ts", 'import { title } from "./title";\nfor (const path of ["src/app/admin", "src/worker"]) check(path);\nconst site = join(SRC, "app", "[locale]");'],
]);

const FILES = [
  ...TEXTS.keys(),
  "content/content.json",
  "public/logo.svg",
  "public/third-party-notices.txt",
  "package.json",
  "README.md",
  "docs/developer/DEVELOPER-GUIDE.md",
  "docs/owner/EDITOR-GUIDE.md",
  "scripts/e2e-fixtures/a.json",
  ".claude/settings.json",
  "src/lib/test-fixtures/used/one.json",
  "src/lib/test-fixtures/unused/two.json",
  "src/lib/test-fixtures/linked/data.json",
];

const NPM_SCRIPTS = {
  build: "node scripts/build-client.mjs",
  "site:thing": "node scripts/used-by-npm.mjs --flag",
  editor: "node scripts/editor.mjs",
};

const decisions = siteKeepSet({
  files: FILES,
  readText: (path: string) => {
    const text = TEXTS.get(path);
    assert.notEqual(text, undefined, `only code files are read, not ${path}`);
    return text as string;
  },
  npmScripts: NPM_SCRIPTS,
  restoriaOnlyPaths: ["scripts/editor.mjs", "docs/owner/EDITOR-GUIDE.md", "src/lib/e2e-editor.test.ts"],
  restoriaOnlyNpmScripts: ["editor"],
});

const verdictOf = (path: string) => {
  const decision = decisions.get(path);
  assert.ok(decision, `${path} has a decision`);
  return `${decision.keep ? "keep" : "drop"} ${decision.reason}`;
};

test("every input file gets a decision with a listed reason", () => {
  assert.equal(decisions.size, FILES.length);
  for (const file of FILES) {
    const decision = decisions.get(file);
    assert.ok(decision, file);
    assert.ok((decision.keep ? KEEP_REASONS : DROP_REASONS).includes(decision.reason), `${file}: ${decision.reason}`);
  }
});

test("the route, what it imports (type-only too) and the worker are kept", () => {
  assert.equal(verdictOf("src/app/[locale]/page.tsx"), "keep route");
  assert.equal(verdictOf("src/components/hero.tsx"), "keep imported");
  assert.equal(verdictOf("src/lib/title.ts"), "keep imported");
  assert.equal(verdictOf("src/lib/shape-only.ts"), "keep imported");
  assert.equal(verdictOf("src/worker/index.ts"), "keep runtime");
  assert.equal(verdictOf("next.config.ts"), "keep config");
});

test("the admin library and a module only it imports are dropped", () => {
  assert.equal(verdictOf("src/app/admin/panel.tsx"), "drop editor-only");
  assert.equal(verdictOf("src/lib/admin-only.ts"), "drop unreached");
  assert.equal(verdictOf("scripts/e2e-fixtures/a.json"), "drop editor-only");
  assert.equal(verdictOf(".claude/settings.json"), "drop editor-only");
});

test("content, public files and the decided docs are kept", () => {
  assert.equal(verdictOf("content/content.json"), "keep not-code");
  assert.equal(verdictOf("public/logo.svg"), "keep not-code");
  assert.equal(verdictOf("package.json"), "keep not-code");
  assert.equal(verdictOf("README.md"), "keep decided");
  assert.equal(verdictOf("public/third-party-notices.txt"), "keep decided");
  assert.equal(verdictOf("docs/developer/DEVELOPER-GUIDE.md"), "keep decided");
});

test("a test is kept when all its imports are kept, dropped when one is not", () => {
  assert.equal(verdictOf("src/lib/title.test.ts"), "keep test");
  assert.equal(verdictOf("src/lib/admin-only.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/mixed.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/editor-helper.test.ts"), "drop editor-test");
});

test("a kept test's helper file is kept, an unreached helper nobody keeps is not", () => {
  assert.equal(verdictOf("src/lib/test-kit.ts"), "keep imported");
  assert.equal(verdictOf("src/lib/helper.ts"), "keep imported");
  assert.equal(verdictOf("src/lib/helper.test.ts"), "keep test");
  assert.equal(verdictOf("src/lib/editor-helper.ts"), "drop unreached");
});

test("a test-fixtures folder is kept only when a kept file names it", () => {
  assert.equal(verdictOf("src/lib/test-fixtures/used/one.json"), "keep fixture");
  assert.equal(verdictOf("src/lib/test-fixtures/unused/two.json"), "drop unused-fixture");
});

test("a script a kept npm script names is kept with its imports", () => {
  assert.equal(verdictOf("scripts/build-client.mjs"), "keep npm-script");
  assert.equal(verdictOf("scripts/used-by-npm.mjs"), "keep npm-script");
  assert.equal(verdictOf("scripts/used-helper.mjs"), "keep imported");
  assert.equal(verdictOf("scripts/lonely.mjs"), "drop unreached");
});

test("a Restoria-only path is dropped, whatever it imports or is named by", () => {
  assert.equal(verdictOf("scripts/editor.mjs"), "drop restoria-only");
  assert.equal(verdictOf("docs/owner/EDITOR-GUIDE.md"), "drop restoria-only");
  assert.equal(verdictOf("src/lib/e2e-editor.test.ts"), "drop restoria-only");
});

test("importSpecifiers leaves type-only imports out unless asked", () => {
  const text = 'import type { A } from "./a";\nimport { b } from "./b";';
  assert.deepEqual(importSpecifiers(text), ["./b"]);
  assert.deepEqual(importSpecifiers(text, { includeTypeOnly: true }), ["./a", "./b"]);
});

test("groupRows makes one row per folder, keep or drop and reason, sorted by folder", () => {
  const rows = groupRows(decisions) as { pattern: string; count: number; usedBy: string; decision: string; reason: string }[];
  const rowFor = (pattern: string, reason: string) => rows.find((row) => row.pattern === pattern && row.reason === reason);
  assert.deepEqual(rowFor("src/lib/*", "imported"), { pattern: "src/lib/*", count: 6, usedBy: "site build", decision: "keep", reason: "imported" });
  assert.equal(rowFor("src/lib/*", "test")?.usedBy, "site checks");
  assert.equal(rowFor("src/lib/*", "editor-test")?.usedBy, "editor (from Restoria, not the site)");
  assert.equal(rowFor("src/lib/*", "unreached")?.usedBy, "nothing");
  assert.equal(rowFor("src/lib/test-fixtures/unused/*", "unused-fixture")?.usedBy, "nothing");
  assert.equal(rowFor("*", "config")?.pattern, "*");
  const patterns = rows.map((row) => row.pattern);
  assert.ok(patterns.indexOf("src/lib/*") < patterns.indexOf("src/lib/test-fixtures/used/*"));
  assert.ok(patterns.indexOf("*") < patterns.indexOf("content/*"));
});

test("formatTable prints the Markdown header and one line per row", () => {
  const rows = groupRows(decisions);
  const lines = formatTable(rows).split("\n");
  assert.equal(lines[0], "| Files | Count | Used by | Keep/drop | Why |");
  assert.equal(lines.length, rows.length + 2);
  assert.ok(lines.includes("| `src/worker/*` | 1 | site build | keep | the site's Worker, i18n, types or startup code |"));
});

test("formatDropped lists one dropped path per line", () => {
  const dropped = formatDropped(decisions).split("\n");
  assert.ok(dropped.includes("src/lib/admin-only.ts"));
  assert.ok(!dropped.includes("src/lib/title.ts"));
  assert.equal(dropped.length, [...decisions.values()].filter((decision) => !decision.keep).length);
});

test("the command line without --repo exits 2 with a usage line", () => {
  const result = spawnSync(process.execPath, ["scripts/site-keep-set.mjs"], { encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^usage: npx tsx scripts\/site-keep-set\.mjs --repo <path>/);
});

test("a test that imports the admin library is dropped, and a fixture whose code imports a dropped file is dropped with it", () => {
  assert.equal(verdictOf("src/lib/admin-import.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/fixture-user.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/test-fixtures/bad/spec.ts"), "drop unused-fixture");
});

test("a test that reads an editor file or folder by its path is dropped, in every way the path is written", () => {
  assert.equal(verdictOf("src/lib/reads-file.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/reads-segments.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/reads-from-src.test.ts"), "drop editor-test");
  assert.equal(verdictOf("src/lib/reads-relative.test.ts"), "drop editor-test");
});

test("a test that only lists an editor path, and reads site paths, is kept", () => {
  assert.equal(verdictOf("src/lib/lists-path.test.ts"), "keep test");
});

test("a kept fixture keeps the otherwise unreached module its code imports", () => {
  assert.equal(verdictOf("src/lib/test-fixtures/used/harness.ts"), "keep fixture");
  assert.equal(verdictOf("src/lib/only-fixture.ts"), "keep imported");
});

test("a test whose text names a fixture folder that is not fine is dropped, not kept", () => {
  assert.equal(verdictOf("src/lib/names-bad-fixture.test.ts"), "drop editor-test");
});

test("a kept fixture keeps another fixture folder its code imports, with that folder's own imports", () => {
  assert.equal(verdictOf("src/lib/test-fixtures/linked/data.json"), "keep fixture");
  assert.equal(verdictOf("src/lib/test-fixtures/linked/shared.ts"), "keep fixture");
  assert.equal(verdictOf("src/lib/linked-only.ts"), "keep imported");
});

test("every script a site's npm run check runs is kept, and a twitter image is a route", () => {
  const stages = buildCheckPlan({ hasEditorLabels: false }) as { steps: { program: string; args: string[] }[] }[];
  const scripts = stages.flatMap((stage) => stage.steps.filter((step) => step.program === "node").map((step) => step.args[0]));
  assert.ok(scripts.includes("scripts/bundle-budget.mjs"), "the plan runs it");
  assert.equal(verdictOf("scripts/bundle-budget.mjs"), "keep npm-script");
  assert.equal(verdictOf("src/app/[locale]/twitter-image.tsx"), "keep route");
});
