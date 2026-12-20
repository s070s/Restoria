# Social links — `contact.socials`

Eight optional URL keys, in the footer's display order: `linkedin`, `instagram`, `facebook`, `tiktok`,
`youtube`, `x`, `threads`, `pinterest` (the existing four keep their order, so a site that used them does
not see its footer reorder). Each is a full `https://…` URL (a bare `@handle` fails the parse, naming the
key) or `null`, and **a platform without a URL renders nothing**: no empty slot, and when none is set no
wrapper either, so the footer's margin leaves no gap. Each link is a visible **44 px circle with a 24 px glyph**
(WCAG 2.5.5's target size; rem-based, so it follows `theme.baseFontSize`: about 46.75 px at the doctor site's
106.25%), set in one place, `SOCIAL_LINK_CLASS` / `SOCIAL_ICON_CLASS` in `src/components/shared/social-links.tsx`.
The row is a wrapping flex row (`data-socials`, 12 px gaps), so zero to eight circles always stay inside their
column at 320 px: five fit in a phone's column, so all eight are two rows. The same wrapper leads with the
DoctorAnytime circle (`presence.doctoranytime`) and the WhatsApp and Viber circles (next section), so the worst
case, eleven circles, is three rows at 320 px.

- **The platform list is `src/lib/socials.ts`** (`SOCIAL_PLATFORMS`): the footer, `getContactFacts().social`,
  the icons (`SOCIAL_ICONS`, a total `Record`) and the
  tests derive from it. `schema.ts` spells the keys out (greppable), and `schema.test.ts` fails when the
  two drift apart. A new platform = one list entry, one icon, one key in `schema.ts` and one Greek label.
- **Chat apps are not socials.** WhatsApp and Viber are derived from `contact.mobile`, never stored here:
  `buildSameAs` (`src/lib/structured-data.ts`) publishes `Object.values(contact.socials)` as JSON-LD `sameAs`,
  so a chat key would announce `https://wa.me/<mobile digits>` to search engines as an identity page. A test
  pins that no chat-app key is in the list.
- **Editing.** The editor's «Επικοινωνία & ωράριο» form (`ContactInfoForm`, `src/app/admin/content-forms.tsx`)
  loops over `SOCIAL_PLATFORMS`: one field per platform, in the footer's order, so a new platform needs its list
  entry, its icon, its schema key and its Greek label, and no form edit. An emptied field writes `null` (an empty
  string would fail the URL parse and Save with it). The form is part of the local editor.
