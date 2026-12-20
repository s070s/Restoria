# Build-time image optimization (plan 14 §4a.5) and `<ResponsiveImage>`

`scripts/optimize-media.mjs` (`npm run optimize-media`, runs automatically as
`prebuild`) does three things from `content/media/`, the one committed source of truth:
mirrors every file verbatim into `public/media/` (what `mediaUrl()` actually resolves
to — `content/media/` sits outside `public/`, so Next's static export never serves it
as-is); writes an AVIF (quality 60) and a webp file at every fixed width (400/800/1200/1600/2400px, capped at native
width — never upscaled — plus the native width itself when the source is narrower than 2400px)
for every `.jpg`/`.jpeg`/`.png`, into
`public/media-optimized/` (no same-format jpg/png copy: the original, mirrored by the first step, is the
fallback for a browser that reads neither format); and, for every `content/media/…` string `content.json`
references (any field — the shared definition is `collectMediaRefs` in
`src/lib/media-refs.ts`, the same one the editor's missing-media warning uses) that has no
file under `content/media/`, writes a labeled "Η εικόνα λείπει · Image missing"
placeholder image at that path under `public/media/` (a real raster of the type the
extension claims, rendered by sharp; `.svg` references get an SVG; only for images — a missing video or caption file gets none and is named in the WARNING, since a picture saved as `.mp4` or `.vtt` would pass for the file), runs it through the
variant job too, and prints a build WARNING naming each path (plan 15 §3.9 — a restore
of an older version is content-only, so it can reference an image deleted since; the
build ships a placeholder rather than a broken image, and never fails on one). A
reference that can't be placeholdered (traversal or other unsafe characters, an
unwritable path, or one that aliases a real mirrored file on a case-insensitive dev
filesystem) is named in that WARNING and left to 404. Both output directories are
gitignored, regenerated every build, never committed; `.svg` is mirrored but never
optimized — it's already resolution-independent. None of the three jobs ever modifies
`content/media/` itself — only reads from there.

So that a repeat build does not encode again, job 2 keeps each photo's finished variants in
`.next/cache/restoria-media/<key>/` (`scripts/media-cache.mjs`), where `<key>` is a hash of the
photo's bytes, the widths, the AVIF effort and the versions of sharp and its encoders. A hit copies
the stored files (the encoder's own bytes, so the output is the same as a cold build); a miss encodes
and stores; entries no photo uses any more are deleted. `MEDIA_CACHE_VERSION` in that file is bumped
when an encoder option changes without being part of the key. The last log line reads
`(C cached, E encoded)`.

Job 2 also writes `src/generated/media-dimensions.json` — `{"content/media/gallery/waiting-room.jpg":
{"width": 1200, "height": 800}, …}`, one entry per raster it decoded (placeholders
included), keys sorted with a trailing newline so an unchanged tree re-emits identical
bytes. Gitignored like the two output directories, rewritten on every run (`{}` when there
is nothing to decode), created as `{}` by `postinstall` on a fresh clone, and read by
exactly one module — `src/lib/media-dimensions.ts`, which `src/lib/readers.ts` binds into
`readers.mediaDimensions()`.

`src/components/shared/responsive-image.tsx`'s `<ResponsiveImage>` points at those
generated variants, and **every content image on the site goes through it** (only the small logo marks in the
header are plain `<img>`s) — there is no
`next/image` call site left (`images.unoptimized: true` in `next.config.ts` made it emit
a plain `<img>` with no `srcset`, which is precisely what this replaced). Given a
`content/media/...` `src`, the already-resolved `url` its caller got from
`readers.mediaUrl(src)`, and a known `width`, it renders a `<picture>` with an AVIF and a webp
`<source>`, each carrying a real `srcset`, and a plain `<img>` of the original file with no `srcset`
(only a browser that reads neither format ever uses it). It takes `url` as a
prop rather than resolving it: no component may import `@/lib/content` (the readers
factory is the content seam), which is what lets the editor's live preview mount this same
component against a draft. Its `fill` mode reproduces `next/image`'s own inline style
exactly, so the swap moved nothing on the page.

It degrades to a plain, single-source `<img>` in three cases, none of them an error: an
`.svg` (already resolution-independent, never optimized); a raster whose intrinsic width
nothing has recorded; and a `url` that is not that path's own published file — the
editor's `blob:` override of a freshly cropped image, whose bytes have no variants yet and whose
published variants would be the *previous* image — or a file of the local editor's
workspace site (below).

**Where `readers.mediaUrl` points (plan 34).** `mediaUrlWith(overrides, path, bases)`
(`src/lib/content-resolve.ts`) decides every media URL, in this order: an override
(`mediaOverrides`, the preview's `blob:` URLs) wins; a site-root path (`/images/…`, a file
under `public/`) is `publicBase` + the path without its leading `/`, or the path as written
(a value with a backslash or a control character anywhere is no site-root path: a browser
drops tab, CR and LF, so `/<TAB>/host/x` would load another site; it stays below `/media/`);
a `content/media/…` path is `mediaBase` + the part after `content/media/`, or the
`/media/…` mirror. `mediaBase` and `publicBase` are `createReaders` options that only the local
editor's preview of a workspace site passes (for example `/restoria/sites/<slug>/media/` and
`/restoria/sites/<slug>/public/`), because that site's files are not the engine's own
`public/`. There a jpg, png or webp is asked for with `?w=1600` (`sizedMediaUrl`,
`src/lib/media-thumb.ts`): the local media route answers with a copy scaled down to that width
(never enlarged), since nothing was built for a local site. The editor's tiles and small
previews ask for `?w=320`; any other width is refused. The built site passes neither base, so
its URLs are unchanged (pinned by the golden section tests).

**Where the width comes from.** `scripts/optimize-media.mjs` already decodes every source
with sharp, so it writes what it learns to `src/generated/media-dimensions.json`
(`{"content/media/gallery/waiting-room.jpg": {"width": 1200, "height": 800}, …}`) as a byproduct —
gitignored, regenerated by `prebuild`, never written into `content/media/`.
`readers.mediaDimensions(path)` merges that with any `width`/`height` authored in
`_index.json`, **authored winning**, so a human correcting a value is never overwritten by
the decoder. Callers (the section registry, or a page body) pass the result down as
`width`/`height` props; components never look dimensions up themselves.

To check it end-to-end against `out/`, not just in unit tests: every `<picture>` carries exactly two
`srcSet`s (AVIF and webp) and its `<img>` none, and every `/media-optimized/…` URL in the HTML
resolves to a file that exists under `out/` (none ends in `.jpg` or `.png`).
