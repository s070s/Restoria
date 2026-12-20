# Browser icons — `identity.icons`

`identity.icons: { icon, appleIcon, favicon } | null` (default `null`) names a client's own
browser icons as `content/media/` paths — `icon` (svg or png), `appleIcon` (png) and
`favicon` (ico); each is nullable on its own, so any subset is valid.

Set, the build serves the client's files as the site's icons (`/favicon.ico` included);
`null` keeps today's template `src/app/favicon.ico` byte-for-byte.

**How it is served.** `scripts/materialize-icons.mjs` runs at `prebuild` and copies each set
path to the fixed file name Next's app-dir metadata convention reads — `icon` →
`src/app/icon.<ext>`, `appleIcon` → `src/app/apple-icon.<ext>`, `favicon` →
`src/app/favicon.ico` — so the site gets the matching `<link>` tags and `/favicon.ico` is the
client's own file. `src/lib/icon-files.ts` is the tested plan: the extension follows the
source file (`icon` takes svg, png, ico, jpg or jpeg; `appleIcon` png, jpg or jpeg;
`favicon` ico only), and when it changes — `icon.svg` → `icon.png` — the old file is removed,
so one `icon.*` is left. The copy is a byte copy made only when the bytes differ. **Nothing commits the copies**: a
site repository keeps the `src/app/` icons it already holds (the template's after an
editor upgrade), so a build leaves them modified in its working tree; the editor resets its
working copy after every run. `null` — the whole object, or a single slot — copies nothing, so
`src/app/favicon.ico` stays the template's, byte-for-byte. A site that sets `icon` but not `favicon` keeps the template's icon at
`/favicon.ico`, so set all three for a client site.

The three values are ordinary `content/media/` references, so `audit-content` and the build's
missing-image placeholders cover the icon files with no extra code. Nothing here fails a build:
a slot whose file is missing from `content/media/`, or whose value is not a usable icon path
(not under `content/media/`, a `..` segment, an extension the slot does not take), is a
warning and that slot is skipped. Clearing `identity.icons` later copies nothing; the `src/app/` icons the repository
holds stay as they are (the template's on an editor-upgraded site).
