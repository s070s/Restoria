import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { test } from "node:test";

/**
 * The components in `src/components/` render in two places: the live site and the editor's preview frame, which has
 * no server and no site folder (plan 45 E8). So a component never reads the site's content or the environment
 * itself — it gets what it shows as props — and is never `async` (an async component cannot render in the preview).
 * Nothing enforced this before; `JsonLd` already breaks it, and is allowed because only the locale layout (a server
 * file, never the preview) uses it. Any new exception must be named in `ALLOWED_FILES`, with the reason.
 */

const ROOT = resolve(import.meta.dirname, "../..");
const COMPONENTS = join(ROOT, "src", "components");

/** The library modules a component must not import, as the first path part after `@/lib/`. */
const FORBIDDEN_LIB_MODULES = new Set(["content", "shop", "env"]);

/** The one exception: `JsonLd` is async and reads the content and the environment; the layout renders it (never the preview). */
const ALLOWED_FILES = new Set(["src/components/shared/json-ld.tsx"]);

/** A file as a failure message names it: relative to the repo, with forward slashes. */
function shown(file: string): string {
  return relative(ROOT, file).replaceAll("\\", "/");
}

function listComponentFiles(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...listComponentFiles(path));
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(path);
  }
  return files;
}

/** The source without comments, so a rule named in a doc comment is not taken for a real import. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** Every module id the source imports: `import … from`, `export … from`, a bare `import "…"` and `import()`. */
function importedIds(source: string): string[] {
  const patterns = [
    /\bimport\s+[^'";]*?\s+from\s+["']([^"']+)["']/g,
    /\bexport\s+(?:type\s+)?(?:\*|\{[^}]*\})(?:\s+as\s+\w+)?\s+from\s+["']([^"']+)["']/g,
    /\bimport\s+["']([^"']+)["']/g,
    /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  ];
  return patterns.flatMap((pattern) => [...source.matchAll(pattern)].map((match) => match[1]));
}

/** The forbidden `@/lib/<module>` an import id names (`@/lib/content`, `@/lib/content/x`, `@/lib/env.ts`), or `null`. */
function forbiddenLibModule(id: string): string | null {
  const match = /^@\/lib\/([^/.]+)/.exec(id);
  if (!match) return null;
  return FORBIDDEN_LIB_MODULES.has(match[1]) ? match[1] : null;
}

/** Whether the source declares an async function component (a capitalised name) or `export default async`. */
function declaresAsyncComponent(source: string): boolean {
  const code = stripComments(source);
  return (
    /\basync\s+function\s+[A-Z]/.test(code) ||
    /\b(?:const|let)\s+[A-Z]\w*\s*(?::[^=]+)?=\s*async\b/.test(code) ||
    /\bexport\s+default\s+async\b/.test(code)
  );
}

test("the rule's checks recognise what they must catch and let ordinary code through", () => {
  assert.equal(forbiddenLibModule("@/lib/content"), "content");
  assert.equal(forbiddenLibModule("@/lib/shop"), "shop");
  assert.equal(forbiddenLibModule("@/lib/env"), "env");
  assert.equal(forbiddenLibModule("@/lib/content/readers"), "content");
  assert.equal(forbiddenLibModule("@/lib/shop-pure"), null, "the pure shop helpers have no I/O and are allowed");
  assert.equal(forbiddenLibModule("@/lib/types"), null);
  assert.equal(forbiddenLibModule("react"), null);
  assert.equal(declaresAsyncComponent("export async function Page() {}"), true);
  assert.equal(declaresAsyncComponent("const Card = async () => null;"), true);
  assert.equal(declaresAsyncComponent("export default async function () {}"), true);
  assert.equal(declaresAsyncComponent("async function onSubmit() {}"), false, "an async handler is not a component");
  assert.equal(declaresAsyncComponent("// async function Old() {}"), false);
  assert.deepEqual(importedIds(`import { a } from "@/lib/env";\nexport * from "./b";\nconst c = import("@/lib/shop");`), ["@/lib/env", "./b", "@/lib/shop"]);
});

test("the walk finds the components, so the checks below are not vacuous", () => {
  const files = listComponentFiles(COMPONENTS).map(shown);
  assert.ok(files.length > 20, `${files.length} component files`);
  assert.ok(files.includes("src/components/shared/json-ld.tsx"));
});

test("no component imports the content, shop, menu, practice or env modules", () => {
  const offenders: string[] = [];
  for (const file of listComponentFiles(COMPONENTS)) {
    if (ALLOWED_FILES.has(shown(file))) continue;
    for (const id of importedIds(stripComments(readFileSync(file, "utf8")))) {
      const forbiddenModule = forbiddenLibModule(id);
      if (forbiddenModule) offenders.push(`${shown(file)} imports ${id}`);
    }
  }
  assert.deepEqual(offenders, [], "components take their data as props; read it in the page or layout instead");
});

test("no component is async", () => {
  const offenders = listComponentFiles(COMPONENTS)
    .filter((file) => !ALLOWED_FILES.has(shown(file)))
    .filter((file) => declaresAsyncComponent(readFileSync(file, "utf8")))
    .map(shown);
  assert.deepEqual(offenders, [], "an async component cannot render in the editor's preview frame");
});

test("the named exception still breaks the rule, so the allowance is not left behind", () => {
  for (const file of ALLOWED_FILES) {
    const source = readFileSync(join(ROOT, file), "utf8");
    const breaksRule = declaresAsyncComponent(source) || importedIds(stripComments(source)).some((id) => forbiddenLibModule(id));
    assert.equal(breaksRule, true, `${file} no longer breaks the rule: remove it from ALLOWED_FILES`);
  }
});
