/**
 * The quickstart libraries stay out of the sites and of every browser bundle (RS-QUICKSTART-FILE, plan D2, §4.3):
 * nothing outside `src/app/(control-plane)` (and nothing in `scripts/`) reaches a quickstart module or one of the
 * libraries, no `"use client"` file does either (it may use only the contract's types and constants, the copy and the
 * browser wrapper), and the libraries are dev dependencies, never runtime ones. "Reaches" follows the imports
 * transitively: a file that imports a harmless module which imports a quickstart module is as guilty as the module.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { describe, it } from "node:test";

const SRC = resolve("src");
const SCRIPTS = resolve("scripts");
const CONTROL_PLANE = join(SRC, "app", "(control-plane)");
const LIBRARIES = ["fast-xml-parser", "yaml", "smol-toml", "pdf-lib", "@pdf-lib/fontkit", "xlsx", "dejavu-fonts-ttf"];

/**
 * Quickstart modules a browser file may import: the contract, the screens' copy, the fetch wrapper and the screens
 * themselves, the folder import's rules and its part of the import dialog (their own imports are walked in turn, so a
 * screen that reached a server module would still be named).
 */
const BROWSER_SAFE = ["quickstart-types", "quickstart-copy", "quickstart-api", "quickstart-panel", "quickstart-dialogs", "quickstart-site-dialogs", "quickstart-batch"];

/**
 * Files outside the control plane that may reach quickstart modules, each with its reason. The editor's e2e script
 * loads the quickstart modules for its «Γρήγορη έναρξη» step through a generated `.mts` helper that `tsx` runs: a
 * Node script of the Owner's machine, never part of a site or a bundle. The fleet-size simulation (RS-SCALE-01) calls
 * the editor's own server functions, which reach the quickstart modules; it is a Restoria-only script too.
 */
const ALLOWED_OUTSIDE = new Set(["scripts/e2e-editor.mjs", "scripts/scale-fleet.mjs"]);

const CODE_FILE = /\.(ts|tsx|mts|mjs|js)$/;

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const sourceFiles = [...walk(SRC), ...walk(SCRIPTS)].filter((file) => CODE_FILE.test(file) && !/\.test\.(ts|tsx|mts)$/.test(file));
const shortName = (file: string) => relative(process.cwd(), file).split(sep).join("/");

/** Every module specifier a file imports, requires or dynamically imports; a type-only import or export brings no code and is left out. */
function specifiers(code: string): string[] {
  const withoutTypes = code.replace(/^\s*(?:import|export)\s+type\s[^;]*?from\s*["'][^"']+["'];?/gm, "");
  const found = [...withoutTypes.matchAll(/(?:from|import|require)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1]);
  return found;
}

const isLibrary = (specifier: string): boolean => LIBRARIES.some((name) => specifier === name || specifier.startsWith(`${name}/`));
/** A quickstart code module, with or without an extension; the English dictionaries (`ui-text/en/quickstart-*`) are plain text tables, not code. */
const isQuickstartModule = (specifier: string): boolean => /(^|\/)quickstart-[\w-]+(\.(ts|tsx|mts|mjs|js))?$/.test(specifier) && !specifier.includes("/en/");
const moduleName = (specifier: string): string => (specifier.split("/").pop() ?? "").replace(/\.(ts|tsx|mts|mjs|js)$/, "");

const IMPORT_SUFFIXES = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.tsx"];

/** The file a relative or `@/` specifier names, or `null` (a package, or a file that is not there). */
function resolveImport(fromFile: string, specifier: string): string | null {
  const base = specifier.startsWith("@/") ? join(SRC, specifier.slice(2)) : specifier.startsWith(".") ? resolve(dirname(fromFile), specifier) : null;
  if (base === null) return null;
  for (const suffix of IMPORT_SUFFIXES) {
    const candidate = `${base}${suffix}`;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const contents = new Map<string, string>();
function contentOf(file: string): string {
  let code = contents.get(file);
  if (code === undefined) {
    code = readFileSync(file, "utf8");
    contents.set(file, code);
  }
  return code;
}

const isClientFile = (code: string): boolean => /^\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\n]*\n\s*)*["']use client["']/.test(code);

/**
 * What the roots reach by imports (the roots themselves included), each file once: `root -> a -> b imports specifier`
 * for every specifier `forbidden` names, the chain being the way the walk first came to the file.
 */
function offences(roots: readonly string[], forbidden: (specifier: string) => boolean, notEntered: ReadonlySet<string> = new Set()): string[] {
  const found: string[] = [];
  const parent = new Map<string, string | null>(roots.map((root) => [root, null]));
  const queue = [...roots];
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const specifier of specifiers(contentOf(file))) {
      if (forbidden(specifier)) {
        const chain: string[] = [];
        for (let at: string | null = file; at !== null; at = parent.get(at) ?? null) chain.unshift(shortName(at));
        found.push(`${chain.join(" -> ")} imports ${specifier}`);
      }
      const next = resolveImport(file, specifier);
      if (next && CODE_FILE.test(next) && !parent.has(next) && !notEntered.has(shortName(next))) {
        parent.set(next, file);
        queue.push(next);
      }
    }
  }
  return found;
}

