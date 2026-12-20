# The doctor vertical — `practice.services[].icon`, `expertise`, `cv`

Plan 17's `DoctorPractice` (the engine's own document is the fictional doctor example, and this
repo's schema is kept field-for-field with the first real doctor site that runs this engine) carries these
fields beyond the base service/credential/language set (the service-page ones arrived with
plan 33):

- `services[].icon` — a nullable relative media path (e.g.
  `"content/media/services/cystoscopy.svg"`) for a small per-service pictogram.
- `services[].imageFrame`, `iconFrame` — `"free"` or `"plain"`, optional with no default (a saved document gains no
  key; absent = framed, today's look). `"free"` draws that picture whole, with no background, rounded corners,
  clip or border: `imageFrame` for the photo cards, the accordion's photo and the service page's hero photo,
  `iconFrame` for the icon card's badge (the icon alone at the circle's size; or the photo card when the icon is a
  photo). The editor's picker writes `"free"` («Ελεύθερη») and deletes the key of Framed («Με πλαίσιο»); no migration,
  preset, quickstart or random look ever sets it.
- `services[].slug` — the service's URL segment (`/services/<slug>`), so it is lowercase
  latin letters and digits separated by single hyphens (`prostate-exam`) and **unique**
  within the list: a Greek, spaced or duplicated slug fails the parse and names the offending
  slug. Do not rename a published slug — its address changes with it (add a `redirects[]`
  entry from the old address if you must).
  A service with no name shows its identifier (slug) on its page, its card and the menu.
