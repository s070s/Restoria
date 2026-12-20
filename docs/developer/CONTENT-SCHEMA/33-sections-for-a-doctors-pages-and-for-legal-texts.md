# Sections for a doctor's pages and for legal texts — `about-doctor`, `contact-details`, `legal`

Three section types build whole pages from a page's `sections[]`. They are registered in
[`src/components/sections/index.tsx`](../../../src/components/sections/index.tsx) and listed, with Greek
names, in [`src/lib/section-types.ts`](../../../src/lib/section-types.ts), so the editor's «add
section» picker offers them. Every text is a `{el, en}` pair in the section's `props`, and **an
empty text omits its element** — nothing falls back to the messages file. `props` is one leaf to
`lint:editor-labels`, so the Greek labels of these props are not lint-enforced; each is written once, in the
section's field spec (`src/lib/field-specs/`), and collected in `sectionPropLabels` (`src/lib/editor-labels.el.ts`)
for the typed section forms to use.

| Type | Renders | Props |
|---|---|---|
| `about-doctor` | the doctor's portrait beside a kicker, a title and the bio, with an optional outline button to another page (plan 71: a short bio on the home page linking to the full one) | `kicker`, `title`, `body`, `portrait` (a `content/media/…` path; the top of the photo stays in view when it is cropped), `portraitAlt` (empty = a decorative image), `portraitFrame` (`"free"` or `"plain"`, optional and never stored by default, missing = framed; «Ελεύθερη» shows the whole portrait at its own shape with no background, rounded corners or clip: the editor's picker writes `"free"` and «Με πλαίσιο» deletes the key; no migration, preset or random look ever sets it), `linkLabel` + `linkHref` (a site path such as `/about` from the page picker, or a full link; both needed for the button, as in `intro-video`) |
| `contact-details` | a centered header (kicker, title, intro — with no title the kicker is the heading, see «A kicker with no title») above a grid of cards: address (no directions button: the map section gives the way there), phone, opening hours (Monday first) and parking | `kicker`, `title`, `intro`, `addressTitle`, `phoneTitle`, `hoursTitle`, `parkingTitle`, `parkingBody`, `requireConsent` (split layout only) |
| `legal` | a legal text: the title, a «last updated» line, then a heading and a paragraph per clause | `title`, `lastUpdated` (the whole line), `sections: [{ h, p }]` |

- **`contact-details` facts.** The address, phone, coordinates and hours are not props: they come
  from `contact` through `getContactFacts()`. A card with nothing to show is
  left out: no address card without address parts and coordinates, no phone link (and no phone title) while
  `contact.phone` is empty, no hours card while `contact.hours` is empty (`getContactFacts().hasHours` is false; its
  `hours` list still has seven days, which the «Σύνθεση» hours list reads). The address line joins only the parts that
  exist («16342 Ηλιούπολη, Αθήνα» when all are set). The directions link is a bordered button «Οδηγίες πρόσβασης» /
  "Get directions" and the phone number a body-size `tel:` link (UXF-37). The hours card (`OpeningHoursList`, a small
  client island) marks today («Σήμερα» / "Today") and says «Ανοιχτό τώρα» / «Κλειστό τώρα» ("Open now" / "Closed now") on
  the site's Europe/Athens clock; the site is a static export, so the static HTML holds the plain table and an empty
  status line and the visitor's browser fills both in after load (`hoursStatusAt`, `src/lib/open-now.ts`). The line names the
  next change: «Ανοιχτό τώρα · έως 13:00», «Κλειστό τώρα · ανοίγει στις 17:00» (same day) or «… ανοίγει Τρίτη 09:00», and inside a
  closure «Κλειστό έως και 25 Αυγ» (`contact.closures`, UXF2-B6-B; its sentences are the server-only `hours` messages).
- **Links that open a new tab** (`ActionLink`, chat buttons, social circles, the mobile sheet, the map link, a review's
  source link) end in a visually hidden «(ανοίγει σε νέα καρτέλα)» / "(opens in a new tab)" (`common.opensInNewTab`); a
  link that has its own `aria-label` carries the notice inside it.
- **`requireConsent` (split layout).** The `split-with-map` layout keeps its map behind the click-to-load card
  (`ConsentEmbed`) unless the section sets a literal `false`; then the map loads on demand (`LazyIframe`) like a
  `map-embed` section. Unlike `map-embed`, whose default is `false` since plan 41, the split layout's default stays
  `true`: a map that loads by itself sends the visitor's IP address to Google before any consent, which needs matching
  privacy and cookie texts, the Owner's call per site (kept on purpose in the UXF2-B6-D review).
  Only `false` opts out; `"false"`, `0`, `null` and a missing prop keep the card (`splitMapLoadsOnDemand`).
- **Contact details and the footer.** The address card and the phone card carry `data-page-address` /
  `data-page-phone`, which hide the footer's own address and phone rows on that page (the email and the social links
  stay; a column with neither hides whole), the way `data-page-hours` hides the footer's hours column. A marker inside
  a pop-up (a closed `<dialog>`) does not count. A page whose map loads on demand (a `map-embed` without
  `requireConsent: true`, or a split `contact-details` with `requireConsent: false`) leaves the «Google Maps» link out
  of its `presence-links` section, since that map has its own «Άνοιγμα στους Χάρτες Google»; beside a map behind its
  click-to-load card, which has no such link, it stays.
- **The parking card** is drawn only when `parkingBody` has text; without it the title and icon
  go too. To remove the card, write an empty pair to `parkingBody`: `{ "el": "", "en": "" }`.
  Clear **both** languages — an empty `en` alone falls back to the Greek text on `/en`. It reads
  no messages.
- **Headings.** The section's title is an `h1` when it is the page's first section and an `h2`
  otherwise (`as`, passed by `SectionRenderer`). `contact-details` puts its card titles one level
  below (`h2` under an `h1`), so a page's outline never skips a level. When the heading section has
  no heading text (or no section draws a heading), the page draws a visually hidden `<h1>` with its
  own title (`SectionRenderer` `pageTitle`), so every page has one non-empty `<h1>`.
- **`legal` is `LegalPage`'s markup**, header and clause list and classes as they were, without
  the `<main>`: the page frame supplies that (DEVELOPER-GUIDE §8, "Section-built pages"), with the
  same classes `LegalPage`'s own `<main>` had.

**Where they render.** The fixed `privacy`, `terms`, `cookies`, `about` and `contact` routes
render a page built from registry sections — these three, or any other registry types —
through `SectionRenderer` in the shared page frame, and a page with no fixed route (a doctor's
`services`) is served by `src/app/[locale]/[slug]/page.tsx`; see DEVELOPER-GUIDE §8,
"Section-built pages", for the rule. A legal page exists **only** as a `legal` section: with no
section it is a 404 (the old `LegalPage` component and its messages fallback are gone).
