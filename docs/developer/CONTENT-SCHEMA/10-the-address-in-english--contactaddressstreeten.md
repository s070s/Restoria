# The address in English — `contact.address.streetEn` / `areaEn` / `cityEn` (plan 42)

`contact.address` keeps the Greek parts (`street`, `zip`, `area`, `city`) and the whole line `full`. Three optional
strings give the English spelling of the street, the area and the city for the /en pages:

| Field | Type | Meaning |
|---|---|---|
| `contact.address.streetEn`, `areaEn`, `cityEn` | string, optional (never defaulted) | The English spelling of that part. Left out or empty: the English pages show the Greek part. |

- **Where it shows.** `localizedAddress` ([`src/lib/address.ts`](../../../src/lib/address.ts)) gives each page its address:
  the contact-details card, the footer, the map's search (`map-embed` and the split contact layout) and the
  directions link. On /en with at least one English part, each part is its English text (else its Greek one) and
  `full` is rebuilt from them («street, area, zip city»). With no English part, the stored address is used as is,
  so an older document renders byte for byte as before.
- **`full` stored empty follows the parts** (RS-UX-FIX-05). Only while `full` is empty (a site made with «Νέος πελάτης…», or
  one the Owner cleared) `shownFullAddress` makes it from the parts; a stored line is never replaced, so a site that has one
  shows it as typed. The editor shows the derived line as the placeholder of «Πλήρης διεύθυνση», with «από …».
- **Structured data follows the page.** JSON-LD `PostalAddress` is the address the page shows (`localizedAddress`): the
  English street and area on /en when the document has them, else the Greek (AUD-14-a-003). Zip, geo, phone and `hasMap` tie both to one place, and `city` stays out of it (it may hold a region).
- **The region (`contact.address.region`, SEO-13, optional).** A plain text (e.g. «Αττική», editor field
  «Περιφέρεια» under the address) that only the structured data reads, as the `PostalAddress`'s `addressRegion`; it is
  never shown on a page and never part of `full`. Never defaulted: unset (or blank), no `addressRegion` is declared (the
  city does not stand in for it). An emptied field removes its key. It is an optional field, so `CURRENT_SCHEMA_VERSION`
  stays `2`; the dropped-key check reads it like every schema key.
- **Editing.** «Οδός, αριθμός», «Περιοχή» and «Πόλη» are ΕΛ/EN fields; an empty EN tab has the usual dot. Emptying
  the English text removes its key. The client file's `areaEn` / `cityEn` fill these too when a site is made.
