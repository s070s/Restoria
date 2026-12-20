/**
 * Write `src/generated/fonts.ts` from `content/content.json`'s `theme.fonts`
 * (engine-doctor-parity spec §3.1, p17-34).
 *
 *   npm run generate-fonts
 *
 * Runs as `predev` and `prebuild`, so `npm run dev` and `npm run build` cover
 * it. `next/font` only accepts literal loader calls at module scope, so the
 * fonts a client picks cannot be read at run time — this script turns
 * `theme.fonts` into a module of literal calls that
 * `src/app/[locale]/layout.tsx` and `src/app/(control-plane)/admin/preview/layout.tsx` import
 * their `fontClassNames` from. What is generated for which font source, and why
 * an empty `theme.fonts` becomes `export * from "@/app/fonts"`, is
 * `src/lib/fonts-codegen.ts`'s header.
 *
 * The output is gitignored build output, like `src/generated/media-dimensions.json`,
 * and is only rewritten when its text changes, so a dev server that is already
 * running is not asked to recompile for nothing. A font change needs this script
 * to run again — `npm run dev` picks it up on restart, and `/admin/preview`
 * shows a draft's font change only after publish, because the preview imports the
 * same generated file (docs/developer/DEVELOPER-GUIDE/ §10).
 *
 * Runs through tsx, not bare node, so it can import the schema and the codegen.
 * `scripts/ensure-generated-fonts.mjs` (plain node) covers `postinstall` and
 * `pretest`, where only the empty-fonts re-export is needed.
 *
 * A site whose editor stored its Google fonts (`content/fonts/fonts.json` and
 * the woff2 files beside it, `src/lib/stored-fonts.ts`, plan 39 A4) gets
 * `next/font/local` calls on those files: its build never asks Google for
 * them. A font the list lacks (or whose file is missing) still comes from
 * Google, with a WARNING naming it.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { fontsModule, GENERATED_FONTS_FILE } from "../src/lib/fonts-codegen.ts";
import { parseContent } from "../src/lib/schema.ts";
import {
  nextMetricsKey,
  parseStoredFontsList,
  STORED_FONTS_FOLDER,
  STORED_FONTS_LIST,
  storedFontLookup,
} from "../src/lib/stored-fonts.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentPath = join(root, "content", "content.json");
const dest = join(root, ...GENERATED_FONTS_FILE.split("/"));
const storedFolder = join(root, ...STORED_FONTS_FOLDER.split("/"));

/**
 * The subsets each Google family offers, read from Next's own font metadata
 * (the file `next/font/google` validates every call against) — so a family
 * without a Greek subset, which is most of them, is asked for the subsets it has
 * instead of failing the build. Returns `undefined` when that file is not where
 * this Next version keeps it: the codegen then requests `latin` and `greek` for
 * every family and next's own validation takes over.
 */
function googleSubsets() {
  try {
    const metadataPath = createRequire(import.meta.url).resolve(
      "next/dist/compiled/@next/font/dist/google/font-data.json",
    );
    const families = JSON.parse(readFileSync(metadataPath, "utf8"));
    return (family) => (Object.hasOwn(families, family) ? families[family]?.subsets : undefined);
  } catch {
    return undefined;
  }
}

/**
 * Whether a family is a serif in Next's font metrics (the file `next/font/google` measures its fallback with):
 * a stored serif's fallback is then measured against Times New Roman too. Every family counts as a sans-serif
 * when that file is not where this Next version keeps it.
 */
function serifFamilies() {
  try {
    const metricsPath = createRequire(import.meta.url).resolve("next/dist/server/capsize-font-metrics.json");
    const metrics = JSON.parse(readFileSync(metricsPath, "utf8"));
    return (family) => metrics[nextMetricsKey(family)]?.category === "serif";
  } catch {
    return () => false;
  }
}

/** The site's stored fonts (`content/fonts/fonts.json`), or `undefined` when it stores none. */
function storedFonts() {
  const listPath = join(storedFolder, STORED_FONTS_LIST);
  if (!existsSync(listPath)) return undefined;
  let list = null;
  try {
    list = parseStoredFontsList(JSON.parse(readFileSync(listPath, "utf8")));
  } catch {
    list = null;
  }
  if (list === null) {
    console.warn(`generate-fonts: WARNING ${STORED_FONTS_FOLDER}/${STORED_FONTS_LIST} is not a list of fonts — every font comes from Google.`);
    return undefined;
  }
  return storedFontLookup(list, (file) => existsSync(join(storedFolder, file)), serifFamilies());
}

const content = parseContent(JSON.parse(readFileSync(contentPath, "utf8")));

let generated;
try {
  generated = fontsModule(content.theme.fonts, googleSubsets(), storedFonts());
} catch (error) {
  console.error(`generate-fonts: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

const previous = existsSync(dest) ? readFileSync(dest, "utf8") : null;
if (previous !== generated.source) {
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, generated.source);
}

console.log(
  `generate-fonts: ${previous === generated.source ? "unchanged" : "wrote"} ${GENERATED_FONTS_FILE} — ` +
    generated.summary.join("; "),
);
for (const warning of generated.warnings) console.warn(`generate-fonts: WARNING ${warning}`);
