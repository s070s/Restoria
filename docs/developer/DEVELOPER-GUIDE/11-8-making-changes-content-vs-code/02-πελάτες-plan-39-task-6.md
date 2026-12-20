# «Πελάτες» (plan 39 task 6)

`/restoria/clients` (`clients/page.tsx`, `components/clients-screen.tsx` and `client-*.tsx`) is a small client list
for the Owner. Code in `src/app/(control-plane)/restoria/`:

- **Rows, order, unsaved edits (UXF-03).** `listClients` adds each client's `nextStep` (`nextStepOfGuide` in
  `lib/clients.ts`, UXF2-B12-A: while he is in onboarding and his local site has a guide, the step «Πίνακας παράδοσης» names
  for him, `boardStep` of `lib/onboarding-board.ts` over the same facts with his own «Λογαριασμοί» and ticks, so the row and
  the board never disagree; otherwise `nextOpenStep` of `lib/client-rules.ts`, the first open task as the panel shows it,
  a step the site answers counted by its own state and «Έλεγχος online» never offered while the site answers it). The
  guide facts come from `lib/site-guide-facts.ts`, kept in memory by `siteFilesStamp` and shared with the board;
  `prefetchClientSites` reads them ahead, so `listClients` reads no site, and the first open after a start reads each
  local site's document once for them (the facts table `client_site_facts` serves only the four record facts). The
  client detail (`readClientDetail`) and every tasks answer carry the same `nextStep`; `clients-screen.tsx` takes it from
  there and never works it out itself. A row shows the site's name and that step. `lib/client-list-order.ts` sorts the rows
  (recent, name, next step; stable). `client-panel.tsx` reports unsaved changes (`onDirtyChange`) and exposes its save
  (`saveRef`); `clients-screen.tsx` asks «Αποθήκευση αλλαγών του πελάτη;» before a row click, «Νέα καρτέλα πελάτη»,
  «Πίσω στους ιστότοπούς μου», and sets `beforeunload` while changes are unsaved. Facts a linked site
  answers are text (`dl`), not disabled inputs. File sizes come from `src/lib/number-format.ts`.

- **Store.** `lib/clients.ts` (rules in `lib/client-rules.ts`, texts in `lib/clients-copy.ts`) over migration 2 of
  `lib/db.ts`: `clients`, `client_tasks` (`kind` `handoff` = the prefilled handover steps, `own` = the Owner's),
  `client_emails` (the log) and `mail_settings` (one row); migration 6 adds `clients.accounts`, the client's
  «Λογαριασμοί» as JSON text (`lib/client-accounts.ts`: per account `cloudflare|google|brevo|registrar` a `login` and a
  `recovery` text, both single lines, 120 and 200 characters at most; there is no field for a password, and
  `storedAccountsText`/`accountsFromStoredText` read old or broken text as none); migration 10 adds `client_site_facts`
  (`site_slug`, `stamp`, `version`, `facts`), a cache of the four facts each client's site shows (RS-SCALE-14, `lib/client-site-state.ts`), never a
  source: the page reads the site again whenever a row's stamp or version is not the site's now. `siteClientAccounts(slug)` gives the
  accounts of the most recently changed client linked to a site, and is the only place the guide and the pack read them. An older
  site's `handoff.accounts` moves onto its record on the next read (`lib/handoff-accounts.ts`, run by `GET /api/clients`, the
  clients page and the handover facts: a record keeps its own texts and gets the site's missing ones added slot by slot (`mergeAccounts`), a site with no record gets one, then `removeSiteHandoffAccounts`
  drops them from `site.json`). The record shows what its linked site says (RS-UX-FIX-01): `lib/client-site-state.ts` reads
  `practice.doctorName`, `practice.specialty`, `contact.address.city` and `contact.phone` (a part that still equals the doctor example's, as `client-leftovers.ts` compares, or a
  value the record's rules refuse, is skipped) and `applySiteFacts` (`lib/client-rules.ts`) puts them over the stored name,
  specialty, city and phone in `listClients`/`readClient`/`readClientDetail` (`Client.fromSite` names them; the stored values are
  untouched, also by a panel save: `updateClient` keeps the stored value of every field the site answers). The handover tasks of `HANDOVER_TASK_STEPS` take their `done` from the guide's steps for that site
  (`lib/handover-site-facts.ts`, the same disk facts as `readHandoverFacts`) and are `auto`: `setTaskDone` refuses them. The legacy
  intake import made the prospect's record (its writer, in `intake/client-record.ts`, went with the import's removal); today «Νέος πελάτης…» makes the record, with a loaded intake file's note.
  `components/accounts-fields.tsx` draws them in
  «Νέος πελάτης…» and in the «Πελάτες» panel. Routes: `api/clients`, `api/clients/[id]` (`GET`,
  `PATCH`, `DELETE`: the row, tasks and log in one transaction, then `client-samples/<id>/`; never a site; refused
  while his sample is being made), `…/tasks`,
  `…/sample`, `…/files/[name]`, `…/email`, `api/mail-settings` — guarded like every control-plane route.
