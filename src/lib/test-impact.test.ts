import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dependentsOf,
  filesNaming,
  importersGraph,
  importSpecifiers,
  isFolderScanner,
  needsFullRun,
  resolveSpecifier,
  selectTests,
  testFilesOf,
} from "../../scripts/test-impact.mjs";

/*
 * `npm run test:changed` (plan 54): the import graph and the choice of tests, on a small made-up repository.
 */

/** A made-up repository: each code file and its text. */
const TEXTS = new Map<string, string>([
  ["src/lib/a.ts", 'import { b } from "./b";\nexport const a = b;'],
  ["src/lib/b.ts", 'import { c } from "@/lib/c";\nexport const b = c;'],
  ["src/lib/c.ts", "export const c = 1; // see `docs/GUIDE.md`"],
  ["src/lib/lonely.ts", "export const lonely = 1;"],
  ["src/lib/a.test.ts", 'import { a } from "@/lib/a";\nimport data from "../../content/data.json";'],
  ["src/lib/c.test.ts", 'import { c } from "./c.js";'],
  ["src/lib/docs.test.ts", 'const text = readFileSync(new URL("../../docs/GUIDE.md", import.meta.url), "utf8");'],
  ["src/lib/scanner.test.ts", 'for (const name of readdirSync(join(process.cwd(), "src"))) {}'],
  ["src/worker/w.test.ts", 'const late = await import("../lib/lonely");\nconst pkg = require("node:fs");'],
]);
const FILES = new Set([...TEXTS.keys(), "content/data.json", "docs/GUIDE.md", "package.json"]);
const TESTS = [...TEXTS.keys()].filter((file) => file.endsWith(".test.ts")).sort();

const choose = (changed: string[]) => selectTests({ changed, tests: TESTS, texts: TEXTS, files: FILES });

test("importSpecifiers reads from, bare and dynamic imports and require", () => {
  const text = 'import a from "./a";\nexport { b } from "@/lib/b";\nimport "./side";\nawait import("./late");\nrequire("../c");';
  assert.deepEqual(importSpecifiers(text), ["./a", "@/lib/b", "./side", "./late", "../c"]);
});

test("importSpecifiers leaves out type-only imports (the tests run without types), not a mixed one", () => {
  const text = 'import type { A,\n  B } from "./types";\nexport type { C } from "./more";\nimport type D from "./d";\nimport { type E, f } from "./mixed";\nexport type G = { h: "i" };\nimport j from "./j";';
  assert.deepEqual(importSpecifiers(text), ["./mixed", "./j"]);
});

test("resolveSpecifier: relative paths, the @/ alias, an omitted or .js extension, an index; packages are not files", () => {
  const files = new Set(["src/lib/x.ts", "src/lib/y.tsx", "src/lib/parts/index.ts", "content/d.json"]);
  assert.equal(resolveSpecifier("src/lib/z.ts", "./x", files), "src/lib/x.ts");
  assert.equal(resolveSpecifier("src/app/z.ts", "@/lib/y", files), "src/lib/y.tsx");
  assert.equal(resolveSpecifier("src/lib/z.ts", "./x.js", files), "src/lib/x.ts", "TypeScript's .js for .ts");
  assert.equal(resolveSpecifier("src/lib/z.ts", "./parts", files), "src/lib/parts/index.ts");
  assert.equal(resolveSpecifier("src/lib/z.ts", "../../content/d.json", files), "content/d.json");
  assert.equal(resolveSpecifier("src/lib/z.ts", "node:fs", files), null);
  assert.equal(resolveSpecifier("src/lib/z.ts", "react", files), null);
  assert.equal(resolveSpecifier("src/lib/z.ts", "./missing", files), null);
});

test("dependentsOf walks the importers transitively and stops on a cycle", () => {
  const importers = importersGraph(TEXTS, FILES);
  assert.deepEqual([...dependentsOf(["src/lib/c.ts"], importers)].sort(), ["src/lib/a.test.ts", "src/lib/a.ts", "src/lib/b.ts", "src/lib/c.test.ts", "src/lib/c.ts"]);
  const cycle = new Map([["one", new Set(["two"])], ["two", new Set(["one"])]]);
  assert.deepEqual([...dependentsOf(["one"], cycle)].sort(), ["one", "two"]);
});

test("selectTests: a changed module runs the tests that import it, directly or not, and the folder scanners", () => {
  assert.deepEqual(choose(["src/lib/c.ts"]), {
    full: false,
    tests: ["src/lib/a.test.ts", "src/lib/c.test.ts", "src/lib/scanner.test.ts"],
  });
  assert.deepEqual(choose(["src/lib/lonely.ts"]).tests, ["src/lib/scanner.test.ts", "src/worker/w.test.ts"], "a dynamic import counts");
});

test("selectTests: a changed test runs itself; a JSON or a doc runs the tests that import or read it", () => {
  assert.deepEqual(choose(["src/lib/c.test.ts"]).tests, ["src/lib/c.test.ts"], "no scanner for a test-only change");
  assert.deepEqual(choose(["content/data.json"]).tests, ["src/lib/a.test.ts"]);
  assert.deepEqual(choose(["docs/GUIDE.md"]).tests, ["src/lib/docs.test.ts"], "named in a string, not in c.ts's comment");
  assert.deepEqual(choose(["README.md"]).tests, [], "nothing reads it");
});

test("selectTests: the packages, tsconfig, a test helper or this selector run every test", () => {
  for (const file of ["package.json", "package-lock.json", "tsconfig.json", "src/lib/test-fixtures/golden/x.html", "src/app/publish/backup-test-kit.ts", "src/app/publish/operations-fixture.ts", "scripts/test-impact.mjs", "scripts/ensure-generated-fonts.mjs"]) {
    assert.ok(needsFullRun(file), file);
    assert.equal(choose([file]).full, true, file);
  }
  assert.equal(needsFullRun("src/lib/schema.ts"), false);
});

test("filesNaming and isFolderScanner", () => {
  assert.deepEqual(filesNaming(["docs/GUIDE.md"], TEXTS), ["src/lib/docs.test.ts"]);
  assert.deepEqual(filesNaming([], TEXTS), []);
  assert.ok(isFolderScanner(TEXTS.get("src/lib/scanner.test.ts") ?? ""));
  assert.equal(isFolderScanner('readdirSync(tmp)'), false, "a temp folder is not the source");
});

test("testFilesOf expands the test script's folder globs, quoted or not", () => {
  const script = 'tsx --test src/lib/*.test.ts "src/app/(control-plane)/x/*.test.ts" workers/w/src/*.test.ts';
  const files = new Set(["src/lib/a.test.ts", "src/lib/a.ts", "src/lib/deep/b.test.ts", "src/app/(control-plane)/x/c.test.ts", "workers/w/src/d.test.ts", "src/worker/e.test.ts"]);
  assert.deepEqual(testFilesOf(script, files), ["src/app/(control-plane)/x/c.test.ts", "src/lib/a.test.ts", "workers/w/src/d.test.ts"]);
});
