# Navigation from content — `pages[].nav`

A page says where it appears in the site's navigation with `nav: { label, order, area, group, inFooter? } |
null` (default `null` — in no menu):

```json
{ "slug": "services", "nav": { "label": { "el": "Υπηρεσίες", "en": "Services" }, "order": 20, "area": "header" } }
```

- `label` — the link text, a `{el, en}` pair like every other localized string.
- `order` — an integer; links are sorted ascending by it.
- `area` — exactly `"header"` or `"legal"`. Anything else (`"footer"`, a typo) fails the parse.
- `group` — optional: the `key` of a menu group (`site.header.groups`) this header page nests
  under; `null` (the default) is a top-level item. See "Menu groups" below.
- `inFooter` — optional boolean, written only while `true` (the editor's «Και στο υποσέλιδο»; an older
  document has no key). The page is also listed in the footer's link row (below).

`pages[].navLeft` is editor only: a copy of the entry the page had when «Εμφάνιση στο μενού» was switched
off (`nav` is then `null`), so switching it on again gives back its name, place and order, after a reload
too. It is absent while unused, the site never reads it, and an older engine strips the key and keeps the
page out of the menu. Switching on moves it back into `nav` and removes the key; a duplicated page does not
copy it.

What each area builds (`readers.getNav(locale)` returns `{ header, legal, homeLabel, homeLink,
routableSlugs }`, made by `buildHeaderNav()`, `buildLegalNav()` and `homeLabel()` in
[`src/lib/nav.ts`](../../../src/lib/nav.ts); `header` is a list of links and menu groups):

- **Header** — the desktop header and the mobile sheet list the routable pages with
  `area: "header"` (and the menu groups they sit in), sorted by `order` (equal orders keep the
  document's order); `home` is left out unless `site.header.homeLink` is on. On phones each group
  is an accordion row in the menu sheet (one open at a time; the group holding the current page
  starts open); its children are the pages whose `nav.group` is the group's key.
- **Mobile sheet's Home link** — always first, and worded by `home`'s `nav.label`. So `home`
  carries a `nav` entry (`area: "header"`) for that label alone; the desktop header lists it
  only with `site.header.homeLink`. With no label the sheet shows the neutral «Αρχική» / "Home"
  message instead.
- **Footer legal row** — the routable pages with `area: "legal"`, sorted by `order`.
- **Footer link row** — the routable pages with `inFooter: true` (never `home`), sorted by `order`, in a small row
  above the legal row (`buildFooterNav()`; `readers.getNav()` returns it as `footer`). The label follows the
  header's rule (English falls back to Greek). No page flagged = no row, and the footer is unchanged.

"Routable" is the rule of `routablePages()` (`src/lib/page-rules.ts`): the page is enabled and
built from its sections. So a disabled page, a page the document does not serve, a legal page
with no `legal` section and a page whose sections are all hidden are left out (see
"Turning a page off" above), and so is a link whose label is empty in the visitor's language —
an empty field omits its element. A link points at the page's own path (`/about`,
`/services`), the one its canonical uses.

**Status:** built. Nothing falls back to a built-in list: a document that sets no `nav` gets an
empty header and legal row and, in the mobile sheet, only the neutral Home link.

> **`PageSeo` takes no new keys — see "The og:image fallback chain" below.** `nav` sits on
> the page itself, not in `pages[].seo`, for exactly that reason.

## Page kinds — «Νέα σελίδα»

A page has no stored "kind": the editor's «Νέα σελίδα» dialog offers a type, and the type only decides which
sections the new page starts with (`src/lib/page-kinds.ts`; `addPage()` in `page-ops.ts`). «Κείμενο» seeds one
`prose` section; «Πολυμέσα» seeds `video-list` (2 placeholder rows), `episode-list` (2 placeholder rows, playing on the page),
a hidden `audiobook` (playing on the page) and hidden `social-links`, with the page title «Πολυμέσα» (address `polymesa`).
The page is not served until it has a link (see «Media sections»). The next page type is one more entry
in `PAGE_KINDS`; documents are unchanged.

## Menu groups — `pages[].nav.group` and `site.header.groups`

A header menu can nest pages under a **group**: a parent that has **no page of its own** unless `page` names one — a disclosure button on desktop, an accordion row in the mobile sheet. Groups live in `site.header.groups`; a page joins one through its `nav.group`.

| Field | Meaning |
|---|---|
| `site.header.groups[].key` | The group's id: lowercase letters, digits and dashes, starting with a letter (`about`, `services`). Unique. Never shown on the site. The editor has no field for it: it gives a new group its key (`omada`, numbered until unique) and never changes it afterwards, so pages keep pointing at it; where a group is chosen the editor names it by its Greek title, or by its place in the list while it has none. |
| `site.header.groups[].label` | `{ el, en }` — the button's text (`en` falls back to `el`, string by string). A group with no Greek title is not drawn, and its pages leave the menu with it; the editor says so in the title's description and in the settings of a page of such a group. |
| `site.header.groups[].order` | Integer. Groups and ungrouped header pages share **one order line**: a group with `order: 2` sits between the pages ordered 1 and 3. The editor has no number box for it: the order of the «Ομάδες μενού» list is the order in the menu, and moving a group there renumbers the whole line 1, 2, 3… (`home` takes part only when `homeLink` lists it, and keeps its `0` when it comes first; a new group goes last); stored numbers are untouched until the Owner moves a group. |
| `site.header.groups[].source` | `null` (default) = the group lists only pages; `"services"` = after the pages that name the group, the office's services are appended as children (`/services/<slug>`, doctor sites). |
| `site.header.groups[].page` | Optional (absent by default): the `pages[].slug` the group's own label links to, e.g. `"services"` so «Υπηρεσίες» opens `/services`. The label becomes a real link and a separate chevron button opens the dropdown, which still lists every child (editor: «Σελίδα ομάδας»). A page the site does not serve (unknown, disabled) leaves the label a plain button (fail open); a group with a page and no child left is drawn as a plain link to that page. Absent = drawn exactly as before. |
| `pages[].nav.group` | `null` (default) = a top-level item; a group key = a child of that group. Children sort by their own `nav.order`. |
| `site.header.homeLink` | `false` (default): the desktop header does not list Αρχική (the logo is its link). `true`: Αρχική is listed in the desktop header too, sorted by its own `nav.order` like any item (the reference documents give it `0`, so it comes first). The mobile sheet lists it either way. |

The schema refuses a document that breaks any of these (it fails to parse, at build time and in the editor): a group `key` must be unique; `nav.group` must name an existing group; only `area: "header"` entries can be grouped; the `home` page cannot be grouped.

At render time (`src/lib/nav.ts`, through `readers.getNav()`): a group with no child — every page under it disabled and no generated child — disappears from the menu (`npm run audit-content` counts the groups that have no enabled page and no `source`); so does a group, or a link, whose label has no text in the visitor's language (an empty field omits its element; a group takes its children with it). Ties in `order` keep the `pages[]` order, and a group loses a tie against a page; the footer's legal row (`area: "legal"`) never has groups. A document that predates groups needs no change: `groups` defaults to `[]`, `homeLink` to `false` and `nav.group` to `null`, and its header renders exactly as before.

How a group is drawn. On desktop (from 1024 px) a group is a button beside a dropdown panel of ordinary links: it opens on click, Enter, Space or ArrowDown — and, for a real mouse, on hover (after 90 ms; a click then pins it) — and closes on Escape, when focus leaves it, on a press outside the menu and on navigation; only one group is open at a time, and its button is highlighted while one of its pages is the current page. The panel's links are in the static HTML (crawlable) and hidden until it opens. A group with a `page` follows the APG "Disclosure Navigation Menu with Top-Level Links" pattern: the label is an ordinary link to that page (`aria-current` on it), and the chevron is a separate 24 px `<button aria-expanded aria-controls>` named «Περισσότερες σελίδες: {label}» / "More pages: {label}" (`nav.submenu`) with the same keys and hover; the group is also highlighted on its own page. A menu with no groups is drawn as it always was, plus `aria-current="page"` on the current link. Below 1024 px the mobile sheet shows the same groups as an accordion: a row per group that opens its children inline, one group open at a time, and the group holding the current page starts open. A group with a `page` is a link row (it closes the sheet like any row) plus a separate 44 px expand button beside it.

**Status:** built — the model, the desktop dropdown and the mobile accordion. A group with `source: "services"` lists its generated children: after its own pages, one link per service page (see "Per-service pages" under "The doctor vertical").

Example — the fictional doctor in `content/examples/doctor.content.json` (the doctor site's own tree is instance content):

```json
"site": {
  "header": {
    "homeLink": true,
    "groups": [
      { "key": "about", "label": { "el": "Γνωρίστε μας", "en": "About us" }, "order": 1 },
      { "key": "services", "label": { "el": "Υπηρεσίες", "en": "Services" }, "order": 2, "source": "services" }
    ]
  }
},
"pages": [
  { "slug": "about", "nav": { "label": { "el": "Ο ιατρός", "en": "The doctor" }, "order": 1, "area": "header", "group": "about" } },
  { "slug": "services", "nav": { "label": { "el": "Όλες οι υπηρεσίες", "en": "All services" }, "order": 0, "area": "header", "group": "services" } },
  { "slug": "gallery", "nav": { "label": { "el": "Ο χώρος", "en": "The office" }, "order": 2, "area": "header", "group": "about" } },
  { "slug": "contact", "nav": { "label": { "el": "Επικοινωνία", "en": "Contact" }, "order": 3, "area": "header" } }
]
```
