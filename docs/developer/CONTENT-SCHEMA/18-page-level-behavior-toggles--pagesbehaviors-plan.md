# Page-level behavior toggles removed — `pages[].behaviors` (RS-AUD-20)

The two page switches «Σταθερή κεφαλίδα» (`stickyHeader`) and «Ομαλή κύλιση» (`anchorNav`) were removed by RS-AUD-20: no
renderer ever read them (the header is fixed on every page and the page scrolls smoothly unless the visitor asks for reduced
motion, see `globals.css`). `pages[].behaviors` is no longer in the schema and the editor no longer shows it.

Documents saved earlier may still hold a `behaviors` object: parsing drops it, and `pages[].behaviors` is in
`DROPPED_KEYS_IGNORE` (`src/lib/dropped-keys.ts`), so the dropped-keys check does not report it.
