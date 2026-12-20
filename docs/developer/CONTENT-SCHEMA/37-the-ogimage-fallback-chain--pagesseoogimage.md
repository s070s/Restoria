# The og:image fallback chain — `pages[].seo.ogImage` + `identity.logo`

Plan 20 task 9's data contract for editor-facing meta-tag editing. `pages[].seo` is
`.strict()` — it takes exactly `title`, `description`, `ogImage`, nothing else. There is
deliberately **no** `canonical` or `noindex` field here and there must never be:
canonical stays system-derived via [`src/lib/seo.ts`](../../../src/lib/seo.ts)'s
`pageAlternates`, and indexing stays the existing site-wide `identity.noindex` switch. A
typo'd `canonical`/`noindex` key on `seo` now fails the parse instead of being silently
dropped.

**`PageSeo` takes no new keys — ever.** That is the second reason it is strict: an engine
that has never heard of a new `seo` key does not ignore it, `.strict()` makes it *reject the
whole document* (in `parseContent`, in the editor's save and in the build alike). Anything
else a page needs — `nav` is the example — goes on the `pages[]` entry beside `seo`, where an
older engine merely drops it. `schema.test.ts` pins this: a stray key inside `seo` throws.

`ogImage` (a relative media path, like `photo`/`logo` elsewhere) resolves through
`resolveOgImage()` in [`src/lib/schema.ts`](../../../src/lib/schema.ts) — a page's own
`seo.ogImage`, then the site's `identity.logo`, first truthy **raster** wins; when none is,
the site publishes **no** `og:image` (before plan 39 it fell back to the template's stock photo
`/og.jpg`, now removed; the pre-publish check `share_image_missing` warns instead):

```
page.seo.ogImage → identity.logo → (no image)
```

**Never an SVG.** Facebook, WhatsApp, LinkedIn and X do not render an SVG `og:image`, so a
candidate that names one (`.svg`/`.svgz`) is skipped and the chain falls through to the next.
A document whose `identity.logo` is an SVG (every doctor document's is) therefore ends at
no share image unless its home page sets a raster `seo.ogImage` of its own.

**Generated cards, one per locale.** `npm run og:generate`
([`scripts/generate-og-images.mjs`](../../../scripts/generate-og-images.mjs), developer-run, results committed,
never a build step) renders a 1200×630 PNG per locale, `og-el.png` and `og-en.png`, into the document's media
folder from its own name, brand line, logo, palette and fonts. `seo.ogImage` is a single string (and `PageSeo`
takes no new keys, see above), so it names the DEFAULT locale's card — `content/media/og-el.png` — and
`ogImageForLocale()` ([`src/lib/schema.ts`](../../../src/lib/schema.ts)) gives every other locale the twin whose
`-<default locale>` suffix is swapped (`og-en.png`). A path that does not end in that suffix (a photo) is used
as is for every locale. The twin has to exist: it is not referenced by the document, only mirrored from
`content/media/` with the rest. The doctor example does exactly this.

Only the home page's chain is wired today. `resolveShareImage()` in
[`src/lib/share-image.ts`](../../../src/lib/share-image.ts) walks it (and reads the file's size from
the media pipeline, so a generated card carries `og:image:width`/`height`, its type and an
alt text `<name> — <brand line>`); its three callers are the locale layout's `generateMetadata`
([`src/app/[locale]/layout.tsx`](<../../../src/app/[locale]/layout.tsx>), through `localeMetadata()` in
[`src/lib/seo.ts`](../../../src/lib/seo.ts) — see the `"./"` og:url comment there for why this one
`openGraph` object doubles as home's metadata), the bare domain's own metadata
([`src/app/(root-redirect)/page.tsx`](<../../../src/app/(root-redirect)/page.tsx>), `rootMetadata()`: it used to carry no title, description
or image, so a pasted link to the domain previewed as an empty card) and the JSON-LD `image`.
Every page also emits `og:locale` and `og:locale:alternate` (the other locale). Every other page's own `generateMetadata` currently sets only
`title`/`description`/`alternates`, so it inherits this same layout-level image
regardless of its own `seo.ogImage` — that field validates and is ready to read, but
wiring per-page `openGraph.images` overrides into the other page components is future
work (a page wanting its own og:image would export and spread the layout's whole
`openGraph` object per that file's warning, since Next's metadata merge is shallow).
The editor follows that: «Ρυθμίσεις σελίδας» draws «Εικόνα κοινοποίησης» in the
home page's settings only (`seoFieldShown`, `src/app/admin/page-settings.tsx`), and every other
page's settings say where the image is set. A test holds the form to `resolveShareImage()`, so
wiring per-page images later fails it until the field is offered on those pages too.