- **«Εκκαθάριση…»** (plan 56, `lib/prospect-cleanup.ts`, `api/clients/cleanup`): a prospect's personal data is kept
  `PROSPECT_RETENTION_DAYS` (365) days after his last activity (`lastActivityAt` of `lib/client-rules.ts`: the client's
  own edits and, since migration 5, the day a task last changed), then deleted. Only «Υποψήφιος», «Επαφή» and «Χαμένος»
  clients with no linked site qualify (`isCleanupCandidate`; a `siteSlug` that names no site now, deleted for good, counts as no site; a site in the trash (`listTrash`) still exists for it, as his client file is what «Επαναφορά» rebuilds it from). `GET` lists them, `POST {ids}` deletes those still old
  enough (the rows in one transaction, then the sample files and sample sites, then his client files, each step tried whatever the one before did, a failure said per client); one line of
  counts, never a name, goes to `data/audit/_workspace.jsonl`.
- **«Δείγμα ιστότοπου»** (`lib/prospect-sample.ts`): the client becomes a client file (`clientFileFromForm`) and a
  preset site `prospect-<name>` with `variationSeed` = a new random number (stored on the client too).
  `lib/sample-content.ts` then saves it without the example's contact the prospect did not give (phone, email,
  mobile, socials, listing links, the DoctorAnytime booking button and texts; the contact page's booking band, which
  would then link to its own page; a form notice that offers only the phone and email kept) and, for a specialty other than the
  example's urology, with neutral services, expertise, CV titles and hero / about texts naming his specialty. The
  installed browser (`installedBrowser` of `scripts/browser-paths.mjs`: `CHROME_PATH`, Chrome, per-user Chrome,
  Edge) runs headless once per sample (`lib/headless-browser.ts`: `--headless=new --remote-debugging-pipe`, driven
  over the DevTools pipe with no package), with its own profile folder, against the plain view `sites/[slug]/view`
  (the editor's `PreviewApp` as the whole page, posting the content to itself). Device emulation gives the page a
  real 1366 px or 390 px viewport (a `--window-size=390` window is widened to 500 px by Chrome on Windows); each
  shot waits for the sections, the stylesheets, `document.fonts.ready` and the pictures in view. The old
  `desktop.png`, `phone.png` and `sample.html` are removed before a remake, so a failed step never leaves a stale
  file to show or attach. The DOM becomes
  one offline file (`lib/offline-html.ts`: scripts removed, stylesheets, fonts and pictures as `data:`; only the
  editor's own origin and Google Fonts are fetched; the `<title>` is the doctor's name, and `OFFLINE_NAV_STYLES` hides
  the script-loaded ☰ menu and opens a header menu group on hover or focus). A repeat sends the old draft to the trash; a published sample,
  or another site with that folder name, is never replaced. The two names that mark a sample (`prospect-`, «Δείγμα — »)
  live in `lib/sample-site.ts`, which the GitHub backup also reads: an unpublished sample is never backed up.
- **Where the files go.** `<RESTORIA_DATA_DIR or data>/client-samples/<id>/`: `desktop.png`, `phone.png`,
  `sample.html` and every `email-<time>.eml` draft; `client-samples/.browser-profile/` is the headless browser's
  profile. «Νέος πελάτης…»'s and the intake demo's client files stay in `data/clients/` (`lib/client-files.ts`). Each written
  file is noted in the `client_files` table (migration 8) against its site (`createSiteFromBody`); the flow that links or makes
  the client then names the file it kept (`clientFile` in the body of `POST api/clients/for-site` and `PATCH api/clients/[id]`)
  and `assignKeptClientFile` sets that file's owner, any number of files per client, never one that is
  owned already or belongs to another folder. It is removed with that client only (`lib/client-removal.ts`, «Εκκαθάριση…»): the names
  `<folder>.json`, `<folder>-2.json` are not tied to a client, so a folder name used twice never costs another client his file. Files written
  before migration 8 are noted once per database by `backfillClientFiles` (in one transaction with its marker, so a failure logs and the next request
  retries) and owned only when the file's own `slug` field names a folder that exactly one client links. A client linked to a folder name keeps the link when a
  new site takes the name again from a client file («Νέος πελάτης…» → «Επιλογή αρχείου…») or as a blank site; `findClientForFacts` takes the linked record for new facts only when its email matches theirs (or, when
  either has none, its name or its phone), so another person at a reused folder name gets a record of his own, and `linkOrCreateClient` then clears that folder from
  every other record, so one record per site feeds the accounts, the handover and the client card.
  «Διαγραφή» removes the files first and the row last, so a locked file leaves the client in the list to try again.
- **Email.** One MIME builder of our own (`lib/mime.ts`: `multipart/mixed` > `related` > `alternative`, base64,
  RFC 2047 headers, RFC 2231 file names, CRLF). `lib/client-email.ts` holds the Greek templates (each ends with a way
  to say no), `lib/client-mail.ts` the four actions: `preview` (copy / `mailto:`), `draft` (an `.eml` with
  `X-Unsent: 1`, opened with `cmd /c start` by `lib/open-file.ts`, whose error or exit code fails the action),
  `download` (the same `.eml` returned for the browser to save) and `send`. A failure is logged as a code
  (`MailProblem` of `lib/mail-send-copy.ts`: `mailer_missing`, `settings_missing`, `send_failed`, `open_failed`) and
  said in the editor's language when shown; an older row's Greek sentence is shown as stored.
- **`nodemailer`.** «Αποστολή» needs it; nothing else does. It is a regular dependency in `package.json` and the
  lock (Owner, 2026-10-07), so `npm ci` and the launcher's first run bring it. `lib/mail-send.ts` loads it at send time with
  a non-literal `import()` marked `webpackIgnore`/`turbopackIgnore`, and `next.config.ts` lists it in
  `serverExternalPackages`, so `npm run build`, the editor build and `tsc` pass without it (the few members used
  are typed locally as `MailerModule`); without it «Αποστολή» answers «Η αποστολή email χρειάζεται μια ρύθμιση από τον
  τεχνικό σας.» (the technician runs `npm ci`, never `npm install`, which can rewrite the lock). It sends the builder's raw message (`sendMail({envelope, raw})`), port 465 as TLS, any
  other with `requireTLS`. «Δοκιμή σύνδεσης» (`POST api/mail-settings` with `action: "test"` → `testMailConnection`,
  `verifyMailConnection`) calls `verify()` on the same transport: it logs in and sends nothing, saves nothing, uses the typed
  password or else the stored one (the stored one only for the host it was saved with: another host needs the password typed
  again, for the test and for a save alike, `storedPasswordFits`), and maps nodemailer's `EAUTH` to «Λάθος κωδικός ή όνομα
  χρήστη.», `ETIMEDOUT` to «Ο διακομιστής δεν απάντησε εγκαίρως…» and its other connection codes to «Δεν έγινε σύνδεση…». Only the
  test sets the timeouts (connection, greeting and socket 15 s, `CONNECTION_TEST_TIMEOUT_MS`); a send keeps nodemailer's own. A
  password typed for the test is replaced by `[redacted]` in the logged error. The provider presets (Gmail, Brevo SMTP) are
  `MAIL_PROVIDERS` in `lib/mail-settings-rules.ts`; the choice is not stored, it follows the stored host and port. There is no
  Outlook preset (Microsoft is retiring password sign-in for SMTP); a stored Outlook server loads as «Άλλος». The optional
  «Όνομα χρήστη SMTP» (`mail_settings.login`, migration 12; empty = the email address) is the SMTP login `auth.user`, for
  providers such as Brevo whose login is not the address; the From/envelope sender stays the email address.
- **The SMTP password** is stored by `writeMailPassword` (`publish/secrets.ts`) under `smtpPassword` in the
  secrets file, kept when the publishing settings are saved, registered with `redact()`, never sent to the
  browser. A secrets file holding only it reads as «publishing not set up».
- **Tests** (`lib/clients.test.ts`, `prospect-sample.test.ts`, `headless-browser.test.ts`, `offline-html.test.ts`,
  `mime.test.ts`, `client-mail.test.ts`) use temp folders, a temp `RESTORIA_SECRETS_FILE`, a fake browser runner,
  a fake fetch and a fake mail transport: no browser starts, nothing is fetched or sent.
