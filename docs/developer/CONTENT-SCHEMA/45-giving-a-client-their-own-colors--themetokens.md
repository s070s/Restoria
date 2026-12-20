# Giving a client their own colors — `theme.tokens`

[`globals.css`](../../../src/app/globals.css) defines the whole palette as CSS custom
properties on `:root`. `theme.tokens` overrides any of them for one instance. Every
token is a `{light, dark}` pair (plan 14 §4a.6/task 14) — no
implicit single-value fallback, both are required:

```json
"theme": {
  "tokens": {
    "--gold": { "light": "#1e88e5", "dark": "#90caf9" },
    "--background": { "light": "#ffffff", "dark": "#0b0a09" },
    "--radius": { "light": "1rem", "dark": "1rem" }
  }
}
```

Keys are custom-property names exactly as `globals.css` writes them (`--gold`, not
`gold`); values are any CSS value (a token with no real light/dark difference, like
`--radius` above, just repeats the same value in both). The locale layout renders
them into a `<style>` element as a `:root:root{...}` block (the light values) plus a
`@media (prefers-color-scheme: dark){:root:root{...}}` block (the dark values) — the
doubled selector outranks `globals.css` without depending on which order the two
stylesheets end up in, and the visitor's OS/browser preference (not a build-time
choice) decides which block applies. Set no tokens at all and neither block is
emitted.

Two pages render outside the locale layout, so that `<style>` never reaches them: the 404
(`src/app/global-not-found.tsx`, Cloudflare's `out/404.html`) and the `/` redirect
(`src/app/(root-redirect)/layout.tsx`). They read `--background` and `--foreground` straight from
`theme.tokens` at build time (`resolveRootColors()`, `src/lib/theme.ts`) and paint them as
inline styles — the **light** value only, since an inline style cannot follow
`prefers-color-scheme`. The 404 (UXF-36) also emits the theme's own stylesheet (`themeStyleSheet()`) and
paints with `var(--background, <light value>)`, so its dark values follow the visitor's color scheme
like the rest of the site; under `/en` an inline script only sets `data-nf-first="en"` on `<html>` and CSS puts
the English block first (`ROOT_NOT_FOUND_ORDER_SCRIPT`; no node moves, so
hydration keeps the markup, and `<html lang>` stays Greek while the English block carries `lang="en"`; the page's one
`<h1>` is visually hidden and names both titles, the English half in a `span lang="en"`, and the two visible titles are
paragraphs, UXF2-B6-C). It links to the home page and, for each language whose contact page the site serves
(`rootNotFoundContactLinks()`), to the contact page. A theme that sets neither leaves them `globals.css`'s own `#0c0b09` /
`#f3ede3`, and a value that fails the check below is skipped there too. `global-error.tsx`
keeps its literal palette by design: it is a client component, so reading the theme there
would ship the whole document to the browser. It is light by default and dark only through a
`prefers-color-scheme: dark` rule, and it speaks English when the address starts with `/en`
(UXF2-B6-C).

`themeStyleSheet()` also writes `color-scheme:light` into the `:root:root` block (the browser's own
controls and scrollbars follow the page) and `color-scheme:dark` into the dark block only when the dark
`--background` is a hex color with a relative luminance under 0.5; a site whose dark values equal its
light ones stays light (UXF2-B6-C).

This field **had no reader** until 2026-09-05: an owner could fill it in, get a green
build, and see no change. It is the rebrand seam for the template — without it every
instance ships instance #1's gold-on-near-black.

Values are validated at parse time, like `contact.hours`'s clock times and for the same
reason: they are written into a `<style>` element on every page, so a value containing
`<`, `>`, `{`, `}`, `;` or a backslash is a content file rewriting the document, and it
is rejected with the offending token's name rather than published. `light` and `dark`
are validated (and skipped-if-invalid at render time) independently — a bad `dark`
value drops only that side, not the whole pair.

> `theme.preset` was removed in the same change. It named a preset system that was
> never built, so it was a label the build ignored.

`src/lib/contrast.test.ts` checks the **effective** palette in **both** modes —
`globals.css` with the current `content/content.json`'s `theme.tokens` layered over
it via `resolvePalette()` (`src/lib/contrast.ts`, which takes a `"light" | "dark"`
mode), the same thing the `:root:root` / `@media` pair does in the browser — not just
the template's own defaults. A client rebrand through `theme.tokens` that makes a
token illegible in *either* mode fails `npm test`, the same as an illegible template
default would; this is the template-side, test-time half of that guard.

The editor's style editor (plan 15 task 11) is the CMS-side, live half: `src/lib/
contrast.ts`'s `validateThemeContrast()` re-runs the same named checks (input
boundary 3:1, destructive text 4.5:1, body text 4.5:1) against the *draft*
`theme.tokens` on every edit, using `src/lib/base-palette.ts` — a plain-JS mirror of
`globals.css`'s `:root` block, kept in sync by `base-palette.test.ts` reading the
real file — instead of fetching a built stylesheet at runtime. A failure is a warning: the Style panel offers «Διόρθωση», and the publish list shows it while the publish goes ahead (`src/lib/publish-status.ts`). Neither save nor publish is blocked. Note that
`globals.css`'s own base palette is a **permanent** dark theme with no
`prefers-color-scheme` variant of its own — only an explicit `theme.tokens` override
gets the dual light/dark treatment described above; this is a deliberate design
choice, not a gap the editor needed to fill.
