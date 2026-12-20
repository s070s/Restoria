/**
 * Per-site limits (plan 14 §4a.7/task 15), named here instead of scattered as
 * magic numbers. Only `maxPages` is enforceable inside `ContentSchema.parse`
 * (see `schema.ts`'s `pages` field) — it's the one limit zod can see, since
 * everything else needs knowledge `ContentSchema.parse` doesn't have.
 *
 * `maxFileBytes` and `mediaBudgetBytes` are **not** checked here:
 * `ContentSchema.parse` has no knowledge of `content/media/`'s on-disk bytes,
 * or of an in-flight upload. Their owners:
 * - `maxFileBytes` — the editor's media library, at upload time (`MAX_UPLOAD_BYTES` in
 *   `src/app/admin/media-library.tsx` holds the same 25 MB).
 * - `mediaBudgetBytes` — no code reads it yet; it records the agreed size ceiling of `content/media/`.
 *
 * Both must reject **before** a file ever reaches git: git's full publish
 * history never truly drops a committed blob, even after a
 * revert, so an upload-time reject is the only point where "too big" can
 * still mean "never committed" rather than "committed, then reverted."
 */
export const LIMITS = {
  maxPages: 100,
  maxFileBytes: 25 * 1024 * 1024,
  mediaBudgetBytes: 175 * 1024 * 1024, // decision 7: ~150-200MB working set
  maxVideoBytes: 3 * 1024 * 1024, // RS-UI-HERO-VIDEO: a first-screen cut-out video (checked at upload and by the media route)
} as const;
