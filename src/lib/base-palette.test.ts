import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BASE_PALETTE } from "@/lib/base-palette";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const css = fs.readFileSync(path.join(repoRoot, "src", "app", "globals.css"), "utf8");

/**
 * Only `:root { ... }`'s own declarations — not `@theme inline`'s block
 * above it, which aliases these under a `--color-*`/`--font-*`/`--radius-*`
 * prefix for Tailwind's own consumption (e.g. `--color-background: var(
 * --background);`) and is never what a `theme.tokens` override targets.
 */
function declaredRootTokens(cssText: string): Map<string, string> {
  const rootBlock = /:root\s*\{([^}]*)\}/.exec(cssText);
  assert.ok(rootBlock, "globals.css has no :root { ... } block to check against");
  const declared = new Map<string, string>();
  const declaration = /--([a-zA-Z0-9-]+):\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(rootBlock[1]))) {
    declared.set(match[1], match[2].trim());
  }
  return declared;
}

test("BASE_PALETTE matches every custom property globals.css's :root actually declares", () => {
  const declared = declaredRootTokens(css);

  const missingFromMirror = [...declared.keys()].filter((name) => !(name in BASE_PALETTE));
  assert.deepEqual(missingFromMirror, [], "globals.css declares tokens base-palette.ts has no entry for");

  for (const [name, mirrored] of Object.entries(BASE_PALETTE)) {
    assert.equal(declared.get(name), mirrored, `base-palette.ts's --${name} has drifted from globals.css`);
  }
});
