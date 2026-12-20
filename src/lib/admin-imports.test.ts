import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SectionPropsEditor, UNKNOWN_SECTION_NOTICE } from "@/app/admin/section-editors";

/**
 * The editor's bundle stays free of the content readers and of zod (plan 34, DESIGN §7.2 E1, issue 11): zod
 * alone is about 64 KB gzipped. Every editor file — each file under `src/app/admin/` except the preview frame
 * (`preview/`, which renders the real site) — and every editor-side lib is followed through its imports, static and
 * `import()`, and none may reach `zod`, `@/lib/readers`, `@/lib/content` or a value of `@/lib/schema`. A
 * type-only import is erased by the compiler, so it is allowed.
 */

const ROOT = resolve(import.meta.dirname, "../..");
const SRC = join(ROOT, "src");
const ADMIN = join(SRC, "app", "admin");
const LIB = join(SRC, "lib");

/** Imports that must never reach the editor's bundle, as the module ids the walker resolves them to. */
const FORBIDDEN_PACKAGES = new Set(["zod"]);
const FORBIDDEN_FILES = new Set(["readers.ts", "content.ts", "schema.ts"].map((name) => join(LIB, name)));

/** The editor-side libs (DESIGN §7.2 E1): the spec, ops, policy and label modules the editor draws on. */
const EDITOR_LIB_PATTERN = /^(field-spec.*|section-ops|page-ops|save-policy|rating-check|editor-.*|cv-groups|site-actions|block-id)\.tsx?$/;

const SOURCE_EXTENSIONS = [".ts", ".tsx", "/index.ts", "/index.tsx"];

/** A file as a failure message names it: relative to the repo, with forward slashes. */
function shown(file: string): string {
  return relative(ROOT, file).replaceAll("\\", "/");
}

function isTestFile(file: string): boolean {
  return /\.test\.tsx?$/.test(file);
}

function listSourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...listSourceFiles(path));
    else if (/\.tsx?$/.test(name) && !isTestFile(name)) files.push(path);
  }
  return files;
}

function editorEntryFiles(): string[] {
  const adminFiles = listSourceFiles(ADMIN).filter((file) => {
    const inside = relative(ADMIN, file).replaceAll("\\", "/");
    return !inside.startsWith("preview/");
  });
  const libFiles = readdirSync(LIB)
    .filter((name) => EDITOR_LIB_PATTERN.test(name) && !isTestFile(name))
    .map((name) => join(LIB, name));
  const specFiles = listSourceFiles(join(LIB, "field-specs"));
  return [...adminFiles, ...libFiles, ...specFiles];
}

/** The source without comments, so an import named in a doc comment is not taken for a real one. */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** Whether an import's bindings are all types (`import type …` or `import { type A, type B }`). */
function isTypeOnly(bindings: string): boolean {
  const clause = bindings.trim();
  if (clause.startsWith("type ")) return true;
  const named = /^\{([\s\S]*)\}$/.exec(clause);
  if (!named) return false;
  const parts = named[1].split(",").map((part) => part.trim()).filter(Boolean);
  return parts.length > 0 && parts.every((part) => part.startsWith("type "));
}

