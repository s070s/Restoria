# Blog posts live outside content.json — `content/blog/`

Blog posts (plan 14 §4a.3/task 11) are modeled as files **sibling to** `content.json`,
never as entries inside `pages[]`:

- [`content/blog/_index.json`](../../../content/blog/_index.json) — a manifest array
  (`BlogIndex`, currently `[]`) of `BlogIndexEntry` summaries: `slug`, `title`,
  `excerpt`, `coverImage`, `tags`/`categories`, `status: "draft" | "published"`,
  `publishedAt`, `updatedAt`.
- one file per post (`BlogPost` — `BlogIndexEntry` plus `body` and an optional `seo`
  override), not yet created since there are no posts.

The split exists so publishing one post never re-serializes the whole site's
`content.json`. `ContentSchema.parse()` has zero knowledge of any post file — the two
are independently loadable, which the schema tests assert directly. `content.json` only
carries the on/off switch and enough config to list `/blog` (the route itself is fixed at `/blog`; a stored `basePath` is dropped on load, and the next save leaves it out):

```json
"blog": { "enabled": false, "categories": [] }
```

A post's `slug` is its address and its file name (`content/blog/<slug>.json`): the one slug shape
(lower-case latin words joined by single hyphens, at most 63 characters, never a Windows device name), and
unique in `_index.json` (`BlogIndex` refuses a second entry with the same slug). A category or tag name
is also a file name and an address of the build, so it must not be empty, start or end with a space, be a
Windows device name, or contain `< > : " / \ | ? * # %`; `blog.categories` must also not repeat a name that
differs only in letter case.

**`body: Section[]`** (plan 24 Task 1/§2) — the exact same shape as a page's
`sections[]`, `blocks`/`$ref` included (see "Reusable sections" above), so a post body
renders through the identical `SectionRenderer`/registry every page already uses. Plan
14 originally sketched `body` as plain bilingual text ("a richer block array is a later
cut"); this is that cut.

```json
{ "type": "prose", "props": { "heading": null, "body": { "el": "…", "en": "…" } } }
```

`prose` (registered in [`src/components/sections/index.tsx`](../../../src/components/sections/index.tsx),
component at [`src/components/sections/prose.tsx`](../../../src/components/sections/prose.tsx))
is the one section type a post needs to hold writing at all. `body` stays a plain bilingual
string, like the other long texts; it renders as one `<p>`
per blank-line-separated paragraph, since a post body is long-form in a way a teaser
sentence isn't, and a paragraph may carry the rich text subset below. `prose` works identically on an ordinary page's `sections[]` — it isn't
blog-only, it's just registered once and reusable anywhere. A `prose` with no `body` — which
is how the editor's «Προσθήκη ενότητας» creates it, as `props: {}` — renders as an empty
section rather than failing the build, and the editor's typed form for it offers `heading` and
`body`.

**Rich text in long texts (plan 42).** The long texts — `prose.body`, each `legal` clause's `p`, the
`about-doctor` bio, the `intro-video` intro, FAQ answers (`faq` section and `services[].faq[].a`),
`services[].body`, `services[].sections[].text` and a freeform `text` element — are still plain
`{ el, en }` strings, but a paragraph may use a tiny Markdown subset
([`src/lib/rich-text.ts`](../../../src/lib/rich-text.ts)), which the editor writes for you:

- `**bold**`, `*italic*`, `[words](address)` — the address must pass `safeHref` (a site path `/…`,
  `#anchor`, `https://…`, `mailto:`, `tel:`); any other (`javascript:`) keeps the words and drops the link.
- a paragraph whose every line starts with `• ` or `- ` is a bullet list; with `1. `, `2. ` … a numbered list.
- a paragraph that is one line starting with `### ` is a sub-heading (one level only).
- a blank line starts the next paragraph; `\*`, `\[`, `\]`, `\\` and a `\` before a line's mark keep it literal.

Only these exact shapes are read, so a text without them renders byte for byte as before. The site
renders it with `RichText` ([`src/components/shared/rich-text.tsx`](../../../src/components/shared/rich-text.tsx)),
from React elements only (never raw HTML). A legal clause or a freeform text without any formatting
stays one `<p>`, as it always was.

- A post page publishes `og:type` article, `article:published_time` (when the post has a publish date) and
  `article:modified_time`, and its cover as `og:image` when the cover is a raster (an SVG or no cover keeps the
  site's card). `articleOpenGraph()` in `src/lib/seo.ts` builds it from the layout's block.
- A post page also carries a `BlogPosting` JSON-LD block (`buildBlogPostJsonLd()` in
  `src/lib/blog-structured-data.ts`): headline, URL, language, description (the post's SEO description, else its
  excerpt), `datePublished` (when set), `dateModified`, the raster cover, and the business node's `@id` as author
  and publisher (a post has no author field).

The loader that reads `content/blog/*`
([`src/lib/blog.ts`](../../../src/lib/blog.ts) — `getBlogIndex()`/`getBlogPost()`/
`getPostsByCategory()`/`getPostsByTag()`/`getAllCategories()`/`getAllTags()`, each
excluding `status: "draft"` posts) and the `/blog` index route
([`src/app/[locale]/blog/page.tsx`](../../../src/app/[locale]/blog/page.tsx), plan 24 Task 3)
the per-post route
([`src/app/[locale]/blog/[slug]/page.tsx`](../../../src/app/[locale]/blog/[slug]/page.tsx), plan
24 Task 4 — renders `body` via the same `SectionRenderer` every page uses, through the
newly-exported `resolveSections()`), the category archive route
([`src/app/[locale]/blog/category/[category]/page.tsx`](../../../src/app/[locale]/blog/category/[category]/page.tsx),
plan 24 Task 5 — one page per entry in the DECLARED `blog.categories[]`, never per string a
post happens to carry), and the tag archive route
([`src/app/[locale]/blog/tag/[tag]/page.tsx`](../../../src/app/[locale]/blog/tag/[tag]/page.tsx),
plan 24 Task 6 — one page per tag any *published* post actually carries; unlike
`categories[]` there is no declared tag list, by design) now exist — plan 24's full `/blog`
route set is done. An empty
`_index.json` with `blog.enabled: false` still changes no build output — `npm run
postbuild`'s `prune-disabled-pages.mjs` deletes every `/blog*` file Next emits whenever
`blog.enabled` isn't `true`, the same soft-404 fix already applied to `pages[].enabled:
false`.
