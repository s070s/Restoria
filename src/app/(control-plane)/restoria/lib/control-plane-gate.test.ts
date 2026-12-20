import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { test } from "node:test";

/**
 * Every way into the control plane checks the gate itself (plan 34, DESIGN §2.1/§3.3, package B3). A layout
 * that hides its children stops neither their rendering nor their RSC payload (Next 16 authentication guide),
 * and a Server Action is a public POST endpoint whatever page rendered it, so the rule is per file, and read
 * from the source here:
 *
 * - every `page.tsx` starts each exported function (the page, `generateMetadata`) with
 *   `await requireControlPlane()`, before it reads anything;
 * - every `route.ts` handler starts with `const denied = guard(request, "read" | "write"); if (denied) return
 *   denied;` — `"read"` for GET, `"write"` for every other method — and the file is `force-dynamic`;
 * - no file has a `"use server"` directive, at the top or inline: there is no Server Action to guard;
 * - no `"use client"` file reaches, through its runtime imports (type-only ones are erased), `lib/sites` or any
 *   other module that touches the disk or the request: a Node built-in or `next/headers`.
 */

const SRC = resolve("src");
const CP = join(SRC, "app", "(control-plane)");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const cpFiles = walk(CP).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
const shortName = (file: string) => relative(SRC, file).split(sep).join("/");
const read = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");

/** `code` without its comments (strings kept, so `"http://…"` is not a comment). */
function withoutComments(code: string): string {
  let out = "";
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      out += code.slice(i, j + 1);
      i = j;
    } else if (c === "/" && code[i + 1] === "/") {
      while (i < code.length && code[i] !== "\n") i++;
      out += "\n";
    } else if (c === "/" && code[i + 1] === "*") {
      const end = code.indexOf("*/", i + 2);
      i = end < 0 ? code.length : end + 1;
    } else {
      out += c;
    }
  }
  return out;
}

/** The file's directive (`"use client"` / `"use server"`), when its first statement is one. */
function directive(code: string): string | null {
  return /^\s*["'](use client|use server)["']/.exec(withoutComments(code))?.[1] ?? null;
}

/** The first `count` statements of the body that starts at `code[open] === "{"` (split at top-level `;`). */
function firstStatements(code: string, open: number, count: number): string[] {
  const statements: string[] = [];
  let depth = 0;
  let start = open + 1;
  for (let i = open + 1; i < code.length && statements.length < count; i++) {
    const c = code[i];
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < code.length && code[j] !== c) j += code[j] === "\\" ? 2 : 1;
      i = j;
    } else if ("({[".includes(c)) depth++;
    else if (")}]".includes(c)) {
      if (depth === 0) break;
      depth--;
    } else if (c === ";" && depth === 0) {
      statements.push(code.slice(start, i).replace(/\s+/g, " ").trim());
      start = i + 1;
    }
  }
  return statements;
}

interface ExportedFunction {
  name: string;
  statements: string[];
}

