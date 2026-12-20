# Server-side redirects — `redirects[]` + `out/_redirects`

301 redirects are a standard feature of the original spec; the static export has no
server-side redirect capability beyond `out/_redirects`.
`redirects[]` (each `{from, to, permanent}`, `permanent` defaulting `true`) is emitted
by [`scripts/emit-redirects.mjs`](../../../scripts/emit-redirects.mjs) (wired as `postbuild`,
alongside `prune-disabled-pages.mjs`) to `out/_redirects` — Cloudflare's
Pages-inherited `/from /to 301`/`302` syntax, one line per complete entry.

The file always starts with `/ /el 302` (`rootRedirectLine`, plan 40 A15): the bare address
`/` has no page of its own, so the host sends it to the default language's home before any
page or script loads. An empty or unset `redirects[]` therefore still emits the file, with that
line only. The meta-refresh page `src/app/(root-redirect)/page.tsx` stays as the fallback for a host that ignores
`_redirects` (and for `npm run dev`). A site that has a complete row of its own for `/`
(`redirectsRoot`) keeps its row and the automatic line is left out, so no path has two rules.

After the site's own rows come the language-less page rules (`localeLessRedirectLines`, SEO-22): one permanent 301
per live page of the default language (the enabled pages and the service pages; not the home page, which is `/`), from
its address without a language to its page, e.g. `/contact /el/contact 301` and `/services/rezum /el/services/rezum 301`,
so a link typed or shared without the language lands on the page instead of a 404. With `blog.enabled` the blog gets
two more: `/blog /el/blog 301` and `/blog/* /el/blog/:splat 301` (AUD-06-b-003). A site's own row for the same address
wins (it comes first and the line is not written twice). They add one rule per page (two with the blog) to the host's limit of 2,000 plain rules.

The file always ends with four permanent clean-address lines (`CLEAN_ADDRESS_REDIRECT_LINES`, audit SITE-012):
`/index.html / 308`, `/*/index.html /:splat 308`, `/*.html /:splat 308` and `/*/ /:splat 308`, so `/el/about/`,
`/el/about.html` and `/el/index.html` answer 308 to the clean address instead of the host's own temporary 307. They
come after the site's rows, so a row of the site for such an address wins; they use 3–4 of the host's 100 rules with
`*`.

Both paths are read without the white space around them (`redirectPath`): Cloudflare's parser
trims a line and splits it on white space, so `/el/about ` is the rule for `/el/about`. The editor
stores them trimmed (`writeRedirects`), and the script writes a line only for an entry that is a
rule (`redirectRule`: both ends filled, no white space inside either). Any other entry — a row
still being typed when the draft was published — is left out and named in a build WARNING, never
written, since its pieces could read as another rule.

The script refuses the build if any `redirects[].from` equals a live, enabled page's
own canonical path (`/el/about`, `/en/about`, etc.) — a self-redirect loop guard, since
that check needs the locale-prefixed routes Next actually built, which
`ContentSchema.parse` has no way to compute. The guard also covers the doctor's service pages
(`/el/services/<slug>`, `/en/services/<slug>`), which are not `pages[]` entries. A `from` is matched
as Cloudflare matches it (`*` is anything, `:name` one path segment; a missing leading slash is added,
a query or fragment dropped), so a pattern that covers a live page (`/*`, `/el/*`) is refused as well,
and so is a redirect over `/admin` or `/admin/preview` (`EDITOR_PATHS`, reserved for the editor's
preview frame), and one over the folder of the site's own files
(`/_next/` — `SITE_FILES_PATH`): Cloudflare runs the redirects before it looks for a file, so every
page would lose its scripts and styles. The match is a token walk, not a regular expression, so
a path of any shape (`/**********x`) costs the pattern's length times the path's. Cloudflare applies a
rule with one `*` and distinct `:name`s only and drops any other: the editor says so under the list
(`redirectPatternProblem`), and the check still judges such a path as what it spells. The rule itself
is `src/lib/redirect-check.ts` (`liveSitePaths`, `redirectRule`, `redirectCollisions`), which the
script and the editor share: the editor warns under the redirects list (for exactly the rows
`redirectCollisions` returns), shows a notice on every tab and
keeps «Δημοσίευση» disabled while a redirect starts at a live page (`redirectProblem`), so the
collision is caught before a commit, not by a failed build. Drafts and local saves are not blocked.

**Limits.** Cloudflare reads at most 2,000 rules without `*` or `:name`, at most 100 with one, and a
line of at most 1,000 characters; a rule past a limit (or with two `*`, or one `:name` twice) is dropped
with a warning only its own log shows, so the redirect silently does nothing. The schema does not cap
`redirects[]` (a document valid today stays valid; plan 40 A22). `redirectLimits` (`src/lib/redirect-check.ts`)
counts the way the host does, the automatic `/` rule included, and the three places say it: a line under
the editor's redirects list (`redirectLimitWarnings`), a WARNING in the build log, and the pre-publish
check `redirects_ignored` (a warning that names each row; it never blocks). The rows are still written.

**Unverified under this repo's unified Workers static-assets flow specifically** — only
`_headers` has been empirically proven working so far (plan 20 §4). A passing build
only proves `out/_redirects` was written correctly, not that Cloudflare actually serves
the redirect; re-verify live after the next deploy that uses this file.
