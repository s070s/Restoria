#!/usr/bin/env node
/**
 * Switch the working tree to one of the example documents (engine-doctor-parity
 * spec §4.1):
 *
 *   npm run use-example doctor
 *   node scripts/use-example.mjs doctor
 *
 * `content/examples/<name>.content.json` becomes `content/content.json` and
 * `content/examples/<name>/media/` becomes `content/media/` — the whole media
 * folder is replaced. The committed document IS the doctor example, so
 * `doctor` restores what is committed; the script stays for other examples
 * and for a fresh instance. It is also how a doctor instance starts:
 * the example is the fictional Papadopoulos practice, to be replaced with the
 * client's own content.
 *
 * It then regenerates `src/generated/fonts.ts` from the example's `theme.fonts`
 * (`scripts/generate-fonts.mjs`). `ensure-generated-fonts.mjs`, which `npm test`
 * runs first, never overwrites an existing file, so without this step the
 * module would keep the fonts of whichever document was built last.
 *
 * Nothing here is committed and nothing is asked: **uncommitted edits to
 * `content/` are lost.** Undo with the line this script prints (also in the
 * README). A build of the doctor example additionally changes the tracked
 * `src/app/favicon.ico` and adds `src/app/icon.*` and `src/app/apple-icon.*`
 * (`materialize-icons`, a `prebuild` step — this script does not run it), which
 * the undo line covers too.
 *
 * Plain node on purpose (no TypeScript imports): CI and the verification
 * sequence call it as `node scripts/use-example.mjs`, and `npx tsx` runs it the
 * same. The switch itself is exported (`switchToExample`) for the test in
 * `src/lib/use-example.test.ts`.
 */
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { listExamples } from "../src/lib/example-names.mjs";

/** The names of the examples under `content/examples/` — shared with the control plane's site seeds. */
export { listExamples };

/**
 * The line that puts the working tree back after `use-example` and, if it ran, a
 * build. `content/` is restored from git (the committed document and media)
 * and the example's untracked media removed; `src/app/favicon.ico` is the one
 * tracked file `materialize-icons` overwrites, and the icons it adds are
 * removed by name, so nothing else under `src/app/` is touched; the generated
 * fonts module goes back to what `content.json` says.
 */
export const UNDO_COMMAND =
  'git restore content/ src/app/favicon.ico && git clean -fd content/ && git clean -f -- "src/app/icon.*" "src/app/apple-icon.*" && npm run generate-fonts';

/** An example's name is a file-name stem: lower-case letters, digits and hyphens, so it cannot leave `content/examples/`. */
const NAME_PATTERN = /^[a-z0-9][a-z0-9-]*$/;

/** How many files lie under `dir`, recursively. */
function countFiles(dir) {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    count += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return count;
}

/**
 * Replace `<root>/content/content.json` and `<root>/content/media/` with an example's.
 *
 * The media folder is removed first and then filled from
 * `content/examples/<name>/media/` (an example with none gets an empty one).
 * `content/media/_index.json` must exist — `src/lib/content.ts` imports it
 * statically — so it is written as `{}` when the example does not carry its own.
 *
 * @param {string} root the repository root
 * @param {string} name an example's name, e.g. `doctor`
 * @returns {{ name: string, document: string, media: string, mediaFiles: number }}
 * @throws {Error} the name is not a valid example name, or no such example exists
 */
export function switchToExample(root, name) {
  if (typeof name !== "string" || !NAME_PATTERN.test(name)) {
    throw new Error(`"${name}" is not an example name (lower-case letters, digits and hyphens).`);
  }
  const available = listExamples(root);
  const documentFile = join(root, "content", "examples", `${name}.content.json`);
  if (!existsSync(documentFile)) {
    throw new Error(
      `there is no example "${name}" (content/examples/${name}.content.json). Available: ${available.join(", ") || "none"}.`,
    );
  }

  const mediaSource = join(root, "content", "examples", name, "media");
  const mediaTarget = join(root, "content", "media");
  rmSync(mediaTarget, { recursive: true, force: true });
  if (existsSync(mediaSource) && statSync(mediaSource).isDirectory()) {
    cpSync(mediaSource, mediaTarget, { recursive: true });
  } else {
    mkdirSync(mediaTarget, { recursive: true });
  }
  const mediaIndex = join(mediaTarget, "_index.json");
  if (!existsSync(mediaIndex)) writeFileSync(mediaIndex, "{}\n");

  copyFileSync(documentFile, join(root, "content", "content.json"));
  return {
    name,
    document: `content/examples/${name}.content.json`,
    media: `content/examples/${name}/media/`,
    mediaFiles: countFiles(mediaTarget),
  };
}

function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const name = process.argv[2];
  if (!name) {
    console.error(`usage: node scripts/use-example.mjs <name>   (examples: ${listExamples(root).join(", ") || "none"})`);
    process.exit(1);
  }

  let result;
  try {
    result = switchToExample(root, name);
  } catch (error) {
    console.error(`use-example: ${error.message}`);
    process.exit(1);
  }
  console.log(`use-example: content/content.json <- ${result.document}`);
  console.log(`use-example: content/media/ <- ${result.media} (${result.mediaFiles} files)`);

  // Through tsx: the generator imports the schema, a TypeScript module.
  const fonts = spawnSync(process.execPath, ["--import", "tsx", join("scripts", "generate-fonts.mjs")], {
    cwd: root,
    stdio: "inherit",
  });
  console.log(`use-example: undo with: ${UNDO_COMMAND}`);
  if (fonts.status !== 0) {
    console.error("use-example: generate-fonts failed, so src/generated/fonts.ts still holds the previous document's fonts.");
    process.exit(fonts.status ?? 1);
  }
}

// Run only when started as a script, not when a test imports `switchToExample`.
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
