# «Σύνθεση» — the `parts` section type (plan 42 phase 2)

A `parts` section (or a `blocks` entry of type `parts`) holds one **tree of building parts** («Δομικά στοιχεία»)
instead of fixed named props. It is the one section type whose `props` are typed: `src/lib/schema.ts` runs
`partsPropsIssues` (`src/lib/parts/checks.ts`) on the props of every `parts` section and block, and
`partsDocumentIssues` on the whole document. Every other section's props stay untyped, so a document without a
`parts` section parses exactly as before. No new top-level key.

```json
{ "type": "parts", "props": { "partsVersion": 1, "root": {
  "id": "b1", "kind": "box",
  "props": { "layout": "grid", "columns": 3 },
  "style": { "gap": "m", "padding": "l", "width": "wide", "background": "surface" },
  "phone": { "columns": 1, "gap": "s" },
  "children": [
    { "id": "t1", "kind": "text", "props": { "role": "title", "text": { "el": "Υπηρεσίες", "en": "Services" } } },
    { "id": "l1", "kind": "list", "props": { "source": "services", "limit": 6 },
      "children": [ { "id": "c1", "kind": "text", "props": { "role": "subtitle", "text": { "bind": "name" } } } ] }
  ] } } }
```

- **`partsVersion`** (`1`) is required once there is a `root`; `{}` is a fresh, empty section that draws nothing.
- **`root`** is a `box`. Every part has an `id` (latin letters, digits, `-`, `_`; at most 32; unique in its tree),
  a `kind`, its content `props`, its `style`, and optional `tablet` / `phone` overrides.
