# Editor-facing robots.txt additions — `identity.robotsExtra`

Plan 20 task 12. `robots.txt` is otherwise fully code-generated
([`src/app/robots.ts`](../../../src/app/robots.ts) + [`src/lib/seo.ts`](../../../src/lib/seo.ts)'s
`robotsPolicy`) — `identity.robotsExtra: string[]` lets a client add narrow directives
(e.g. blocking `/staging/`) without editing TypeScript, without being able to remove or
override the mandatory `Allow: /` / `Sitemap:` lines. Each entry must be one whole line
(no line break) starting with `Disallow:`, `Allow:`, or `Crawl-delay:` — anything else fails the parse,
so an entry can't smuggle in an unrelated directive. An unset/empty array produces
`robots.txt` byte-identical to before this field existed.

```json
"identity": { "robotsExtra": ["Disallow: /staging/", "Crawl-delay: 5"] }
```

`robotsExtra`'s lines land after the mandatory `Allow: /`, grouping duplicates of the
same directive into one line each rather than the last one silently overwriting the
rest. They do **not** land after `Sitemap:` as such — Next's robots.txt serializer
always renders the whole rules block (`Allow`, `Disallow`, `Crawl-delay`, then these
extras) before the file-level `Sitemap:` line, for every rule, with no override point
(confirmed by reading `resolve-route-data.js` directly, per this repo's `AGENTS.md`: the
`MetadataRoute.Robots` shape differs from older Next). The real, achievable order is
`Allow: /`, then `robotsExtra`'s lines, then `Sitemap:` — still strictly after the
mandatory allow line and still with `Sitemap:` last, just not literally after it.
