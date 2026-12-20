# Hiding a section — `pages[].sections[].hidden` (plan 34)

Either section shape — an inline `{type, props}` pair or a `$ref` entry — takes an optional
`hidden: boolean`. `hidden: true` keeps the section on the page in the editor, with all its
content, but leaves it out of the published site: `resolveSections` (and so `readers.getPage`)
skips it, and so does `readers`' `findSection`.

```json
{ "type": "prose", "props": { "heading": { "el": "…", "en": "…" } }, "hidden": true }
```

- **Optional, no default.** A document that never hid anything parses and saves without the
  key; the editor writes `hidden: true` and **deletes** the key on unhide (`hidden: false`
  renders exactly like no key).
- **Not `Block.hidden`.** A block's `hidden` makes the whole block a popup body ("A hidden
  block models a popup/modal", above); an entry's `hidden` hides one placement, and a `$ref`
  entry can be hidden while other placements of the same block still show.
- **Raw indices.** `visibleSectionIndices(content, sections)` (`src/lib/content-resolve.ts`)
  lists the raw index of every section `resolveSections` renders, with the same two rules
  (hidden, or a `$ref` to a missing block, is skipped), so the editor's preview can tell which
  entry a rendered section came from.
- **Routing.** The routing rules (`resolvedPages` in `src/lib/page-rules.ts`: navigation, sitemap,
  pruning, the `[slug]` route) skip hidden sections too, so a page whose sections are all hidden is
  treated exactly like a page with no sections — a page served by the `[slug]` route is then not
  routed, linked or listed.
- `unassigned[]` entries accept the same flag (the same `SectionEntry` shape).
