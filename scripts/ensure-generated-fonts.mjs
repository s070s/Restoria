/**
 * Create `src/generated/fonts.ts` as a one-line re-export of `src/app/fonts.ts`
 * when it is absent — nothing else, no content read, no dependencies.
 *
 * That file is gitignored build output (`scripts/generate-fonts.mjs` writes the
 * real one from `content.json`'s `theme.fonts`, as `predev` and `prebuild`), but
 * `src/app/[locale]/layout.tsx` and `src/app/(control-plane)/admin/preview/layout.tsx`
 * import it statically, so it must exist before `tsc`, `npm test` or `next build` resolve
 * that import. This runs as `postinstall` (so a fresh clone is usable straight
 * after `npm ci`, before its first dev or build run) and as `pretest`. The
 * one-line re-export is exactly what a document with no `theme.fonts` gets, so
 * it is also the right placeholder; the next dev or build run replaces it when
 * the document sets fonts. An existing file is never touched.
 *
 * Plain `node`, not `tsx`: `postinstall` must never fail on a tree where dev
 * dependencies were skipped, and a failed postinstall fails the whole install.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Both literals must match src/lib/fonts-codegen.ts (GENERATED_FONTS_FILE and
// DEFAULT_FONTS_MODULE) — spelled out because plain `node` cannot import a .ts
// module. fonts-codegen.test.ts fails when they drift; a wrong path here would
// also fail `npx tsc --noEmit` on the next fresh clone, loudly.
const GENERATED_FILE = "src/generated/fonts.ts";
const EMPTY_FONTS_MODULE = "export * from \"@/app/fonts\";\n";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, ...GENERATED_FILE.split("/"));

if (existsSync(dest)) {
  console.log(`ensure-generated-fonts: ${GENERATED_FILE} already exists`);
} else {
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, EMPTY_FONTS_MODULE);
  console.log(`ensure-generated-fonts: created ${GENERATED_FILE} as a re-export of src/app/fonts.ts`);
}