/** The module ids a file imports at run time: value imports, re-exports and `import()`. */
function runtimeImports(file: string): string[] {
  const source = stripComments(readFileSync(file, "utf8"));
  const ids: string[] = [];
  for (const match of source.matchAll(/\bimport\s+([^'";]*?)\s+from\s+["']([^"']+)["']/g)) {
    if (!isTypeOnly(match[1])) ids.push(match[2]);
  }
  for (const match of source.matchAll(/\bexport\s+(type\s+)?(\*|\{[^}]*\})(\s+as\s+\w+)?\s+from\s+["']([^"']+)["']/g)) {
    if (!match[1] && !isTypeOnly(match[2])) ids.push(match[4]);
  }
  for (const match of source.matchAll(/\bimport\s+["']([^"']+)["']/g)) ids.push(match[1]);
  for (const match of source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) ids.push(match[1]);
  return ids;
}

/** A project file for `@/…` or a relative id, or `null` for a package or a non-source file. */
function resolveProjectFile(from: string, id: string): string | null {
  let base: string;
  if (id.startsWith("@/")) base = join(SRC, id.slice(2));
  else if (id.startsWith(".")) base = resolve(dirname(from), id);
  else return null;
  if (/\.tsx?$/.test(base) && existsSync(base)) return base;
  for (const extension of SOURCE_EXTENSIONS) {
    if (existsSync(base + extension)) return base + extension;
  }
  return null;
}

function packageName(id: string): string {
  const parts = id.split("/");
  return id.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

/** Every forbidden module the entry reaches, each with the import chain that reaches it. */
function forbiddenReaches(entry: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>([entry]);
  const queue: { file: string; chain: string[] }[] = [{ file: entry, chain: [shown(entry)] }];
  while (queue.length > 0) {
    const { file, chain } = queue.shift()!;
    for (const id of runtimeImports(file)) {
      const target = resolveProjectFile(file, id);
      if (target === null) {
        if (FORBIDDEN_PACKAGES.has(packageName(id))) found.push([...chain, id].join(" → "));
        continue;
      }
      if (FORBIDDEN_FILES.has(target)) {
        found.push([...chain, shown(target)].join(" → "));
        continue;
      }
      if (seen.has(target)) continue;
      seen.add(target);
      queue.push({ file: target, chain: [...chain, shown(target)] });
    }
  }
  return found;
}

test("the import walker sees value imports and skips type-only ones", () => {
  assert.equal(isTypeOnly("type { Content }"), true);
  assert.equal(isTypeOnly("{ type Content, type Theme }"), true);
  assert.equal(isTypeOnly("{ type Content, parseContent }"), false);
  assert.equal(isTypeOnly("{ parseContent }"), false);
  assert.equal(isTypeOnly("z"), false);
  assert.ok(FORBIDDEN_FILES.has(resolveProjectFile(join(LIB, "x.ts"), "./schema") ?? ""));
  assert.ok(FORBIDDEN_FILES.has(resolveProjectFile(join(ADMIN, "x.tsx"), "@/lib/readers") ?? ""));
});

test("no editor file or editor-side lib reaches zod, the content readers or a schema value", () => {
  const entries = editorEntryFiles();
  assert.ok(entries.some((file) => file.endsWith("editor-shell.tsx")), "the walk starts at the editor's own files");
  assert.ok(entries.some((file) => file.endsWith("section-ops.ts")), "and at the editor-side libs");
  const reaches = entries.flatMap(forbiddenReaches);
  assert.deepEqual([...new Set(reaches)], []);
});

test("no raw JSON form is left in the editor: nothing under src/app/admin parses a textarea's text", () => {
  const offenders = listSourceFiles(ADMIN).filter((file) => {
    const source = stripComments(readFileSync(file, "utf8"));
    return /JSON\.parse\(/.test(source) && /<textarea/.test(source);
  });
  assert.deepEqual(offenders.map((file) => shown(file)), []);
});

test("a section type without a field spec gets the Greek notice, never a key/value or JSON form", () => {
  assert.equal(UNKNOWN_SECTION_NOTICE, "Αυτός ο τύπος ενότητας δεν επεξεργάζεται από εδώ.");
  const props = { title: "Τίτλος", items: [{ a: 1 }] };
  const html = renderToStaticMarkup(createElement(SectionPropsEditor, { type: "no-such-section", props, onChange: () => {} }));
  assert.equal(html, `<p class="field-desc">${UNKNOWN_SECTION_NOTICE}</p>`);
  assert.equal(existsSync(join(ADMIN, "props-editor.tsx")), false, "the generic props form is gone");
});
