# Titles and descriptions — `pages[].seo`, `practice.services[].seo`

A page's `<title>` is `<seo.title> | <identity.name>`: the locale layout's template carries the SHORT
brand name (`titleTemplate()` in [`src/lib/seo.ts`](../../../src/lib/seo.ts), `localeMetadata()`).
`identity.seoSiteName`, the long form (both languages empty = derived: «`practice.doctorName` – `practice.specialty`», in a language only when both have text in it; `null` stays «none»), is `og:site_name` and the WebSite's `alternateName` only: as the
suffix it left the topic about ten characters before a search result cuts the title. The **home** title
is absolute (no suffix).

Authoring rules — the doctor example follows them and `doctor-example.test.ts` pins them: a whole title
(suffix included) of at most 58 characters, a description of 110–155, both **unique within a language**;
keyword first, the locality where it fits, the name last; no superlatives, prices or outcomes. A
service description is the doctor's approved card text (`practice.services[].description`) plus
non-clinical facts (who, where, book an appointment): a medical site answers for what it says, so
nothing clinical is invented for a meta tag.

Fallbacks, in order: a **section-built** page (a doctor's `services`, a page a client added) without
`seo.title` is titled by its `nav.label`, else its slug as words (`fallbackPageTitle()`), never by the
home's title; a page without `seo.description` inherits the site default, which is the HOME's
`seo.description`. The `meta.*` message catalog holds neutral wording: it is the last
resort of a fixed page (`about`, `contact`, …) with no `seo` and of the site default when the home has none,
so a document gives every page its own `seo` (the example does). The SEO checklist (`scripts/seo-checklist.mjs`,
and the editor's post-publish check) WARNS about every page and language that has no description of its own
(`pagesWithoutOwnDescription`, check `own-description`, plan 40 A23): the description tag is there, so the plain
check passes, but the page reads like the home in a search result. It is a warning only; the pre-publish check
already refuses a served page with no Greek description.
