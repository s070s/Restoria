/**
 * The example documents the engine ships: one `content/examples/<name>.content.json` each. Two callers share
 * this list — `scripts/use-example.mjs` (plain `node`, switches the working tree to an example) and the control
 * plane's site seeds (`src/app/(control-plane)/restoria/lib/site-seeds.ts`, which copies one into a new local
 * site under `next dev`).
 *
 * Plain ESM with `node:` imports only, and no script side effects (no `main()`, no `import.meta.url`, no child
 * process), so a bare `node` run and a Next.js server bundle load it the same way. The control plane used to
 * import the whole script for this one function.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

/**
 * The names of the examples under `<root>/content/examples/` (one `<name>.content.json` each), sorted.
 *
 * @param {string} root the repository root
 * @returns {string[]}
 */
export function listExamples(root) {
  const dir = join(root, "content", "examples");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".content.json"))
    .map((file) => file.slice(0, -".content.json".length))
    .sort();
}
