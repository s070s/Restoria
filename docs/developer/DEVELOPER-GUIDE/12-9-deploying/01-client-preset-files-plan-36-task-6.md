# Client preset files (plan 36 task 6)

One JSON file per new doctor client, read by «Νέος πελάτης…» → «Επιλογή αρχείου…» (the one file row, UXF-11; it fills the form;
`clientFormFromPreset` and `keptFromFile` in `lib/client-form.ts` keep what the form has no field for). `templates/clients/example-doctor.json` (Restoria repo only) is a filled, fictional
example; `templates/clients/client-preset.schema.json` describes the shape for editors that read
JSON Schema. The rules themselves live in `src/app/(control-plane)/restoria/lib/client-preset.ts`
(`parseClientPreset`, used by the dialog and again by `POST /restoria/api/sites`; a test keeps the
schema's field list equal to it).

- **Required:** `presetVersion: 1` and `vertical: "doctor"`. Everything else is optional; an
  unknown field is refused (so a typo is caught), and every problem is listed at once, in Greek,
  named by its field (`«contact.email»: …`).
- **Texts** are Greek only (`"…"`) or both languages (`{"el": "…", "en": "…"}`).
- **Fields:** `displayName`, `slug` (folder name); `doctor` {`name`, `specialty`,
  `medicalSpecialty` (a schema.org member, `src/lib/medical-specialty.ts`), `registrationNo`,
  `association`, `languages`, `bio`}; `practice` {`name`, `brandLine`}; `contact`
  {`phone`, `mobile` (WhatsApp/Viber), `email`, `address` {`street`, `zip`, `area`, `city`,
  `areaEn`, `cityEn` (for the English texts only)},
  `coords` {`lat`, `lng`}}; `hours` {`monday`…`sunday`: `["09:00-13:00", …]`, a day left out is
  closed}; `services` [{`slug`, `name`, `description`, `duration`}]; `links` {`doctoranytime`,
  `google`, `googleMaps`, `xrysosOdigos`, `vrisko`, `facebook`, `instagram`, `linkedin`, `youtube`,
  `tiktok`, `x`, `threads`, `pinterest`}; `photosFolder` (absolute path on this computer; a network folder such as `\\server\share` is
  refused and never opened); `photos` {`portrait`, `logo`} (file names in `photosFolder`, or as
  «Νέος πελάτης…» uploads them); `legal` {`legalName`, `vatNumber`, `doy`, `gemi`,
  `registeredAddress`} (→ `identity.legal`, kept as written); `cloudflare` {`accountId`};
  `domain`; `accounts` {`cloudflare`, `google`, `brevo`, `registrar`: {`login`, `recovery`}} (plan 62: logins and where
  the 2FA and recovery codes are kept, never a password; `lib/client-accounts.ts`). The plan 39 and plan 62 fields are
  all optional: older files read exactly as before.
- **«Νέος πελάτης…»** (`components/client-dialog.tsx`, `lib/client-form.ts`, plan 39 task 2a) is a
  form that writes this same file (`clientFileFromForm`; its problems are `parseClientPreset`'s,
  shown under the form's own fields; ΑΦΜ/ΓΕΜΗ only warn), creates the site with
  `saveClientFile: true` — the route keeps the file in `<data>/clients/<slug>.json`, the parent of
  `RESTORIA_SITES_DIR` (`lib/client-files.ts`, never overwriting) — then uploads the picked photos
  through the editor's media route under the names the file gives (`photoUploadNames`). The
  specialty dropdown is `lib/specialties.ts` (Greek and English titles, the office's line and the
  schema.org member). RS-UX-FIX-07 made it lighter: «Νομικά», «Φωτογραφίες» and the one «Αγγλική έκδοση (EN)» group are folded `FoldedGroup`s (native `<details>`, «N συμπληρωμένα» from
  `filledFieldCount`, open on a problem or a jump); «Έλεγχος» lists `reviewFacts` plus the doctor, English, photos, hours, Cloudflare and accounts rows, each with «Αλλαγή» (`jumpTo`: step, group, focus);
  `cloudflareChoiceShown` hides the select without keys; `clientFileNote` tells «Το αρχείο πελάτη φυλάχτηκε.» with the path only in a `title`; each account input has an `aria-label` «<account>: <part>»
  (`accounts-fields.tsx`, shared with «Πελάτες»). The pure rules are in `lib/client-wizard-copy.ts`. UXF-01: the sheet keeps what was typed — Esc, the X and «Άκυρο» with anything typed (`hasTypedValue`) write the draft at once and close (`closeAnswer`; the dashboard says «Κρατήθηκε ως πρόχειρο.» through `onDraftKept`), and ask
  «Κλείσιμο χωρίς αποθήκευση;» only when nothing could be kept (UXF2-B12-B); step 1 opens on three boxes (the doctor's name, the specialty, the office's name) with «Περισσότερα για τον ιατρό» and «Στοιχεία επικοινωνίας» folded and no browser autofill; the answer offers only «Άνοιγμα» (`CreatedSummary`) and `leftoverPreview` shows five rows with «Όλα (N)». A draft (fields, step, the loaded file's name, photo names only) is written to `localStorage` key `restoria.clientSheetDraft` 500 ms after each change, offered by the next
  sheet that opens from the same start («Συνέχεια από το πρόχειρο της {date}» / «Διαγραφή πρόχειρου και νέα φόρμα»), dropped after 14 days and cleared when the site is created (`lib/client-sheet-draft.ts`, pure, storage passed in). The key holds
  `{ drafts: { [startedFrom]: draft } }`, one draft per start (a new client, each record), the newest 5; an offered draft stays on screen and holds the focus until answered, and nothing is written over it before then
  (`draftMayBeWritten`). `ClientSiteDialog` draws nothing until hydrated (`useSyncExternalStore`) because the sheet reads the draft and the width, which the server cannot: a sheet opened on arrival (`?new=client&from=<id>`) would
  otherwise hydrate into other markup; `ClientSiteSheet` is the sheet itself (the tests draw it). A browser-forced close calls `Dialog`'s `onForcedClose` (keeps the draft and closes). A field turns red on a
  blur only after it was typed in (`useShownFields(…, { onlyAfterTyping: true })`), and the doctor's name is not auto-focused below 700 px (`nameAutoFocusShown`). Its primary submit button is «Δημιουργία ιστότοπου» (`CREATE_SITE_LABEL`); it is the only one: a site made in the sheet can never pass the real pre-publish check (`example_leftovers`: credentials, CV, insurance and the legal pages cannot be filled there), so the sheet offers no publish and says so (`FIRST_PUBLISH_LATER_SENTENCE`); the first publish is the site's own flow («Τι λείπει πριν τη δημοσίευση…», «Πρώτη δημοσίευση…»). The accounts
  typed in the form go to the client's «Πελάτες» record (RS-UX-FIX-01): the one the form started from (`linkClientSiteRequest`), else
  `POST /restoria/api/clients/for-site` (`linkOrCreateClient`: the record linked to the same site, else the only record with no site that has the
  same email, or the same name, when its phone, name and email do not conflict (`findClientForFacts`), else a new one; `clientRecordFromForm` gives it the typed name, specialty, city, phone,
  email and accounts) — and into the client file, never into `site.json`.
- **The doctor's name and specialty are written once** (RS-UX-FIX-02): `practice.doctorName` / `practice.specialty` hold them. A site made
  from a client file keeps no copy in the home hero (`dropHeroNameCopies`, `lib/client-preset.ts`: the hero's own fallback shows the
  office's), and `identity.name` (unless the file names an office) and `identity.seoSiteName` are written empty, which means derived
  (`src/lib/derived-identity.ts`, applied in `createReaders`: the business name is the doctor's name, the search name «name – specialty»).
  The editor shows the derived value as the empty field's placeholder with «από …» (`app/admin/derived-texts-context.tsx`). Only a document
  made here is empty this way: a stored site, and `seoSiteName: null` («none»), are never rewritten or derived. The site's list name
  (`displayName`) follows the site's name on every save while it still equals the name the saved document had (`followedDisplayName`,
  `lib/sites.ts`); «Μετονομασία…» changes the list name only and stops the following.
- **The legacy intake JSON** (RS-FOLLOW-INTAKE-DEMO; UXF-11, one file door: `/restoria/intake` redirects to `/restoria/clients?notice=intake-moved`,
  which `ClientsScreen` words when drawn and then drops from the address; the old page's modules `actions`, `importer`, `payload`, `validate`, `import-error`, `demo-site`, `demo-view`,
  `demo-copy`, `page-controls`, `result-banner`, `outcome-banner`, `outcome-source` and `styles` of `intake/` were removed with their tests, because no screen reached them):
  `lib/client-file-kind.ts` `readClientFileText` tells a picked .json apart (quick-start / client / intake); for the intake JSON it calls
  `presetFileFromIntake` (`intake/demo-preset.ts`), which maps it to the client file (the business name → `practice.name` and `displayName`, never `doctor.name`, so the sheet asks the doctor's name and
  specialty; address, phone, email, coords, the week's hours, services as `{slug, name, description}` with latin slugs from `greeklishSlug`, the `presence` and `contact.socials` links, `identity.domain`;
  photos, prices and the record's `themeTokens` (colors) are not mapped) and returns the form's own `notes`, which the sheet passes to `onSiteCreated` so
  `clientRecordFromForm(values, slug, notes)` keeps them in the new record's «Σημειώσεις» (a record the sheet started from keeps its own). It adds no phone or email rule: the values go to
  `parseClientPreset` (`src/lib/value-formats.ts`, mirrored in restoria-ingest), whose problems the sheet lists by field in Greek. `isClientSheetFile` decides, for the quick-start
  import dialog opened inside the sheet (`onClientFile`), whether a picked .json is the sheet's (client or intake) or the dialog's (quick-start). The site is made by the sheet's own path
  (`POST /restoria/api/sites` → `createSiteFromBody`, `lib/site-create.ts`); it never publishes: the site is `noindex` and has no Worker, domain or publish until «Πρώτη δημοσίευση…». Stored `pipeline_entries`
  stay in the database (`intake/pipeline-store.ts`) and still fill a new client's address and specialty line (`intakeStartFor`). Tests: `intake/demo-preset.test.ts`,
  `intake/client-record.test.ts`, `lib/client-dialog-file.test.ts`, `lib/client-file-door-review.test.ts`, `lib/site-create.test.ts`; the editor e2e's «file door» and «client record» steps.
- **Texts from the client's facts** (`lib/client-texts.ts`): the home, About and services pages'
  SEO titles and descriptions, the footer line and the «Ο ιατρός» text are written from the name,
  specialty, office line, place, services and biography when given — never the example's
  specialty. `practice.medicalSpecialty` is the file's, or none when only a specialty text is given.
- **Leftovers** (`lib/client-leftovers.ts`): after creation the answer (`preset.leftovers`) lists,
  by editor place, the example's prose still in the site (its specialty's words, its service
  names, the legal pages' placeholder sentence, the hero's trust line and the parking line), each
  with a «Μετάβαση» link `editorFieldUrl(slug, path)` → `/restoria/sites/<slug>?field=<dotted
  path>`; the editor reads `?field=` once (`linkedFieldPath`, `admin/invalid-field.ts`) and opens
  the field as it does a refused save's. Inside the editor «Τι λείπει πριν τη δημοσίευση…» does not use that link (UXF-12): its
  «Μετάβαση» calls `EditorApi.openField` (`navigation.openLinkedField`, no page load) through the
  `MissingEditor` the site editor builds (`missingEditorFor`, `lib/missing-copy.ts`), and the list stays as
  `MissingDock` (its layer is `Z_LAYERS.missingDock`; mounted but `hidden` while a dialog is open, so the dialog's focus
  return finds «Λίστα»). One control, `FieldGo` (`components/leftover-list.tsx`), is the «Μετάβαση» of every list in an
  editor: the missing list, the handover guide's steps (`StepRow`) and a refused publish's `FieldLinks`; the
  flow carries the editor (`ReturnableFlow.missingEditor`, `carryMissingEditor`). `siteMissing` gives each field its
  page's title (`FieldLink.page`, `pageTitleOf`), and `groupMissingRows` groups by the page index, never by label
  words. The badge counts distinct fields (`missingRows`, by path; a field that holds other listed fields gives way to
  them). `replaceDocument` and `undo` tell the persistence controller the document before `flush()`. `clearableParts` gives the
  report's `clearable` list (the whole CV, credentials, expertise, insurance and link parts still equal to the
  example's; none for a site without `handoff.fromPreset`); «Άδειασμα όλων» applies it with
  `applyExampleClear` to `EditorApi.document()` and hands the result to `EditorApi.replaceDocument`: one
  history step, and a part that no longer equals the example's value is skipped.
- **What the site gets** (`applyClientPreset`): the doctor example with every given value in place.
  First `replaceExampleIdentity` (`lib/example-identity.ts`) rewrites the example's identity inside
  every text with the client's: the doctor's name in every Greek case with the article turned to
  the client's gender («του Δρ. Ιωάννη Παπαδόπουλου» → «της Δρ. Ελένης Ιωαννίδου»,
  `lib/greek-name-forms.ts`), the office, specialty and line under the name, the address (a
  Greek «στον Νέο Κόσμο» becomes «, Κέντρο, Θεσσαλονίκη»; an English «in Neos Kosmos, Athens»
  becomes the file's `areaEn`/`cityEn`, or is dropped without them), the map's address, the email and the domain. Only given values replace anything.
  A `links` object replaces all the example's links, also the header button's and in texts (the
  ones it leaves out are removed, the header button with them); the example's fictional reviews
  lose their link rather than point at the client's profile. A new
  address without `coords` drops the example's map point; `identity.domain` is the file's or none;
  the site stays hidden from search engines. Photos (`.jpg`/`.png`/`.webp`, ≤ 25 MB, ≤ 50) are
  copied to `content/media/client/` with latin names. What the file leaves out keeps the example's
  value and is listed after creation; the pre-publish checks still refuse the example's details
  (also its name's other Greek cases and every web address of the example), and `example_leftovers` refuses what a site made from
  a client file still holds of the rest (below). The services start empty and, when the file gave none, `practice.services` is in `unfilled`.
- **`site.json` `handoff` block:** `{accountId, domain, unfilled, fromPreset}` (ids, no secret). Sites made before RS-UX-FIX-01 may
  also hold `accounts` there; `parseHandoff` still reads them, only to move them onto the «Πελάτες» record (`lib/handoff-accounts.ts`). «Πρώτη δημοσίευση…» starts on its account.
- **«Οδηγός παράδοσης…»** (`lib/handover.ts`, the pure step list; facts from `GET /restoria/api/sites/<slug>/handover`,
  read from disk by `lib/handover-facts.ts`): every step has a `group` (`now`, `afterDomain`, `later`: «Τώρα», «Μετά τον
  τομέα», «Αργότερα»), a `state` (`done`, `automatic`, `needs_you`) and `checked`. A `checked` step ticks itself from the
  facts (the account, `accounts`, the first publish, the document's legal fields and `noindex`, the attached domain), from
  the live badge of «Κατάσταση δημοσίευσης…», and, for an attached domain, from `HandoverChecks` (`lib/handover-checks.ts`):
  `POST /restoria/api/sites/<slug>/handover/checks` reads «Always Use HTTPS» (D6) and workers.dev off (D7, D8) from the
  plan of «Σύνδεση τομέα…» (GET calls only) and the Google TXT from Cloudflare's public resolver; each is `null` when
  it could not be read, and the step then waits. **«Έλεγχος παράδοσης»** (RS-ONBOARD-01, step `verify`, `afterDomain`, `checked`):
  `POST /restoria/api/sites/<slug>/handover/verify` (`lib/handover-verify.ts`) reads the 17 lines of `ACCESS-MODEL.md` §0b that a
  machine can make with GET calls only (read-only Cloudflare and GitHub clients, the live site's pages and `/admin`; it reuses
  `readHandoverChecks`, `readPublishStatus`, the SEO checklist `liveSeoChecklist` and `primaryAddress` (`publish/live-build-info.ts`)). `verifyHandover(input)`
  judges the inputs (fakes in `handover-verify.test.ts`); each line is `pass`, `fail` or `unreadable`, never a provider's text, and
  `verificationPasses` (every line `pass`) ticks the step; `handoverSteps` takes the last `HandoverVerification` as its 4th argument.
  **Listing kit and link preview** (RS-ONBOARD-06): the step `listings` carries a `message` (the copy box): `lib/listing-kit.ts` is pure, `listingFacts(source)` reads the office name
  (`effectiveSiteName`), `contact` (phone, `shownFullAddress`, hours as runs of days) and the domain from the content (`HandoverFacts.listing`, set in `readHandoverFacts`), and
  `listingKitMessage` writes one line per fact the content holds, each once; `missingListingFacts` names the others, no sample text (`listing-kit.test.ts`). The step `preview` ticks from
  `LinkPreviewCheck` (`handoverSteps`' 6th argument, not `checked`: a site that cannot be read never holds the pack back): `POST /restoria/api/sites/<slug>/handover/preview`
  (`readLinkPreview` in `lib/handover-checks.ts`; a JSON body `{}` like the other handover POSTs) runs `checkLinkPreview` (`publish/link-preview-check.ts`) at `liveAddresses(deploy)`: GET
  of the home page (`/`, the bare address the link is shared as), its `og:title`, `og:description`, `og:image`, then GET of the image path on the site's own address (never the host the tag
  names), read only up to `MAX_IMAGE_BYTES` for its width and height (PNG, JPEG, WebP, GIF); at least 1200×630 and 1.91:1 passes, missing tags, a 4xx image or a small one fail, no
  answer or a 5xx is `unreadable`. Tests use a fake `fetch` (`link-preview-check.test.ts`).
  **«Δημοσίευση στο Google…»** (RS-ONBOARD-05): the step `indexing` carries `command: "goPublic"` (no new step, so the step counts stay), which the dialog
  opens as the flow `goPublic` (`components/go-public-dialog.tsx`). `lib/go-public.ts` is pure: `goPublic(facts, content)` returns the first missing
  precondition (`domain`, `details`, `legalPages`, in that order) with one Greek sentence and the same document, or the document with only
  `identity.noindex` off (`go-public.test.ts`); `searchConsoleSteps(domain)` gives the list and `https://<domain>/sitemap.xml`. `lib/go-public-site.ts` reads the facts
  (`deploy.domain`, the legal fields, the client's task `LEGAL_PAGES_TASK` of `client-rules.ts`, read only once the first two are met) behind
  `GET|POST /restoria/api/sites/<slug>/handover/go-public`: `GET` is a dry run, `POST` checks again (409 `invalid_request` with the sentence, nothing
  written) and saves the one tick as a normal `saveSiteContent`. It adds no way to publish: the dialog then opens the normal `publish` flow, whose plan the Owner
  confirms, and the post-deploy SEO report of «Κατάσταση δημοσίευσης…» is the existing one. The e2e step in `scripts/e2e-editor.mjs` pins the refusal on a new site.
  `handoverComplete(steps)` (every `checked` step and every `manual` one — `lawyer`, `mail` — done; `openRequiredSteps` names the open ones) makes the dialog
  offer «Εκτύπωση πακέτου παράδοσης…» as its main button and enables «Σήμανση ως παραδομένο» (`HandoverFooter`: until then the mark is `aria-disabled`, not `disabled`, and `handOverBlockedSentence` stands right above the buttons as its `aria-describedby`; UXF2-B12-H). At ≤767 px the two pack buttons and their print hint are `display: none` and one kit `MenuButton` «Πακέτο παράδοσης ▾» offers both (the hint as the print item's hint); a step's failed check or tick is drawn in its own `StepRow` (`error`), which takes the focus when the error is new (UXF2-B5-G). UXF-20: `HandoverFacts.blockingCount` (`siteMissing`) decides `details`; `recorded`
  holds the steps of `RECORDED_STEP_TASKS` (`client-rules.ts`) ticked on the client's handoff tasks (`lawyer` → «Νομικές σελίδες», `mail` → «Email τομέα», `online` → «Έλεγχος online»),
  written by `POST …/handover/steps` (`setSiteStepDone`, the same `client_tasks.done` the checklist shows; a missing task is made on the first tick, right before «Παράδοση οδηγού») and read by `readSiteRecordedSteps`. The route takes only `lawyer` and `mail` with a boolean `done`; `{step: "online"}` carries no answer: `recordLiveOnlineStep` (`lib/handover-online.ts`) makes the editor's own `readPublishStatus` read (GET only, `LIVE_READ_TIMEOUT_MS`) and records only a clear `onlineVerdict` (online / unpublished_changes = done; failed / offline / local_only = not done; building, an older version or no answer = no write). `handOverSite(slug, db, liveOnline)` gets the same verdict from `readLiveOnline` in the `handed-over` route, and it wins over the record either way (a legacy handoff task outside `HANDOFF_TASKS` does not block); `readSiteHandoverClient` is the one answer to which client the guide means (`clientId`: the ticks, `activeClient`: any non-lost, `handedOver`: any non-lost). Tests mock the status reader (`LiveBadgeReader`);
  `handedOver` makes «Παράδοση οδηγού» done. «Έλεγχος online» is an `auto` task in the panel while the site is readable and `setTaskDone` refuses it. There are no steps for `/admin`, a broker or alerts.
  **Turnstile step** (RS-TURNSTILE-HANDOVER, `afterDomain`, `checked`, shown only when the site shows a newsletter or a placed form,
  `HandoverFacts.turnstile`): the widget must list the site's workers.dev address and its domain (`lib/turnstile-hosts.ts`,
  `turnstileNeededHosts`) and the Worker must hold `TURNSTILE_SECRET_KEY`. Neither can be read without a secret or a Cloudflare call, so
  «Επιβεβαίωση Turnstile» (`POST /restoria/api/sites/<slug>/handover/turnstile {confirmed}`, `setTurnstileConfirmed`) stores the
  addresses the site has now in `deploy.turnstileHosts`; the step is done while every needed address is in that list. The
  publish check `turnstile_not_confirmed` (`publish/checks.ts`, input `turnstileHosts`, warning only) uses the same lists: it
  warns on a site with a newsletter or a placed form whose addresses are not all confirmed, naming the missing ones. It sits next to
  `newsletter_without_turnstile` and `forms_without_turnstile`, which only look for the public site key. dr-deigmatias stays
  unconfirmed on purpose (Owner decision 2026-11-17): it shows the warning and publishes as before.
  **Making the widget without a newsletter** (RS-TURNSTILE-NO-BREVO): the «Κλειδί Brevo…» dialog has a second button, «Μόνο έλεγχος
  Turnstile» (`POST …/brevo-key {turnstileOnly: true}`, `isTurnstileOnlyRequest`, `saveTurnstileOnly` in `publish/brevo-key.ts`). It runs
  the same `setUpTurnstile` as `saveBrevoKey` (`ensureNewsletterTurnstile`: find the domain's widget or create it, read an existing
  one for its secret, write `TURNSTILE_SECRET_KEY`, store `integrations.turnstile.siteKey`, same audit operation `brevo_key`) and
  stops there, so it is idempotent and the Brevo path is unchanged; only the two refusal sentences (no domain, no secret) differ,
  because they must not say a Brevo key was not saved. The handover step and `FORMS_NO_TURNSTILE_SENTENCE` name this button.
- **«Πίνακας παράδοσης»** (RS-ONBOARD-07; «Πίνακας ένταξης» until UXF2-B12-A; a row is one line, `boardRowLine`, the dashboard card above «Τομείς»): `lib/onboarding-board.ts` is the pure model (`buildOnboardingBoard`:
  the first `needs_you` step of `handoverSteps`, its holder from the step's actor, the days from the site's last deploy change else the client's
  creation, longest wait first; a client «Παραδόθηκε» or «Χαμένος» is left out; `dnsDomain` is set while the domain step is open on a published site
  with a planned domain; `boardStep` is that choice of step, which the rows of «Πελάτες» use too). `lib/onboarding-board-read.ts` reads it from disk
  (`readOnboardingBoard`, each site's facts from `lib/site-guide-facts.ts`, kept by `siteFilesStamp` and shared with «Πελάτες») behind `GET /restoria/api/onboarding-board`; `POST /restoria/api/onboarding-board/dns` is the read-only «Έλεγχος ξανά»
  (`readPublicNameServers` of `publish/public-dns.ts`, GET only, no write, no plan): not bought (NXDOMAIN), registrar, or Cloudflare's nameservers.
  The e2e step is `scripts/e2e-steps/onboarding-board.mjs`.
- **«Πακέτο παράδοσης»** (`POST` to the `handover` route, `lib/handover-pack.ts`) makes the pack for the Doctor in two forms built from one content (`packContent`, so they never disagree), `html` (`handoverPackHtml`: an A4 print page with the values filled in and one print stylesheet, `PACK_PRINT_CSS` in `lib/pack-html.ts`; printed from a hidden frame by `components/print-html.ts`, which answers `{ ok: false }` when the print did not open, UXF-21) and `text` (plain text without Markdown marks, `markdownToPlainText`, saved as `<slug>-paradosi.txt` by «Λήψη ως αρχείο κειμένου (.txt)»; the guide's «Τελευταίος έλεγχος:» line is left out of both forms and the date prints as day/month/year; UXF2-B12-H): a
  sheet of his site and, for each account (Cloudflare with its Account ID and Worker, the registrar and domain, Google,
  Brevo when the site has a newsletter or a Brevo login), the login, where the 2FA and recovery codes are kept and a
  password note (never a line to fill: «δεν γράφεται εδώ»; an empty login says «Δεν έχει καταγραφεί ακόμη» in both forms), with «όπως έχουμε συμφωνήσει» for support; then `docs/doctor/ΟΔΗΓΟΣ-ΙΑΤΡΟΥ.md` as it is, whose «Email ή τηλέφωνο υποστήριξης» line prints as a ruled space (`.fill` in `PACK_PRINT_CSS`) and stays `____` in the text. The accounts are the
  «Πελάτες» record's (the one place they are written). It holds no password, key or token, and changes no client (UXF-20).
  «Σήμανση ως παραδομένο» is `POST …/handover/handed-over` (`handOverSite`): it refuses with a 409 naming the open handoff tasks, else marks the linked
  non-lost clients «Παραδόθηκε», ticks «Παράδοση οδηγού» and answers `{changed, undo}`; `DELETE` with `{undo}` (`undoHandOver`) restores the statuses, their times and the task.
