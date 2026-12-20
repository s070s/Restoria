# Bundled icon set — Lucide

The `"lucide:<icon-id>"` icon reference convention (`src/lib/schema.ts`'s `IconRef`,
plan 26 §5.6) resolves against [Lucide](https://lucide.dev) — already a dependency
(`lucide-react`) and already used directly by ~17 components across `src/components/**`
and `src/app/[locale]/**`.

Re-verified against the installed version, `node_modules/lucide-react/package.json`:

- **Version:** `1.33.0`
- **License:** ISC (`node_modules/lucide-react/LICENSE`) for the Lucide project itself.
- A small subset of icons (the originals Lucide forked from the
  [Feather](https://feathericons.com) project — `airplay`, `alert-circle`, `arrow-*`,
  `calendar`, `check`, `chevron-*`, `clock`, `search`, and others; the installed
  `LICENSE` file lists the full set) carry Feather's own **MIT** license
  (Copyright (c) 2013-present Cole Bemis) instead, reproduced below alongside it. Both
  are permissive, attribution-preserving licenses — no royalty, no share-alike
  obligation — so no template preset built on this set carries any licensing
  restriction beyond keeping this notice.

Both license texts, verbatim from `node_modules/lucide-react/LICENSE`:

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project — see
node_modules/lucide-react/LICENSE for the full, current list.

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Re-verify the installed version and license text here if `lucide-react` is ever
upgraded across a major version — this note is a snapshot, not a live pointer.
