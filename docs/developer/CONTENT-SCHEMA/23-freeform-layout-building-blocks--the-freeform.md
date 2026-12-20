# Freeform layout building blocks — the "freeform" section type (plan 15 task 9)

`src/lib/schema.ts` exports `Breakpoint`, `LayoutOverride`, `ElementAnimations`,
`ElementLayout` and `FreeformElement` — schema primitives for the "freeform" section
type (plan 14 §4a.2/task 10, wired up for real by plan 15 task 9) that lets a client
place/nudge individual elements per breakpoint on top of the default responsive grid.
They are exported building blocks only in the sense that matters for `content.json`
validation: no `ContentSchema` branch or page **requires** them, so a document with no
`elements` anywhere is unaffected — `props: Record<string, unknown>` stays untyped on
every section/block, `freeform` included, so `ContentSchema.parse()` never has to know
this shape and nothing about it is a breaking/validated change. But three real
consumers agree on it and read/write it today:

- **The real production renderer** — a page's or block's `{"type": "freeform", "props":
  {"elements": [...]}}` entry, rendered by `src/components/sections/freeform.tsx`
  (registered as `freeform` in the registry that `src/components/sections/index.tsx` assembles, and in
  `src/lib/section-types.ts`'s picker) on the actual public site.
- **A freeform picture's frame** — an `image` element's `props.srcFrame` and a `gallery` row's `{src, alt, srcFrame}` (`"free"` or `"plain"`, optional and never stored by default, missing = framed): «Ελεύθερη» draws the picture without rounding, whole (`object-contain`), and a photo of known size at no more than its own size; the editor's picker writes `"free"`, «Με πλαίσιο» or clearing the picture deletes the key. A plain-path gallery row has no key.
- **«Χωρίς φόντο» (`"plain"`)** — the third value of every `*Frame` key in this document (RS-IMGFRAME-06; stored the same way, optional, never stored by default, never set by a preset or a random look; a quickstart file sets it only through its «Πλαίσιο φωτογραφίας ιατρού» choice, `design.photoFrame`, for the home hero's and the about page's portrait: `portraitFrame`): the picture keeps the framed box exactly (size, shape, rounding, clip, scaling, entrance animation) and loses only its background fill (`bg-muted/40`, `bg-gold/10`). Where the framed box has no background (the audiobook cover, a parts `image`, a freeform picture or gallery row) it draws exactly as framed. Unlike `"free"`, a parts `image` with `"plain"` still uses its `aspect`, `fit`, border, corners and shadow. An engine without this value refuses a parts tree that holds it (`srcFrame`) and the typed service keys (`practice.services[].imageFrame` and `iconFrame`), and draws every other `"plain"` with the gray tile; the publish check asks the site's engine for this value separately from `"free"` (an engine can know `"free"` but not `"plain"`), so the same publish checks apply, and the free-image zoom warning does not (the frame stays).
- **The editor** — `ElementsAnimationsEditor` (`src/app/admin/animations-behaviors.tsx`)
  adds/removes elements, sets their per-type content, their per-breakpoint grid position, and their
  motion and modal behavior (the «Κίνηση…» button opens the motion panel and writes `layout.animation`); used by the section inspector (`tab-pages.tsx` draws its fields: the tab «Περιεχόμενο»
  has each element's type and texts, «Εμφάνιση» its motion, «Διάταξη» its place on the grid) for a page's own inline
  `freeform` sections and by the blocks library (`blocks-library.tsx`, the card «Κοινές ενότητες» of «Ρυθμίσεις ιστότοπου») for
  any block's `props`. The section is called «Ελεύθερη διάταξη» in the editor; the element list no longer offers
  `spacer` (a spacer a document already holds still renders and edits).
- **The editor's own preview** — `/admin/preview` draws the page with the same section components as the site, and
  its freeform canvas (`src/app/admin/preview/freeform-canvas.tsx`) lets an element be dragged on the grid. Both use
  the identical per-breakpoint CSS via the shared `src/lib/layout-breakpoints.ts` module, so a position edit is
  visible immediately, without a rebuild.

`src/lib/layout-breakpoints.ts` is the one place breakpoint pixel widths are defined
(`MOBILE_MAX_WIDTH`/`TABLET_MAX_WIDTH`, chosen to match Tailwind v4's own `sm`/`lg`
defaults — this repo sets none of its own elsewhere) and the one place a
`LayoutOverride` becomes real CSS (`layoutOverrideDeclarations`/`freeformElementCss`) —
both the production renderer and the editor's preview import it, so they can never
silently disagree on what "tablet" means.

```json
{
  "id": "el-1",
  "type": "text",
  "props": { "text": { "el": "Γεια σας", "en": "Hello" } },
  "layout": {
    "mobile": { "order": -1 },
    "animations": { "hover": "lift", "entrance": "fade", "scroll": "none" }
  },
  "modalBlockId": null
}
```

`layout` is optional per breakpoint (`desktop`/`tablet`/`mobile`), each either `null` or
an override of `x`/`y`/`w`/`h`/`order`/`hidden`. **The one rule that must not get lost
before plan 15/26 build the editor's drag-reorder UI:** an element's position in the
`elements[]` array is the *only* authoritative DOM/reading/heading/tab order — what a
screen reader and a crawler see. `layout.<breakpoint>.order` only ever sets CSS visual
order (the `order` property) at that breakpoint; it never reorders `elements` itself.
This is the trap the plan 15 design notes flag (the plans are kept outside this repository).

The position numbers are whole numbers inside `LAYOUT_LIMITS` (`src/lib/layout-breakpoints.ts`:
`x` 0–11, `y` 0–23, `w` 1–12, `h` 1–24, `order` −99…99); the editor stores only such values, and
the CSS is made through `safeLayoutOverride`, which also cuts a span at the grid's edge, so a value
outside them (typed before the limits existed) still draws inside the grid (audit 38 FREE-5).

Per-type `props` (audit 38 FREE-3, FREE-6, BUILD-02): `text` (text), `label` (button, link) and
`alt` (image) are `{el, en}` pairs, resolved per language like every section prop; an older plain
string still renders as is and is read by the editor as its Greek half. `href` is a site path
(`/contact`, drawn through the locale-aware `Link`, a typed `/el` or `/en` dropped by
`src/lib/localized-href.ts`), an anchor, or an http(s)/mailto/tel URL. A gallery's `images` are
`{src, alt}` rows (`alt` an `{el, en}` pair); an older plain path still renders, with an empty alt.

`layout.animations` (plan 15 task 12) is the one part of `layout` that
is **not** per-breakpoint: a small, fixed set of hover (`none`/`lift`/`glow`), entrance
(`none`/`fade`/`slide-up`) and scroll (`none`/`fade-in`) presets. It is the old form: the editor no longer offers it
(the «Κίνηση…» panel writes `layout.animation`, below), and a stored value still draws as it always did. The renderer puts `ff-hover-<preset>` and `ff-enter-<preset>` classes on
the element's cell (`freeformEffectClasses`, `src/lib/freeform-values.ts`), drawn by
`src/app/globals.css` — lift and the entrances only under `prefers-reduced-motion:
no-preference` — and wraps a `scroll: "fade-in"` element in the site's `Reveal` (one shared
`IntersectionObserver`, audit 38 FREE-2). `layout.animation` (RS-ANIM-02, «The `animation` setting» below) is the optional
new form: when it is present it replaces `animations`, and a value equal to one of the old presets draws as that preset. `FreeformElement.modalBlockId` (meaningful only for
`type: "button" | "link"`) is the other half of task 12 — see "A hidden block models a
popup/modal" above.

`props` is untyped, but the three URL-bearing ones are not trusted: a `button`/`link`'s
`href`, a `video`'s `url` and a `map`'s `embedUrl` are checked as they render — an unsafe link
draws no button, and an embed that is not on the allow-list draws no frame. See "Links and
embeds — URL rules" below.

## Icon references — `IconRef` (plan 26 §5.6)

A content-editable icon, once an element/section prop actually carries one, is a string
of the form `"<setName>:<icon-id>"`, e.g. `"lucide:phone"` — `src/lib/schema.ts` exports
this as `IconRef`. Today only the `lucide` set is bundled (`lucide-react`, already a
dependency; license recorded at
`templates/_shared-media/icons/LICENSE-NOTE.md`, which exists in the Restoria repo only),
but the `<setName>:` prefix exists so a second set can be added later without renaming
any existing content.

`icon-id` is Lucide's own kebab-case id (`"alert-circle"`, not `"AlertCircle"`).
Resolving a reference to an actual import is the renderer's job: convert to PascalCase
(split on `-`, capitalize each segment, join — `"alert-circle"` -> `"AlertCircle"`) and
look that up as a named export of `lucide-react` (every icon is exported under both its
plain name and a `<Name>Icon` alias). `IconRef` is exported as a schema primitive only,
the same as `Breakpoint`/`ElementLayout`/`FreeformElement` above — nothing in
`ContentSchema` wires an icon-typed prop into any element or section yet.
