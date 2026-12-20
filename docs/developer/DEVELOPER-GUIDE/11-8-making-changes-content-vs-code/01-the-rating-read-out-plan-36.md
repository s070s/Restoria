# The rating read-out (plan 36)

The local editor's «Ρυθμίσεις ιστότοπου» → «Βαθμολογία» card has «Ανάγνωση αριθμών». It posts the
document's `presence.doctoranytime` and `presence.googleMaps` to `POST /restoria/sites/<slug>/api/rating-scan`
(write-guarded like every local route; it writes nothing) and shows what it found in a dialog; «Εφαρμογή» writes
`rating.sources.{doctorAnytime,google}`, the combined `count`/`average` and `asOf` = today as one undo step.

- **DoctorAnytime**: one `GET` of the profile (10 s). `parseDoctorAnytimeRating` reads the JSON-LD
  `AggregateRating` (DoctorAnytime writes the type as `application/ld&#x2B;json` and scores 0–10, halved to 0–5),
  else the profile header badge (`.grade` score and `.qa-expected-number-of-review-comments`).
- **Google**: the place page in this computer's Chrome through playwright-core from the npx cache, loaded at run
  time with `createRequire` (paths: `scripts/browser-paths.mjs`, `PLAYWRIGHT_CORE` / `CHROME_PATH`), 20 s, one
  page, «Reject all» on Google's cookie question, closed in every case. Chrome opens as a normal window placed
  off-screen: headless Chrome gets Google's «limited view», which has the average but not the count.
  `parseGoogleMapsRating` reads the `«4.6 stars»` / `«128 reviews»` labels, else the panel header «4.6 (128)».
- Code: `src/app/(control-plane)/restoria/lib/rating-scan.ts` (parsers, readers, the answer),
  `src/lib/rating-sources.ts` (combining and applying, the note placeholders), `src/app/admin/rating-scan.tsx`
  (button and dialog). Tests use hand-made pages in `src/lib/test-fixtures/rating-scan/` and never open the
  network or a browser. The route is stripped from client builds with the rest of `(control-plane)`, so a client
  site has no such button.
- When a platform changes its page and a read starts failing, save one real page by hand as a new fixture, adjust
  the parser, and keep the old fixture's test passing.
