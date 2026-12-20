# `translationReview` — machine translations not checked yet (todo p27-04)

Optional, no default: a list of `{ el, en }` pairs, each the Greek text of a bilingual field and the English the local
editor's «Αυτόματη μετάφραση» wrote for it (`src/lib/translation-review.ts`). A field that still holds exactly that pair
shows «Ελέγχθηκε» under it; pressing it, or editing either half, ends the wait. While any pair still matches a field,
Publish is refused, in the editor and in the pre-publish checks (`translation_review`, blocking). Pairs that match no
field any more are dropped on the next change, and the key itself is left out when the list is empty, so a document
that never used the translator parses and saves exactly as before. Never rendered on the site.
