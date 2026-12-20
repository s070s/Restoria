# Brand chrome — `wordmark`, `name`, `brandLine`

Four `identity` fields drive every place the site says who it belongs to. The first three were
literals in `navbar.tsx`/`footer.tsx`/`page.tsx` and in the message catalogs until
2026-09-05; a second client's site rendered the first client's copyright line in its own footer.

| Field | Renders as | Omitted? |
|---|---|---|
| `identity.wordmark` | the logotype in the navbar, the mobile menu header, the footer and the `/` redirect shim | falls back to `name` |
| `identity.name` | the copyright holder in the footer's `© {year} …` line, and the `<title>` suffix of every page but the home (`<topic> \| <name>`, see «Titles and descriptions») | required; both languages empty = derived: `practice.doctorName` (`withDerivedIdentity`, in `createReaders`), as a site made from «Νέος πελάτης…» without an office name stores it |
| `identity.brandLine` | the small caps tagline under the wordmark in the header (unless `site.header.showBrandLine` is `false`) and above it in the footer, styled like the footer columns' labels | the line is not rendered at all |
| `identity.logo` | the image beside the wordmark in the header (`h-9`, `md:h-10`, `gap-3`; a decorative `alt=""`), the mark of a centered `doctor-hero` (`layout: "centered"`, see "Section copy": always this field, never a section prop), and the last fallback of a page's `og:image` (see "The og:image fallback chain") | the header is the wordmark alone, the centered hero draws no mark, and an SVG or missing logo leaves the site with no `og:image` (the publish check warns) |

Set `wordmark` **only** when the logotype is shorter than the legal name — «Δρ ΠΑΠΑΔΟΠΟΥΛΟΣ»
for «Ιατρείο Ουρολογίας Δρ Παπαδόπουλος». Both are `{el,en}` pairs, and `name.en` is what an English
visitor's copyright line asserts, so give it a real transliteration rather than a copy of
the Greek. Leave `en` **blank** rather than copying the Greek into it: the site falls
back to `el` either way, but a copied value makes `npm run audit-content` — which counts
a non-blank `en` as translated — report a brand-new site as fully bilingual.

Two neighboring `identity` fields were **removed** on 2026-09-05, having never had a
reader: `locales` and `defaultLocale` (`logo` went with them and came back later, for the
og:image chain — it is the fourth row above, and now also draws in the header and in the
centered doctor hero). They are the interesting case: `src/i18n/routing.ts`
independently hardcoded the same two values, so a client who set
`"defaultLocale": "en"` got an English wordmark on a page that still redirected to
`/el`. `routing.ts` is now the sole source, and says why in its own docblock.

`src/lib/brand.ts` resolves the first three (`logo` is a plain media path), and `brand.test.ts` scans `src/app` and
`src/components` for any of their values appearing as a literal. That test is the guard
against this drifting back: it fails the build for the *next* client, whose site is where
the mistake would otherwise first appear.
