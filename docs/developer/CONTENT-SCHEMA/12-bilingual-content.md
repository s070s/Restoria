# Bilingual content

Text an editor writes is `{ el, en }` (see `Localized`). `en` may be empty for a
Greek value not yet translated: the English pages then show the Greek text. A
machine translation written by the local editor waits for review in `translationReview`
(below).

A text of only white space (spaces, tabs, no-break spaces) is read as empty when a document is read (`parseContent`,
`src/lib/blank-text.ts`): it is saved as `""` and draws what an empty field draws.
