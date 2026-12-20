# `unassigned` — the orphaned-content holding pen (plan 26 §3.3)

`coreShape.unassigned: SectionEntry[]`, defaulting to `[]`. Never rendered on any page.
It was made for template switching (plan 26): real section content that a newly picked preset's `pages[]` had
nowhere to place would land here instead of being dropped. Plan 26's preset library and its switch were never
built, and their unused code was removed (todo p06-04, 2026-10-10): new sites start from the doctor example
(«Νέος πελάτης…», `src/app/(control-plane)/restoria/lib/client-preset.ts`), so nothing writes this field today.
It stays in the schema so a document that carries it still opens: the editor lists its entries in «Χωρίς θέση»
(under the page's «Ενότητες»), where each can be placed on a page or deleted. Both `SectionEntry` shapes (an inline `{type, props}` pair or a `$ref` block
reference) are accepted, the same union `pages[].sections[]` already uses. Backward
compatible: every existing `content.json` gets `unassigned: []` by default, identical
build output.
