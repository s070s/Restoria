# 8. Making changes: content vs. code

- **Content** (prices, text, photos, hours, pages): edit `content/content.json` directly, commit, redeploy — or use
  the Owner's local editor (below): schema-driven forms, per-page section editing, a real Publish that commits to
  git as the business GitHub account of the publish settings, and a restore list over the last published versions. The site itself ships no
  editor: no `/admin` page, no web login and no Cloudflare Access application. The Doctor asks the Owner for
  changes, and the Owner edits and publishes. Editing `content.json` by hand stays valid either way. The Owner's Greek
  everyday guide and `EDITOR-GUIDE.md` (both in the Restoria repo only) explain the everyday work in the local editor.
- **The local editor** (plan 34): `npm run editor` (a production build, §5), then `http://127.0.0.1:3200/restoria`. The
  same editor edits sites of a local workspace and saves them to disk, no Worker needed:
  - *Workspace.* One folder per site, `data/sites/<slug>/` (`site.json`, `content/content.json`,
    `content/media/`, `.history/` with the saves of the last month, thinned by age: `lib/history-thinning.ts`
    keeps the creation snapshot, the newest 20, one per hour for 2 days, one per day for 30 days and every
    «Πριν από την επαναφορά» copy for 30 days; hours and days are UTC; it thins only `<id>.json` snapshots —
    `.history/media/<stamp>/<path>` holds the local media files «Λήψη αλλαγών» replaced and is never thinned).
    «Λήψη αλλαγών» copies the owner's uploads from the working copy with `importRepoMedia`: each file goes through a
    temp file and a rename (`writeFileAtomic`), so a stop in the middle leaves no half file, and a local file that
    changed on GitHub is kept first (when keeping it fails, nothing is replaced).
    Every write is flushed to the disk before
    it replaces the old file, and `site.json.bak` keeps the previous `site.json`, read when
    `site.json` itself is unreadable (e.g. after a power cut); it is never backed up to GitHub. `data/` is gitignored; `RESTORIA_SITES_DIR`
    moves the root (the tests point it at temp folders). Two editor processes on one root (e.g.
    `npm run dev` on 3000 and `npm run editor` on 3200) edit the same real sites: each save, rename
    and publishing-record write holds `data/sites/.save-locks/<slug>.lock` for its few milliseconds
    (taken over after 10 s, refused in Greek after a 2 s wait), so neither silently overwrites the
    other — but give a test or agent preview its own `RESTORIA_SITES_DIR` so it never writes the
    operator's sites. A new site starts from the doctor example,
    a starter, a blank site, a client file («Νέος πελάτης…», plan 39) or a copy (dashboard «Νέος ιστότοπος…»). A folder of a kind the engine does not support (its
    `site.json` or `content.json` names a `vertical` outside `SUPPORTED_VERTICALS`) is listed with the Greek
    reason it does not open and can go to the trash and back; every read of it answers `unsupported_site` 400
    (`namesUnsupportedVertical` in `lib/sites.ts`), so the editor shows that sentence instead of the site. The new-site checkbox «Τυχαία παραλλαγή» varies the new site and keeps the seed as `variationSeed` in its `site.json`. Delete moves the folder to `data/sites/.trash/<slug>--<time>/`, restorable
    from the dashboard's «Κάδος», never purged. Restored under another folder name, a site comes
    back unpublished: its `deploy` block moves to `previousDeploys` (`[{slug, retiredAt, deploy}]`,
    the only local record of a site that may still be online), and `site.json` is rewritten inside
    the trash before the folder moves, so a failed move leaves the trashed site as it was.
  - *Linked sites are read-only.* «Σύνδεση φακέλου…» stores only a `site.json`
    whose `link.path` names an existing repo (this is how the first client site is opened): it is read and
    served, never written — every write goes through `assertWritableSite()` in `lib/sites.ts` —
    and «Διπλότυπο ιστότοπου…» makes an editable copy.
  - *Attaching an existing site (plan 36).* «Επεξεργασία εδώ…» (a linked
    row's ⋯ menu, or the editor's read-only notice) → `POST /restoria/api/sites/<slug>/attach` →
    `publish/site-attach.ts`. It reads the linked folder only (`git remote get-url origin` must be a
    `github.com` repo owned by the settings' `githubOrg` or by `expectedGithubLogin`, and private —
    `GET /repos/{repo}`, `assertPrivateRepo`, asked again before every backup push to it; its
    `wrangler.jsonc` `name`), clones/fetches `data/repos/<slug>`, refuses unless the folder's
    `content/content.json` is exactly `origin/main`'s blob (CRLF→LF accepted), copies
    `content/content.json`, `content/media/**` and `public/images/**` into a normal site
    (`convertLinkedSite`: new `siteId`, revision 0, `source.kind = "attached"`, the link stub moved to
    the trash) and writes `deploy = {mode: "attached", github: {repo, lastPublishedSha: <main head>,
    lastPublishedContentBlob: <main's content.json blob>, publishedRevision: 0}, url, cloudflare}`.
    `url` is `https://<identity.domain>`, else the `https://<name>.<sub>.workers.dev` address the
    folder's `wrangler.jsonc` documents. No Cloudflare resource is created; `cloudflare` is filled
    (GET only) when the settings' key reaches an account holding that Worker and its `main` trigger
    and serving the site's address (the account's workers.dev subdomain, or a custom domain attached
    to that Worker — two clients' accounts may hold a Worker of one name), else `null`. «Δημοσίευση» is the normal publish path (checks, test publish, `remote_changed` +
    «Λήψη αλλαγών», commit + push to `main` with the `gh` credential helper, as the settings' account) — the
    push *is* the production deploy (the plan says so in one line). Status reads only the live
    `/build-info.json` against `lastPublishedSha` (and retries the Cloudflare look-up). Rollback,
    offline and the engine upgrade need `cloudflare` (`attachedOperationProblem` in
    `lib/deploy-settings.ts`; the upgrade also needs Worker name = repository name, and is never part
    of «Αναβάθμιση όλων…»). Every upgrade compares the site's `wrangler.jsonc` with the
    one it generates, value by value (`publish/wrangler-compare.ts`): a setting the engine's template
    lacks (a route, `"workers_dev": true`, another var or binding) refuses it, and each value that changes or is
    added (`triggers.crons[0]`, the Brevo keep-alive's weekly cron, for a site made before it) is listed in its plan. `"workers_dev": false, "preview_urls": false`, which «Σύνδεση τομέα…» writes once a domain is
    attached (plan 62, `withWorkersDevOff` in `provisioning/wrangler-config.ts`), is carried into the generated file. Offline is refused unless the site's own trigger's deploy
    command reads `RESTORIA_OFFLINE` (`TRIGGER_NOT_GATED_SENTENCE` names the command to set; the editor
    never changes that trigger), and an offline attached site's status asks Cloudflare whether
    workers.dev or a domain still answers, like any other site; set-up (Repair publishing… («Επισκευή δημοσίευσης…»)) and
    «Πρόσκληση συνεργατών…» are not offered, «Σύνδεση τομέα…» and the handover pack are. The GitHub backup goes to
    `restoria-draft` of the same repository; «Επαναφορά από GitHub…» lists the organization's repositories and the operator's own
    (`GET /user/repos`, each asked for its backed-up `site.json`), and restores a site under the folder
    name that `site.json` names, whatever its repository is called.
  - *Saving.* Autosave two seconds after the last edit, Ctrl+S at once; every save is atomic
    (temp file + rename) after `parseContent` and `findDroppedKeys`, carries
    `If-Match: <siteId>:<revision>` (a second tab gets «Ο ιστότοπος άλλαξε σε άλλη καρτέλα…»
    instead of overwriting, with «Φόρτωση ξανά» or «Αποθήκευση ως νέος ιστότοπος…», which copies the site
    and writes that tab's document into the copy: `SiteCommands.saveAsCopy`, `saveCopyDocument`)
    and leaves a snapshot that «Ιστορικό εκδόσεων…» can restore. Each local save also names itself
    (`X-Restoria-Save-Id`, kept as `lastSaveId` in `site.json`); the save after one with no answer names that
    one (`X-Restoria-Unanswered-Save`), so a save that reached the disk while its answer was lost never makes
    the same tab «stale» (`isOwnUnansweredSave` in `lib/sites.ts`), nor do several such saves in a row (`site.json`
    also keeps the revision each save was based on, `lastSaveBase`). A request
    unanswered after 30 s counts as no answer (`LOCAL_REQUEST_TIMEOUT_MS`, `src/lib/save-policy.ts`),
    and a network or server failure is retried after 10 s, 30 s, 1 min, 2 min, then every 5 min
    while the tab is shown and something is unsaved (`SAVE_RETRY_BACKOFF_MS`, `src/lib/save-policy.ts`).
    A value the schema refuses (a half-typed email, a bare link; the checks of `field-checks.ts`) never stops the
    rest from saving: `leaveOutRefusedFields` (`save-policy.ts`) leaves the refused value's whole list (or its key, when
    the saved document has none) as last saved in what goes out, and the rest saves (a new row with such a value is
    left out with its list), the editor's own document keeps what was typed and stays unsaved
    (the status says «Δεν αποθηκεύτηκε…», leaving the tab still asks), and the notice names the field with
    «Μετάβαση στο πεδίο». A field with a check also normalizes on blur (`normaliseOnBlur`: `https://` added to a bare
    address, `mailto:` removed, phone spacing).
  - *Control-plane surface.* The dashboard, the editor page and every route under `/restoria`
    are local-only: pages call `requireControlPlane()` (the control plane has no Server Actions),
    Route Handlers `guard()` (loopback `Host`; writes also need `Origin` = `http://<Host>` and a
    JSON body), and `npm run build` strips the whole route group from a client's export.
  - *Editor look (task 36-3).* Every editor and dashboard
    color is a `--rs-*` CSS variable (`ADMIN_COLORS`); `ADMIN_TOKENS_CSS` in `src/lib/admin-palette.ts`
    defines them for the light and the dark scheme (`prefers-color-scheme`, or the manual choice of
    `<html data-theme>` that `src/lib/admin-theme.ts` sets) with the spacing, radius
    and type tokens, and `admin-palette.test.ts` holds both palettes to WCAG AA. Use
    `.button-primary` (the accent, one per area), `.button-secondary`/`.button-ghost` or
    `.button-quiet`; the accent means "current" (the selected section in the outline and on the
    canvas, the active tab, page and chip). One section has one name everywhere — `sectionName()`,
    «3. Κεντρική εικόνα — …» — sent to the preview as `editor.labels`. The «Ρυθμίσεις ιστότοπου» sheet
    shows every card open (the old tab and its per-group open/closed memory are gone). The dashboard is a
    list of rows with the filter chips «Όλοι · Δημοσιευμένοι · Σε εκκρεμότητα · Δεν φαίνονται στο κοινό», each with its count, and
    a sort «Πρόσφατα · Όνομα · Κατάσταση»; the choice is the address's `?filter=` and `?sort=` (`lib/site-filter.ts`, read in
    `page.tsx` so a reload shows the same list; finding a
    site by name is the command field's job, `dashboard-command-copy.ts`), draws the first
    `SITE_PAGE_SIZE` (48) matching rows with «Περισσότεροι ιστότοποι» for the next ones; the
    «Χρειάζονται προσοχή» block is `lib/attention-copy.ts`, the corner progress boxes `lib/activity-copy.ts` with
    `components/activity-store.ts` (a list, one row per running activity, newest first; a site's new run replaces its row only once that ended, a new row folds the older ones, the bulk upgrade has its own row `*bulk`, `followBulkRun`; sessionStorage `restoria:activity` is a list with one entry per site) and `components/publish-tray.tsx` (`TrayList` always renders its wrapper, so a second box never re-creates the first; the stack is capped by `TRAY_STYLES`);
    a row's «Δημοσιευμένος» that no status check read is the last publish's guess and says so (`guessOnlineLabel`, one wording on the row, in «Άνοιγμα…» and in a client's record; «Έλεγχος τώρα» reads the real state, `checkedNowNotice` says what it found, and only a chip with that button names it: `guessOnlineHint(checkable)`);
    `listSites` keeps each folder's entry in memory, stamped by the file id,
    times and size of the folder, its `site.json` and its document, and reads a folder again only
    when that stamp changes (audit 37, L-3). The first open of the dashboard and of «Πελάτες» after the editor
    starts reads those files many at a time (`prefetchSiteListing`, `prefetchClientSites`), the list hands each
    site's `deploy` block to the overview, «Πελάτες» keeps each client's site facts while the site's files are
    unchanged, in memory and in the table `client_site_facts` (migration 10; `client-site-state.ts`: a row is used only
    with the stamp of the files, the `FACTS_VERSION` and the engine's `CURRENT_SCHEMA_VERSION` it was written with, so
    any save, rename, delete or hand edit of a site reads that site again; only a site that read correctly is stored,
    and the rows of deleted sites are dropped at the next open; the first open after the table was made fills it, and the clients page reads
    these facts before it lists the sites, so the list does not open a document the table showed valid
    (`rememberValidDocument` in `sites.ts`); `scale-fleet.mjs` steps
    `clients_page_load_first`, `clients_page_load`, `clients_page_load_cold`), and the sweep of stopped runs' leftovers starts 30 s after the first
    listing, in slices (RS-SCALE-12, RS-SCALE-14). Its create and attach dialogs wait for a running request
    before they close (`useRequestGuard` in `site-dialogs.tsx`); whether a request runs is kept in a ref (`RequestRun`), not read from the
    last render, so an Esc that comes right after the answer closes the dialog at once.
  - *Preview invariant.* The preview is same-origin with every write route, so it is
    an editor surface: **the preview loads no third-party script, posts no form, follows no
    `tel:`/external link** (Cal.com and Turnstile render inert placeholders; links show a note).
    Keep it that way when adding a section. Nor does it **prefetch**: every site link is the `Link` of
    `@/i18n/navigation` (`src/i18n/link.tsx`), which sets `prefetch={false}` in the preview. A prefetched
    page would 404 for a page that exists only in the draft (PAGES-03) and would also run the preloads in its
    payload — the engine's example logo, as a warning that it was never used (MEDIA-16); `preview-prefetch.test.ts`
    fails when a component imports `next/link` or `next-intl/navigation` directly.
  - *Preview cost (audit 37).* The frame shares the editor's main thread, so it redraws only what
    changed: content is posted 120 ms after the last edit (300 ms while a text field has the
    keyboard) and not at all while the phone's preview pane is hidden (`PreviewChannel`,
    `lib/preview-post.ts`); the frame puts unchanged parts of each message back as the previous
    objects (`lib/preview-reuse.ts`), so a section whose entry did not change skips its render and
    its field marks. Each section has its own error boundary: one that cannot be drawn shows «Αυτή η
    ενότητα δεν μπορεί να εμφανιστεί…» and the rest of the page stays.
  - *Sections and variants.* Every section type has one field spec (`src/lib/field-specs/`) that
    draws its form, its variant chooser and the insert picker's cards; `docs/developer/SECTION-PROPS.md` is
    generated from them (`npx tsx scripts/gen-section-docs.mjs`, sync-tested). Plan 34 added
    variants to most sections, the `faq`, `steps`, `cta-band` and `logo-strip` sections, the mobile
    action bar (`site.mobileBar`) and an editor for the announcement bar.
  - *«Σύνθεση», components and the Owner's library (plans 42–43).* A «Σύνθεση» is a section of type `parts`
    (`PARTS_SECTION_TYPE`): a tree of parts (box, text, image, button, list… — `PART_KINDS` in `src/lib/parts/tokens.ts`,
    the zod shape in `schema.ts`, the limits in `limits.ts`) whose looks are style tokens, never free CSS
    (`style-classes.ts` turns them into classes). The pure rules live in `src/lib/parts/`, the renderer in
    `src/components/parts/`, the editor in `src/app/admin/parts-*.tsx` and its preview layer in
    `admin/preview/parts-layer.tsx`. Preset trees (`src/lib/parts/presets/`, with the classes in `recipes.ts` and
    `frame-recipes.ts`) describe the built-in sections and the footer in the same vocabulary; the golden tests
    (`golden-sections.test.ts`, `chrome-equivalence.test.ts`) keep their output byte-identical to the originals. A tree
    carries its format version (`partsVersion`; migrations: §6). A saved *component* is a `blocks[]` entry of type
    `parts` with a `component` info (name, category, version; `src/lib/parts/components.ts`), placed with a `$ref` or
    a `use` part, which may override texts, images and links by part id (`overrides.ts`). The Owner's library
    («Βιβλιοθήκη…» on the dashboard) holds copies under `<data folder>/library/components/<id>/v<n>.json`
    (`lib/component-library.ts`, routes `api/library*`, backed up to a private GitHub repository by
    `publish/library-backup.ts`): «Στη βιβλιοθήκη» writes the next version, inserting copies a version (pictures
    included) into the site, and a site changes only when someone asks («Ενημέρωση» in the editor, «Ενημέρωση όλων»
    in the dialog). A site carries everything it draws. The Doctor edits no «Σύνθεση» himself: he asks the Owner (texts,
    pictures and links are the usual requests).
  - *Fonts.* The Στυλ tab's Google font list and the shared font check (`src/lib/font-check.ts`,
    also a blocking publish check) read `src/lib/google-fonts-data.ts`, generated from Next's own
    `font-data.json` (`npx tsx scripts/gen-google-fonts.mjs`, sync-tested by `font-check.test.ts`):
    regenerate it after a Next upgrade. The editor loads it with `import()`, never in its first load.
    The list starts with the «Προτεινόμενες» (`SUGGESTED_FAMILIES` in `src/lib/google-fonts.ts`: Open Sans, Manrope,
    Unageo — only fonts with Greek, the Owner's rule; a datalist has no groups, so each is labeled with the group's
    name).
    *Fonts the engine carries* (plan 40 F8, `src/lib/bundled-fonts.ts`): **Unageo** (SIL OFL 1.1) is a file of the
    engine, `public/fonts/unageo/unageo.woff2` with `OFL.txt` beside it, so it reaches every site with the engine. It is
    picked like a Google font (`source: "google"`, `family: "Unageo"`: older engines still parse the document), and
    then: the codegen writes a `next/font/local` call on that file with its whole range (`weight: "300 900"`, whatever
    `weights` lists), so the build needs no network; the font check knows it (`googleFamilyInfo` → `bundled: true`:
    every weight 300–900, Greek, nothing to fix, «Πάχη: όλα (μεταβλητή)»); `googleFontRequests` leaves it out, so
    the editor never downloads or stores it; the local preview loads `/fonts/unageo/unageo.woff2` (`bundledFontsCss`
    in `fonts-live.ts`; Next serves `public/`), never Google; `og:generate` draws the card with Manrope (satori reads
    no woff2). A site whose engine commit (`deploy.github.engineSha`) has no such file builds the font with
    `next/font/google` and fails (`Unknown font`), so the publish checks refuse it (`git ls-tree` in `site-checks.ts`,
    «Η «Unageo» χρειάζεται νεότερη μηχανή…») until «Αναβάθμιση μηχανής…». The file is Unageo 2.2's
    `Unageo[wght].ttf` (the GitHub release's variable zip; upright only), cut to the characters of a stored Google font
    (`fontSubsetText()` in `src/lib/stored-fonts.ts`) with Python fontTools (+ `brotli`):
    `pyftsubset "Unageo[wght].ttf" --unicodes-file=<those code points> --layout-features='*' --name-IDs='*'
    --name-languages='*' --notdef-outline --flavor=woff2 --output-file=unageo.woff2` (24 kB; Greek, Latin, every
    weight). Another font goes the same way: its folder under `public/fonts/`, its license beside it, one entry in
    `BUNDLED_FONTS` (`bundled-fonts.test.ts` reads the file with Next's own font reader and checks its range and
    letters), and a line in the README's «Third-party fonts».
  - *Carousels.* The reviews carousel and the gallery's carousel, stage and slideshow layouts are
    one component, `src/components/shared/carousel.tsx` (pure rules in `src/lib/carousel.ts`). Touch
    swipes the native scroll-snap track. Mouse drag-to-scroll (and the slideshow's vertical wheel)
    lives in `src/components/shared/carousel-pointer.ts`, fetched with `import()` after hydration
    only where `(any-pointer: fine)` matches, so no first load carries it; its rules are pure
    helpers in `src/lib/carousel-pointer.ts` (a press under 6 px is a click, a drag swallows its
    one click, the wheel moves one slide per gesture and gives the wheel back to the page at either
    end). The arrows are the drag's single-pointer alternative (WCAG 2.5.7) and are hidden on
    coarse pointers, where the dots or thumbnails remain. Keep new carousel behavior in these
    files rather than in a section, and watch `node scripts/bundle-budget.mjs`. Sections import the
    carousel through `carousel-lazy.tsx` (its own chunk, fetched only by pages that draw one; see
    *Performance* below).
  - *Randomize.* «Τυχαία εμφάνιση ενότητας» (a section), «Τυχαία παραλλαγή ιστότοπου…» (the whole site) and the
    New-site checkbox «Τυχαία παραλλαγή» (pure and seeded, `src/lib/variation.ts` with the curated
    kits of `src/lib/theme-kits.ts`) rerolls a section's variant props, the theme kit, or the whole
    site; the same seed gives the same document, and it never changes texts, media, facts, slugs or
    legal pages. Each application is one undo step. A seed draws its kit from `SEEDED_THEME_KITS` (the
    first seven of the seventy-nine; new kits are only appended after them), so seeds made before the list grew still give the same
    kit (the removal of lavender, coral and terracotta on 2026-11-13 shortened the list from ten to seven and moved the kit a seed gives, once; its other variation choices did not move);
    only the unseeded Στυλ tab «Τυχαίο στυλ» draws from all seventy-nine. The tab lists the kits in seven color families
    (`KIT_GROUPS`, `kitsByGroup`, one `<optgroup>` each, then the saved ones); there is no red or purple kit.
  - *Performance (plan 36 task 5).* The section registry and
    the site chrome are imported by every page, so any client component they import statically lands in every
    page's first load. Heavy or rarely drawn client components therefore go through a small `next/dynamic`
    wrapper (`newsletter-form.tsx`, `definition-form-lazy.tsx`, `carousel-lazy.tsx`, the toaster in
    `ui/sonner.tsx`): still server-rendered, fetched only where drawn. A form's `toast` also comes from `ui/sonner.tsx`: a lazy wrapper that loads the toast area's own chunk (`sonner-toaster.tsx` re-exports the library's `toast`), so sonner is downloaded once. The toaster is drawn only after a form that
    shows toasts calls `useToasterArea()` (p30-07; `src/lib/toaster-on-demand.test.ts` holds every `toast` user to
    it), so a page without such a form never fetches sonner (≈38 KB, ≈10.6 KB gzipped). A test
    that renders one calls `await loadLazyComponents()` (`src/lib/test-fixtures/lazy-components.ts`) first.
    The newsletter form checks the address with `isValidEmail()` (`src/lib/newsletter.ts`, zod's own email
    pattern, test-pinned against `newsletterSchema`) rather than zod, so zod (≈64 KB gzipped) stays out of
    every page that shows the form; only the contact-form section's `DefinitionForm` loads it, where it is drawn.
    Two are fetched with a plain `import()` on the first click instead: the gallery's full-screen viewer and the
    mobile menu (`navbar.tsx` draws a plain hamburger and loads `MobileMenu`, the Radix dialog and its content,
    from `mobile-nav.tsx` on the first tap, starting the download when a finger or the pointer reaches it).
    The browser receives only the message namespaces client components read
    (`src/lib/message-namespaces.ts`; its test fails when a client component reads one that is not sent).
    A text only one client component needs, and only where it is drawn, stays out of that list and goes down as a prop
    from its server parent (the contact form's refusal texts, `formErrors`), so a page without the component is unchanged.
    The catalogs are precompiled when the site is built (plan 43, `messages.precompile` in `next.config.ts`),
    so the browser formats them without the ICU parser (≈32 KB less on every page). A message must therefore be a
    string (the build fails on an array), and `t.raw()` would return the compiled form, not the text.
    Plan 42 (audit item 7) trimmed what is left of the header: the phone bar, the top bar, the tab bar, the quick-actions
    bar, the cookie banner, the analytics beacon and the pop-up opener load in their own chunks (`navbar.tsx` and the
    `*-lazy.tsx` wrappers), so a site that did not choose them ships none of their code. The client code every page loads
    (the header, its menu, the cookie settings link, the consent card, the error page) draws its classes with `cx`
    (`src/lib/class-names.ts`, plain `clsx`) and its buttons with `plainButton` (`ui/button-classes.ts`), never `cn` or
    `Button`: those pull in `tailwind-merge` (≈28 KB), `class-variance-authority` and the Slot. `cx` merges nothing, so a
    class a button or a row sets again is dropped by hand in `navbar-classes.ts` and `plainButton`'s list; `src/lib/class-names.test.ts`
    compares each result with the real `Button` and `cn`, and fails when a client module reachable from a public page
    imports `cn`, `Button` or `tailwind-merge` again. A new client component that needs `cn` goes through a
    `next/dynamic` wrapper instead, like the ones above.
    Images: `<ResponsiveImage>` lists AVIF, then webp, then the original as a plain `<img>` (no same-format copy
    is generated); give the page's FIRST image
    `priority` (eager + `fetchPriority="high"`), the other images of the first screen `eager` (at once, no high
    priority) and everything else stays `loading="lazy"` (React preloads every non-lazy `<img>`, so a plain
    eager `<img>` list becomes that many preloads). A page has ONE `priority` image (plan 40 A18): a hero gives
    it to its photo, and only when it opens the page (`as="h1"`); a gallery gives it to its first photo
    (`galleryLoading`). React does not preload an `<img>` inside a `<picture>`, so `ResponsiveImage` itself writes
    the `priority` photo's preload link into `<head>` (its AVIF srcset, `type="image/avif"`; plan 30 p30-06).
    `src/lib/image-priority.test.ts` holds the goldens and composed pages to it.
    Check `node scripts/bundle-budget.mjs` after each build.
  - *Going live* stays the separate provisioning pipeline (plan 06 / plan 35), not an editor button.
- **Code** (components, pages, logic): edit, run the CI gate locally (§6), commit, deploy
  (§9).
- **Browser icons** are content that lands in the source tree. Put the client's files under
  `content/media/` and name them in `identity.icons` (`icon` svg/png, `appleIcon` png,
  `favicon` ico). The build's `prebuild` step (`scripts/materialize-icons.mjs`) copies them to
  `src/app/icon.<ext>`, `src/app/apple-icon.png` and `src/app/favicon.ico` — the files Next's
  app-dir convention turns into the site's `<link>` tags and its `/favicon.ico`. **Commit the
  copies** in a client repo: the build's re-copy is then a no-op and `git status` after a
  build stays clean. `identity.icons: null` copies nothing, so
  `src/app/favicon.ico` stays the template's. Switching an icon's type (svg → png) removes the
  old `icon.svg`; clearing `identity.icons` does not remove what was copied — delete
  `src/app/icon.*` / `apple-icon.*` and `git restore src/app/favicon.ico` by hand. Set all
  three: an `icon` without a `favicon` leaves `/favicon.ico` the template's default. See
  `docs/developer/CONTENT-SCHEMA/` ("Browser icons").
- **A section's wording is content.** The doctor hero's book buttons, the CV headings, the
  credentials labels, the newsletter title and the reviews strip's caption (`basedOn`, a template
  with `{count}` and an optional `{date}`), `/reviews` link text (`cta`) and per-platform links
  (`reviewSources` + `allOn`) are `props` of their section (a `{el, en}` pair
  each), not `src/messages/` keys: an empty prop omits its element and nothing falls back to the
  messages file, so a section never shows another site's wording. `src/messages/` keeps the
  vertical-neutral UI strings — including the platform names the presence-links section and the
  reviews strip's platform links show (unless the presence-links `labels` prop renames them); the
  keys those props and the chrome's copy replaced (`nav.*` links, `footer.blurb`, the newsletter
  title, …) are deleted, since nothing reads them. A
  document has to carry these props (the engine's
  `content/content.json` does); one that lacks them renders none of those elements. See
  `docs/developer/CONTENT-SCHEMA/` ("Section copy").

There is no schema-migration step to worry about today (§6 «Schema versions» says how to add one) — `content.json` is validated by
`schema.ts` at build time; an invalid document just fails the build — as does a valid
document for a vertical this template does not render (see `docs/developer/CONTENT-SCHEMA/`) —
there is no database schema to keep in sync with it.

**The editor's own language (plan 39 W3).** The editor and the dashboard show their menus, buttons, labels,
hints and messages in Greek or English. English is the default (RS-EDITOR-EN); the choice is the «Γλώσσα
επεξεργαστή» («Editor language») setting of «Ρυθμίσεις επεξεργαστή…» («Editor settings…», `src/app/admin/editor-settings-dialog.tsx`,
in the dashboard's ⋯ menu only: the editor has its one control on the bar, UXF-30), and «Γλώσσα επεξεργαστή: ΕΛ | EN» («Editor language»,
`src/app/admin/ui-language-switch.tsx`, in the editor's bar from 1600 px, else in «Περισσότερα», and in the dashboard's header) is a shortcut that
writes the same setting. Changing it draws the editor's labels again by keying the frame's parts with the language (`editor-shell.tsx`,
three `<Fragment>`s keyed `top-${uiLanguage}`, `inspector-${uiLanguage}` and `overlays-${uiLanguage}`: distinct keys, since sibling Fragments with one key would leave a dead copy of the task bar), never the preview frame, so the preview does not flash. This is not the site-text
language (`admin/locale-context.tsx`, which half of a `{el, en}` text is edited); the two never share state, and
a published site never changes with it.

- *How a text is shown.* `ui(greek, values?)` from `@/lib/ui-text` returns the Greek text itself, or its English
  entry while the interface is English, falling back to the Greek when the entry is missing. The Greek text is the
  key. Placeholders are `{name}`: `ui("Αφαιρέθηκε: {name}", { name })`. It works in client and server code and in
  plain libs; React components that must redraw on a switch call `useUiLanguage()` (`@/lib/ui-text/use-ui-language`).
- *Where the language lives.* The setting is stored with the editor, not per browser: the `editor_settings` table of
  the control-plane SQLite (migration 7, key `ui_language`, `restoria/lib/editor-settings.ts`, route
  `/restoria/api/editor-settings` — `GET` gives `{uiLanguage, stored}`, `POST {uiLanguage}` stores it), so it is the
  same in every browser on this computer; with nothing stored it is English. The server knows it: the layouts
  (`restoria/layout.tsx`, `admin/preview/layout.tsx`), the pages' `generateMetadata`, the intake actions and every
  route's `handle()` call `applyStoredUiLanguage()`, which reads the row and sets the process-wide language (saving
  the setting does too). The language state of `ui-text/index.ts` lives on `globalThis`, because the server's
  component graph and its client components' server render are separate module graphs that must agree. The layouts
  pass the setting to `UiLanguageProvider` (`src/app/admin/ui-language-provider.tsx`), which imports the English
  entries up front and calls `initUiLanguage` before its children draw: the server's HTML and the browser's first
  render are both already in the chosen language (no flash, hydration matches). A client site's build never has the
  provider (only the control plane's layouts use it) and `ui-text/index.ts` itself imports no English.
  The switch and the settings dialog call `chooseUiLanguage` (`ui-text/ui-language-setting.ts`): show at once, mirror
  to `localStorage` key `restoria-admin:ui-language` (so other tabs and the preview frame follow through the `storage`
  event), then `POST`. *Migration:* while the setting was never stored (`stored` false) and the browser still holds the
  old per-browser choice under that key, the provider stores that choice once (`adoptLegacyUiLanguage`); a stored
  setting always wins. The switch sets `<html lang>`.
- *Redrawing.* The editor's frame (`editor-root` in `editor-shell.tsx`) is keyed by the language, so every panel,
  memoised or not, draws again on a switch; the editor's document, undo history, selection and open dialog live
  above that key and are kept. The dashboard subscribes with `useUiLanguage()` and draws again.
- *English entries.* `src/lib/ui-text/en/<area>.ts` (`common`, `admin`, `control-plane`, `publish`, `field-specs`, `labels` — the content fields' labels and hints of `editor-labels.el.ts`; `drk1112-{hero,media,look,motion}` — the dr-deigmatias release's one file per feature stream, so the streams never edit the same file),
  each `export const EN: Record<string, string>`, merged by `src/lib/ui-text/english.ts`. The control plane's provider
  imports it up front; everything else downloads it only when English is chosen (`import()` in `setUiLanguage`), so a
  client site's build (the bundle budget) never carries it. The same Greek text with a different English in two
  areas fails `ui-text.test.ts`.
- *Display points.* These already pass what they show through `ui()`, so their callers pass Greek and add only the
  English entry: `fieldMeta` / `FieldShell` / `LocalizedField` / option labels (`field-kit*.tsx`, through
  `shownLabel` in `field-labels.ts`), `spec-editor.tsx`, every `MenuButton` label and set name
  (`menubar.tsx`: «Περισσότερα», the row menus), the command search's group titles and entries
  (`ui-kit/command-palette.tsx`) and the shared dialogs' titles, sentences, labels and buttons (`dialogs.tsx`).
- *Adding a string.* Write the Greek in the component as `ui("…")` (or leave it bare where a display point shows
  it), then add `"Greek": "English"` to your area's file. `npm run lint:editor-labels` fails on a Greek text with
  no English entry, an English entry whose Greek is gone (stale), different `{placeholders}`, a Greek template
  literal with `${}`, Greek JSX text, and Greek joined with `+` (`scripts/ui-text-scan.mjs` says what is scanned and
  what is left out: `{ el: … }` site-text defaults, a `ui-text-keep` line, a `ui-text-keep-file` file).
  `npm run lint:editor-labels -- --only <folder>` shows one folder's problems.
- *One name per thing.* `src/lib/editor-glossary.ts` names each fact once («Τομέας», «Όνομα φακέλου», «Έδρα», «Ρυθμίσεις ιστότοπου»…) and
  lists the names it retired; `npm run lint:editor-labels` fails on a Greek text that uses a retired name (alone, in «…» or before a
  «:») and on a glossary name whose English entry differs. To rename a fact, change the glossary and fix what the lint lists.
- *Used, not only present.* The scan proves every Greek literal has an entry, not that the entry is used where the
  word is drawn (a registry label shown raw kept the section picker Greek). So a registry's accessor translates
  (`sectionTypeLabel`, `pickerCatalog` → `ui(label)`), and `src/lib/editor-english-render.test.ts` and
  `restoria/lib/dashboard-english-render.test.ts` render the editor's surfaces (picker, frame, tiles, style kits,
  every section's settings, the dashboard, the new-site dialog) in English and fail on any Greek that is not the
  Doctor's site content. A name that is the editor's word for a thing is interface text; a text written into the
  site (placeholders, sample content, page names) is content and stays as it is.
- *Coverage of files.* The scan covers the editor and control-plane folders, `src/lib/field-specs/` and the libs of
  `UI_TEXT_LIB_FILES`. A Greek text in any other file of `src/lib`, `src/app` (the `[locale]` pages aside) or
  `src/worker` fails as «unlisted»: a lib whose messages the editor shows goes into `UI_TEXT_LIB_FILES` (with its
  English entries; the call site shows it through `ui()`), a file that holds site content or a lookup table goes
  into `UI_TEXT_NOT_INTERFACE_FILES` with the reason. That list is how interface text is told from the Doctor's
  site content (sample words, page titles, transliteration tables, the site's error pages).
- *Spec texts are whole literals.* A field spec's label, hint and option names are Greek keys that the display
  points translate, so each must be one string literal: a hint glued from shared sentences or a template when the
  spec loads (the old `kicker(whenEmpty)` did) has no English entry. `kicker(description)` and `title(description)` take the whole
  hint, written out at the call site. A text built when the user acts (warnings, announcements) calls `ui()` inside
  the function that builds it. `pageLabel()` translates a fixed page name; `pageLabelGreek()` is the always-Greek one
  for text stored in the content.

**Section-built pages.** Whether a page is served is one pure, unit-tested rule, not something
each caller decides: `isSectionBuiltPage(slug, sections, registryTypes)` in
[`src/lib/page-rules.ts`](../../../../src/lib/page-rules.ts). It is true when the page has at least one
section **and** every section's `type` is a registry type (`SECTION_TYPE_SET` in
`src/lib/section-types.ts`), whatever the slug: every page is built from its sections (through
`SectionRenderer`), and no route has a layout of its own to fall back to. A page whose sections are
all hidden, or that holds a type no registry entry renders (a hand-edited document, say), is not
served. It takes RESOLVED sections
(`readers.getPage(slug, locale)?.sections ?? []`, after `$ref` following), so a script feeds it
the same data a route does.

Sections never emit `<main>`: the page wraps them in `<main className={pageFrameClass(slug, sections)}>` —
nothing for a `home` that opens with the `doctor-hero` (a bare `<main>`; a home that opens with anything else gets the usual clearance; the header is solid on every page, `homeOpensWithHero` only decides the clearance), `mx-auto max-w-3xl px-4 pt-28 pb-24 md:px-6 md:pt-36` for
`privacy` / `terms` / `cookies` (exactly the frame the old `LegalPage` had), and
`pt-24 pb-16 md:pt-28` (the clearance under the fixed navbar) for every other section-built page.
`routablePages(pages, SECTION_TYPE_SET)` is the list of pages a site actually serves, in
document order: enabled and section-built.
Each entry carries its locale-relative `path` — `routePath(slug)` in `src/lib/seo.ts`: a fixed
route keeps its `ROUTE_PATH` entry, any other slug is `/<slug>` — and whether it is
`sectionBuilt` (true for every page; a service page of `readers.getServiceRoutes()` is not).

**Where it is used.** The fixed `about`, `contact`, `gallery`, `privacy`, `terms` and `cookies` routes
ask `isSectionBuiltPage` first and call `notFound()` when it is false; a section-built page renders
`SectionRenderer` inside `<main className={pageFrameClass(slug)}>` (a legal page is served only from
its `legal` section; the old `LegalPage` component and `getLegalPages()` reader are gone). The home
route keeps its bare `<main>` when it opens with the hero: `pageFrameClass("home", page.sections)` is then empty and `className` is passed only
when non-empty. `src/app/[locale]/[slug]/page.tsx` serves the section-built pages that have no fixed
route (`dynamicRouteSlugs()`, e.g. a doctor's `services`): `dynamicParams = false`, its metadata
from the page's `seo` plus `pathAlternates(locale, routePath(slug))`. Because `output: "export"`
refuses an empty `generateStaticParams`, a document with no such page returns one `PLACEHOLDER_SLUG`
per locale, which the page turns into a 404. Every other slug (`faq`, `team`, …) is an ordinary
one: a page there is served by `[slug]` like any other. `/admin/preview` calls the same two functions, so it shows a page's real markup
exactly when the site builds it, in the same frame.

The sitemap, `scripts/seo-checklist.mjs`, `scripts/prune-disabled-pages.mjs` and
`scripts/audit-routes.mjs` all take their page list from
`routablePages(resolvedPages(content), SECTION_TYPE_SET)` — `resolvedPages(content)` builds the
rules' input from a whole document (each page's sections resolved through `$ref`s, reduced to
their `type`), so none of them iterates `ROUTE_PATH`'s keys any more. `sitemapEntries` lists
exactly those pages (so a doctor's `/services` is in the sitemap and a disabled page or a legal
page with no section never is), fixed routes in `ROUTE_PATH`'s order and any other page after
them, which keeps a document's `sitemap.xml` as it always was.

**`<lastmod>` (SEO-15).** The sitemap has none unless the site's repository holds `content/page-dates.json`, a ledger
the editor keeps at every publish (`recordPageDates`, `publish/publish-checkout.ts`, called by `preparePublish` after the
site's document is copied in and before a test publish's images). It maps each served page (`home`, `contact`,
`services/<slug>`) to a hash of the page's own content and the day the hash last changed (`src/lib/page-dates.ts`).
A page's own content is its SEO texts, its sections (a shared block resolved) and the parts of the document those
sections draw (`SECTION_DATA`: a section type not listed there counts as drawing all of them, so an unknown type can
only make a date too new); the header, footer and menu are not part of it. A service page's is its whole entry plus the
cards of the services it lists; the cards are also an input of every page with a `services` section, so renaming a
service moves its page, the hub and the home page, editing its `body` only its page. A page whose hash changed gets the
publish day (UTC); an unchanged page keeps its date, in the same bytes, so a publish with nothing new still has nothing
to send. A ledger's first publish records every page with no date (nothing is known about when they last changed) and
the sitemap prints none until a page changes. At build, `src/app/sitemap.ts` prints a date only for a page whose
current hash is the ledger's (`pageLastModified`), so a ledger the build's content has outrun (a document changed
without a publish from the editor) says nothing rather than something wrong. The hashes are of the schema-parsed
document (`parseContent`), so a default a newer engine adds to a section's props can move the dates of the pages that
draw it once, at the first publish after the upgrade. The ledger is a site-repository file like
`content/content.json`, committed by the publish; deliver it to a site repo through the normal publish.

The prune step deletes
`prunableSlugs()`: pages with `enabled: false`, every fixed route that is not routable (a document
with no `cookies` page still gets `cookies.html` from its route file — a soft 404 on Cloudflare
otherwise), and the placeholder's output (`out/<locale>/__no-section-pages__.html`), on top of
its `blog.enabled` branch; `home` is never pruned. `npm run audit-routes` (§6) then proves the
built HTML is exactly the routable set. A `pages[]` slug `blog` that is section-built would be
listed by `dynamicRouteSlugs()` and emit the same `blog.html` as the static blog route — no
schema rule stops it, so `audit-routes` reports it: rename such a page.

Navigation follows the same rule. The header links (desktop and mobile sheet), the mobile
sheet's Home label and the footer's legal row come from `pages[].nav` (`label`, `order`,
`area`), filtered to `routablePages()` and resolved on the server by `readers.getNav(locale)`
(`src/lib/nav.ts`) — `navbar.tsx` is a client component and only receives the resolved links as
props. There are no hard-coded link lists: a page with no `nav` is in no menu, and a document
that sets none has an empty header and legal row. `getNav` also returns
`routableSlugs`, the served slugs, for chrome that should appear only when a page exists.
The header is a list of links and **menu groups**: a group (`site.header.groups`) is a parent
with no page of its own that a header page joins through `pages[].nav.group`, and
`site.header.homeLink` lists Home on the desktop too (CONTENT-SCHEMA, "Menu groups"). The
builders are pure (`nav.ts`, `nav-active.ts`) and a document with no groups builds the flat list
it always did. `SiteShell` hands `Navbar` the header as `items` (`nav.header`) and the sheet's list
(`mobileNavItems`, Home first) as `mobileItems`: the desktop menu draws a group as a dropdown
(`desktop-nav.tsx`), the mobile sheet as an accordion row (`mobile-nav.tsx`).

**Header layouts.** Below `lg` the header is one of two layouts, chosen by
`site.header.mobileLayout` (CONTENT-SCHEMA, "Site chrome"): `"start"` (the default) is the classic
header, `"centered"` puts the hamburger on the left and the logo mark in the center, with the
sheet sliding in from the left and carrying its own top bar. `centeredLogoUrl()`
(`src/lib/mobile-layout.ts`) is the one rule for «effective»: the centered layout needs
`identity.logo`, otherwise the classic header renders. The classic branch (no logo, or `"start"`)
must stay byte-identical, because the closed header is what the static export ships and the
built HTML of an instance that does not opt in must not change
(plan 36 WP2 changed it on purpose for every instance — the skip link, the call icon, the language
links, the 14/13 px sizes — and its commits say which golden moved for which change):
`src/lib/navbar-golden.test.ts` pins four renders in `src/components/layout/__golden__/`
(regenerate them ONLY on purpose: `WRITE_GOLDEN=1 npx tsx --test src/lib/navbar-golden.test.ts`),
and diffing that instance's `out/` before and after is the outer gate. The sheet's content is a
Radix portal and is NOT in `out/`. `aria-haspopup="dialog"` exists only on the hamburger and the
mark is the only `<img>` in `<header>` (the live probes select on both); `MobileNavPanel` is
exported only so a node test can render it under an open `<Sheet>`.

**The doctor example.** `content/examples/doctor.content.json` is the fictional «Ιατρείο
Παπαδόπουλος» — a full document, not a stub: the pages `home`, `about`, `services`, `gallery`,
`contact`, `privacy`, `terms` and `cookies`, each with its own `seo` and a `nav` entry (Home, «Γνωρίστε μας» / "About us" ▾ with
Ο ιατρός and Ο χώρος (page names are sentence case, UXF-39), «Υπηρεσίες» ▾ with Όλες οι υπηρεσίες and then one link per service page, then Επικοινωνία in
the header — the two menu groups and `homeLink` are in `site.header` — and the three legal pages in the
footer row), and every field the doctor
parity work added: `identity.domain` (a placeholder — `src/lib/env.ts` refuses a production build
without one; `noindex` is on so nobody indexes a fictional clinic), `identity.logo` and
`identity.icons`, Manrope for both font roles with `weights` 300/400/700, `theme.textStyles` (body 400 — 300 read too thin, UXF2-B6-E,
headings 700, kicker 400 at 0.75rem — the fork's 500 is not a loaded weight, so the browser showed 400, plan 39 A24) and `theme.baseFontSize` 106.25, all eight `contact.socials` (fictional profiles: the footer row's worst case), `contact.mobile` (the reserved placeholder `+44 7700 900123`, behind the WhatsApp / Viber buttons), two
featured reviews carrying `source`, `site` (a «Ραντεβού» header button to the fictional DoctorAnytime
page, no tagline, a footer blurb, no newsletter column, no location line, its own 404 copy), the
doctor sections' label props (hero buttons and portrait alt, CV headings, credential labels), the
home `doctor-hero` in its `centered` layout (`identity.logo`, the name and the specialty over a
background photo under a token veil: `layout`, `background`, `backgroundVeil`; `desktopButtons: true`, so its
booking button shows on a desktop too, while a centered hero without the key keeps it on phones only), `reviews-strip` with `limit`, `note`, `reviewSources`, `allOn`, `linksTitle`, `linkStyle: "group"` and `rhythm: "compact"`,
`presence-links` `labels`, `map-embed` `embedUrl`, the `about-doctor`, `photo-gallery` (the «Ο Χώρος»
page: eight neutral `placeholder-N.svg` tiles with alt text in both languages and two captions, `lightbox: true` so a
tile opens the photo viewer),
`contact-details` and `legal` sections, a `cta-band` «Κλείστε ραντεβού» right after the contact page's details (its
booking button is the header's; a prospect sample and a Cal.com quickstart site, whose header button leads to the
contact page itself, drop it — `dropSelfLinkingBookingBand`, `sample-content.ts`), and the contact page's form (a
`forms[]` entry `contact` under the `contact-form` section that ends
the page, with `integrations.formDelivery.enabled: false` and no Turnstile key: it draws inert, with a notice that
names no domain, until provisioning switches sending on; its message field carries the safety note as a `hint` under
the label — no symptoms, 166 or 112 in an emergency — and a short placeholder). The per-service pages have their fixtures too: `cystoscopy` carries a hero image, its alt
text and a two-paragraph sample text, `consultation` none (its page shows the tinted placeholder panel
with the pictogram of the `services` sections' `defaultIcon`). Nothing in it is a real doctor's data:
names, numbers, links and legal text are placeholders, and the legal pages say so. Its media is in
`content/examples/doctor/media/` — a logo, a placeholder portrait, a blurred stand-in for the hero photo
(`hero-bg.jpg`), the services pictogram, the cystoscopy page's hero image, the shared placeholder pictogram,
the gallery's eight tiles and the three browser icons; the SVGs are written by hand, the PNGs, the JPEG and the ICO were produced
once with the repo's `sharp`, nothing was downloaded. `npm run use-example doctor` (§6) copies them over `content/media/`, and
`src/lib/doctor-example.test.ts` pins the example's shape and that every `content/media/…` path it
references has a file there (it used to reference a `cystoscopy.svg` that did not exist). The facts
other suites pin stay true: two services, the specialty strings, `calcom.username: null` and four
https presence URLs. A doctor instance starts from this file (the Owner's delivery playbook, Restoria repo only).

**The intro video.** The doctor site's «Μια εισαγωγή» is the `intro-video` section (`docs/developer/CONTENT-SCHEMA/`, «The
intro video»): a heading, a poster with one play button, then the browser's own player. The decisions are pure and
unit-tested in `src/lib/intro-video.ts`; `src/components/sections/intro-video.tsx` is a synchronous server component
(the heading) around `intro-video-player.tsx`, its only client code, which `intro-video-player-lazy.tsx` puts in a chunk
that only a page with the player fetches. The registry entry resolves the file
URLs with `readers.mediaUrl` and the doctor's name (the video's fallback accessible name) with
`readers.getPractice`, on a doctor document only, and hands the components plain props, as the readers rule
demands. The video FILES are the site's content and never engine code: the engine ships none, and the doctor
example has no such section (a placeholder would be a fake file, a real one is tens of megabytes).

- **Where the files go.** In `public/images/video/`, named by site-root paths (`/images/video/intro-720.mp4`).
  That prefix is the one the Worker answers HTTP byte ranges for (`206`, §9): Safari and every iPhone refuse a
  video that the server does not answer that way, and Workers Static Assets never do. A video named by a
  `content/media/...` path plays in Chrome and Firefox, but not in Safari or on an iPhone, unless it lives in
  `content/media/video/` (`content/media/video/clip.mp4`): that folder is mirrored to `/media/video/`, the second
  prefix the Worker answers byte ranges for (plan 39 A10).
- **The first screen's cut-out video.** The editor uploads it (`src/app/admin/video-upload.ts`, up to 3 MB and 10 seconds,
  WebM, MP4 or MOV by its first bytes) to `content/media/video/`, the one folder where the media route takes a video
  (`src/worker/staged-media.ts`); on the site it is served from `/media/video/` with the Worker's byte ranges. It is
  drawn by `hero-cutout-video.tsx` over the still photo (`docs/developer/CONTENT-SCHEMA/`, `portraitVideo`).
