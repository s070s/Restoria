# `theme.shape` and `theme.motion` — roundness and motion (DRK1112)

Two optional objects of `theme`, both **not** defaulted (the rule of `letterCase`: a `shape: {}` written into every saved document
would stop an older engine's build at `check-dropped-keys`), so a document that never sets them parses, saves, renders and builds exactly as before.
A missing key, and the keyword that names today's look, mean today's exact output: `lookStyleSheet` (`src/lib/theme.ts`) returns `""`
and no attribute is written. The editor's «Στρογγυλότητα» and «Κίνηση» rows (`src/app/admin/shape-editor.tsx`, `motion-editor.tsx`, in the Στυλ tab)
store nothing for today's look (`withShape`, `withMotionLevel`) and drop the object with its last key.

```json
"theme": {
  "shape": { "corners": "round", "buttons": "pill", "menuBar": "floating" },
  "motion": { "level": "calm" }
}
```

**`theme.shape`** (`src/lib/theme-shape.ts`)

| Key | Values (**first column bold = today's look**) | CSS written by `shapeStyleSheet` |
|---|---|---|
| `corners` | `square`, **`standard`**, `soft`, `round` | `--radius` = `0rem`, (nothing: `0.375rem`), `0.75rem`, `1.25rem` — every `rounded-*` utility (cards, photos, fields) derives from it; and `:root:root .m-card{border-radius:calc(var(--radius) * 1.4)}`, so a card is one step rounder than the fields in it |
| `buttons` | **`pill`**, `rounded` | `--shape-button-radius:0.75rem` for `rounded`, and `:root:root .m-button,:root:root .site-button.rounded-full{border-radius:var(--shape-button-radius)}`: the hook class and every `Button` drawn as a pill (the header's button, the phone sheet's) |
| `menuBar` | **`bar`**, `floating` | `--shape-menu-inset:0.75rem` and `--shape-menu-radius:1.5rem` (a card on a phone), and from `lg` (64rem) `--shape-menu-radius:9999px` (a pill) |

Only the variables and rules that differ from today's are written, in one `:root:root{…}` rule, then the `.m-card` and button rules, then (a floating bar) the
`@media (min-width:64rem)` rule, after the letter-case rules in the same `<style href="theme-tokens">`. The hook classes `m-card` (the service, photo, quote and
credentials cards, the social-links cards and the review link cards) and `m-button` (the hero, call-to-action, services, video, episode and audiobook buttons) are in `src/lib/parts/recipes.ts`.

**The floating menu bar.** `isFloatingMenuBar(theme)` is what `SiteShell` asks; it hands `Navbar` `floating: true` only then, so every other site gets the
header it always had (`navbar-golden.test.ts`). The header keeps only its place (`FLOATING_HEADER_CLASS`: fixed, full width, no background, so an announcement bar stays a
full-width strip above the bar). Inside it a card (`floatingCardClass`, `navbar-classes.ts`) is the bar: inset by `--shape-menu-inset` (12 px) from the screen edges and
the top, at most `max-w-6xl` wide, `border-border`, a solid `bg-background` (no transparency, no blur), `shadow-md` (`shadow-lg` after a scroll of 24 px), and
`rounded-[var(--shape-menu-radius)]`: a card of 1.5rem on a phone (the bar's and the top bar's second row are inside it), a pill from `lg`. It is solid over the hero as
well as after the scroll, and clips nothing, so the desktop menu's drop-downs hang below it. The phone menu sheet takes the corner of its inner side
(`FLOATING_SHEET_CLASS`: 1.5rem on `data-[side=right]` or `left`, `overflow-hidden`) and is unchanged for a site without the floating bar.

**`theme.motion`** (`src/lib/motion.ts`)

`level` is `off`, `calm` or `lively`; absent means the engine's present reveal and hover values (none of the three). The level reaches the page twice: as
`data-motion="<level>"` on `<html>` (`motionAttribute`, written by `src/app/[locale]/layout.tsx` only when a level is set), and as CSS variables on `:root`
(`motionStyleSheet`): `--motion-reveal-distance`, `--motion-reveal-duration`, `--motion-stagger`, `--motion-lift-distance`, `--motion-lift-duration`,
`--motion-welcome-distance`, `--motion-welcome-duration`, `--motion-image-fade`, `--motion-page-fade` (values in `MOTION_VALUES`: `off` is zero, `calm` is 28 px over
750 ms, 90 ms apart, with a 4 px lift over 220 ms, an 18 px / 700 ms welcome, a 500 ms photo fade and a 250 ms page fade; `lively` is 48 px over 900 ms, 120 ms apart, a 6 px lift over 240 ms, a 28 px / 850 ms welcome, a 650 ms photo fade and a 320 ms page fade; DRK1113 made calm clearly visible: the first calm set was smaller than the engine's entrance before levels existed). The rules that read them are at the end
of `globals.css` (the entrance `.reveal-in`; the lift of `m-card` cards that hold a link and of `m-button`; the top section's welcome, which fades the specialty and the
buttons once and never the name or the photo; the phone menu's sheet; the menu bar's scroll shadow; for `calm` and `lively` the photo fade and the page fade) and in `reveal.tsx`
(the gap between neighbors' entrances: `--motion-stagger`, at most four). A site with no level has neither the attribute nor the variables, and the entrance's fallbacks are
today's 32 px over 0.7 s. Only `opacity`, `transform`, `translate` and `box-shadow` move, so the layout never shifts, and the server HTML is never hidden. Reduced motion is a CSS media
query over those rules, never a level: it shows every section at once and stops every animation and transition. The plain-words audit for the Owner is `docs/owner/MOTION-AUDIT/`.

`pages[].sections[].motion` (an inline section only) is `"off"` or absent: that one section keeps still whatever the level says (`sectionMotionOff`): no entrance, no lift,
no welcome. A public page draws it inside `<div data-motion="off" class="contents">` (`MotionOffScope`, `src/components/sections/index.tsx`; the editor's slot carries the
attribute itself), which `globals.css` and `Reveal` read like `<html data-motion="off">`; every other section's markup is unchanged. The outline's ⋮⋮ menu has «Χωρίς κίνηση»
(`setSectionMotionOff`, `section-ops.ts`); it removes the key again. A block placement has no such key, so «Αποθήκευση ως κοινή ενότητα» and a pop-up drop it. It is a single-value literal, so it needs no editor label; any other value is refused on parse.