describe("quickstart isolation", () => {
  it("no file outside the control plane (nor any script) reaches a quickstart module or one of the libraries", () => {
    const roots = sourceFiles.filter((file) => !file.startsWith(CONTROL_PLANE) && !ALLOWED_OUTSIDE.has(shortName(file)));
    // An allowed file is not entered either when another script imports it (the reload measure reuses the e2e's helpers).
    assert.deepEqual(offences(roots, (specifier) => isLibrary(specifier) || isQuickstartModule(specifier), ALLOWED_OUTSIDE), []);
  });

  it("no \"use client\" file reaches a library or a server quickstart module", () => {
    const roots = sourceFiles.filter((file) => isClientFile(contentOf(file)));
    assert.ok(roots.length > 20, "the walk finds the client files");
    assert.deepEqual(offences(roots, (specifier) => isLibrary(specifier) || (isQuickstartModule(specifier) && !BROWSER_SAFE.includes(moduleName(specifier)))), []);
  });

  it("the allowed outside files are exactly the ones named, and each exists or is not needed yet", () => {
    for (const name of ALLOWED_OUTSIDE) assert.ok(name.startsWith("scripts/") && !name.includes("*"), name);
    assert.equal(ALLOWED_OUTSIDE.size, 2);
  });

  it("the libraries are dev dependencies only", () => {
    const manifest = JSON.parse(readFileSync(resolve("package.json"), "utf8")) as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
    for (const name of LIBRARIES) {
      assert.ok(manifest.devDependencies?.[name], `${name} is a dev dependency`);
      assert.ok(!manifest.dependencies?.[name], `${name} is not a runtime dependency`);
    }
  });

  it("the walk sees the quickstart files and the scripts themselves (the test is not vacuous)", () => {
    assert.ok(sourceFiles.some((file) => file.startsWith(CONTROL_PLANE) && /quickstart-model\.ts$/.test(file)));
    assert.ok(sourceFiles.some((file) => file.startsWith(SCRIPTS)));
    assert.ok(sourceFiles.length > 200);
  });

  it("the specifier reader finds from, dynamic import and require forms, and a quickstart module with or without an extension", () => {
    assert.deepEqual(specifiers('import type { A } from "xlsx";\nexport type { B } from "./quickstart-model";\n'), []);
    assert.deepEqual(specifiers('import a from "yaml";\nconst b = await import("smol-toml");\nconst c = require("xlsx");\nexport * from "./quickstart-read";'), ["yaml", "smol-toml", "xlsx", "./quickstart-read"]);
    for (const specifier of ["./quickstart-read", "./quickstart-read.ts", "@/app/(control-plane)/restoria/lib/quickstart-model.mjs", "../quickstart-xml.tsx"]) assert.equal(isQuickstartModule(specifier), true, specifier);
    for (const specifier of ["@/lib/ui-text/en/quickstart-formats", "./quickstart", "./not-quickstart-x/y"]) assert.equal(isQuickstartModule(specifier), false, specifier);
    assert.equal(moduleName("./quickstart-types.ts"), "quickstart-types");
  });

  it("the walk follows imports transitively: a harmless file that imports a quickstart module is found through its importer", () => {
    // `quickstart-api.ts` is browser-safe and a client file may import it; if it imported a server module the second test would name the chain.
    const chain = offences([join(CONTROL_PLANE, "restoria", "lib", "quickstart-read.ts")], (specifier) => isLibrary(specifier));
    assert.ok(chain.some((line) => line.includes("quickstart-read.ts -> ") && line.includes("quickstart-nested.ts")), "a library is found two files away (read -> formats -> nested -> yaml)");
  });

  it("resolveImport reads the @/ alias and an extension or none", () => {
    const from = join(CONTROL_PLANE, "restoria", "lib", "quickstart-read.ts");
    assert.equal(shortName(resolveImport(from, "./quickstart-model") ?? ""), "src/app/(control-plane)/restoria/lib/quickstart-model.ts");
    assert.equal(shortName(resolveImport(from, "./quickstart-model.ts") ?? ""), "src/app/(control-plane)/restoria/lib/quickstart-model.ts");
    assert.equal(shortName(resolveImport(from, "@/lib/ui-text/en/quickstart-formats") ?? ""), "src/lib/ui-text/en/quickstart-formats.ts");
    assert.equal(resolveImport(from, "yaml"), null);
  });
});
