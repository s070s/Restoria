# The rating is a snapshot, and now says so — `rating.asOf`

`rating` is `{average, count, asOf, featuredReviews, candidates}` plus the optional `sources` (below). The first two are a figure captured from a
platform on a fixed day and frozen into the build; `asOf` is that day. It is rendered
as a localized month and year beside the average on the reviews strip — where the section's
`basedOn` template says `{date}`:
«με βάση 84 κριτικές στο Google (Ιούλιος 2026)» / "based on 84 reviews on Google
(July 2026)".

It had **no reader at all** until 2026-09-05, so three surfaces presented a frozen
figure as current. Two rules follow from it now being visible:

- **No writer may invent it.** A writer carries forward a real capture date or leaves it
  empty — never the run date. An unprintable `asOf` drops the date and keeps the undated
  caption — never the other way round.
- **Refresh it with the number.** Anything updating `average`/`count` must update
  `asOf` in the same write, or the page shows a fresh figure under a stale month.

There is deliberately no automatic staleness cut-off. A build-time rule is
anti-correlated with need here — the staler a figure gets, the less likely a build is
to run and notice — and the visitor's-clock trick `copyright.tsx` uses cannot apply to
markup a crawler reads. **To withdraw the figure, set `rating` to null**, which also
removes `aggregateRating` from the JSON-LD. A doctor's site never publishes `aggregateRating`,
whatever `rating` holds (plan 36 WP1: a self-served figure mixing two review platforms, which
Google ignores and medical-advertising rules restrict); the page still shows it.

`asOf` is *not* published in the structured data: schema.org's `AggregateRating` is an
`Intangible` with no temporal property, and Google attaches `datePublished` only to
individual `Review` objects — so a date there would be an out-of-domain property.

## Each platform's own figures — `rating.sources` (plan 36)

Optional: `{ doctorAnytime?: {count, average}, google?: {count, average} }`, each `average` on the 0–5 scale
(DoctorAnytime's 0–10 is halved when it is read). The local editor's «Ανάγνωση αριθμών» fills it from the profile
pages that `presence.doctoranytime` and `presence.googleMaps` name; on
«Εφαρμογή» it also sets `count` to the sum, `average` to the count-weighted average rounded DOWN to one place (a score never overstates: 9.9/10 shows 4.9), and
`asOf` to that day — the figure and its date in one write, as above. A platform that could not be read keeps its
previous figures. A rating typed by hand has no `sources` and reads exactly as before.

The reviews strip's `note` may quote them: `{doctorAnytime}` and `{google}` become that platform's count, e.g.
«{doctorAnytime} στο DoctorAnytime · {google} στο Google» → «92 στο DoctorAnytime · 30 στο Google». A part
(between «·») whose platform has no figures is left out; a note without placeholders prints as it is
(`renderRatingNote`, `src/lib/rating-sources.ts`). So `note` is a template now, edited in the form rather than
on the canvas, like `basedOn`.

## Owner-curated Google reviews — `rating.featuredReviews` / `rating.candidates` (plan 04)

Both are arrays of the same `FeaturedReview` shape: `{author, stars, text, originalDate,
sourceUrl, source}`. `text` is stored verbatim in whatever language the reviewer wrote it —
there is no translation step for scraped reviews, unlike an owner-authored `Localized` field.
`sourceUrl` is what makes an entry a real, traceable Google review rather than an
anonymous quote (the "rights-respectful… with attribution" design goal).

`source` (optional, default `null`) is the short platform label — «Google», «DoctorAnytime» —
for a review card to print beside the date, linked to `sourceUrl`. The doctor fork already
stored it, and this schema **silently stripped** it on parse until it was added (an editor
publish would have written the stripped document back); it belongs to both lists, so
`rating.candidates[].source` is labeled too. It is stored, validated and returned by
`getRating()`; the reviews strip prints it beside the date on each featured-review card. It
is not part of the dedupe key — `planRatingSync` still matches on author + date + text hash,
so the same review labeled by two platforms is one candidate — and a scrape that names no
platform leaves it `null`.

`originalDate` is stored as written («12/08/2026» or «07/2026») and the card prints it in words in the page's
language («12 Αυγ 2026» / «12 Aug 2026», «Ιουλ 2026»), inside a `<time>` element (`formatReviewDate`,
`src/lib/format.ts`); any other shape is printed unchanged. Reviews of one strip that share one `sourceUrl` (a
platform's profile page) are named «Google: όλες οι κριτικές» for a screen reader instead of by reviewer.

- **`candidates`** holds newly-scraped individual reviews awaiting owner curation.
  `planRatingSync` (plan 04 §3 task 3) only ever appends and dedupes into it, keyed by
  `(author + originalDate + hash(text))`. Never rendered on the live site.
- **`featuredReviews`** is owner-curated only — populated by moving an entry out of
  `candidates` in the editor (plan 04 §3 task 5: the rating form's «Νέες κριτικές» list,
  `src/lib/rating-curation.ts`; «Αφαίρεση» moves one back), never written to
  directly by the scrape merge. This is the deliberate rights boundary: show only what
  the owner chose to feature, never a mass republish of every scraped review.
- **Rendering:** `reviews-strip.tsx` and `/reviews` (`src/lib/readers.ts`'s `getRating()`)
  show `featuredReviews` when non-empty, falling back to the existing static
  `getTestimonials(locale)` quotes otherwise — the same fallback contract `average`/`count`/
  `asOf` never had, so the field can't go stale-and-unread the way the original
  `featuredReviews` did (removed 2026-09-05, resurrected here with its reader in the same
  change). The strip shows up to its `limit` (default 3) and draws each featured review with its
  stars, date and platform — see "Section copy".
- **Reviewers appear as initials only.** `getRating()` (`featuredReviews[].author`) and
  `getTestimonials()` (the `reviews` section's `testimonials[].author`) hand out `author` reduced by
  `reviewerInitials` (`src/lib/reviewer.ts`): the first letter of every name part, upper-cased with
  the Greek locale (which drops the tonos) and followed by a dot — «Maria Example» → «M. E.»,
  «Άννα-Μαρία» → «Α. Μ.»; input that is already initials («Γ. Κ.», «G.K.») is normalized to the same
  form and stays put when applied twice; a name with no letter gives «», and the card then draws no
  author line. So no full name reaches the rendered HTML, the RSC payload or any structured data,
  whatever the document holds; the document itself keeps what the owner typed (the editor and the
  live preview read the same getters, so they show the initials too). Review texts, dates, stars and
  sources are untouched.
- `candidates` is intentionally **not** exposed through `getRating()` — it is a
  pre-curation pool the CMS reads directly from `content.json`, not public-site content.

Neither field is published in the JSON-LD `AggregateRating` — that stays limited to
`average`/`count` per the out-of-domain-property reasoning above.
