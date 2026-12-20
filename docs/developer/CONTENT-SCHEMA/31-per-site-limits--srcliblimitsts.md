# Per-site limits — `src/lib/limits.ts`

Four named limits (plan 14 §4a.7/task 15), instead of magic numbers scattered across
the codebase:

| Limit | Value | Enforced where |
|---|---|---|
| `maxPages` | 100 | `ContentSchema.parse` — `pages` is `.max(LIMITS.maxPages)`. Exceeding it fails the parse with a `pages` path in the error, not a silent truncation. |
| `maxFileBytes` | 25 MB | Not here. The editor's Media («Πολυμέσα») refuses a larger file at upload, and the media route's check (`src/worker/staged-media.ts`, shared with the editor) refuses a larger image. |
| `mediaBudgetBytes` | ~175 MB (decision 7: a 150-200MB working set) | Not enforced anywhere yet: the value is defined and no code reads it (the pre-publish media-budget script of plan 27 was never built). |
| `maxVideoBytes` | 3 MB | The hero's cut-out video: refused at upload and by the media route (`src/worker/staged-media.ts`, `src/lib/hero-video.ts`). |

Only `maxPages` is zod-checkable: `ContentSchema.parse` has no knowledge of
`content/media/`'s on-disk bytes or of an in-flight upload, so the other two can't be
enforced inside the schema at all. A real owner of such a limit must reject **before** a
file ever reaches git — git's full publish history never truly drops a
committed blob, even after a revert — so "too big" has to mean "never committed," not
"committed, then reverted."
