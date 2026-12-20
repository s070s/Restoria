# The announcement bar — `announcement`

A site-wide bar above the header, or `null` for none (the default).

```json
"announcement": {
  "enabled": true,
  "message": { "el": "Το ιατρείο είναι κλειστό 10–20 Αυγούστου.", "en": "The office is closed 10–20 August." },
  "link": "/contact",
  "showFrom": "2026-08-01",
  "showUntil": "2026-08-20",
  "tone": "warning"
}
```

| Field | Drives | Default |
|---|---|---|
| `enabled` | whether the bar is shown at all; `false` keeps the text for later | `false` |
| `message` | the bar's text; `null`, or a message empty (after trimming) in the page's language, shows no bar | `null` |
| `link` | where the bar leads when clicked — a site path, `#anchor`, `http(s):`, `mailto:` or `tel:` ("Links and embeds — URL rules"); anything else shows the text without a link | `null` |
| `showUntil` | a date; the bar is hidden after the whole of that day ("Two clocks", below) | `null` — never expires |
| `showFrom` (plan 34, optional) | a date; the bar stays hidden until the start of that day — midnight in Greece (`SITE_TIME_ZONE` = Europe/Athens, `src/lib/site-time.ts`) for every visitor, not UTC's (a value with a time is that instant). Decided in the visitor's browser only (`hasStarted`, `src/lib/announcement.ts`): the build ships a bar whose start is still ahead, since nothing rebuilds the site on that day. An unparseable date holds nothing back | absent — read as `null`: shown at once |
| `tone` (plan 34, optional) | `"info"`: the bar as it always looked; `"warning"`: a light amber bar for something a visitor must notice (changed hours, a closure) | absent — read as `"info"` |

`readers.getAnnouncement(locale)` returns `{ message, link, showUntil, tone, showFrom }` with
those defaults applied (`tone` and `showFrom` are optional in the schema, so a saved document
gains neither key), or `null` when the bar is off, has no message or had already expired at
build time. **Status:** built: the reader returns `tone` and `showFrom`, and `announcement-bar.tsx` draws the warning look and keeps the bar hidden until `showFrom`.
