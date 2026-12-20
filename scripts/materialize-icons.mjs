/**
 * Copy the site's own browser icons — `content.json`'s `identity.icons` — to the
 * fixed file names Next's app-dir metadata convention reads, in `src/app/`
 * (engine-doctor-parity spec §3.9, p17-36):
 *
 *   identity.icons.icon      → src/app/icon.<ext>       (svg / png)
 *   identity.icons.appleIcon → src/app/apple-icon.<ext> (png)
 *   identity.icons.favicon   → src/app/favicon.ico
 *
 *   npm run materialize-icons
 *
 * Runs as `prebuild`, so `npm run build` covers it. Next then emits the matching
 * `<link>` tags and serves `/favicon.ico` from the client's own file — no layout
 * change. Which slot may hold which extension, and why a copy rather than
 * `metadata.icons`, is `src/lib/icon-files.ts`'s header.
 *
 * `identity.icons: null` touches nothing, so a site with no icons of its own
 * keeps the template's `src/app/favicon.ico` byte-for-byte; so does a
 * slot that is `null`. The copy is idempotent (`copyFileSync` only when the
 * bytes differ). Nothing commits the copies. A site repository keeps the
 * `src/app/` icons it already holds (the template's after «Αναβάθμιση
 * μηχανής…», which restores only `content/` and `public/images/`), so a build
 * leaves them modified in its working tree. The editor resets its working copy
 * after every run. In a copy made by hand, restore them before a commit
 * (`git restore src/app/`, plus `git clean -f -- "src/app/icon.*"
 * "src/app/apple-icon.*"` when an extension changed). AUD-08-a-002.
 * When a slot's extension changes (svg → png) the old `icon.svg` is removed,
 * so one `icon.*` is left.
 *
 * Nothing here fails the build: a source file missing from `content/media/`
 * (a restore of an older version can leave one) or a value that is not a usable
 * icon path is a WARNING and that slot is skipped — the same call
 * `optimize-media.mjs` makes for a missing image. `content/media/` is only ever
 * read.
 *
 * Runs through tsx, not bare node, so it can import the schema and the planner.
 */
import { copyFileSync, existsSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { planIconFiles } from "../src/lib/icon-files.ts";
import { parseContent } from "../src/lib/schema.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const contentPath = join(root, "content", "content.json");
const abs = (rel) => join(root, ...rel.split("/"));
const isFile = (path) => existsSync(path) && statSync(path).isFile();

const content = parseContent(JSON.parse(readFileSync(contentPath, "utf8")));
const plan = planIconFiles(content.identity.icons);

for (const note of plan.notes) console.log(`materialize-icons: ${note}`);
for (const warning of plan.warnings) console.warn(`materialize-icons: WARNING ${warning}`);

for (const file of plan.files) {
  const from = abs(file.from);
  if (!isFile(from)) {
    console.warn(`materialize-icons: WARNING ${file.from} (identity.icons.${file.slot}) has no file — skipped`);
    continue;
  }

  const to = abs(file.to);
  const bytes = readFileSync(from);
  if (isFile(to) && readFileSync(to).equals(bytes)) {
    console.log(`materialize-icons: ${file.to} already matches ${file.from}`);
  } else {
    copyFileSync(from, to);
    console.log(`materialize-icons: ${file.from} -> ${file.to}`);
  }

  for (const stale of file.stale) {
    if (existsSync(abs(stale))) {
      rmSync(abs(stale), { force: true });
      console.log(`materialize-icons: removed stale ${stale}`);
    }
  }
}
