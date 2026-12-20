# What the site publishes to Google — the business's schema.org facts

`json-ld.tsx` emits one schema.org document per page: an `@graph` of two nodes (three on a
doctor's site, below). The first is
the business, a `LocalBusiness` (and so an `Organization`: one node is both the business and
the organization behind it), whose `@type` is the vertical's own type (`doctor` -> `Physician`)
followed by `LocalBusiness` and `Organization` (named outright, though the first
already implies them), and whose `@id` is `<url>#practice` (`<url>` is the default language's home, `https://<domain>/el`, not the bare domain, which is only a noindex redirect). The second is a
`WebSite` (`@id` `<language home>#website` — `https://<domain>/<locale>#website`, so the English site is a
node of its own and not the Greek one under an English name; the Greek home is `<url>` — and `url` the site's root,
`https://<domain>/`, where Google reads the site's name from (SEO-21), the same for both languages; `name` = `identity.name` for
the page's locale, `alternateName` = `identity.seoSiteName` when it differs, `inLanguage` = the page's locale,
`publisher` = the business by `@id`). The business and doctor `@id`s are the same on every page and both locales;
the WebSite's is the same on every page of one language. `image` is the site's share
image (`resolveShareImage()`, «The og:image fallback chain» below) and `logo` a raster mark —
`identity.logo`, else `identity.icons.appleIcon`, else `identity.icons.icon`, the first that is
not an SVG or an `.ico` (`resolveLogoImage()` in [`src/lib/share-image.ts`](../../../src/lib/share-image.ts));
a document with none publishes no `logo`. **Neither is ever an SVG.** There are no `Review` nodes,
no reviewer names and no `aggregateRating`: a doctor's site publishes no rating. A doctor's site adds a third node, the doctor as a `Person`
(`@id` `<url>#doctor`, `name` = `practice.doctorName`, `jobTitle` = `practice.specialty`, both in the
page's locale, `worksFor` = the office by `@id`; the office names them back as its `employee`),
left out when `doctorName` is empty, and puts `practice.medicalSpecialty` on the `Physician` node as
its schema.org URL. The `Person` also says who the doctor is, from content the site already holds, each key
left out when it has nothing (SEO-12): `image` (the first raster `portrait` of an `about-doctor` section, else of a
`doctor-hero` section; never an SVG), `sameAs` (the site's social links, `contact.socials`), `alumniOf`
(`CollegeOrUniversity` per distinct `practice.cv.education[].subtitle`), `knowsLanguage` (`practice.languages`) and
`memberOf` (`Organization` per distinct `practice.cv.memberships[].title`). No `hospitalAffiliation`: the CV's
collaborations mix hospitals and clinics with no field that tells them apart.

The business and the doctor also carry what keeps one `@id` consistent across the languages (SEO-13, SEO-20): an
`alternateName` = the other language's name (`identity.name`, `practice.doctorName`; left out when it is the same, or the
site has one language); `hasMap` = `presence.google`, else `presence.googleMaps`; `image` = the first raster
photo of the first `photo-gallery` section that has one, then the share card (a list of two; one alone stays a plain
string; none of the first: the share card alone, as before); `addressRegion` = `contact.address.region`, else omitted.
`sameAs` lists the long `presence.google` URL once: a short `maps.app.goo.gl` link of the same place is dropped when
the long one is set.

Structured data is *asserted* to search engines rather than merely displayed, so a guessed value
is worse than a missing one — which is why an absent `contact.coords` omits `geo` instead of
publishing 0/0. (Until 2026-09-05 `json-ld.tsx` published three literal facts for every site,
whatever the client.)

The document is built by the pure `buildBusinessJsonLd()` in
[`src/lib/structured-data.ts`](../../../src/lib/structured-data.ts); `structured-data.test.ts`
covers each omission rule and the graph (the `@id`s, `inLanguage`, the publisher link, the rasters).
The editor's live preview does not render JSON-LD (`JsonLd` is server-only), so there is no second
copy to keep in step.

The `<script>` payload is serialized by `serializeJsonLd()`
([`src/lib/json-ld-serialize.ts`](../../../src/lib/json-ld-serialize.ts)), never a bare
`JSON.stringify`: every `<` is written as the JSON escape `\u003c` (and U+2028/U+2029 as their
escapes), so no editor-authored string — an FAQ answer, a service name, the address — can
contain a literal `</script>` and close the tag. The parsed JSON is identical, so search
engines read the same document; `json-ld-serialize.test.ts` also fails if a JSON-LD
`<script>` is ever added that does not go through it.