- `services[].image`, `imageAlt`, `body`, `seo` — the optional content of the service's own
  page. All four are nullable and default to `null`: a service that sets none of them still
  parses and its page shows the name, the short `description` and the booking button.
  - `image` — the page's hero photo, a relative media path (`"content/media/services/…"`).
    `null` shows a tinted panel with the service's `icon` instead (else the `services`
    sections' `defaultIcon`). With `imageFrame: "free"` the photo is drawn whole at its own shape, never larger than its own size.
  - `imageAlt` — `{ el, en }` alt text for `image`; `null` = decorative (`alt=""`).
  - `body` — `{ el, en }` plain text; separate paragraphs with a blank line, the way the
    `prose` section does. `null` = the page shows `description` alone.
  - `seo` — `{ title, description }`, each an optional `{ el, en }` pair overriding the page's
    `<title>` (default: the service name) and meta description (default: `description` plus the
    start of `body`). Strict like `pages[].seo` — an unknown key fails the parse — but it has no
    `ogImage` (a service page inherits the site's share image), and `pages[].seo` itself gained
    no key.
- `services[].group` (plan 34) — an optional `{ el, en }` heading the service is listed under
  when the `services` section groups its cards (for example «Παθήσεις» and «Θεραπείες»).
  Absent or `null` = not grouped. Optional with no default, so a saved document gains no key.
- `expertise: Localized[]` — short focus-area chips, distinct from the fuller
  `services` list.
- `cv` — a structured CV: `{education, experience, collaborations, memberships,
  publications}`, each an array of `CvEntry` (`title: Localized`, `subtitle:
  Localized | null`, `period: Localized | null`). Each group is meant to auto-hide
  when empty; all default to `[]` and the whole `cv` object defaults to all-empty
  groups, so a doctor document naming none of the three fields at all still parses.
  Plan 36: a `CvEntry` may also carry `url` — a full `http(s)://` link, e.g. a publication's DOI
  (`https://doi.org/…`) or PubMed page; any other scheme, or no scheme, fails the parse. Optional with
  no default; absent or `null` = no link. The `cv` section turns the entry's title into that link
  (new tab), in every layout.

The procedure-page fields (plan 36, WP0) — each optional with no default, so a service that sets none
of them is stored exactly as before; the editor removes a key again once it is emptied:

- `services[].sections` — `[{ heading, text }]`, both `{ el, en }`: titled parts of the page after
  `body` (`text` follows `body`'s blank-line paragraph rule). Meant to be question-style headings
  («Πώς γίνεται;», «Ανάρρωση», «Κίνδυνοι»).
- `services[].faq` — `[{ q, a }]`, both `{ el, en }`: the page's questions and answers.
- `services[].related` — service slugs (the `slug` rule above), the curated «other services» of the
  page, in order. A slug that names no service, or the service itself, is not refused by the schema (a
  rename must never block Save): the editor warns about it and the page skips it.
- `services[].reviewedAt` — `"YYYY-MM-DD"`, a real calendar day (`"2026-02-30"` fails): the day the
  doctor last reviewed or approved the page's text. `null` = no date.
- `practice.association` — `{ el, en }`, the medical association the `registrationNo` belongs to
  («Ιατρικός Σύλλογος Αθηνών»).
- `practice.credentials[].institution`, `practice.insurance[]` and `practice.registrationNo` — `{ el, en }` (audit
  SITE-006, `LocalizedFromText`): older documents stored each as one plain string, which still validates and is read
  as the Greek text with no English, so they render exactly as before; the editor saves the `{ el, en }` form. An empty
  English text shows the Greek one on the /en pages, as every bilingual field does. `registrationNo` stays nullable.
  The editor shows `registrationNo` as one value (RS-UX-FIX-05, no ΕΛ/EN tabs) and saves `{ el, en: "" }`, unless a stored number has its own English text («Reg. No. 1234»): that one keeps its ΕΛ/EN tabs, so the English pages keep it.
- `practice.medicalSpecialty` — one schema.org [`MedicalSpecialty`](https://schema.org/MedicalSpecialty)
  member, spelled as schema.org spells it (`Urologic`, `Cardiovascular`, `Dermatology`,
  `Ophthalmology`, `Musculoskeletal` for orthopaedics, …): the list a Greek office needs is
  `MEDICAL_SPECIALTIES` in `src/lib/medical-specialty.ts`, with the Greek name the editor shows. Any
  other value fails the parse. It is for the structured data only (published as
  `"medicalSpecialty": "https://schema.org/Urologic"` on the `Physician` node); `specialty` stays the
  text a visitor reads, and is published as the doctor's `jobTitle`. A specialty with no member of
  its own leaves it unset, and then the JSON-LD has no `medicalSpecialty` at all (the free text is
  never put there — schema.org does not accept it).

All of them are edited in «Ρυθμίσεις ιστότοπου → Ιατρείο» (the services list, the office fields and each CV
entry). `practice.association` prints in the footer's registry line (see «Built-in chrome» under
"Site chrome"); the four service fields are drawn by the service page (WP3, «Per-service pages» below);
the other office fields and the CV links are read by the structured data (WP1) and the sections (WP4).

`content/examples/doctor.content.json` is a complete fictional doctor document — pages, navigation, site
chrome, typography, icons, reviews and every section below — with its media in
`content/examples/doctor/media/`; `npm run use-example doctor` switches the working tree to it (see
DEVELOPER-GUIDE §8, "The doctor example"). It is the reference for how these fields are meant to be
filled in.

`practice.registrationNo` (the medical-council number) is shown by the `credentials` section (its own
`registrationNoLabel`; with an empty label the bare number still draws) and/or as the last line of `cv` (the
same prop name; an empty label omits the line). The number is always the office's, so an edit in the
office form reaches both. Use ONE of them per site or it shows twice. The footer prints it too, in its
own small registry line with `practice.association` (plan 36 WP2).

## Per-service pages — `/services/<slug>`

Every entry of `practice.services[]` gets its own page, `/<locale>/services/<slug>` (for
example `/el/services/cystoscopy`), with no other edit: the one list feeds the cards on the
`services` sections, the pages, the header menu's children, the sitemap and the checks. A
service page is not a `pages[]` entry and has no sections of its own.

Service pages exist iff **both** hold; otherwise the readers return nothing and the build
ships no service page:

- the document is a `doctor` document;
- `practice.services` is not empty.

Nothing else matters — in particular not the `services` page. A `/services` page is
**optional**: the doctor site has none (its menu's «Υπηρεσίες» entry is a parent with no page
of its own, whose children are the service pages), while the engine example keeps an ordinary
section-built one to show both. Present, absent or disabled, the service pages are built; only
the breadcrumb differs — its middle crumb links to `/services` while a routable `services` page
exists and is plain text otherwise.

What a page shows: a breadcrumb (home › the hub's name › the service), the hero (`image`; with
`imageFrame: "free"` drawn whole, at its own shape, with no frame; else a tinted panel with the
service's `icon`, else the `services` sections' shared `defaultIcon` prop — one file for all
services; else no hero), the name as the page's only `<h1>`, the short
`description` as the lead, the `duration` when set, the `body` paragraphs, a booking panel (the
`site.header.cta` button, plus the phone number) and links to the next three services in list
order. The `<title>` is `seo.title` or the name; the
meta description is `seo.description`, or `description` plus the start of `body` cut at 160
characters (`serviceMetaDescription`, `src/lib/service-pages.ts`).

**The full procedure page (plan 36 WP3).** The optional service fields add, in this order and each
only when set (`resolveServiceExtras`, `src/lib/service-page-extras.ts`; drawn by `ServiceDetail`):

- a «Περιεχόμενα» box after the lead, linking to each titled part — only when there are **three or
  more** titled parts (`SERVICE_TOC_MIN_SECTIONS`);
- after the `body` paragraphs, each `sections[]` entry: its `heading` as an `<h2>` and its `text`
  paragraphs (anchor `#service-part-1`, `-2`, …). A part with text but no heading shows its paragraphs
  with no `<h2>` and no entry in the box; one with neither is skipped;
- «Συχνές ερωτήσεις» (`<h2>`) with each `faq[]` row as a native `<details>` (the `faq` section's own
  question); a row without a question or an answer is skipped. No FAQPage JSON-LD (as the `faq` section);
- «Τελευταίος έλεγχος: 4 Οκτωβρίου 2026» from `reviewedAt` (a `<time datetime>`, long date of the locale);
- the booking panel as before, then `site.serviceNote` as one line of small text;
- «Άλλες υπηρεσίες»: the `related[]` services in their order, uncapped, skipping a slug that names no
  service, the service itself and repeats (`curatedRelatedServices`); with none left, the next three.

The name stays the only `<h1>`; every other title is an `<h2>` (the related cards `<h3>`). A service
that sets none of the fields renders byte for byte as before them (`service-detail-golden.test.ts`).
The labels are the `servicePage` messages (`src/messages/{el,en}.json`).

Every service page also carries its own JSON-LD (`buildServiceJsonLd`, `src/lib/service-structured-data.ts`):
a `BreadcrumbList` following the visible breadcrumb (the group crumb only when the `/services` page
exists, since it has no URL otherwise) and a `MedicalProcedure` with `name`, `url` and `description` (the service's
visible lead text, `practice.services[].description`, left out when empty; SEO-14) — nothing medical of our own is
stated for the doctor. The office node on every page lists these procedures as its `availableService`, each by the
`@id` (`<page URL>#procedure`, `serviceProcedureId`) that service's page publishes, in the page's language.

Publishing warns (never blocks; client data, so a test publish is unaffected) about a service whose
page has some text of its own but under 150 Greek words, counting the card line, `body`, the titled
parts and the questions (`services_short_text`, `SERVICE_PAGE_MIN_WORDS`). A service with no text of
its own (no `body` and no titled part with text) is listed under `services_without_text` instead.

Publishing also warns (`seo_title_long`, never blocks) about a page or service whose search title, with
` | <site name>` added (`fullTitle`, `src/lib/seo-lengths.ts`; the home page's stands alone), is over 60
characters (`longSeoTitles`, `src/lib/seo-title-check.ts`). The editor's counter under the title counts the same.
A video the site plays from a file with no caption file in a language it shows is a warning too
(`video_no_captions`): an `intro-video` section without a `captions` row for each language, or a «Σύνθεση» video part
with a library file and no `captions`.

The list's order is everything: cards, menu children and sitemap follow it (there is no second
ordering field). A header group whose `site.header.groups[].source` is `"services"` lists its
own pages first (a `services` page filed under the group, if the site has one — the example's
is «Όλες οι υπηρεσίες»), then every service page (`serviceNavChildren`, wired in
`readers.getNav`), labeled with the service names of the current locale (`en` falls back to
`el`), so neither locale needs extra content; without a `services` page the group simply lists
the service pages. That same group's label, Services («Υπηρεσίες»), is also what a service page calls the
hub — the breadcrumb's middle crumb and the small heading above the service's name — rather than
a `services` page's own menu entry («Όλες οι υπηρεσίες»); a site with no such group falls back to
that page's menu label, and then to the built-in wording.

Readers (`src/lib/readers.ts`, bound as `builtReaders` in `src/lib/content.ts`): `getServicePages(locale)` → `ServicePage[]`;
`getServiceRoutes()` → locale-free `RoutablePage`s for the sitemap, the SEO checklist and
`audit-routes` (the prune step asks `servicePruneSlugs` instead, and the redirect guard
`liveSitePaths`, `src/lib/redirect-check.ts`);
`getServicesContext(locale)` → `{ homeLabel, indexLabel, indexHref }`: the home crumb's
label, the hub's name (the services group's label, else a `services` page's `nav.label`, else
`null`) and the hub's path (`null` unless a routable `services` page exists). `Practice.services`
(the card feed) is unchanged.

**Editing.** In the editor («Ιατρείο → Υπηρεσίες», `ServicesList` in `src/app/admin/practice-forms.tsx`) each row has,
after its card fields, the page's photo (the media picker, which the row's `icon` uses too), the photo's description,
the text (paragraphs separated by a blank line) and a collapsed «Προχωρημένα» block with the SEO title and description.
Every one writes `null` when emptied, the schema default: a bilingual pair with both languages blank is `null`, and
`seo` is `null` while both of its texts are. Under the list, `serviceWarnings` (`src/lib/service-form.ts`, pure and
unit-tested) warns in Greek about the three things the schema refuses, a missing, an invalid or a repeated `slug`
(Save would answer 400 `invalid_content`), and gives advice: an empty Greek name, a photo outside `content/media/`, a
photo with no description and, for URL stability, a `slug` that was in the list when the editor was opened and no
longer is (renamed or deleted; compared as a set, so reordering never warns). The live preview shows a service's own
page from the draft (`ServicePreview`, `src/app/admin/preview/service-preview.tsx`): click its link in the preview,
or choose the service in «Ρυθμίσεις ιστότοπου → Ιατρείο».