- **Renditions.** Never serve the master. Encode two or three H.264 renditions of the same video, for example
  854x480, 1280x720 and 1920x1080 (an 85-second clip came to about 8, 14 and 20 MB), each below 24 MiB: Cloudflare
  refuses a static asset above 25 MiB and `npm test` checks it. `+faststart` puts the index first, so playback
  starts before the download ends. With ffmpeg and libx264, from the master (720p shown; only scale, level, CRF
  and the caps differ between the three):
  ```
  ffmpeg -i master.mp4 -map 0:v:0 -map 0:a:0 -vf "scale=1280:720:flags=lanczos,format=yuv420p" -level 3.1 -crf 25 -maxrate 2200k -bufsize 4400k -map_metadata -1 -c:v libx264 -preset slow -profile:v high -g 50 -keyint_min 50 -sc_threshold 0 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv -af volume=-3.5dB -c:a aac -b:a 96k -ar 48000 -ac 2 -movflags +faststart intro-720.mp4
  ```
  For 1080p use `scale=1920:1080`, `-level 4.0 -crf 27 -maxrate 4500k -bufsize 9000k`; for 480p `scale=854:480`,
  `-crf 26 -maxrate 1200k -bufsize 2400k`. The `-af volume=-3.5dB` cut was for a loud master that peaked above
  0 dBFS and clipped after the AAC encode: leave it out for a normal one.
