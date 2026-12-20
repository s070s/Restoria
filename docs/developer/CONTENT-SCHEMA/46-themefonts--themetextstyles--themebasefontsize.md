# `theme.fonts` / `theme.textStyles` / `theme.baseFontSize` (plan 26 §5.1/§5.3; engine-doctor-parity §3.1–§3.2)

Three `Theme` fields describe a client's typography. They are read by two build-time
consumers: the **generated fonts module** (`src/generated/fonts.ts`, written from
`theme.fonts` at `predev`/`prebuild` — p17-34) and the **typography stylesheet** (built from
`theme.textStyles`, `theme.baseFontSize` and the `system` font stacks, and emitted with the token
CSS — p17-35).
**Status:** all three are read. The schema, its defaults, the Greek labels, the editor's style
editor's handling of the optional fields, the generated fonts module and the typography
stylesheet are in; a site that sets none of them emits nothing new.

```json
"theme": {
  "baseFontSize": 106.25,
  "fonts": {
    "heading": { "family": "Manrope", "source": "google", "url": null, "fallback": "sans-serif", "weights": [300, 400, 700] },
    "body": { "family": "Manrope", "source": "google", "url": null, "fallback": "sans-serif", "weights": [300, 400, 700] }
  },
  "textStyles": {
    "body": { "fontRef": "body", "weight": 300 },
    "heading1": { "fontRef": "heading", "weight": 700 },
    "kicker": {
      "fontRef": "body",
      "sizeRem": { "desktop": 0.75, "tablet": 0.75, "mobile": 0.75 },
      "weight": 500,
      "lineHeight": 1.2,
      "letterSpacing": 0.2
    }
  }
}
```

(That is the doctor fork's typography: Manrope 300/400/700, `html { font-size: 106.25% }`,
body 300, headings 700 as weight-only rules.)

`baseFontSize` is a percentage of the browser's default size — a positive number, so
`106.25` means `html { font-size: 106.25% }` and every `rem` on the site scales with it.
`null`, the default, leaves the browser default alone.

`fonts` is keyed by role (`"heading"`, `"body"`, …); `source` is `"google"`, `"custom"`
(an uploaded file under `content/media/fonts/`, subject to the same 25 MB/site-budget
caps as any other media) or `"system"` — `url` only means anything for `"custom"`.
`weights` (integers, default `[]`) lists the weights to load: `next/font/google` needs
them named for a non-variable family — leave them out and the build fails with next's own
error naming the family — so `[]` is only right for a variable family. Manrope is
variable, but the doctor document lists 300/400/700 anyway, as the fork does.

**What the fonts module does with `fonts`** (`src/lib/fonts-codegen.ts`, run by
`scripts/generate-fonts.mjs` at `predev` and `prebuild`, because `next/font` only accepts
literal loader calls at module scope). Only the `heading` and `body` keys are read —
`heading` is loaded into the CSS variable `--font-display`, `body` into `--font-inter` (a
name that predates `theme.fonts`; keeping it leaves `globals.css`'s `@theme` block
unchanged); any other key validates but nothing reads it. `"google"` becomes a
`next/font/google` call named after the family (`Playfair Display` → `Playfair_Display`, so
spell it exactly: letters, digits and single spaces) with the `weights` and the `latin` and
`greek` subsets *the family has* — most Google families have no Greek, so they still build,
the script warns, and Greek text falls back to the fallback stack. When the site stores that
Google font — `content/fonts/` beside `content.json`, written by the editor at the first
publish, every publish and engine upgrade (`src/lib/stored-fonts.ts`): one woff2 per weight with Google's Latin and Greek
characters, listed in `content/fonts/fonts.json`, and one `<family>-ofl.txt` with the copyright line read from the font file and the SIL Open Font License text — it becomes a `next/font/local` call on those
files instead, and the build never asks Google for it. A `"google"` family may also be a font the
engine carries itself (`src/lib/bundled-fonts.ts`; today `"Unageo"`, plan 40 F8): it becomes a
`next/font/local` call on the engine's `public/fonts/unageo/unageo.woff2` with its whole weight range
(300–900), whatever `weights` lists (the editor writes `[]`), and is never stored or asked of Google.
The schema is unchanged, so an older engine still reads the document; its build fails on the family
until «Αναβάθμιση μηχανής…», which the publish checks say. `"custom"` becomes a
`next/font/local` call on `content/media/fonts/<the file name in url>`. `"system"` loads
nothing, so this module defines no CSS variable for the role — the typography stylesheet does,
from `family` and `fallback` (below); for `"google"` and `"custom"` roles `fallback` is not
read. When both roles load exactly the same font (the same Google family and weights, the same font
the engine carries, or the same `"custom"` file), it is loaded once, into `--font-display`, and the class `restoria-shared-font` on
`<html>` makes `--font-inter` the same font (`globals.css`). A role the document leaves unset keeps the engine's typeface — Inter for `body`, EB Garamond for
`heading` — and an entry that is present but incomplete (a blank `family`, a `"custom"`
with no `url`) counts as unset and is warned about, so a half-filled form in the style
editor never fails the build; a family that is not a Google family name or a `url` that
names no file does. **`fonts` empty, or without either role → the generated file is
exactly `export * from "@/app/fonts"`**: the calls stay in `src/app/fonts.ts`, so the
`next/font` class idents on `<html>` — they derive from the calling file's path — stay
byte-identical for a site with no fonts of its own. The generated file is
gitignored; `postinstall` and `pretest` create the re-export when it is missing. Fonts are
a build input, so the editor's preview imports the same generated file as the site. It loads the draft's Google,
engine-carried and system fonts live (`src/lib/fonts-live.ts`); a `"custom"` file is not loaded live, and its role
keeps the engine's typeface there until publish.