- **Kinds** (`src/lib/parts/schema.ts`, one strict object each — an unknown key is an error, not ignored): `box`
  (layout `stack-v` | `stack-h` | `grid` with `columns` 1–6 | `free`, an optional whole-box `link`), `text` (`text`,
  `role` title | subtitle | kicker | paragraph | small — the heading level is computed, never stored), `rich` (the
  rich-text format), `image` (`src`, `alt` in both languages or `decorative: true`, `aspect`, `fit`, `srcFrame` — `"free"` or `"plain"`, optional, never stored by default: «Ελεύθερη» draws the whole picture with no border, corners or shadow and ignores `aspect` and `fit` while keeping the stored values and the hover effect; a list's bound «Εικόνα» carries its own `srcFrame` for every row; an engine without this key refuses the tree, so publishing there is blocked), `button`
  (`label` in both languages, `target`, `look` primary | outline | quiet | link, `icon`), `icon` (an `IconRef` of the
  short `PART_ICONS` list, e.g. `lucide:phone`, or a media picture), `list`
  (`source`, `limit` ≤ 50, `display` grid | stack | carousel | accordion | gallery | tabs, `columns`, `empty`,
  `label`, own `items`; exactly one child = the template drawn per item — see «List displays» below), `video` (a YouTube/Vimeo address — a watch, youtu.be or vimeo.com page address is framed as its player address (`videoEmbedSrc`) — or a `content/media/…` file, `poster`, `captions`; a library video has the accessible name «Βίντεο» and its captions the page language's name), `map`
  (the site's map, or a pasted Google embed `embedUrl`), `form` (`formId`, optional `consentText` and
  `disabledNotice`, the notice while delivery is off), `divider`, `spacer` (`height`; no longer offered by the editor's
  add lists, which use the spacing fields below — one already in a document still renders and edits), `use` (a saved
  component: a `parts` block id, plus text/image/link `overrides` by part id).
- **Styles are tokens only** (`src/lib/parts/tokens.ts`): `padding`/`gap` none–xl, `width` full | wide | text |
  narrow, `align`, `justify`, `size` small | normal | large, `background` none | page | surface | subtle | accent
  (theme color roles; the text color follows), `textColor` auto | muted | accent, `border`, `radius`, `shadow`,
  `textSize` s–xl, `hover` none | lift | glow, `reveal` none | fade-in, `animation` (the optional new form of `hover` and
  `reveal`: «The `animation` setting» below), `hidden`, and `spaceAbove` / `spaceBelow`
  (below). No color, pixel, class or CSS.
- **Room above and below a part** (plan 62 Phase 5; the editor's «Απόσταση πάνω» / «Απόσταση κάτω», tab «Διάταξη»):
  `spaceAbove` and `spaceBelow` are style tokens of every kind except `spacer`, each `none` | `xs` | `s` | `m` | `l` |
  `xl`, the same scale as `gap` (xs 0.5 rem, s 1 rem, m 1.5 rem, l 2 rem, xl 3 rem). Absent means `none` (the default,
  shown as «Χωρίς» in the editor): no room is added. They are per-device like `gap`: the base is the desktop, and a `tablet` or
  `phone` object may hold its own (every override type accepts them). They add `margin-top` /
  `margin-bottom` to the part's outermost element. The classes are the engine's own (`rs-above-m` on the phone,
  `rs-t-above-m` from `sm`, `rs-d-above-m` from `lg`; `rs-…-below-…` likewise), not Tailwind's, and their stylesheet
  (`SPACE_AROUND_CSS`, `src/lib/parts/style-classes.ts`) is written into a page only when some tree on it sets a
  value other than `none` (`usesSpaceAround`, `draw-part.tsx`): a site that sets none keeps its CSS and HTML byte for
  byte. A spacer has neither field (it is room itself).
- **Devices**: the base is the desktop; `tablet` and `phone` hold only what differs, and only layout tokens
  (layout, columns, gap, padding, width, align, justify, textSize, spacer height, hidden, spaceAbove, spaceBelow; the box `size` and
  `reverse` — a row or column of two — on the phone only). The phone inherits the tablet's values.
- **«Ελεύθερο πλέγμα»**: a `free` box draws today's 12×24 canvas; each child may carry `place.{desktop,tablet,phone}`
  = `{x, y, w, h}` (0-based column/row, then the span). A free box never changes layout per device.
- **Values**: a text is `{el, en}`; a value may instead be `{ "bind": "<field>" }` — a field of the nearest list's
  source (`LIST_SOURCE_FIELDS` in `src/lib/parts/bindings.ts`), or `site.<field>` anywhere (name, specialty, phone,
  email, address, book, call, logo). The «Ωράριο» source (`hours`) lists the week Monday first like the hours table:
  `day` is the name in the page's language, `times` every range («09:00-13:00, 17:00-20:00»), `open`/`close` only a
  one-range day (a split shift would read as open through the break), `closed` is `common.closed` («Κλειστά» / "Closed") on a closed day. A **target** is `{type: "link", href}` (`safeHref`), `{type: "popup", block}`
  or `{type: "action", action: "book" | "call"}`. Media paths are `content/media/…` (or a site path); embeds pass
  `safeEmbedSrc`.
- **Unfinished parts** (sale audit D1): an image's `src` and `alt`, a button's `label`, a link `href` of a button or
  box, a video `url`, a map `embedUrl` and a `formId` are stored as typed, so one unfinished part never stops a
  save. `src/lib/parts/editor-checks.ts` (`unfinishedPart`) judges them; the editor marks the part «Σφάλμα», and
  `resolveSections` draws the whole «Σύνθεση» as nothing until it is fixed (also when a component it places is
  unfinished). The English half is asked for only while `identity.englishEnabled` is on. An instance's
  `overrides` and an own list's items stay strict. A `use` part counts its component's own levels towards the depth
  limit where it is placed (D9).
- **The data a bind reads** (`src/lib/parts/sources.ts`, from the readers in the page's language): `services`
  (name, description, photo + its description, icon, href = the service's own page, duration as minutes, group,
  body), `reviews` (the owner-chosen reviews with source and stars, else the reviews section's quotes), `credentials`,
  `cv` (every group, in order), `insurance` / `expertise` / `languages` (name), `hours` (the fields described under
  "Values" above), `presence` (platform, url, `label` = the brand name, `icon`), `gallery` (`src` and `alt` of the
  first photo gallery's pictures). `site.book` / `site.call` lead a bound button to the site's own booking link and phone. A list draws at
  most its `limit` (≤ 50) items; a field the data lacks draws nothing.
- **List displays** (D4 b; the editor's «Εμφάνιση»: «Πλέγμα», «Στήλη», «Καρουζέλ», «Ακορντεόν», «Συλλογή»,
  «Καρτέλες»). `grid` (default) and `stack` draw a `<ul>`. `carousel` draws the reviews strip's shared carousel
  (1 item on a phone, 2 from md, 3 from lg; arrows, dots, autoplay with a pause button, none under reduced motion;
  ←/→/Home/End on the focused track); its region is named by the list's `label`, else «Εναλλασσόμενη προβολή».
  `accordion` draws the FAQ's native `<details>` per item and `tabs` a WAI-ARIA tab row (←/→ wrap, Home/End, one
  panel shown, the others `hidden` but in the HTML; `label` names the row): for both the template **must** be a
  `box` whose first part is a `text` bound to the item (`{ "bind": "title" }`) — that text is the question or the
  tab's name, the box's other parts open under it; an item whose title is empty is left out. `gallery` draws a grid
  of `columns` pictures that open the photo gallery's full-screen viewer (Esc closes it and the focus returns to the
  picture): the template **must** be an `image` whose `src` is bound to the item. The carousel and tabs load their
  small client code only on a page that shows one; the accordion needs none, the gallery's viewer is fetched on the
  first click.
- **Document checks**: a `use` names a `parts` block, no component uses itself (directly or through others), a
  pop-up target is a block, at most 40 `parts` blocks per site; a copied `$ref` to a `parts` block has its own props
  checked too.
- **Limits** (`src/lib/parts/limits.ts`): depth ≤ 8, ≤ 120 parts and ≤ 6 lists per tree, ≤ 50 items per list,
  ≤ 4,000 characters per text and language, ≤ 600 drawn parts per section after the lists are expanded.

## Saved components («Στοιχεία», plan 42 phase 4)

A **site component** is a `blocks` entry of type `parts` whose props also say what it is:

```json
"blocks": { "karta-giatrou": { "type": "parts", "props": { "partsVersion": 1, "root": { "id": "card", "kind": "box", … },
  "component": { "name": "Κάρτα γιατρού", "category": "card", "version": 2, "from": { "id": "karta-giatrou", "version": 2 } } } } }
```

- **`component`** (optional, strict, `ComponentInfo` in `src/lib/parts/schema.ts`): `name` (1–40 characters),
  `category` (`card` · `band` · `list` · `contact` · `media` · `other`), `version` (from 1) and, only for a copy of
  the Owner's library, `from: {id, version}` — the library component and the version the site holds. A `parts`
  block without it is still a usable component (under its block id). No new top-level key: older engines and the
  the editor read the document as before.
- **Placing it**: today's `$ref` (`synced` follows every change; `copy` is an independent copy), or a `use` part
  inside another tree. «Αποθήκευση στοιχείου» (`placeAsComponent`, `src/lib/parts/component-edits.ts`) turns a section's
  root box into a block + a synced `$ref`, and an inner box into a block + a `use` part with the box's id and place.
- **Instance overrides** (D12): a `use` part's `overrides` change only texts, images and links, keyed by the
  component's stable part ids — `text` on a text or rich text, `label` and `target` on a button, `label` on an icon,
  `src` and `alt` on an image, `target` (its link) on a box (`OVERRIDE_FIELDS`, `src/lib/parts/overrides.ts`). The
  schema refuses any other key, and the document check refuses a field the part's kind cannot take. An override
  whose part is gone is tolerated (it draws nothing); the library update lists it and drops it only on confirm. A
  `use` part also takes «Απόκρυψη» (`hidden`) in its `style` and in its `tablet` and `phone` overrides, which hides
  the whole placed component there (plan 53 CODE-005); a pop-up opened from inside a placed component opens like any
  other (CODE-006).
- **The library copy** (`data/library/components/<id>/v<n>.json`, on the Owner's computer, see `EDITOR-GUIDE.md`):
  inserting copies the tree into `blocks` with `from`, and its pictures into the site's `content/media/` (a path the
  site already uses for another file goes to `content/media/library/<id>/v<n>/`). A component that places another
  component, opens a pop-up block or shows a site file `/…` cannot go to the library.
- **`partsVersion` migrations**: `src/lib/migrations/parts.ts` brings an older tree to the engine's format, in a
  site's document (run by `migrateContent`, so by every parse) and in the library. Version 1 needs no step: every
  document comes back unchanged.
