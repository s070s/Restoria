# Opening hours (`contact.hours`)

One entry per weekday. **`ranges` is the canonical field** — a list, because a day
can have more than one stretch:

```jsonc
{ "day": "monday", "open": true,
  "ranges": [{ "open": "09:00", "close": "13:00" },
             { "open": "17:00", "close": "20:00" }] }   // a clinic's split shift
{ "day": "tuesday", "open": false, "ranges": [] }        // closed
```

- A range whose `close` is at or before its `open` **runs past midnight**
  (`19:00`–`01:00`). `"24:00"` is a normal same-day close at midnight.
- `open: true` with no parseable ranges is read as **closed** everywhere, so the
  hours table says "Κλειστά" rather than printing a blank.
- Every range becomes its own schema.org `OpeningHoursSpecification`, which is how
  a split shift is expressed correctly — two Monday entries, not one that falsely
  claims the business is open through lunch.

## The legacy `times` string

Previously a day held a single `"12:00-24:00"` string. That form is
**still accepted**: [`normalizeDayHours`](../../../src/lib/hours.ts) parses it into
`ranges` when the file loads, so an un-migrated `content.json` keeps validating
and a site can migrate a day at a time. It reads clock times only and ignores
whatever sits between them, so hyphens, en-dashes, em-dashes and a Greek "και"
all work.

Write `ranges` in new content. If a day somehow carries both, `ranges` wins —
a stale `times` left behind after a migration can't resurrect old hours.

## Closed days (`contact.closures`)

Days the office is closed whatever the weekly hours say (a holiday, leave). Optional, an empty list by default, so a
site without it is unchanged:

```jsonc
"closures": [{ "from": "2026-08-10", "to": "2026-08-25", "label": { "el": "διακοπές", "en": "holiday" } }]
```

`from` and `to` are the first and the last closed day (both included), `YYYY-MM-DD` in Athens time; `label` is an
optional reason. The editor writes them in «Κλειστό για διακοπές», under the hours. The contact section's «open now»
line then says «Κλειστό έως και 25 Αυγ · διακοπές» / "Closed through 25 Aug · holiday" on those days (the longest of overlapping
closures names the end), and the next opening skips a closed day.