/** Every `export [default] [async] function NAME(…) … {` of `code`, with the first `count` statements of its body. */
function exportedFunctions(source: string, count: number): ExportedFunction[] {
  const code = withoutComments(source);
  const found: ExportedFunction[] = [];
  for (const match of code.matchAll(/export\s+(?:default\s+)?(?:async\s+)?function\s+(\w+)\s*\(/g)) {
    let i = (match.index ?? 0) + match[0].length;
    for (let depth = 1; depth > 0 && i < code.length; i++) {
      if (code[i] === "(") depth++;
      else if (code[i] === ")") depth--;
    }
    // A return type may hold braces inside <…> or (…); the body is the first "{" outside them.
    let nest = 0;
    while (i < code.length && !(code[i] === "{" && nest === 0)) {
      if ("<([{".includes(code[i])) nest++;
      else if (">)]}".includes(code[i])) nest--;
      i++;
    }
    found.push({ name: match[1], statements: firstStatements(code, i, count) });
  }
  return found;
}

interface ImportRef {
  specifier: string;
  typeOnly: boolean;
}

/** The module specifiers `code` imports or re-exports, and whether each import is erased (type-only). */
function importsOf(source: string): ImportRef[] {
  const code = withoutComments(source);
  const refs: ImportRef[] = [];
  for (const m of code.matchAll(/(?:^|[\n;])\s*(import|export)\s+(type\s+)?([^;]*?)\s+from\s*["']([^"']+)["']/g)) {
    const clause = m[3].trim();
    const named = /^\{([\s\S]*)\}$/.exec(clause);
    const everyNameIsType = named !== null && named[1].split(",").every((part) => !part.trim() || /^type\s/.test(part.trim()));
    refs.push({ specifier: m[4], typeOnly: Boolean(m[2]) || everyNameIsType });
  }
  for (const m of code.matchAll(/(?:^|[\n;])\s*import\s*["']([^"']+)["']/g)) refs.push({ specifier: m[1], typeOnly: false });
  for (const m of code.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) refs.push({ specifier: m[1], typeOnly: false });
  return refs;
}

/** A source file for `specifier` imported from `from`, when it is one of ours (`@/…` or relative); else `null`. */
function resolveOwn(specifier: string, from: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(dirname(from), specifier);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** A module no browser bundle may load: a Node built-in, or `next/headers` (the request, on the server). */
function isServerOnly(specifier: string): boolean {
  return /^node:/.test(specifier) || /^(fs|path|os|url|crypto|child_process)(\/|$)/.test(specifier) || specifier === "next/headers";
}

/**
 * The chain of runtime imports from `entry` to the first server-only module it reaches, or `null`. Our own
 * modules are followed (TypeScript and plain JS alike; JSON and CSS carry no imports).
 */
function serverOnlyChain(entry: string): string[] | null {
  const seen = new Set<string>([entry]);
  const queue: string[][] = [[entry]];
  while (queue.length > 0) {
    const chain = queue.shift()!;
    const file = chain[chain.length - 1];
    if (!/\.(tsx?|mjs|js)$/.test(file)) continue;
    for (const ref of importsOf(readFileSync(file, "utf8"))) {
      if (ref.typeOnly) continue;
      if (isServerOnly(ref.specifier)) return [...chain.map(shortName), ref.specifier];
      const next = resolveOwn(ref.specifier, file);
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push([...chain, next]);
      }
    }
  }
  return null;
}

test("the source readers see what the gate rules need (checked on a sample)", () => {
  const sample = [
    '"use client";',
    "// import { x } from \"node:fs\";",
    'import type { A } from "./lib/sites";',
    'import { type B, type C } from "./lib/sites";',
    'import D, { type E } from "./runtime-a";',
    'import { F } from "./runtime-b";',
    'export { G } from "./runtime-c";',
    'import "./side-effect";',
    'const lazy = () => import("./lazy");',
    "export default async function Page({ params }: { params: Promise<{ slug: string }> }): Promise<Array<{ a: 1 }>> {",
    '  await requireControlPlane(); const url = "http://x/;y"; return url;',
    "}",
  ].join("\n");
  assert.equal(directive(sample), "use client");
  assert.deepEqual(
    importsOf(sample).map((ref) => `${ref.specifier}${ref.typeOnly ? " (type)" : ""}`),
    ["./lib/sites (type)", "./lib/sites (type)", "./runtime-a", "./runtime-b", "./runtime-c", "./side-effect", "./lazy"],
  );
  assert.deepEqual(exportedFunctions(sample, 3), [
    { name: "Page", statements: ["await requireControlPlane()", 'const url = "http://x/;y"', "return url"] },
  ]);
  assert.equal(directive('/** doc */\n"use server";\nexport async function a() {}'), "use server");
  assert.equal(directive("import x from 'y';\n\"use client\";"), null);
});

test("every control-plane page checks the gate before it reads anything", () => {
  const pages = cpFiles.filter((file) => file.endsWith(`${sep}page.tsx`));
  assert.ok(pages.length >= 3, `found only ${pages.length} pages`);
  for (const page of pages) {
    const functions = exportedFunctions(read(page), 1);
    assert.ok(functions.length > 0, `${shortName(page)} exports no page function`);
    for (const fn of functions) {
      assert.deepEqual(fn.statements, ["await requireControlPlane()"], `${shortName(page)}: ${fn.name} must start with await requireControlPlane()`);
    }
  }
});

test("every control-plane Route Handler runs guard() first, as a read for GET and a write otherwise", () => {
  const routes = cpFiles.filter((file) => file.endsWith(`${sep}route.ts`));
  assert.ok(routes.length >= 9, `found only ${routes.length} route files`);
  let handlers = 0;
  for (const route of routes) {
    const code = read(route);
    assert.match(code, /export const dynamic = "force-dynamic";/, `${shortName(route)} must be force-dynamic`);
    assert.doesNotMatch(withoutComments(code), /export\s+const\s+(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)\b/, `${shortName(route)}: handlers are functions`);
    for (const fn of exportedFunctions(code, 2)) {
      assert.match(fn.name, /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/, `${shortName(route)} exports ${fn.name}`);
      const kind = fn.name === "GET" || fn.name === "HEAD" ? "read" : "write";
      assert.deepEqual(
        fn.statements,
        [`const denied = guard(request, "${kind}")`, "if (denied) return denied"],
        `${shortName(route)}: ${fn.name} must start with the ${kind} guard`,
      );
      handlers++;
    }
  }
  assert.ok(handlers >= 12, `found only ${handlers} handlers`);
});

test("no control-plane file is a Server Action: no \"use server\" directive, at the top or inline", () => {
  // UXF-11 removed the last Server Action file (`intake/actions.ts`). A Server Action is a public POST endpoint, so a new one needs its gate and this rule changed on purpose.
  for (const file of cpFiles) {
    const found = withoutComments(read(file)).match(/["']use server["']/g) ?? [];
    assert.equal(found.length, 0, `${shortName(file)}: has a "use server" directive`);
  }
});

test("no control-plane client component reaches lib/sites, a Node built-in or the request headers", () => {
  const clientFiles = cpFiles.filter((file) => directive(read(file)) === "use client");
  assert.ok(clientFiles.length >= 3, `found only ${clientFiles.length} client components`);
  const names = clientFiles.map(shortName);
  for (const expected of ["components/sites-dashboard.tsx", "components/site-dialogs.tsx", "sites/[slug]/site-editor.tsx"]) {
    assert.ok(names.some((name) => name.endsWith(expected)), `${expected} is a client component`);
  }
  for (const file of clientFiles) {
    const chain = serverOnlyChain(file);
    assert.equal(chain, null, `${shortName(file)} reaches a server-only module: ${chain?.join(" → ")}`);
  }
});

test("the editor's preview frame is a control-plane page, and src/app/admin holds no route of its own (plan 62)", () => {
  // `(control-plane)` is what a client build leaves out, so this is what keeps the editor out of client sites.
  assert.ok(cpFiles.some((file) => shortName(file) === "app/(control-plane)/admin/preview/page.tsx"), "/admin/preview is not a control-plane page");
  const routeFile = /[\\/](page|layout|route|default|template|not-found|error|loading)\.tsx?$/;
  const adminRoutes = walk(join(SRC, "app", "admin")).filter((file) => routeFile.test(file));
  assert.deepEqual(adminRoutes.map(shortName), [], "a route file under src/app/admin would ship in client builds");
});

test("the rule has teeth: the server modules the pages use are server-only by that same check", () => {
  for (const name of ["sites.ts", "site-seeds.ts", "access-gate.ts", "route-guards.ts"]) {
    assert.ok(serverOnlyChain(join(CP, "restoria", "lib", name)), `lib/${name} should read as server-only`);
  }
});
