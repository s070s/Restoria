# Verticals — `SUPPORTED_VERTICALS`

The kinds of site the engine supports are listed once, in `SUPPORTED_VERTICALS` beside the
`ContentSchema` union (`src/lib/schema.ts`); `isSupportedVertical()` reads it. Today it holds
`doctor` alone; clinic and pharmacy are the planned next ones (`docs/developer/DEVELOPER-GUIDE/`,
"Adding a vertical"). The site seeds, the new-site requests and the intake payload read the
same list.

- **A document of any other vertical does not parse**: `parseContent` fails on the `vertical`
  discriminator, and the first issue names `vertical`.
- **A site of an unsupported vertical in the local editor** (`data/sites/<slug>/`, whose
  `site.json` or `content/content.json` names a `vertical` string outside the list — a kind
  removed, or one a newer engine added) is listed with the reason it does not open — «Ο
  επεξεργαστής δεν υποστηρίζει αυτό το είδος ιστότοπου· μπορείτε να τον μεταφέρετε στον κάδο.» —
  and can go to the trash and back; every read of it answers `unsupported_site` 400
  (`src/app/(control-plane)/restoria/lib/sites.ts`), so nothing opens, saves or publishes it.
- **A section type no registry has** (in a hand-edited document) is kept: the editor lists it
  under its type and can delete it, and a page whose sections include one is not served.