- **Poster.** One frame of the video (crop any burned-in subtitles away), exported at 640 and 1280 px wide as WebP
  at a quality of about 80 (11 and 32 KB on the doctor site), both listed in `posters`. It is a lazy `<img>` with a
  `srcset`, not the `poster` attribute, which is always downloaded and at a single size.
- **Captions.** One WebVTT (`.vtt`) file per language, next to the renditions (`/images/video/intro.el.vtt`), listed
  in the section's `captions` (`[{ locale, src }]`). The player draws each as `<track kind="captions">`, named in the
  page's language, the page's own language shown by default (`mapVideoCaptions`). The caption text needs the
  doctor's approval.
- **What a visitor's browser does.** The `<video>` has `preload="none"` and no `src`, so the page fetches no video
  byte. On the click, `pickVideoSource` chooses ONE rendition (the smallest whose width covers the player's CSS
  width times the device pixel ratio; Data Saver or a 3G-or-slower connection always gets the smallest), the `src`
  is set and `play()` is called inside the click handler, which browsers require for sound-on playback. The player
  box reserves the video's aspect ratio (`width` and `height` props, 16 / 9 by default) so nothing shifts.
- **Replacing the video.** Encode files with the same names, or add renditions and edit `sources[]`, each below
  24 MiB. The files are not content-hashed and the Worker caches them for a day: a replaced file with an
  unchanged name can be up to a day late for a returning visitor, like the photos (`RUNBOOK.md` §1).