`textStyles` is keyed by name. Five keys are fixed — `body`, `heading1`, `heading2`,
`heading3` and `kicker` (the page body, `h1`–`h3`, and the letter-spaced uppercase `.kicker`
label above headings) — and they are the ones the typography stylesheet reads, with `menu`
(`.case-menu`), `buttons` (`.site-button`) and `cardText` (`.card-text`, the service cards' text, plan 72) as
unlayered rules; any other key validates but nothing reads it. A `colorToken` on `heading1`–`heading3` also
writes an unlayered `:root h<n>.case-titles{color:…}`, so the gold promoted titles of that level take it too
(their `text-gold` utility beats the layered element rule); `case-labels` labels keep their color (plan 72). A style's `weight` should be one its font loads (its role's
`weights`; any weight for a variable family, the engine's default, a custom or a system font):
otherwise the browser shows the nearest loaded weight, and the font check
(`src/lib/font-check.ts`, `textStyleWeightProblem`) says so under the style in «Ρυθμίσεις ιστότοπου → Στυλ» and as a
publish warning (plan 39 A24). `fontRef` and `weight` are
required; **`sizeRem`, `lineHeight` and `colorToken` are optional**, so a style states only
what it sets and can set weight alone — the fork's h1–h3 rule is weight-only. (`sizeRem`
stays all-or-nothing: desktop, tablet and mobile together.) `letterSpacing` defaults to
`0`. `fontRef` points at a `theme.fonts` key; `colorToken` points at a `theme.tokens` key —
both are string references, not nested objects, so a style stays a small, reusable pointer
rather than a duplicated block of CSS values. `colorToken`, when present, is validated at
parse time the same way a `BlockRefSection`'s `$ref` is (a document-level `superRefine`,
since a field-level check can't see the sibling `tokens` map): a `textStyles` entry whose
`colorToken` doesn't resolve to a real `theme.tokens` key fails the whole parse, naming the
offending `theme.textStyles.<key>.colorToken` path; an absent one has nothing to resolve.
This is also the entire dark-mode story for text styles — every `theme.tokens` entry is a
`{light, dark}` pair, so a style's rendered color follows `prefers-color-scheme`
automatically, with nothing in `TextStyle` itself needing to know light/dark exists.

**What the typography stylesheet emits** (`typographyStyleSheet()`, `src/lib/theme.ts`).
`readers.getThemeStyleSheet()` appends it to the token CSS, so it lands in the same
`<style href="theme-tokens">` element on every page — and, being read from the readers, in the
editor's preview live. For the fork's set — `baseFontSize` 106.25, `body` 300, `heading1` to
`heading3` 700, a `kicker` of weight 500 and size 0.75rem, and both fonts loaded:

```css
:root{--heading-weight:700}
@layer base{
  html{font-size:106.25%}
  :root body{font-weight:300;font-family:var(--font-inter)}
  :root h1{font-weight:700;font-family:var(--font-display)}
  :root h2{font-weight:700;font-family:var(--font-display)}
  :root h3{font-weight:700;font-family:var(--font-display)}
}
:root .kicker{font-weight:500;font-size:0.75rem;font-family:var(--font-inter)}
```

- **`baseFontSize`** → `html{font-size:<n>%}`.
- **`body`, `heading1`–`heading3`** → rules on `body`, `h1`, `h2`, `h3` **in `@layer base`**, so any
  utility class on a component still wins — the small uppercase `h3` labels in the footer, the CV
  and the contact cards keep their look. The selector is `:root h1`, not `h1`: preflight's own
  `h1,h2,h3{font-weight:inherit}` sits in the same layer at the same specificity as a bare `h1`,
  which would then win or lose by stylesheet order alone; the `:root` prefix wins wherever React
  puts the element (the same reason the token block is `:root:root`).
- **`kicker`** → `:root .kicker{…}` **outside every layer**, so it beats the engine's own `.kicker`
  utility (`text-[0.7rem]`) whatever the order.
- **A style emits only what it names:** `font-weight` always; `font-size` from `sizeRem.desktop`,
  plus `@media (max-width:1024px)` and `@media (max-width:640px)` rules for tablet and mobile —
  only where they change the size in force; `line-height`; `letter-spacing` in **em**;
  `color:var(<colorToken>)`; and `font-family:var(--font-display)` for a `fontRef` of `heading`,
  `var(--font-inter)` for `body` (any other `fontRef` names nothing loaded, so no family).
  `letterSpacing` `0` — its default, which cannot be told from "not set" — emits nothing, so the
  kicker keeps its own tracking. A size or line height that is not positive (the style editor
  writes `0` when a size box is emptied), a weight outside 1–1000 and a number CSS cannot hold
  are skipped, not emitted, and the rest of the style still applies.
- **`--heading-weight`** is `heading1`'s weight. The mobile menu's title (`sheet.tsx` bakes
  `font-medium` into it, out of reach of any heading rule) reads
  `font-weight: var(--heading-weight, 500)`, so a doctor's title is as bold as the headings
  (the fork's `font-bold` fix) and a site with no `heading1` keeps its 500.
- **`system` fonts.** A `system` role loads nothing, so without help `--font-inter` /
  `--font-display` would be undefined and the page would fall to the browser's default serif. The
  stylesheet defines the variable from `family` and `fallback`: `theme.fonts.body` →
  `--font-inter`, `heading` → `--font-display`, e.g.
  `--font-inter:"Segoe UI", system-ui, sans-serif`. The family is quoted unless it is a generic
  keyword (`system-ui`, `serif`, …), and a `fallback` is used as written; one carrying a quote,
  a backslash, `<`, `>`, `{`, `}` or `;` is dropped, the same test a token value gets.
- **Nothing to say, nothing emitted:** no `baseFontSize`, no readable text style and no `system`
  font is the empty string — no `<style>` element at all.

`fonts` and `textStyles` default to `{}` and `baseFontSize` to `null`; empty `textStyles`
and a `null` `baseFontSize` emit nothing, so a site that sets none renders exactly as
before. Making `sizeRem`/`lineHeight`/`colorToken` optional is additive for every existing
document, but an engine that predates it rejects a weight-only style (it still requires
them) — acceptable, since `textStyles` is empty in every document today.

The editor's style editor (`src/app/admin/style-editor.tsx`) edits `tokens`, `fonts`,
`textStyles` and `letterCase` (below). It shows an absent size, line height or color as empty and never invents one
for a weight-only style; it has no field to type `weights` (it shows them, sets a family's own on a change and offers
«Διόρθωση πάχους») nor for `baseFontSize`, so a value written in the JSON is kept, untouched, while other fields are
edited.
The schema itself is unchanged; the editor keeps what it writes inside it: a weight is a whole
number from 1 to 1000, an emptied size or weight box keeps the stored value, and removing a color
clears `colorToken` from the text styles that named it (a dangling one is refused on save). A
style combination saved in the browser is applied only if it passes the same checks as `theme`
(`readStoredTheme`, `src/lib/editor-style.ts`).
