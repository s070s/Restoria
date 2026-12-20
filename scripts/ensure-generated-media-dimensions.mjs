/**
 * Create `src/generated/media-dimensions.json` as `{}` when it is absent —
 * nothing else, no decoding, no dependencies.
 *
 * That file is gitignored build output (`scripts/optimize-media.mjs` writes
 * the real one as a byproduct of `prebuild`), but `src/lib/media-dimensions.ts`
 * imports it statically, so it must exist before `tsc`, `npm test` or
 * `next build` resolve that import. This runs as `postinstall` (so a fresh
 * clone is usable straight after `npm ci`, before its first build) and as
 * `pretest`. A build immediately overwrites the `{}` with the real sizes.
 *
 * Plain `node`, not `tsx`: `postinstall` must never fail on a tree where dev
 * dependencies were skipped, and a failed postinstall fails the whole install.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Must match GENERATED_MEDIA_DIMENSIONS_FILE in src/lib/media-optimize.ts —
// spelled out because plain `node` cannot import a .ts module. A wrong path
// here fails `npx tsc --noEmit` on the next fresh clone, loudly.
const GENERATED_FILE = "src/generated/media-dimensions.json";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, ...GENERATED_FILE.split("/"));

if (existsSync(dest)) {
  console.log(`ensure-generated-media-dimensions: ${GENERATED_FILE} already exists`);
} else {
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, "{}\n");
  console.log(`ensure-generated-media-dimensions: created ${GENERATED_FILE} as {}`);
}