**Blog posts** (`content/blog/`) are a second, new top-level content directory —
`content/content.json`'s single static import doesn't cover them, since the post file
set is dynamic per site. One JSON file per post (`content/blog/<slug>.json`, a
`BlogPost`) plus `content/blog/_index.json` (a `BlogIndex` — the list-view data for
every post, drafts included) are read from disk at build time by `src/lib/blog.ts`
(`node_modules/next/dist/docs/01-app/02-guides/static-exports.md` confirms Server
Components have full `fs` access during `next build`). Editing them follows the exact
same workflow as `content/content.json`: edit the file, commit, rebuild — there is no
editor for them, no instant-save, and no schema-migration step here either. See
`docs/developer/CONTENT-SCHEMA/` for the `BlogIndexEntry`/`BlogPost` shapes.

The public routes that render this data — `/blog` (index), `/blog/<slug>` (per-post,
body rendered through the same `SectionRenderer` a page's `sections[]` uses),
`/blog/category/<category>` (one per entry in `blog.categories[]`, never per string a
post happens to carry) and `/blog/tag/<tag>` (one per tag any *published* post
actually has) — only exist in `out/` while `blog.enabled` is `true`; disabled, the
whole subtree is deleted post-build (`prune-disabled-pages.mjs`), same as a disabled
`pages[]` entry. `src/app/sitemap.ts` enumerates all three dynamic sets alongside the
routable pages whenever the blog is on.

**Capital letters (plan 49).** Site code never uses Tailwind's `uppercase` class: it uses one of the four
letter-case groups, `case-titles` (large headings), `case-menu` (menu links), `case-buttons` (round buttons) or
`case-labels` (every other text in capitals; `.kicker` applies it). Each is a `@utility` in `globals.css` that
is exactly `text-transform: uppercase`, so the default look is unchanged, and `theme.letterCase` («Στυλ» →
«Κεφαλαία γράμματα») turns a group to ordinary letters through `letterCaseStyleSheet` (`src/lib/theme.ts`,
CONTENT-SCHEMA §`theme.letterCase`). The roundness (`theme.shape`, `src/lib/theme-shape.ts`) and the motion level (`theme.motion`,
`src/lib/motion.ts`) follow the same rule: optional, never defaulted, `""` when unset, one stylesheet through `lookStyleSheet` (CONTENT-SCHEMA
§`theme.shape` and `theme.motion`). A test in `theme.test.ts` fails on a bare `uppercase` class in
`src/components`, `src/lib/parts` or `src/app/[locale]`; the editor's own capitals (`src/app/admin`) are not
part of it. New capital text picks the group a site owner would expect it in.

**A new look (the unchanged-sites rule, RS-UPG-GUARD).** A new look of a component is a new value of a variant or option field in the content schema, never a change of the present look. The present look is the field's default and the first option of its variant (`field-specs.test.ts` checks both), and a missing field always means the present look. No migration, default, seed, preset or upgrade step ever writes a new look into an existing site's content; the Owner switches it on per site in the section's «Εμφάνιση». `npm run check` and CI build the doctor example and compare it with the record in `src/lib/test-fixtures/pinned-pages/` (`node scripts/pinned-pages.mjs check`, §6): a new rule that no page uses passes, a changed present page or rule fails and names the page. An intended change of the present look is re-recorded, with the reason in the commit message (the re-record step is in §6).

**The look of the sections (RS-SITE-LOOK-01).** `theme.sections` (`src/lib/section-look.ts`: `background` = `{ pattern: "alternate" | "flow", colors: 1-3 of background / surface / secondary / muted / tint (the computed brand tint, `--section-tint`), edge: "soft" | "hard", tint?: "soft" | "medium" | "strong" (8 / 18 / 30 % of `--gold`; unset = soft, byte-identical output) }`,
`focus` = `"fade" | "fadeBlur"`, the second drawing as the first, `focusStrength?: "soft" | "strong"`: unset = soft = byte-identical CSS and markup, a test pins the output (stylesheets and wrapper attributes) of sites with the focus OFF, which the per-block focus (RS-FOCUS-BLOCKS) did not change by a byte; `strong` = `FOCUS_STRONG_MIN_OPACITY` 0.2 reached at `FOCUS_STRONG_REACH_SHARE` (a third) of the visible area from the middle, the same rules with other keyframes and `animation-range`s (`focusRules(strength)`), the band's `data-focus-section="strong"` is what `SectionFocus` reads and `focusOpacity(distance, areaHeight, strength)` takes; no extra client JS beyond that; the optional numbers `background.tintPercent` (0-40, `resolveTintAmount` / `tintAmountPercent` replace the keyword's percent), `background.blendLength` (20-300 px, `resolveBlendLength` / `blendReach` replace the 180 px of every soft blend) and `focusFloor` / `focusReach` (0-90 % and 10-50 % of the visible height, `resolveFocusFloor` / `resolveFocusReach`) replace the preset's own values: `focusRules(strength, floor, reach)` writes them into the keyframes and ranges, the band carries them as `data-focus-floor` / `data-focus-reach` only when stored, and `readFocusNumbers` reads them for the fallback `SectionFocus`; unset = byte-identical output) and `theme.motion.enterExtra` (`src/lib/motion.ts`, 0-1000 ms in steps of 50) follow the same rule: optional, never defaulted, `""` / no wrapper when unset (`lookStyleSheet`). The band is a
`<div class="section-band" data-band="<slot>">` that `withSectionBand` (`src/components/sections/section-band.tsx`) puts around one section's markup, in `SectionRenderer` and in the editor preview's slot (`PreviewApp.tsx`), and around the blocks of a service's page and the blog's list;
`bandPositions` numbers only the sections that draw something (`drawsNoMarkup`: the heading-less `drawsNothing` entries, with `BLANK_SECTIONS` in `registry/blank.ts` for the types where the two differ; a section type whose component can return nothing needs an entry there).
The soft edge is the «blend across the edge» of `section-look.ts` (`BLEND_HEIGHT`, `BLEND_REACH` = `min(180px, 45%, 24svh)`, `BLEND_FRACTIONS`, `FOOTER_COLOR`): one smoothstep (`smoothstep`) over both reaches of a boundary, written as nine oklab `color-mix` stops per half (a two-stop linear fade shows a visible band at its ends). Two background layers on the band read `--blend-own` / `--blend-top` / `--blend-bottom` (the band's color, the color above, the color below; set per band by `bandRule`), so the first band and the last
(`data-band-last`, blending into the footer, whose top is the second half of the curve) only change a variable; the bottom layer is the variable `--blend-bottom-layer` so a band may replace it. A section with a background of its own (hero, photo, a `tone`) fades it with a mask (`--blend-mask`, `blendMask`) on the background layer only (`OWN_BACKGROUNDS`: a `::before` that carries the color; `HERO_LAYERS`: the photo and veil themselves), in the stylesheet only when `background` is set with the `alternate` pattern and a `soft` edge. Its bottom fades along the whole curve straight into the next band's color (that color is flat under the layer: `:has(<own background>)`) and the next band starts flat (`+ .section-band{--blend-top:var(--blend-own)}`): without this the photo would first fade into the band's own, lighter color. A new own-background tone needs an entry in `OWN_BACKGROUNDS`. The booking card's band on a service page (the column carries `BOOK_BAND_CLASS`, `bookBandClass`, only for alternate + soft with two or more colors) gets `min(180px, 24svh)` of extra padding top and bottom (`BLEND_BOOK_SPACE`, on top of its normal gap), so both blends end in that space and the card sits on solid band color.
The tint's strength is `TINT_PERCENTS`; where it leaves the brand color, its hover shade or the secondary text under 4.5:1, `tintTextColors` (`contrast.ts`, called by `lookStyleSheet`; `{light:{},dark:{}}` at soft or unset, so the default is byte-identical) finds the darker shades (`darkenedText`: binary search, 1 % steps toward `--foreground`, oklab; the dark mode restates its own token as written wherever the light one changes) that `tintTextRules` writes on the tint bands and on the band before one where it ends in the full tint (flow; soft alternate only with a background of its own, `ownBackgroundSelectors(true)` or the hero's backdrop box) (`TintTextColors`: light rule, dark rule in the `prefers-color-scheme` block unless equal; `bg-gold` accents there keep `--tint-brand-plain`); `bandContrastFailures` judges those shades (medium and strong). The flat-layer rules of a band with a background of its own use only the full-width backgrounds (`inset` roots, a custom section's `bg-surface|background|muted|gold`, keep the eased layers).
**Site styles («Ύφος ιστότοπου», RS-UI-STYLE).** A new look joins a style by one line in `SITE_STYLE_TABLE` (`src/lib/site-style.ts`): the section type, the look props it sets and a comment naming the task and the Owner's picture. `src/lib/site-style.test.ts` checks that every value is one the section's form offers. A line never names a text, a photo, a color of the palette or a font.

The split hero's `backdropBehindText: "clear"` (`src/lib/hero-backdrop.ts`, `heroBackdrop` in `parts/presets/doctor-hero.ts`) draws the photo, veil and scrim as one `data-hero-backdrop` box in the hero's grid, so a stylesheet written only for sites that use it (`usesClearBackdrop`, appended in `getThemeStyleSheet`) can end it before the text: below `md` its bottom edge eases out over the bio's 5rem margin (3rem, `-bottom-12`, with no bio: `--hero-backdrop-fade`, set by `data-hero-backdrop-no-bio`), from `md` its left edge eases in sideways. The band holding it eases the whole way into the next band's color and the next band starts flat, as for any own background.
The focus is `data-focus-section` on the same wrapper, and every BLOCK of the section fades by its own place (RS-FOCUS-BLOCKS), not the section as a whole: a heading, a paragraph, an image, a button row, a card or a list item (a grid's or list's items one by one), a carousel, a map, a form. The visible area is the window below the fixed header's bottom edge (`--site-header-height`, written by the navbar; the floating pill's gap and the announcement bar included, 4rem before it runs); its middle is the clear middle (`focusDistance(top, bottom, viewportHeight, topInset)` is the geometry, `FOCUS_MIN_OPACITY` 0.4 at half the area, strong 0.2 at a third), and the fade above the middle mirrors the one below it, so a heading under the menu fades as a block entering at the bottom does. It fades the CONTENT only, never a background: the band keeps no opacity, so its color, the blend layers and the sections' own backgrounds stay at full strength and no band boundary shows a step; the header and the footer are outside every band, so they are never faded. `focusRules` draws it with scroll-driven animations inside `@supports`: each block runs `animation: focus-in, focus-out` itself on `view(block var(--site-header-height,4rem) 0px)` (the scrollport starts under the header; Chrome accepts the `var()` there) over ranges written in `(100dvh - header)`, two registered numbers `--focus-in` / `--focus-out` (`inherits: false`), and reads them with `filter: opacity(min(...))`. The first band's blocks also run `--focus-guard` over `scroll(root block)` (`FOCUS_LOAD_GUARD_SHARE`, a quarter of the area): at the top of the page it holds off only their upper fade (`--focus-out`; the opacity is `min(--focus-in, max(--focus-out, --focus-guard))`), so the title under the menu is sharp while the first screen's lower blocks fade from the first paint like every other block's (Owner 2026-11-22), and after a short scroll the guard is gone. `FOCUS_BLOCK_SELECTOR` (`focusBlocks`) is the one list of blocks, used by the stylesheet, the script and the `<noscript>` style: from a band down through PLAIN wrappers (`section`, the route's frame `data-band-frame`, a `display:contents` scope, and a `div`, `picture`, `header`, `ul` or `ol` with no border, background, rounded corner, shadow, ring, overflow rule or `aria-roledescription` of its own) to the first element that is not one, or that has nothing inside. A box is one block with everything in it, so a card never keeps a frame while its text fades, and a scrolling box or a carousel is one block (a `view()` timeline follows the nearest scroll container, so no block may sit inside one: a hero's `overflow-hidden` becomes `overflow:clip` in the focus's rules, and `scripts/check-section-focus.mjs` fails a block with a scrolling ancestor). The band's decorative layers (an `aria-hidden` element positioned out of flow, `absolute`/`fixed` in its class or style; the hero's backdrop and photo) and what draws nothing (`FOCUS_NOT_DRAWN`: `source`, `script`, `dialog`, ...) are no blocks. A block that already runs an animation (the engine's `.reveal-in`, an entrance of the animation engine in its `in`, `out` or load form with or without a follow, a follow alone, the hero's welcome, a lazy photo's fade) lists it first, one `animation` per element, so the entrance and the focus both run; those rules write four more `:root` than the engine's own, which outranks them whatever the order of the sheets. Under «Χωρίς κίνηση» (`data-motion="off"`, where `globals.css` and the engine set `animation: none !important`) only the focus animations run again, with `!important`. A block holding a `:focus-visible` control is in no rule (sharp), and a page whose only band is the first has no rule at all. It is a `filter`, not `opacity`, because the content's own entrances (`.reveal-pending`, `.reveal-in`, `data-ra-*`) own `opacity`; the cost is that a filtered element is the containing block of its fixed and absolute descendants. `scripts/check-section-focus.mjs` (editor-only, served build) checks the contract, the curve of every block against the reference maths and the color continuity across every band boundary at four window sizes; `SectionFocus` (`components/shared/section-focus.tsx`, a lazy chunk drawn only when `focus` is set and never in the preview) is the fallback for browsers without it: ten `IntersectionObserver`s, each watching a strip around the middle of the visible area (`rootMargin` in pixels, made again when the window or the header changes), report which strips each block touches, `zoneDistance` / `focusOpacity` (`src/lib/section-focus.ts`, pure) turn the narrowest into the opacity it draws as a short Web Animation of the block's `filter` (so the block's own transitions stay), it measures again after a resize (a turned phone) or when blocks come or go inside a band (a `MutationObserver`), draws every block sharp for print (`beforeprint` / `afterprint`) and a `:focus-visible` control pins its block. The menu is solid on every page: the header (`navbar.tsx`), its phone variants and the floating pill (`navbar-classes.ts`) have `bg-background` with no transparency and no blur, so a faded block passing under it never shows through (the home hero included); the bottom tab bar (`mobile-tab-bar.tsx`) is solid too, the action bar (`mobile-action-bar.tsx`) keeps its own. Every kind of block fades to the same floor (the stored `focusFloor` or the strength's own): there is no separate text floor (Owner 2026-11-22: one percentage for any kind of fade); the fallback script holds a first-band block sharp at the top only when it starts above the middle, the twin of the stylesheet's guard. The block a `#hash` jump lands on (`FOCUS_JUMP_TARGET_SELECTOR`: `:target`, what is inside it, what holds it; only a target in or on a band, so the skip link's `#main-content`, which wraps every band, leaves the fade on) is drawn sharp, and `@media (prefers-contrast:more),(forced-colors:active)` turns the fade off. `scripts/check-section-focus.mjs` also judges the jump target, the skip link and the high-contrast switch-off.
one place, the `--motion-reveal-duration` that `motionStyleSheet` writes (an entrance with its own `duration` reads `--ra-enter-dur` and never it; the `off` level stays 0); `numberDefault`, `clampLoadTiming` and `animationProblems` take it as an
argument so the panel and the checks agree. A new site from a quick-start file gets all three (`applyQuickstartDesign`, `NEW_SITE_*`) unless the design group names another value (`design.sectionBackground`, `sectionFocus`, `enterExtra`; `none` or `0` switches one off, an old `fadeBlur` reads as `fade`); the examples stay unset (`section-look.test.ts`). The allowed colors are pinned to AA on every kit by the same test. A new look must follow the unchanged-sites rule ([the rule paragraph in this section](#8-making-changes-content-vs-code)).

**The hooks of roundness and motion (DRK1112).** Two class names in `src/lib/parts/recipes.ts` are the only hold the two stylesheets have on a part: `m-card` (the service, photo, quote and
credentials cards) and `m-button` (the hero, call-to-action, services, video, episode and audiobook buttons). `theme.shape` rounds an `m-card` one step above `--radius` and an `m-button` by
`--shape-button-radius`; `theme.motion` lifts an `m-card` that holds a link and an `m-button`. A new card or button recipe that should follow them carries the class, and a change of the classes of an existing
one changes the pinned parts goldens (regenerate only on purpose).`data-motion="<level>"` is on `<html>` (`src/app/[locale]/layout.tsx`, `motionAttribute`; the editor preview sets the same
attribute on its frame's root in `PreviewApp.tsx`) only when the theme names a level, and a section that opted out is drawn inside `<div data-motion="off" class="contents">` (`MotionOffScope`): the rules in
`globals.css` and `Reveal` read `[data-motion="off"]` on the element or any ancestor, so a level of `off` and one section's opt-out are the same mark.

**Widths that fit the content (RS-COMPACT-WIDTHS).** A button, a contact link or a card is as wide as its content needs, never a bar that runs to the edge of its box around a short label. In the ☰ panel (`mobile-nav.tsx`) the call card is `w-fit max-w-full` (left-aligned, icon + label + number) and the header's button is `mx-auto flex w-fit max-w-full px-8` (text + padding, centered, still `h-11`); the panel keeps its width and its link rows stay full-width tap rows. The footer's contact links (`FOOTER_CONTACT_LINK_CLASS`) are `w-fit max-w-full`, so the phone and email rows are as wide as the text (a long address or email still wraps inside the column). The service page's «book» card and its stacked buttons are `w-fit max-w-full`, so stacked buttons are as wide as the longest label needs and one width. What stays wide on purpose: the text inputs of forms, cards of a grid, pictures, section backgrounds, the header bar, the phone's bottom action bar. A new button or card recipe follows the same rule: `w-fit max-w-full`, not `w-full`, unless it shares a row or is a grid cell. `scripts/check-dead-space.mjs <baseUrl> <label> <outFolder> [--screens]` (Restoria-only, needs a served build) lists what is still too wide: every page of the sitemap at 375x812, 812x375, 768x1024 and 1280x800, and the ☰ panel on the first pages of each language; a box at least 1.6x as wide as its content and over 200 px is a finding (exit 1); run it after a layout change and aim for 0.

**The animation engine (RS-ANIM-02).** One optional `animation` setting per element (a section, a freeform element, a parts box and the other visible part kinds, and `theme.motion.components` per site kind: button, card, image, icon). The code is `src/lib/animation/`:
`schema.ts` (zod, never defaulted), `vocabulary.ts` (the effect ids, what each takes, tones, easing curves), `checks.ts` (`animationProblems`, the warnings that need the owner), `legacy.ts` (`fromLegacy` / `toLegacy`: an old preset and the value that equals it draw the same bytes), `components.ts`
(`componentDefaults(theme)`, `undefined` when unset; `sectionMotion`, `siteMotion`), `resolve.ts` (the merge and the `data-ra-*` / `--ra-*` writer, `usedAnimationEffects`) and `css.ts` (`animationStyleSheet`, `""` for a document that sets nothing; the hover and play parts are `css-hover.ts` and `css-play.ts`, the shared selector pieces `css-selectors.ts`, and a rule is written only for the variants, targets, triggers and hosts `usedFeatures` finds in the document). It is **server code only**: no public-site client module reads it (the editor preview, itself client-rendered, bundles it) and no island is drawn (the runtime and `reveal.tsx` change in RS-ANIM-03, the hover and play CSS in 04). The client side is two scripts, each a lazy island drawn only on a page that needs it (`animation-runtime-lazy.tsx`): the entrance script (`animation-runtime-core.ts`, a scroll entrance, 2 KB gzipped at most) and the play script (`animation-plays.tsx`, `animation-runtime-play.ts`: the click listener, scroll plays, a load play that waits for its entrance); the two share no module on purpose, so the entrance chunk stays within its limit (`docs/owner/MOTION-AUDIT/` §6, measured sizes).
- **Publish checks (RS-ANIM-06).** `publish/animation-checks.ts` is pure: `animationSpots(content)` walks the enabled pages (`page.enabled === false` is skipped) and the entries `visibleSectionEntries` (`content-resolve.ts`) resolves, as the server draws them: a hidden entry, an entry placing a hidden block (a pop-up) and a dangling `$ref` are left out, a copy-mode `$ref` reads its own props, and the first entry left is the one `animation_lcp` looks at; the components their parts place by `use` are followed depth-limited, a part hidden on every device (`isHiddenEverywhere`, passed as `forEachSectionAnimation`'s `skipPart`) is left out with everything inside it, a «Σύνθεση» with an unfinished part (`treeLeftOut`, the rule `withUnfinishedTreeLeftOut` draws by) has only its section animation read, and a section with `motion: "off"` and a site level of `off` draw nothing and are skipped. It uses `forEachSectionAnimation` (`resolve.ts`, whose `visit` also hears the part, mapped with `partOwner`: an animation on a video embed, a map or a list shown as an island is `not_drawn` and neither warned nor counted) and gives, per problem, the «Μετάβαση» links; `animationProblems` (`flash_too_fast`, `play_too_long`) and `animationTone` are the editor's own, so the panel and the publish agree. `checks.ts` gives each its Greek text, its entry in `CHECK_IDS` / `CHECK_SEVERITY` (only `animation_engine_too_old` blocks: `PrePublishInput.engineLacksAnimation`, set by `site-checks.ts` when `usesAnimationKeys(raw)` and `git ls-tree --name-only <engineSha> -- src/lib/animation/schema.ts` succeeds with no output; the other five warn: `animation_flashing`, `animation_long_motion`, `animation_playful_medical` (`content.vertical === "doctor"`, the only vertical today), `animation_budget`, `animation_lcp`). The budget (rule 25: 3 automatic plays, 2 parallax, 24 entrances per page) counts an element's own animations as stored and adds nothing for a site kind (`theme.motion.components`): the server merges a kind into each element at its drawing point (`elementMotion`), which a check cannot replay without drawing the page, and the schema leaves only the image kind's `follow` able to add to it (a kind has no entrance and plays only on hover or click), so an image kind with a parallax is one site-wide budget item linking to «Στυλ → Κίνηση». Every new id also goes into `EXPECTED_BLOCKING` (`checks.test.ts`) and `NOT_ABOUT_AN_EMPTY_FIELD` (`required-fields.test.ts`) when it blocks, and its Greek text into `src/lib/ui-text/en/publish.ts`. Tests: `publish/animation-checks.test.ts`. The quickstart is unchanged: `quickstart-design.test.ts` pins a new site at level `calm` with no `animation` key and no `theme.motion.components`, and `templates/clients/client-preset.schema.json` has no animation preset.
- **Not drawn:** `draw-part.tsx` writes an own animation on the plain element a text, rich text, list (grid or stack), form, divider or video file draws. A video embed, a map and a list drawn as a carousel, accordion, gallery or tabs are facades or client islands, so a stored animation on them is not written; `animationProblems` warns `not_drawn` for the owners `video-embed`, `map` and `list-display`.
- **Unset is byte-identical.** Every drawing point writes attributes only for an element that sets or inherits something, as a spread of a possibly empty object (never a prop set to `undefined`: `site-dump.ts` shows an undefined prop, so it would move the pinned fingerprint), and `PartsData` / section props gain `components` and `section` only when set. `animation-render.test.ts` renders every page of the coverage document and the doctor example and finds no `data-ra-` and no `--ra-`; `node scripts/compare-out.mjs --strict <main out> <branch out>` proves the same for a whole build (§9, below).
- **The section's context** reaches the drawers through `SectionComponentProps.section` (set by `renderSection`, `src/components/sections/index.tsx`, only when the section is off (`motion: "off"`) or sets a `stillOn` / `reducedMotion`), handed on by the registry entry (`motionProps({ readers, section })`, `registry/props.ts`) as the `section` prop of a section component and as `PartsData.section` (`partsData(readers, locale, section)`).
- **The site's kinds** reach the drawers the same way: `components` prop / `PartsData.components`, from `componentDefaults(readers.content.theme)`. A section component that draws a preset passes `withSiteMotion(data, { components, section })` to `drawPreset` (the same `data` object when neither is set). The kind of an element is decided at its drawing point: `partMotion` (`src/components/parts/part-motion.ts`) for parts and presets (`box-parts.tsx`: cards and links drawn as buttons, and the host of the images and icons inside; `action-parts.tsx`, `preset-anchors.tsx`: buttons and icons; `media-parts.tsx`, `preset-media.tsx`: images, through `withImageMotion`, `src/components/shared/image-motion.tsx`, which draws `ResponsiveImage` and writes the attributes on the `<img>` it returned: `ResponsiveImage` itself stays untouched, because client chunks bundle it and a change there would change a site's JavaScript), and directly in `social-links.tsx`, `service-detail.tsx`, `post-grid.tsx` and the blog post page. A new drawing point for a kind calls `elementMotion` and spreads the result onto the element it already draws; nothing else is needed, and nothing selects a kind in CSS.
- **Attributes beyond the design's table 6.1:** `data-ra-hover-variant`, `data-ra-play-variant`, `data-ra-hover-shadow` (`on` / `off`) and `data-ra-enter-dir` (a `flip`'s axis) carry what the generated CSS needs for variants, the shadow and a flip; a downward `bob` or `parallax` is written as a negative `--ra-play-i` / `--ra-follow-i`, so no direction attribute exists for them.
- **Tailwind must not read the engine.** `globals.css` carries `@source not "../lib/animation";`, so no effect id or CSS fragment there can add a rule to a site's CSS. Tests outside that folder (Tailwind also skips every `*.test.*` file, the `test-fixtures` and `fixtures` folders, `scripts/e2e-fixtures` and `docs/`, so a class-like word there makes no rule) import their effect ids from `src/lib/animation/` and never spell a class-like word. A build of the doctor example compared with `main` (`compare-out.mjs`) catches any leak.
- **`compare-out.mjs`** (`scripts/compare-out.mjs`): `--strict` compares two `out/` folders byte for byte, chunk names included (`build-info.json`, which names the commit and the time, is left out, and the random build id is replaced by `[BUILD_ID]` in file names and text); `--placeholders` replaces the build id and the `/_next/static` chunk names first and reports the size of the JS chunks only one side has, for a change that touches client code.

*Reveal's stagger.* `Reveal` (`src/components/shared/reveal.tsx`) has one shared `IntersectionObserver`; the blocks that scroll into view in one batch take a rank. With a level that names a stagger
(`--motion-stagger` read once per batch: calm 90 ms, lively 120 ms) the rank-th block waits `rank` steps, at most four steps (`entryDelay`, `MAX_STAGGERED`), and this **replaces** the `delay` its caller passed;
with no level (the variable is unset: a site that sets none) the caller's own `delay` is used as before (`MAX_STAGGER_SECONDS` of `reveal-delay.ts` still caps those). A block inside `data-motion="off"`, or
for a visitor who asked for reduced motion, is never hidden or animated.

*The floating bar's room.* The floating header (`isFloatingMenuBar`, `theme-shape.ts`) is fixed and carries `data-shape-floating`; it is `--shape-menu-inset` + 2 px (the card's border) taller than the solid
header the pages were sized for, so `floatingRoomRules()` is appended to the shape stylesheet only for a floating bar: the spacer after the header (`header[data-shape-floating]+[aria-hidden]`) gets that
as padding, and a page frame (`#main-content>main[class]`: the section pages and the legal pages) gets it as a margin directly after the header, and after the bar's spacer from `lg`, where that spacer is
hidden. The hero home's `<main>` has no class and stays under the solid bar (the hero's own top room clears it). A new page frame that is a classed `<main>` right under the header gets the room by itself; any other frame that must
clear the header has to be added to those rules. The check is the e2e step `drk1112-shape.mjs` (the first heading or paragraph starts below the bar at 390, 768 and 1280 px).

**Service pages (doctor vertical, plan 33).** Every entry of `practice.services[]` gets its own page at `/services/<slug>`, rendered by `src/app/[locale]/services/[service]/page.tsx` with `components/services/service-detail.tsx`: a breadcrumb (home › the «Υπηρεσίες» group › the service), a hero (the service photo, else a tinted panel with the pictogram of the `services` section's `defaultIcon`), the `<h1>`, the flat `description` as the lede, the optional `body` paragraphs, a booking panel that reuses `site.header.cta` and `contact.phone`, and three other services. The doctor site has NO `/services` page: «Υπηρεσίες» is a non-link menu parent (`site.header.groups[]` with `source: "services"`) whose children are these pages, so the breadcrumb's middle crumb is plain text; a site that does have a section-built `services` page (the engine's doctor example) gets a link there, and a back link, instead. The data is `readers.getServicePages(locale)` (the pure rules are in `src/lib/service-pages.ts`); it is `[]` — never an error — unless the vertical is `doctor` AND `practice.services` is non-empty; a `services` page (present, disabled or absent) changes nothing about that. `generateStaticParams` lists the slugs; with none it returns the throwaway placeholder `__no-services__` (`output: "export"` refuses an empty list), which the page turns into `notFound()` and which `prune-disabled-pages.mjs` deletes after the build, so an export with no services contains no `services/` files. Adding a service is one entry in `practice.services[]` («Ιστότοπος → Ιατρείο» in the editor): the card, the page, the menu child and the sitemap entry follow. Renaming a `slug` changes a published URL. The `services` section links each card to its page (a stretched link on the title, `prefetch={false}`) and grades its card headings with `serviceCardHeading`. A linked card answers hover and keyboard focus (`focus-within`) with a 3 px lift, a soft gold-tinted shadow and a border tint over 300 ms ease-out, its pictogram badge scales slightly and the «learn more» arrow nudges (`SERVICE_CARD_LINKED_CLASS`, `SERVICE_ICON_LINKED_CLASS`, `SERVICE_ARROW_CLASS` in `src/lib/parts/recipes.ts`; the section is drawn from its preset tree, `src/lib/parts/presets/services.ts`): every transform sits behind `motion-safe:` and `motion-reduce:` drops the transition, so nothing moves for a visitor who asks for less motion; Tailwind 4 writes translate/scale to their own properties, which is why the transition lists `translate`. An unlinked card is unchanged. `sitemap.xml`, `seo-checklist` and `audit-routes` all list the service pages through `readers.getServiceRoutes()`, `services` page or not; the redirect guard (`scripts/emit-redirects.mjs`) and the editor's Publish gate list them through `liveSitePaths` (`src/lib/redirect-check.ts`), the one rule for «a redirect may not start at a live page». The post-build prune (`servicePruneSlugs`) spares `out/<locale>/services/` while service pages exist — a missing or disabled `services` page then loses only `services.html`/`services.txt` — deletes only the `__no-services__` placeholder when there are no service pages but a `services` page exists, and the whole `services/` subtree when there is neither.

## In this folder

<!-- docs-index:start -->
- [The rating read-out (plan 36)](01-the-rating-read-out-plan-36.md)
- [«Πελάτες» (plan 39 task 6)](02-πελάτες-plan-39-task-6.md)
- [Adding a vertical](03-adding-a-vertical.md)
<!-- docs-index:end -->
