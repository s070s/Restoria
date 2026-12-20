import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Toaster } from "@/components/ui/sonner";

/**
 * Plan 30 p30-07: the toast library loads only on a page with a form that shows toasts. The site shell mounts
 * `Toaster` on every page, but it draws nothing until a form calls `useToasterArea()`; a form that called `toast()`
 * without asking would send its answer into a toast area that never loaded.
 */

const SOURCE_ROOT = "src";
const TOAST_IMPORT = /import\s*\{[^}]*\btoast\b[^}]*\}\s*from\s*["'](?:sonner|@\/components\/ui\/sonner)["']/;
/** A static import of the library's own `toast`: it would put a second copy of the library into the importing file's chunk. */
const STATIC_LIBRARY_TOAST_IMPORT = /import\s*\{[^}]*\btoast\b[^}]*\}\s*from\s*["']sonner["']/;

/** Every .ts/.tsx source file under `dir`, tests left out. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    const isSource = /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.");
    return isSource ? [path] : [];
  });
}

test("the toast area draws nothing on the server or before a form asks for it", () => {
  assert.equal(renderToStaticMarkup(createElement(Toaster, { theme: "dark", position: "bottom-center" })), "");
});

test("every file that shows a toast asks for the toast area first", () => {
  const toastFiles = sourceFiles(SOURCE_ROOT).filter((file) => TOAST_IMPORT.test(readFileSync(file, "utf8")));
  assert.ok(toastFiles.length >= 1, "the contact form shows toasts, so the check is not empty");
  for (const file of toastFiles) {
    assert.match(readFileSync(file, "utf8"), /\buseToasterArea\(\)/, `${file} imports toast but never calls useToasterArea()`);
  }
});

test("no file imports the library's toast statically: toasts go through the lazy wrapper, which loads the toast area's own chunk, so the library is downloaded once", () => {
  const staticImporters = sourceFiles(SOURCE_ROOT).filter((file) => STATIC_LIBRARY_TOAST_IMPORT.test(readFileSync(file, "utf8")));
  assert.deepEqual(staticImporters, []);
});

test("the site shell no longer loads the toast area itself", () => {
  const shell = readFileSync(join(SOURCE_ROOT, "components", "layout", "site-shell.tsx"), "utf8");
  assert.match(shell, /from "@\/components\/ui\/sonner"/, "the shell mounts the on-demand wrapper");
  assert.doesNotMatch(shell, /from "sonner"|sonner-toaster/, "never the library itself");
});
