# 10. Troubleshooting & gotchas

- **`npm ci` fails on lockfile** → you're on Node 22 (npm 10): see §2. Use **Node 24** (npm 11); CI
  is pinned to it.
- **`tsc` errors about `PageProps`/`LayoutProps` on a clean checkout** → run
  `npx next typegen` first (or `next build` once). CI does this automatically. If `tsc` still
  reports missing route types after `typegen`, delete the stale `tsconfig.tsbuildinfo` (ignored by
  git, rebuilt by `tsc`).
- **A class name or a string in the editor's code (or its tests) changed every client site's CSS** →
  Tailwind scans every source file in the project, tests and editor code included, and writes a rule for
  any word that looks like one of its utilities (`start-2`, `outline-popover`, `mt-4`…) into the stylesheet of every
  client site, whether or not a client page uses it. A word in an editor-only file therefore leaks into
  the sites (found in plan 62 Phase 5: a test name `start-2` and a class `outline-popover` each added a rule). So:
  keep the editor's own class names prefixed (`admin-`, `editor-`, `kit-`, `cp-`, `settings-`, `catalogue-`…) so none
  is a Tailwind utility name; keep class-like strings (a word that is a utility, with or without a `-` and a number)
  out of editor and site code (tests, `test-fixtures`, `fixtures`, `scripts/e2e-fixtures` and `docs/` are excluded with `@source not` in `globals.css`, as is `src/lib/animation/`, where the animation engine's effect ids live); and after touching editor code, build a client site on `main` and on the branch
  (`npm run build`) and compare the CSS in `out/` — it must be byte-identical (`node scripts/compare-out.mjs --strict <main out> <branch out>`). Editor-only lists that the client
  bundle must not carry are marked `/* @__PURE__ */` so a bundle that never reads them drops them.
- **A new class in a «free» image recipe grew every client site's CSS** → the «Ελεύθερη (χωρίς πλαίσιο)» frame (`*Frame: "free"`, design in the handoffs note
  `Restoria/docs/image-frame/IMAGE-FRAME-DESIGN.md`, not in this repository) must never add CSS to a site that does not use it. So a free recipe (the `*_FREE_*` constants in
  `src/lib/parts/recipes.ts` and `FREE_PHOTO_CLASS`) uses only classes the site already ships: every token of every free constant must
  also occur as a whole class word in a non-test file under `src/lib/parts/`, `src/components/` or `src/app/[locale]/` outside the free
  constants. `src/lib/image-frame.test.ts` ("free recipes use only tokens the site already ships") enforces it, and the strict
  `compare-out.mjs` run on the doctor example and dr-deigmatias is the final check. `src/lib/image-frame.ts` (`IMAGE_FRAMES`, `frameKey`,
  `isFreeFrame`, `freeFrameUses`) imports nothing, so zod stays out of the editor bundle (`admin-imports.test.ts`); the schemas that
  store a frame key build their `z.enum(IMAGE_FRAMES)` themselves. A free photo of known size (`width`/`height` from `mediaDimensions`) is
  drawn with `FREE_PHOTO_CLASS`, never larger than its own size; a fixed layout box (gallery grid cell, carousel slide) keeps its shape and
  the photo fills it with `object-contain`. A `scaleUp` hover with `target: "image"` on a free image is warned (`free_image_zoom` in
  `animationProblems`, `ProblemOptions.freeImage`; publish check `animation_free_image_zoom`).
  The third value «Χωρίς φόντο» (`*Frame: "plain"`, RS-IMGFRAME-06; `isPlainFrame`, `withoutFrameBackground`, `ChosenFrame`) keeps the framed box and
  drops only its background fill: every drawer with a framed box that has a background (doctor-hero and about-doctor portraits, service photo
  panel, accordion photo, icon badge, service page hero, gallery tiles) builds its framed classes and runs them through `withoutFrameBackground`
  (no new class, so the build CSS never grows); the drawers whose framed picture has no background (audiobook cover, parts `image`, freeform
  pictures) read nothing, so «plain» draws as framed there. The input flags are `portraitPlain`, `photoPlain`, `iconPlain`, `defaultIconPlain` and
  `PhotoGalleryItem.plain`, set only when plain. `freeFrameUses` counts «plain» as `parts` / `other` (an older engine's strict schema refuses it) but
  not as `free` (the frame stays, so no zoom warning). A quickstart file sets a frame key only through `design.photoFrame` (`portraitFrame` of the home hero and the about page; `free` or `plain`); a seed, an empty choice and `framed` write none (`quickstart-design-look.test.ts`).
- **The editor page stays on «Φόρτωση του ιστότοπου …» (with «Η φόρτωση αργεί περισσότερο από το συνηθισμένο.» once slow), or shows «Ο επεξεργαστής άργησε πολύ να απαντήσει…»** → the
  loader waits at most 20 seconds (`DRAFT_LOAD_TIMEOUT_MS` in `src/app/admin/AdminApp.tsx`, for the draft request, its
  body and the editor's script together) and then offers «Δοκιμή ξανά» and the link «Οι ιστότοποί μου» (`loadFailureLink`
  in `src/app/admin/host.ts`: every failure but `unavailable`, where nothing answers; the slow screen has the same link). Waiting forever used to happen when the editor
  server stood still (RS-FIX-DRAFT-LOAD-HANG: a synchronous PowerShell call that decrypts the saved publishing
  settings blocked every request; a console window in text-selection mode blocked the server's output). Look in
  `<data>/logs/editor-slow.log` (`data/logs/` in a checkout, see §9 «Where the editor keeps its data»): every request or named step
  of **1 second or more** is one line `<ISO time> <route> <phase> <ms>ms` (`SLOW_THRESHOLD_MS` in `src/lib/slow-log.ts`;
  phases: `handler` for the whole request, `db-open`, `dpapi`, `readSite`, `applyStoredUiLanguage`, `openedSite`,
  `listSiteMedia`, `readSitePublishInfo`, `resumeBackups`, `backup-flush`), and a line `- event-loop-stall` means the
  whole server stood still for that long, whatever the request. The same line goes to the editor's console window.
  Nothing is written under a test run. The decrypt of the settings runs once per process and never blocks; a timeout of
  it is not remembered, so the next request tries again (the settings then read as «try again», never as «not saved»).
  **Known remaining blocking step:** opening the SQLite database (`getControlPlaneDb` in
  `src/app/(control-plane)/restoria/lib/db.ts`: open, WAL switch, migrations) is synchronous, because `node:sqlite` has
  no async API. It happens once per process (a failed open is remembered for 5 seconds, `FAILED_OPEN_MEMORY_MS`), and a
  slow one shows as a `db-open` line in `editor-slow.log`; every later query is a short synchronous call as before.
- **A publishing command says `gh` is missing or signed out** although you just installed or
  signed in → the running editor keeps the `PATH` it started with: close it and start
  `npm run editor` again from a new window. `gh auth status` must list the login saved in
  «Ρυθμίσεις δημοσίευσης…» (it need not be the active one). A sentence «δεν είναι συνδεδεμένος στο GitHub ως …» means
  `gh` has no key for that account: run `gh auth login` and sign in as it.
- **A publishing command answers `busy`** → another operation on that site is still running. If
  the editor closed mid-way, its lock (`data/repos/<slug>.lock`) counts as stale after 15 minutes
  and the next command takes it over; never delete the file while the editor runs.
- **A publish was refused or a build failed** → the row's ⋯ → «Αρχείο ενεργειών…» lists every
  provider call for the site as a Greek sentence, the raw call under «Λεπτομέρειες» (each publish also leaves a
  `published <sha7>` line with `sha`, `by`, `changed`, which «Επαναφορά έκδοσης…» reads from the whole log and its `.1`);
  `RUNBOOK.md` §2g explains each refusal code.
- **A page renders stale content after editing `content.json`** → confirm you rebuilt
  (`npm run dev` hot-reloads on file save; a static-export `npm run build` needs a fresh run
  every time — there's no server to pick up the change live).
- **Forms silently don't send email, locally or in production** → expected in both. Locally,
  neither `/api/forms/:formId` (the contact form) nor `/api/newsletter` runs — both routes
  only exist inside `src/worker/index.ts`, which needs `wrangler dev` or a real deploy, not
  `next dev`/`next start`. In production, `/api/*` reaches the deployed Worker (see §9) and
  both routes are fully implemented — but nothing sends yet without real provisioning
  (destination address, Turnstile secret, verified sending domain for the forms pipeline; a
  Brevo API key and list/template config for the newsletter route — none set yet). The forms
  route is also off until `integrations.formDelivery.enabled` is `true` in `content.json` —
  until then it answers `503 delivery_disabled` (visible in the browser's network tab), by
  design. Either way the client-side `fetch()` call fails and the form degrades to a soft
  error toast — correct fail-soft behavior, not a bug.
- **The intro video does not play on an iPhone or in Safari (or cannot seek), but does in
  Chrome** → the server is not answering byte ranges. Check `wrangler.jsonc` still lists
  `/images/video/*` in `assets.run_worker_first` (`npm test` fails when it does not), that the
  file is under `public/images/video/` and named by a site-root path (`/images/video/…`), or under
  `content/media/video/` of Media («Πολυμέσα») (`content/media/video/clip.mp4`, served as `/media/video/…`; a
  `content/media/…` video anywhere else is served without ranges), and run RUNBOOK §3's `curl` check:
  a `Range: bytes=0-99` request must answer `206`.
- **`/api/*` answers 403 `forbidden_origin`, 413, 415 or 429** → an API guard doing its job,
  not an outage. `403 forbidden_origin`: a newsletter request the browser labeled cross-site or same-site, or whose
  `Origin` is not the Worker's own — the site calls the API from its own origin, so look for a second hostname or a
  proxy in front of the same Worker. `413`: a form submission over 11 MiB, form attachments over 10 MiB in
  total, or more than 5 files in one submission (`upload_too_large`), or a newsletter body over 4 KiB
  (`payload_too_large`). `415`: a form attachment outside the type allow-list (`unsupported_file`). `400
  undeclared_file`: a form file sent under a key that is
  not one of that form's own file fields. `429 rate_limited`: more than 20 requests
  a minute from one IP (one `/64` for IPv6) to `/api/forms/:formId` or `/api/newsletter`
  (local `wrangler dev` may not enforce it). Any other `/api/` path answers a JSON 404: the site has no editor API.
  Secrets, the guards in order, the headers, Dependabot
  and the live smoke checks are all in [`RUNBOOK.md`](../../RUNBOOK/README.md) §4.
- **Publish says "δεν επιβεβαιώθηκε ζωντανή ακόμη"** → the commit landed but `/build-info.json`
  never reported its SHA within ~5 min: the Workers Build is slow/failed (dashboard →
  Deployments), or the deployed `build-info.json` was written by a manual `wrangler deploy`
  from a different checkout. "Έλεγχος ξανά" polls the same commit again; nothing is lost.
- **«Πρώτη δημοσίευση…» stops at P7 with «Η κατασκευή στο Cloudflare απέτυχε.»** → while P7
  waits for `/build-info.json` it also reads the Worker's newest builds (every second look) and
  stops as soon as this run's build failed or was canceled. The step quotes the last «Failed: …»
  line of the build's log (`GET …/builds/builds/<uuid>/logs`, left out when unreadable) and links
  the build's dashboard page. Fix the cause and run the same command again: it starts a new build.
  When the fix is in the engine, commit it on the engine's `main` first: the run again sends the site's newer files
  and the engine's newer `main` on top of its own first push (P6, `provision-resend.ts`: `engineMainForResume` reads
  `main` only for a site not set up yet; `reseedWorkingCopy` is the seed over the existing working copy), and its
  plan leaves out the «older engine» warning (`bringsEngine` of the pre-publish checks).
- **The editor's live preview is a gray box with a broken-page icon** → a header is blocking the same-origin iframe
  of `/admin/preview`. `editorFrameHeaders()` in `src/lib/editor-mode.ts` (sent by `next.config.ts`) sends
  `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'` for that one route and `DENY` for the rest of
  `/admin/**`; if that rule was lost or the preview route moved, that's the symptom. A client site's `_headers`
  never matters here: the preview exists only in the local editor.
- **The editor's live preview looks slightly different from the built page** → it mounts the
  *real* components against the draft (`src/app/admin/preview/PreviewApp.tsx`: `createReaders`
  + `NextIntlClientProvider` + `SiteShell` + the section registry, same `globals.css` and font
  loaders as `[locale]/layout.tsx`), so anything beyond this list is a bug. Accepted
  divergences: (1) responsive `srcset` variants under `/media-optimized/` exist only after a
  build — a photo uploaded since the last build shows as its original file (sharpness/format differ until
  the site is built; built media is identical); (2) entrance animations (`Reveal`, the hero zoom)
  replay on every preview mount; (3) forms render but are inert — no Worker, no Turnstile — so a
  submit shows the error toast; (4) Google Maps / YouTube / Cal.com embeds are third-party loads
  gated by `ConsentEmbed` exactly as on the site (unless the `map-embed` section sets
  `requireConsent: false`, which mounts the map on demand, see «Map loading» in §10) and subject to the same `_headers` CSP;
  (5) time-based state (announcement expiry, "open now") uses the browser clock, not the build
  moment, and — because the preview is same-origin with the site — the announcement bar is forced
  visible (your own dismissal is ignored) while the cookie banner and analytics beacon are never
  rendered; (6) a page disabled in `content.json` still previews (it is pruned only at build)
  under an «Ανενεργή σελίδα — δεν δημοσιεύεται» ribbon; (7) `<title>`, meta tags and
  JSON-LD are absent (not visual); (8) the preview iframe is as wide as the editor's column
  (≈860 px at a 1280 px window), below the navbar's inline-links breakpoint — so the navbar
  shows its hamburger there while a full-width desktop window shows the links (a site with
  `site.header.mobileLayout: "centered"` shows its centered mobile header there: hamburger left,
  mark centered). That is correct responsive rendering, and the «Υπολογιστής / Tablet / Κινητό»
  switcher is what the widths are for; (9) a font change in a draft shows only after publish —
  `next/font` loaders must be literal module-scope calls, so the fonts are a build input: the
  preview imports the same generated `src/generated/fonts.ts` as the site (written from `theme.fonts` at
  `predev`/`prebuild`), never the draft's `theme.fonts`, while the draft's colors, text styles
  (weights, sizes, spacing), base font size and `system` font stacks still apply live — they are
  CSS from `readers.getThemeStyleSheet()`, which the preview reads from the draft. What renders
  as real markup is the site's own rule (`isSectionBuiltPage`, §8 "Section-built
  pages"), in the site's own `<main>` frame (`pageFrameClass`): every page built from
  registry sections — home, About, Contact, Gallery (`photo-gallery`), the legal pages and any page
  a client added. A page that holds a section type the registry lacks still shows the structural
  field list under a one-line notice, inside the real chrome. Navigation inside the preview switches the
  editor's page instead of navigating the iframe (`PREVIEW_NAVIGATE`), the ΕΛ/EN switch drives
  the editor's locale (`PREVIEW_LOCALE`), external links open a new tab. A render error (e.g. a
  draft whose `vertical` no longer matches a reader) shows «Η προεπισκόπηση δεν μπόρεσε να
  αποδώσει αυτή τη σελίδα: …» and logs to the console; the editor keeps working.
- **A site has no cookie banner** → by design, it is gated on what the site actually has. The
  consent banner and the analytics beacon render only
  when `integrations.analytics` is `enabled` **and** has a `beaconToken` — `analyticsActive()`
  in `src/lib/analytics-gate.ts`, the only gate. The schema prefaults `integrations.analytics`
  to `{ enabled: true, beaconToken: null }` for every document, so the config merely existing
  says nothing: a site with no token tracks nothing and asks for no consent (the banner used to
  appear on every site regardless). The banner is client-only — it renders nothing into the
  static HTML — so a built page looks the same either way; the helper's unit test is the proof.
  On a site with analytics, a «Ρυθμίσεις Cookies» link in the footer's legal row
  (`CookieSettings`, which `SiteShell` hands to `Footer` as `cookieSettings` only inside the same
  gate; a site without analytics hands it nothing) takes the decision back: it forgets the stored
  choice so the banner asks again (the keyboard moves to the banner's first button), and after an
  accepted choice reloads the page so a running beacon stops (`reopenConsent()`, which calls
  `withdrawConsent()`, `src/lib/consent.ts`). Another open tab whose beacon is running reloads
  when the browser's `storage` event shows the choice withdrawn (`withdrawnInAnotherTab`). It sits in the footer, not after the page's last element, because the
  phone's fixed tab bar and action bar would cover it there. Its text is the `cookieSettings`
  namespace, read on the server and passed to the client link as a prop: a visitor text that must
  not reach every page's HTML never goes into `CLIENT_NAMESPACES` (`message-namespaces.ts`).
- **A contact or newsletter form answers «Ο έλεγχος ασφαλείας δεν ολοκληρώθηκε» after a wait of
  about 8 seconds** → Turnstile gave no token (its script is blocked or slow). A send pressed
  before the token arrives now waits for it (`createTokenGate`, `src/lib/turnstile-token.ts`)
  instead of posting an empty token, so no try of the Worker's rate limit is used up; after
  `TOKEN_WAIT_MS` it stops with that answer and keeps the widget (its challenge may be about to finish);
  only a send that really went out spends the token and mounts a fresh widget (`sendWithToken`).
- **The Turnstile widget is dark on a light page** (phone in dark mode) → Turnstile's "auto" follows the device, not the site;
  `TurnstileWidget` passes `theme` from the first opaque background behind the widget (`pageTurnstileTheme`, `src/lib/turnstile-theme.ts`),
  read once when the widget renders (a scheme change while the page is open does not re-render it).
- **A page opened at `#modal-…` shows no pop-up** → a malformed address (`#modal-%E0`) opens nothing
  and no longer throws (`popupIdFromHash`, `src/lib/popup-ids.ts`); a pop-up opened from the address
  has no button to name it, so it is named by its first heading (`popupName`).
- **A printed page has blank blocks** → the scroll animation (`Reveal`) hides a block below the
  fold until it is scrolled to; `globals.css` has an `@media print` rule that shows every such
  block. The animation's delay (with no motion level) stops growing at `MAX_STAGGER_SECONDS` (`src/lib/reveal-delay.ts`; a level's own stagger is at most four steps, see §8 «The hooks of roundness and motion»),
  so item 40 of a blog, services, reviews or credentials list (or the related services of a service page) is not
  blank for seconds.
- **The 404 page (`out/404.html`) or the `/` redirect screen has the wrong colors or the wrong
  words** → both render their own `<html>` outside every layout, so `globals.css` and the theme
  `<style>` never reach them; they read the content at build time instead. Colors: the theme's
  *light* `--background` / `--foreground` token (`resolveRootColors()`, `src/lib/theme.ts`),
  else the base palette `globals.css` ships (`#0c0b09` / `#f3ede3`) — an inline style cannot
  follow `prefers-color-scheme`, so the dark values are not used. Words: `site.notFound`, both
  languages at once because the page has no locale to go on — the Greek title as the heading, the
  English title beneath it, then the message in each language that has one. An empty title falls
  back to «Η σελίδα δεν βρέθηκε» / "Page not found.", an empty message is not printed
  (`rootNotFoundCopy()`, `src/lib/not-found-copy.ts`). `[locale]/not-found.tsx` prints the same
  fields for the visitor's locale and falls back to the `notFound.title` / `notFound.body`
  messages. Cloudflare serves the root page for every miss (`not_found_handling: "404-page"`),
  so it is the 404 visitors actually see. `global-error.tsx` keeps its own literal palette by
  design: it is a client component (reading content there would ship the whole document to the
  browser) and the last-resort error screen must not depend on the data whose failure can put a
  visitor on it. Porting to an existing instance: identical output is expected — with no
  `--background`/`--foreground` tokens the colors are today's literals, and with no
  `site.notFound.body` the 404 gains no extra line; the only permitted difference is those two
  files' color values, when its `theme.tokens` sets them (review by eye).
- **`generate-fonts`, or the build, fails naming a `theme.fonts` field or a font family** →
  `heading`/`body` was given a family that is not a Google Fonts family name (spell it exactly,
  e.g. `Playfair Display`), or a `custom` font's `url` names no file (the file has to be under
  `content/media/fonts/`). A `next/font` error such as `Unknown font` or `Missing weight for
  font … Available weights: …` means the family does not exist, or it is not a variable family
  and `weights` is empty or lists a weight it does not have. A failed build deploys nothing —
  the live site stays on its previous build. Google families without a Greek subset build fine
  (the script only warns): their Greek text falls back to the fallback stack. `Unknown font` for `Unageo`
  means the site's engine predates the font the engine now carries (§8 «Fonts»): «Αναβάθμιση μηχανής…»
  (the publish checks refuse this when they know the site's engine commit).
- **`generate-fonts: WARNING theme.fonts.<role>: <family> is not stored in content/fonts/`** → the site stores
  its fonts, but not this one (the font was changed outside the editor, or a file is missing): the build
  downloads it from Google, as before. The next «Δημοσίευση» from the editor stores it. A letter outside Latin
  and Greek (ł, ș) in a stored font shows in the fallback font: the stored files hold only those two scripts.
- **A photo on the live site is a gray "Η εικόνα λείπει" card** → `content.json` references a
  `content/media/…` path with no file (typically after restoring an older version).
  `npm run audit-content` lists them; upload the file again or fix the reference. The build
  warns about each on every run — it never fails on one.
- **A link, button, video or map is missing on the site or in the preview, or a save answers "must be a
  full http(s) URL"** → content URLs fail closed, on purpose (`src/lib/safe-urls.ts`, `Url` in
  `schema.ts`; the rules and the allow-list are in `docs/developer/CONTENT-SCHEMA/`, "Links and embeds — URL
  rules"). A save is refused when a `presence.*` or `contact.socials.*` link is not a full
  `http(s)://` URL — `www.instagram.com/x` with no scheme, `mailto:`, `viber://…`. A link that comes
  from any other field (a freeform button, the header button, a hero button, the announcement) is
  simply not drawn when it is not a site path starting with `/`, an `http(s)`/`mailto:`/`tel:` URL or a
  `#anchor` — a bare `menu` or a `//host` is dropped. A freeform video or map, and a `map-embed`'s
  `embedUrl`, draw a frame only for `https` YouTube, Vimeo and Google Maps embed URLs (a Maps *place*
  page, a search link or a pasted `<iframe …>` snippet is not one; paste the embed's `src`) — a
  `map-embed` with a rejected `embedUrl` shows the map derived from the address instead. To allow one
  more host, extend the sets in `safe-urls.ts` and its tests; there is no CSP `frame-src` to touch.
- **Map loading — the map appears a moment after the page, or not without JavaScript** → by design.
  A `map-embed` with `requireConsent: false` no longer puts the iframe in the static HTML, where it
  loaded with the page and slowed it down. `LazyIframe` (`src/components/shared/lazy-iframe.tsx`)
  renders a neutral `h-96 w-full` box (no preview picture, named for assistive technology) and a
  `<noscript>` iframe, and the browser mounts the real iframe (same URL and attributes: `title`,
  `h-96 w-full`, `loading="lazy"`, `no-referrer-when-downgrade`, no `sandbox`) only after the window's
  `load` event and once the box is within about 300 px of the viewport (an IntersectionObserver with
  `rootMargin: "300px 0px"`; without the observer, right after `load`). The box keeps its size, so
  nothing shifts, and a visitor who never scrolls to the map sends nothing to Google. The box
  prints the address (when the section has one) behind the frame, which covers it only once Google paints (a slow or refused frame leaves it on show), and, under the box, a link
  «Άνοιγμα στους Χάρτες Google» / "Open in Google Maps" (`consent.mapOpen`; `mapOpenUrl` in
  `content-resolve.ts` derives the page from the embed URL, and a pasted embed with no such page gets no
  link). The link is outside the fixed-height box, so it stays when Google answers slowly or a blocker
  refuses the frame (UXF-37). The
  click-to-load card (`requireConsent` true; since plan 41 the default is false, maps load on demand) is unchanged, and so
  is the privacy wording («the map loads automatically»). Both maps use Google's **keyless** embed
  iframe (`https://maps.google.com/maps?cid=…&output=embed`): there is no API key anywhere, no Maps
  JavaScript API and no billed Cloud project, so there is no key to restrict and nothing billable. If a
  Maps JavaScript API key is ever added: restrict it by HTTP referrer to the production domains and to
  the Maps JavaScript API only, and load it lazily with the dynamic library import
  (`google.maps.importLibrary`) only on interaction.
- **Generating a binary asset (logo PNG, favicon)** — `sharp` is a devDependency again
  (build-time only, for `scripts/optimize-media.mjs`), so
  `node -e "require('sharp')('in.svg').png().toFile('out.png')"` does it. If sharp can't be
  installed on the machine and you need to rasterize an SVG to PNG in an agent session with a
  browser pane but no image tooling: draw the SVG on a `<canvas>` in the browser, `canvas.toBlob()`
  the result, and `POST` the raw bytes to a small local write-server rather than relaying a
  base64 string through an LLM's own text output — a base64 relay of even a ~15 KB image can
  silently corrupt bytes (caught by CRC/deflate validation on the resulting PNG; recorded
  during the first client site's logo work, see that repo's git history for the working pattern).
- **Share cards (og:image)** — Facebook, WhatsApp, LinkedIn and X do not render an SVG `og:image`, and
  `resolveOgImage()` never publishes one: a document whose `identity.logo` is an SVG (a doctor's) has no share
  image of its own until its home page sets a raster `seo.ogImage`, and until then publishes no `og:image` at
  all (the pre-publish check warns; the template's old stock photo is gone). `npm run og:generate` makes one card per locale from the document itself: `identity.name` and
  `brandLine`, the mark (`identity.logo`; a plain black SVG mark takes the accent color, a colored one keeps its
  own; no logo = a text-only card), the locality, the palette (`theme.tokens`, light values; the card is light
  even on a dark site) and `theme.fonts`, into `content/media/og-el.png` and `og-en.png` (or, for an example,
  `content/examples/<name>/media/`: pass its file, `npm run og:generate -- content/examples/doctor.content.json`).
  It renders with `ImageResponse` from `next/og` (satori + resvg, bundled with Next: nothing to install) and
  fetches the typefaces as TTF from the Google Fonts CSS API (free, no key; asked without a browser User-Agent,
  because a browser one is answered with WOFF2, which satori cannot read, and limited to the glyphs the cards print),
  so it needs network access — and it is never a build step: the PNGs are ordinary media files, committed, and the
  site fetches nothing at build or request time. Then set the home page's `seo.ogImage` to the default locale's
  card (`content/media/og-el.png`, the script prints the line): `pages[].seo.ogImage` is one string, so every other
  locale takes the twin with its suffix swapped (`og-en.png`; `ogImageForLocale()` in `src/lib/schema.ts`).
  Re-run it after the logo, the name, the brand line, the palette or the fonts change, and look at the PNGs.
  The doctor example ships its two cards; `doctor-example.test.ts` checks they are 1200×630 PNGs.
- **A doctor page scrolls sideways on a phone, or the fixed header and the menu sheet are
  wider than the screen** → some element is wider than the viewport. On phones the browser
  then widens the *layout* viewport (`innerWidth` grows while
  `document.documentElement.clientWidth` stays the device width) and everything
  `position: fixed` follows it: the header measured 375 px in a 320 px viewport, and the
  75%-wide menu sheet grew with it (that is how its close button ended up on the doctor's
  name). Text inside an `overflow-hidden` section is cut off instead (the split doctor hero
  at 320 px). Three mechanisms, all measured on the live doctor site: (1) a heading that is
  `text-5xl` from the first pixel — the 13-letter word «Επικοινωνήστε» is 373.9 px wide at
  51 px and 280.5 px at `text-4xl`: use `text-4xl md:text-5xl` plus
  `break-words`; (2) a `grid` whose columns come only from a breakpoint variant
  (`md:grid-cols-3`) has ONE implicit `auto` column below it, and an auto column is at least
  as wide as its widest item's min-content: add `grid-cols-1` (= `minmax(0, 1fr)`); (3) a
  `flex` row of text items that cannot wrap: a flex row's min-content is the SUM of its
  items' min-contents (a review caption: 79 + 8.5 + 200.8 px made its card 358 px wide): add
  `flex-wrap`. `grid-cols-1` alone only moves the overflow into the card; the row must also
  wrap. The engine applies all three: the `contact-details` title, the `reviews-strip` caption
  rows and its layouts (the featured-review carousel's track scrolls inside its own box and its
  slides are `min-w-0 shrink-0`: a flex item is otherwise as wide as its content's min-content,
  the same defect in another layout; the plain testimonial grid keeps its `grid-cols-1`), and the
  split layout of `doctor-hero` (the centered layout carries its own `min-w-0` column and a
  `[overflow-wrap:break-word]` title). Check with the snippet
  below in a phone-size browser emulation (custom 320x640, 360x800, 375x667, 393x852) on
  every route, plain and stressed — a line reads `PASS` when the page does not scroll
  sideways, nothing is cut off and nothing bleeds out of its box;
  `src/lib/mobile-overflow.test.ts` pins the doctor classes in `npm test`.

## In this folder

<!-- docs-index:start -->
- [Mobile overflow snippet](01-mobile-overflow-snippet.md)
<!-- docs-index:end -->
