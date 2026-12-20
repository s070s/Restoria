# Reusable sections — top-level `blocks` + `$ref` (schemaVersion 2)

A page's `sections[]` entries can now take either shape:

```json
{ "type": "prose", "props": { "heading": "…" } }
```
```json
{ "$ref": "shared-cta", "mode": "synced", "props": null }
```

The first is unchanged: an inline `{type, props}` pair, authored once, used once.
The second points at a top-level `blocks` entry instead — a shared header, footer CTA,
or any section worth authoring once and placing on several pages:

```json
"blocks": {
  "shared-cta": { "type": "cta-band", "props": { "title": "Book an appointment" } }
}
```

`mode` decides how the reference behaves:

| `mode` | Behavior |
|---|---|
| `"synced"` | Always renders the block's current `props`. Editing the block updates every page that references it. |
| `"copy"` | Renders this entry's own `props` once set; falls back to the block's `props` only while this entry's `props` is still `null`. Diverges from the block from then on — editing the block no longer touches this entry. |

`$ref` is validated against `blocks` by a document-level check (`ContentSchema`'s
`superRefine`, not a per-field one — a field-level check can't see the sibling `blocks`
map), so a typo'd or deleted block fails the whole parse with the offending page/section
path, rather than silently rendering nothing. [`src/lib/content-resolve.ts`](../../../src/lib/content-resolve.ts)
(`resolveSectionEntry`, re-exported by `src/lib/content.ts`) resolves both shapes to the same `{type, props}` before
the section registry ([`src/components/sections/index.tsx`](../../../src/components/sections/index.tsx)) ever sees
them — the registry and every page component are unaware `$ref` sections exist.

This change bumped `schemaVersion` from `1` to `2` (`CURRENT_SCHEMA_VERSION`,
[`src/lib/migrations/index.ts`](../../../src/lib/migrations/index.ts)); every existing `content.json`
section was already a valid inline entry, so no other edit was needed to port it. `parseContent` first runs
`migrateContent`, the chain of steps that brings an older document to the current version. The chain is empty today,
so every document comes back untouched; the next change of shape adds one step there plus a version bump (the recipe
is in that file), and a document with a newer version than the engine knows fails the parse on `schemaVersion`.
The «Σύνθεση» part trees have a chain of their own (`partsVersion`, below).

## A hidden block models a popup/modal (plan 15 task 12)

`Block` also carries `hidden: boolean` (default `false`). A block with `hidden: true` is
never placed inline in any page's `sections[]` — it is only ever opened as a popup/modal,
by a `FreeformElement.modalBlockId` reference (see "Freeform layout building blocks"
below) pointing an id at it:

```json
"blocks": {
  "booking-modal": { "type": "cal-booking", "props": {}, "hidden": true }
}
```

This deliberately reuses the existing `blocks` map rather than inventing a second
content model for modal bodies — a hidden block's `type`/`props` are exactly the same
shape as any other block's. An element whose `modalBlockId` is `"booking-modal"` links to
`#modal-booking-modal` (`src/lib/popup-ids.ts`). Every section-built page — the published site's
`SectionRenderer` and the editor's preview alike — draws each block its freeform buttons open
(`pagePopups` in `src/lib/popups.ts`: once each, in the page's language, a pop-up's own pop-ups
too) as a closed native `<dialog id="modal-booking-modal">` after its sections, and the small
client component `PopupLinks` (`src/components/shared/popup-links.tsx`, rendered only on a page
that has a pop-up) opens it with `showModal()`: Esc, its close button or a click on the backdrop
close it, and the keyboard goes back to the button that opened it (audit 38 FREE-1).

A `$ref` placement of a hidden block (synced or copied) is **not drawn** on its page
(`placesHiddenBlock`, used by `visibleSectionEntries` in `src/lib/content-resolve.ts`), so a
block ticked «Κρυφή κοινή ενότητα» never shows on a page, wherever it is placed (audit 38 FREE-4).
