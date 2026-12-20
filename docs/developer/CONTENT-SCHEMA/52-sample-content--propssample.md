# Sample content — `props.sample`

Zod validates shape, never truthfulness: nothing stops a copied template fixture's
placeholder testimonial from shipping under a real client's name unchanged (plan
22 item 6, clause 1). Mark a placeholder testimonial with `"sample": true`:

```json
{ "quote": { "el": "...", "en": "..." }, "author": "Demo Client", "sample": true }
```

While `identity.noindex` is `true` (a pre-sale/prospect demo), sample entries render
normally — nothing changes. Once `identity.noindex` flips to `false` (launch), `npm run
build` refuses to build at all if any sample entry is still present and would actually
render, failing with a named error listing the count and kind. This is enforced in
[`src/lib/readers.ts`](../../../src/lib/readers.ts)'s `getTestimonials()` (the testimonials a
`reviews` page section holds, which the reviews strip shows when there are no featured reviews),
the same pattern `narrowToDoctor` uses — the build aborts during "Collecting page data" and
writes no `out/`, rather than shipping the placeholder. `docs/developer/RUNBOOK/`'s launch
checklist still asks a human to replace sample content by hand; this is the backstop for
when that step gets missed.
