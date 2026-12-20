# 7. How the project is laid out

```
content/
  content.json             THE content spine — see docs/developer/CONTENT-SCHEMA/
  media/                   real images (p16-01) — mirrored to public/media/ at build time, see that doc's note
  blog/                    one file per post + _index.json — see §8 below and docs/developer/CONTENT-SCHEMA/
  examples/                fictional example documents: <name>.content.json + <name>/media/ — `npm run use-example <name>` switches to one (§6, §8)
  fonts/                   only in a site repository: the site's Google fonts as woff2 files + fonts.json, written by the
                           editor at publish/upgrade (src/lib/stored-fonts.ts); the build loads them with next/font/local
src/
  app/
    [locale]/               public pages (el default, /en for English); layout.tsx wraps
                            them in components/layout/site-shell.tsx. A fixed route
                            (about/, contact/, gallery/, privacy/, terms/, cookies/, page.tsx for home)
                            renders its sections in the shared page frame when the page is
                            section-built; [slug]/page.tsx serves the section-built pages
                            that have no fixed route (a doctor's services) — see §8
                            "Section-built pages"
      services/[service]/   one page per practice.services[] entry of a doctor site (plan 33): /services/<slug>
    fonts.ts                the default Inter + EB Garamond next/font loaders — what the generated
                            src/generated/fonts.ts re-exports when theme.fonts sets none
    global-not-found.tsx    the 404 page that renders its own <html> outside every layout (Next's
                            `global-not-found`, enabled by `experimental.globalNotFound` in next.config.ts,
                            so out/404.html is ONE valid document; Cloudflare serves it for every miss)
    (root-redirect)/        the "/" redirect (page.tsx) with its own root layout (layout.tsx: the meta refresh
                            and the body colors). There is no shared src/app/layout.tsx: [locale]/, (root-redirect)/,
                            (control-plane)/admin/preview/ and (control-plane)/restoria/ each have a root layout of
                            their own, and Next 16.4 stops the build when a page has none. The 404 and the redirect
                            paint with the theme's light --background / --foreground and print site.notFound, read
                            at build time — see §10
    admin/                  the local editor's components (plan 15, reframed by plan 34), a client-side SPA. Client
                            sites ship no editor: there is no /admin page and no login, and the Doctor asks the Owner for
                            changes. The only URL is the preview frame, /admin/preview, whose route lives in
                            (control-plane)/admin/preview/ (it starts with requireControlPlane(), so it answers loopback
                            only, and the client build never contains it); its own root layout (the site's globals.css and
                            fonts) lets it mirror [locale]/layout.tsx. The editor works on the local workspace
                            (/restoria/sites/<slug>/api/*, host.ts) and its page is restoria/sites/[slug]/.
                            editor-shell.tsx only composes the frame; its hooks and parts are in admin/shell/ (use-panes,
                            use-page-selection, use-section-commands, use-navigation, use-preview-wiring…, task-bar.tsx,
                            toolbar.tsx, more-menu.tsx over editor-menus.ts, palette-commands.ts, editor-notices,
                            shell-dialogs, shell-styles). The frame (plan 62 Phase 5, option B): a task bar — ← «Οι
                            ιστότοποί μου», the site's name (the page's <h1>), the command field «Τι θέλετε να
                            αλλάξετε;» (Ctrl+K), the «Ανακοίνωση» pill, ↶ ↷, the save status, the ΕΛ/EN and theme
                            switches, «Περισσότερα» (⋯) and the primary «Δημοσίευση» with its «▾» «Επιλογές δημοσίευσης» menu (the host's first
                            publishing item; `publishMenuItems`);
                            under it the toolbar — the page tabs, the one device switch, «Ενότητες» and «Ρυθμίσεις
                            ιστότοπου» — then the notices (the commit line with «Αναίρεση» floats, `position: fixed`, at the
                            bottom of the preview above the bottom layers, so the bar height does not change and the
                            section toolbar at the preview's top stays clear, and goes after 8 s:
                            `noticeFloats`, `floatingNoticePlace`, `noticeExpired` in shell/use-notice.ts; the layers are
                            `BOTTOM_LAYERS_SELECTOR` plus, read in the same-origin frame while it lacks
                            `data-editor-controls-top`, `PREVIEW_BOTTOM_LAYERS_SELECTOR`; it is placed again per animation
                            frame on resize, scroll, a ResizeObserver on the preview and MutationObservers on both bodies,
                            hidden when it no longer fits, `floatingNoticeFits`; the sentence lets clicks through, so the
                            pointer hold follows `pointermove` on the window and the frame, editor-notices.tsx) and a full-width sticky live preview (an iframe on
                            /admin/preview, draft sent by postMessage; a click there selects a section or focuses a text
                            field). The settings are layers over or beside it, drawn by admin/panels/: the section
                            inspector (380 px beside the preview, 340 px under 1200 px, a bottom sheet under 900 px that opens at 30 dvh after a tap in the preview, `SelectTarget.from: "preview"` set by the pick and the toolbar's «Ρυθμίσεις», and at 62 dvh from anywhere else, `openingSheetHeight`; over a phone-width preview its first line says once, `NARROW_EDIT_NOTE` in frame-hints.ts, why a tap on text does not edit it, `sheetCarriesEditNote`, retired when its section is left, while the frame draws it itself where no bottom sheet is, `narrowNotePlace`; the inline hint goes after `INLINE_HINT_SHOWN_MS` unless a mouse rests on it, or at the first `input`;
                            tabs «Περιεχόμενο» / «Εμφάνιση» / «Διάταξη», mapped by inspector-tabs.ts), the «Ρυθμίσεις
                            ιστότοπου» side sheet (a panel beside the preview from 1100 px wide, 400 px, 480 px from 1280 px, `SETTINGS_PANEL_WIDTH_CSS` sets `SETTINGS_PANEL_WIDTH_VAR` in admin-layout.ts, the full modal sheet below; one open card per SETTINGS_CARDS entry; the old tabs Ιστότοπος, Στυλ,
                            Πολυμέσα, Φόρμες and Κοινές ενότητες are cards of it), the page tabs, the «Ενότητες» popover
                            (outline.tsx's drag-and-drop list) and the «Προσθήκη ενότητας» catalog
                            (section-catalogue.tsx, loaded with next/dynamic; the offer and the search are
                            src/lib/picker-search.ts). tab-pages.tsx now holds the section fields and the page
                            commands, and tab-site / tab-style / tab-media / tab-forms / tab-blocks the bodies of the
                            cards. «Περισσότερα» (three headed groups Ιστότοπος · Προβολή · Βοήθεια), the publish button's «▾» menu and the
                            command search are built from one list (editorMenus; a command with a control on screen is
                            `paletteOnly` and shows in Ctrl+K only → shell/palette-commands.ts, matched by src/lib/command-search.ts, the places by
                            admin/finder-settings.ts over src/lib/editor-finder.ts; an empty box lists only the enabled
                            entries marked `start` — pages, the open page's sections, the screen and menu actions — in
                            BLANK_QUERY_GROUP_ORDER, and each single setting or other-page section carries its place as `hint`), so a command added to a menu is
                            searchable at once; src/lib/palette-commands.test.ts proves every menu item, card and page
                            has an entry. admin/ui-kit/ holds the parts the editor and the control-plane pages share:
                            CommandPalette, InspectorFrame, Popover, Segmented / Chips, StatusPill, DeviceSwitch,
                            DeviceBadge, ActivityTray, ThemeSwitch, and UI_KIT_STYLES (styles.ts), written once per
                            page as <style href="restoria-admin-kit"> by KitStyles. A settings form's group titles
                            are SubgroupTitle (ui-kit/subgroup-title.tsx), never a hand-written h3/h4: h3 in the
                            inspector, h4 inside a «Ρυθμίσεις ιστότοπου» card (SubgroupLevelProvider in the sheet);
                            `nested` is one level below, for a group drawn inside another (UXF2-B4-L). Dialog (dialogs.tsx) has
                            `placement="side"` for the side sheets. Esc goes through one stack
                            (src/lib/dialog-stack.ts): every Dialog and the Popover register while shown
                            (`useEscapeLayer`, admin/ui-kit), and Esc closes only the top one (never patch an Esc in a single
                            place). An open MediaPicker is inline, not a layer: it closes on the Esc pressed inside
                            it. Each Dialog also holds a live region the announcer uses while it is the top modal
                            (`topModalDialog()` finds it). Three small modules decide the rest of the look:
                            src/lib/admin-theme.ts (the light/dark choice, `<html data-theme>`, the boot script that the
                            control-plane layout inlines), src/lib/admin-layout.ts (widths, media queries, z-layers)
                            and admin/device-context.tsx (the one preview device that the toolbar, the inspector's
                            «Διάταξη» and «Ελεύθερη διάταξη» all follow). Native <dialog>s
                            (dialogs.tsx) and autosave (use-persistence.ts). Greek forms drawn from
                            one field spec per section type (spec-editor.tsx over src/lib/field-specs/; labels in
                            editor-labels.el.ts), practice-forms.tsx for doctors, and MediaPathField, an
                            image picker over the site's media files (media-context.tsx; an upload is written straight
                            into the site's folder). Field sizes (plan 64): every control in field-kit*.tsx, rich-text-field.tsx and the
                            other forms gets a width class from admin/field-size.ts (`fieldSizeClass(path, control)`: `FieldSize` =
                            xs 7 rem · s 12 rem · m 22 rem · l 36 rem · full, plus `field-size-fit` for a select, which is as wide as its
                            longest option). A default per control type (number xs, date/time/tel s, email/text m, url l, multiline
                            full) and overrides by field path (titles l, names m, ΑΦΜ s…) live in that file only, never in
                            editor-labels.el.ts; the CSS is the `.field-size-*` rules of `UI_KIT_STYLES` (admin/ui-kit/styles.ts, rendered once by the editor shell and by the control-plane layout; width 100 % capped by
                            `max-inline-size`; a text area has no resize handle and grows with its text, 3 to about 14 lines, then scrolls; the Clients, dialog and
                            publish screens use the same classes, and `scripts/e2e-steps/editor-fit.mjs` measures the editor's screens for overlap and widths). Ctrl+Z undo (undo-stack.ts). The draft loads client-side from
                            hostUrls(host).draft (host.ts: the site's `/restoria/sites/<slug>/api/draft`); a failed load
                            shows a Greek failure screen, never the build-time content. Save PUTs it; Publish saves, then
                            asks the control plane to publish (§9 "Publishing from the editor") and polls /build-info.json;
                            history lists the site's versions and a restore is a load + that same publish. Pure logic
                            lives in src/lib (run by `npm test`):
                            publish-status, history, field-labels, page-labels, admin-palette, admin-theme,
                            admin-layout, command-search, editor-crumbs (the dashboard's name, section names),
                            editor-finder (the places the command search leads to), preview-post, media-pick,
                            staged-media-paths, block-id, editor-values, editor-style (the Στυλ tab: added color,
                            weight/size bounds, color removal, browser-saved style combinations checked like `theme`,
                            the «Κεφαλαία γράμματα» rows),
                            editor-crop (crop box math; the crop editor previews a scaled-down canvas and draws rotate
                            + crop from the original in one pass, encoded once with toBlob), section-types,
                            undo-shortcut. An upload is written at
                            content/media/uploads/<slug>.<ext> with the extension taken from its image type and the name
                            capped, and a -2, -3… copy when the site's folder already has that path; the media route
                            refuses a path or type it does not accept, so only JPG/PNG/WebP/GIF are taken at upload.
    (control-plane)/
      restoria/              /restoria — Restoria's own local control-plane app shell (plan 06 §1;
                            todos/p06-01) and the local editor's sites workspace (plan 34): the
                            dashboard (page.tsx, components/), the editor page sites/[slug]/, the
                            Route Handlers api/sites, api/trash, api/clients, api/library, api/mail-settings, api/publish-settings[/accounts|/colleagues],
                            api/publish-overview, api/upgrade-all, api/backup/restore and
                            sites/[slug]/api/{draft,history,media,media/restore,media/youtube-thumb,rating-scan,translate} (`media/restore`: `{path}` → the newest copy a delete kept in `.history/media/<stamp>/` goes back to its path with its `_index.json` entry, refused when a file has that name (409) or nothing was kept (404); `restoreSiteMedia`, UXF3-E; `media/youtube-thumb`: `{url}` → the editor's server fetches the video's still from `i.ytimg.com` and keeps it as `content/media/youtube-<id>.jpg` through `writeSiteMedia`, reusing that file when it exists; `lib/youtube-thumb.ts`, RS-VIDEO-THUMB) plus the read-only sites/[slug]/{media,public}/ file routes and the plain view sites/[slug]/view, and
                            lib/sites.ts, the only module that touches data/sites/ (§8 "The local
                            editor"). NOT public site content: a route group so it never gets a
                            URL segment of its own, named so nobody mistakes it for a client site's
                            surface. Genuinely dynamic (reads the request's Host header per hit,
                            does local SQLite I/O via lib/db.ts — node's built-in `node:sqlite`, no
                            dependency added), which `output: "export"` cannot prerender — so
                            `next.config.ts` omits `output: "export"` under `next dev` (phase-based
                            config) and `npm run build`'s `scripts/build-client.mjs` physically
                            excludes this whole directory before calling `next build`, restoring it
                            after. It answers only requests from this computer
                            (loopback; lib/access-gate.ts). A hosted version (Tunnel + Access
                            + role map, docs/developer/ACCESS-MODEL/ §8) was designed and is NOT built:
                            the editor runs only on the Owner's PC. Built so far: the intake modules
                            (intake/, the SQLite pipeline entries of p06-05; since UXF-11 the page
                            /restoria/intake only redirects to «Πελάτες»: the legacy intake JSON is read by
                            «Από αρχείο…», lib/client-file-kind.ts) and provisioning/
                            (p06-07 to p06-09: pure plan-as-data helpers — the repo seed, the
                            Worker's wrangler.jsonc, the domain attach, the Turnstile widget —
                            that call no API themselves). The live
                            runner is publish/provision.ts (plan 35): publish/ is the part that
                            does call GitHub and Cloudflare: provisioning, publish, status, rollback, offline, engine
                            upgrade, the GitHub backup, attached sites, domains and the colleagues' seats, with its routes under
                            api/sites/[slug]/ (§9 "Publishing from the editor").
  generated/               BUILD OUTPUT, gitignored — media-dimensions.json (every image's
                           {width,height}), written by prebuild; npm ci creates it as {}.
                           fonts.ts (the next/font calls for theme.fonts, imported by
                           [locale]/layout.tsx and admin/preview/layout.tsx), written by
                           predev/prebuild; npm ci creates it as a re-export of app/fonts.ts
  lib/
    schema.ts               zod schema for content.json — source of truth
    readers.ts              createReaders(content, options): every getter, bound to an injected document
    content.ts              the built site's bindings over readers.ts (content.json parsed once)
    shop.ts                 same bindings: opening hours and contact helpers (the office: builtReaders)
    content-resolve.ts, shop-pure.ts   content-free helpers (safe for the preview bundle)
    safe-urls.ts             fail-closed checks for URLs an operator types — `safeHref` (links), `safeEmbedSrc` (the iframe host allow-list: YouTube/Vimeo/Google Maps), `isVideoEmbedUrl`; `video-embed.ts` turns a pasted YouTube/Vimeo page address into its player address (`videoEmbedSrc`); see docs/developer/CONTENT-SCHEMA/ "Links and embeds — URL rules"
    blog.ts                  data-access layer for content/blog/ (reads the filesystem, not a static import)
    env.ts                   canonical-URL resolution
    brand.ts                 wordmark/name/tagline — the only place the site names its client
    seo.ts                    route table, canonical/hreflang, robots + sitemap policy; `routePath(slug)` maps any page slug to its path
    page-dates.ts, page-dates-file.ts   the sitemap's `<lastmod>` ledger (`content/page-dates.json`): per-page content hashes and change dates, and reading/writing the file (SEO-15)
    photo-gallery.ts         pure decisions for the photo-gallery section (aspect, sizes, photo mapping)
    video-list.ts, episode-list.ts, audiobook.ts   pure rules of the media sections (plan 71): `youtubeVideoId`, which rows are drawn, the editor's row warnings
    audio-embed.ts           the audio allow-list (Spotify, Apple Podcasts, SoundCloud): `audioEmbed(link)` → the player address, or null for a plain link; checked again by `safeAudioEmbedSrc` (safe-urls.ts); shown by `AudioFacade` (click to load)
    social-links.ts          pure rules of the `social-links` section: the cards (visible `contact.socials`, then its own links), the platform of a link by whole host labels, the row warning
    media-items.ts           which media sections have items; `isEmptyMediaPage` makes `routablePages()` leave out a media-only page with none (no route, menu entry or sitemap line)
    page-kinds.ts            the «Νέα σελίδα» page types («Κείμενο», «Πολυμέσα») and the sections each one seeds; a new type is one entry
    service-pages.ts          pure rules of the per-service pages (/services/<slug>): slug pattern, path, paragraph split, meta description, static params, existence gate, prune slugs, related services, menu children; readers.getServicePages() binds them to practice.services (service-pages.test.ts, service-readers.test.ts)
    service-form.ts           pure: the editor's services list — `serviceWarnings` (the Greek warnings under it: missing/invalid/repeated slug, empty name, photo path and description, a saved address lost) and `nextServiceSeo` (the SEO pair written back as null while empty)
    page-rules.ts             the pure page rules — `isSectionBuiltPage`, `pageFrameClass`, `routablePages`, `resolvedPages`, `prunableSlugs` (see §8 "Section-built pages"); the registry's type set is `SECTION_TYPE_SET` in section-types.ts
    route-audit.ts            the pure half of scripts/audit-routes.mjs — built HTML files vs. `routablePages()`
    nav.ts, nav-active.ts   the chrome navigation: buildHeaderNav/buildLegalNav/buildFooterNav (pages with `nav.inFooter`)/mobileNavItems turn pages[].nav + site.header.groups into NavItem[] (links and menu groups); pure, `import type` only (nav-groups.test.ts enforces it); readers.getNav(locale) binds them, SiteShell hands the result to the client Navbar (see §8 "Section-built pages")
    nav-menu.ts              the desktop menu's state machine (which group is open, and who opened it) — pure, unit-tested
    site-chrome.ts           the chrome's shared constants: MAIN_CONTENT_ID (the skip link's target, the page wrapper SiteShell draws) and META_TEXT (13 px small text); a plain module because a constant exported from a "use client" file reaches a server component as a client reference
    mobile-layout.ts         `site.header.mobileLayout` ("start" | "centered") and `centeredLogoUrl()`, the one rule for when the centered mobile header applies; `site.header.mobileMenu` ("drawer" | "bar" | "tabs" | "top", plan 42) with the tab bar's rules (`splitTabItems`, `tabIcon`) and the bar's arrow keys (`rowFocusIndex`); pure and React-free, schema.ts derives its enums from it (see §8 "Header layouts")
    socials.ts                pure: `SOCIAL_PLATFORMS`, the one list of social platforms (footer, readers, icons and the tests derive from it; a chat app is never one — see CONTENT-SCHEMA "Social links")
    messengers.ts            pure: contact.mobile -> WhatsApp / Viber links (parseMobile, messengerLinks); never in JSON-LD
    mobile-status.ts         pure: the one-line status the editor shows under the mobile field (green = the buttons that will show, amber = the reserved placeholder, red = Save would fail), built on messengers.ts
    publish-status.ts, history.ts, field-labels.ts, page-labels.ts, admin-palette.ts,
    preview-post.ts, media-pick.ts, staged-media-paths.ts, block-id.ts, undo-shortcut.ts   pure logic behind the editor —
                             Publish/save/lock copy, restore list, field and page names, AA-tested colors, the debounced
                             preview post, the image picker, the paths of uploads and crops (the ones the media route accepts), reusable-block
                             ids, which key press is undo/redo (also on a Greek layout) (see admin/ above)
    form-submission-schema.ts  the browser half of a `forms[]` entry — `buildSubmissionSchema(definition)` (plain functions with a `safeParse`, no zod, so the contact page ships none; `submissionResolver` is its react-hook-form bridge; mirrors the
                             Worker's `validateSubmission` rule for rule, and a test drives both with the same submissions),
                             `defaultValuesFor`, `toFormData` (the multipart body the route expects), the 10 MiB upload cap
    form-attachments.ts      the one allow-list of attachment types (`ALLOWED_ATTACHMENTS`, `isAllowedAttachment`, the file input's `accept`);
                             pure, so the Worker's `checkAttachments` and the browser schema both import it
    forms-turnstile.ts       the sentence for "form delivery on, no Turnstile key" (`FORMS_NO_TURNSTILE_SENTENCE`) and `deliveryLacksTurnstile`:
                             one text for the Φόρμες tab's warning under the delivery switch and the publish check `forms_without_turnstile`
    intro-video.ts          the pure half of the intro-video section: the two path forms, mapVideoSources/mapVideoPosters/mapVideoCaptions, videoAspectRatio; posterSrcSet and pickVideoSource (the one rendition loaded on click) live in intro-video-playback.ts (see §8 "The intro video")
    http-range.ts           HTTP byte ranges (RFC 9110) for the self-hosted video: parseByteRange, passThrough, rangeResponse; standard Request/Response/Blob only, used by src/worker/video.ts (see §9)
  components/
    sections/                the section registry — sections[].type -> component; entries take a Readers (builtReaders on the site, the draft in /admin/preview) and pass derived props to sync components; `contact-form` mounts `shared/definition-form.tsx` over a `forms[]` entry (`readers.getFormDefinition(id)`)
    services/                service-detail.tsx: the body of a /services/<slug> page (props only; the route reads content and messages)
    layout/                  site-shell.tsx: the chrome (theme tokens, navbar, footer, order
                             CTA, toaster, consent + beacon) composed once, from a Readers
                             instance — the built site's or the preview's draft. Sync +
                             prop-driven so client React can mount it too. The navbar's
                             button, logo and tagline switch and the footer's blurb,
                             newsletter column and location line come from `site.*` and
                             `identity.logo`, never from messages (chrome-copy.test.ts).
                             navbar.tsx draws two headers below `lg`: the classic one (name
                             left, hamburger right) and, with `site.header.mobileLayout:
                             "centered"` and a logo, the centered one (hamburger left, mark
                             centered). The phone menu's style is `site.header.mobileMenu`
                             (plan 42): the side panel (default), mobile-menu-bar.tsx (a
                             scrolling row inside the fixed header), mobile-top-nav.tsx (every
                             page in wrapping rows under the name; an inert copy is the spacer)
                             or mobile-tab-bar.tsx (a
                             bottom tab bar SiteShell draws; its «Περισσότερα» sheet is
                             `MoreSheet` in mobile-nav.tsx, fetched through
                             mobile-nav-load.ts like the side panel). Goldens of both:
                             mobile-menu.test.ts. mobile-nav.tsx is the menu sheet's content — a top bar,
                             the list, a pinned footer with a `chat` slot; navbar.tsx keeps
                             <Sheet> + <SheetTrigger> (Radix returns focus to the hamburger).
                             Menu groups render as an accordion (`MobileGroup`: a button with
                             aria-expanded / aria-controls, its children `SheetClose` links,
                             `data-nav-accordion` on each group's <li>): single-open, and the
                             group holding the current page starts open. That state lives in
                             `MobileNavPanel`, inside SheetContent, which Radix unmounts on
                             close, so it re-initializes on every open. Rows are `min-h-11` so
                             a long name wraps; the list is the only scroll region and the
                             footer stays pinned. The footer's WhatsApp / Viber circles
                             (`MessengerCircles`, `data-messengers="sheet"`) are drawn from the
                             `messengers` prop: DATA from `getContactFacts().messengers`, which
                             `SiteShell` passes only when the document has a usable mobile
                             (Navbar is a client component, so the row is built inside the
                             sheet, not handed over as a server-rendered node); the contact
                             page's labeled buttons are `MessengerButtons`
                             (`components/shared/messenger-buttons.tsx`: sync, no hooks, reads
                             no content; only the icon is colored, with `BRAND_COLORS` of
                             `lib/brand-colors.ts` through `--brand-color`, ONE value for light and
                             dark, 3:1 on every kit: `messenger-colors.test.ts`).
                             desktop-nav.tsx: the header's inline menu from `lg` — hand-rolled
                             WAI-ARIA disclosure navigation (a menu group = a button + a panel of
                             ordinary links, always in the static HTML and `hidden` until opened;
                             state in lib/nav-menu.ts). A menu with no groups renders the
                             pre-groups markup byte for byte (golden in desktop-nav.test.ts).
                             Only the hamburger carries aria-haspopup=dialog.
                             Plan 36 WP2: navbar.tsx opens with the skip link (first Tab
                             stop, to SiteShell's #main-content wrapper) and keeps the call
                             icon at every width (a 44 px target at every width, taking 32 px of the row from md/lg; none
                             without contact.phone); the sheet's footer starts with a call
                             row; language-switcher.tsx is next-intl `Link`s with
                             `locale` (so `hreflang`) plus `lang`, the preview's `onSwitch`
                             cancels the navigation; footer.tsx adds the contact.email row
                             and, on a doctor site, the registry line (SiteShell's
                             practiceRegistry). mobile-overflow.test.ts budgets the chrome at
                             320-393 px. footer.tsx draws a preset (plan 43:
                             src/lib/parts/presets/footer.ts, classes in
                             parts/frame-recipes.ts) through parts/frame-drawing.tsx, which
                             takes only the box, text and divider kinds and the glyphs the
                             footer hands in, so no section's client code reaches every page; chrome-equivalence.test.ts holds
                             it to the frozen old footer. The header and the four phone menus
                             stay plain client components: their markup follows scrolling, the
                             row's measured width and open menus (refs, key handlers, useId),
                             and drawing even one header element through the part renderer in
                             the browser added ~49 KB to every page.
    home/, shared/, ui/      `shared/definition-form.tsx` renders any `forms[]` entry (fields and
                             labels from the definition, validation from `form-submission-schema.ts`, Turnstile, inert
                             while `integrations.formDelivery.enabled` is off or the site has no Turnstile key)
  messages/                 next-intl UI-chrome strings (el.json, en.json) — labels, not content; the `forms` namespace
                            is `DefinitionForm`'s neutral defaults; the `formErrors` namespace (the refusal texts: file type,
                            human check, rate limit, refused field) is not in `CLIENT_NAMESPACES`: the server parent
                            (`ContactFormSection`, `PartsSection`) translates it with `useFormErrorTexts()` and passes it as
                            `DefinitionForm`'s `errorTexts` prop, so only a page that draws a form carries those texts
  worker/                   the real server-side code — index.ts is wrangler.jsonc's `main`,
                            handles POST /api/forms/:formId (Turnstile, parse, validate, email)
                            and POST /api/newsletter (Brevo double opt-in, a separate route); its `scheduled`
                            handler (brevo-keepalive.ts and brevo-idle-reminder.ts `runWeeklyCron`, weekly cron) keeps the Brevo key in use; every other
                            /api/* path answers a JSON 404 (a client site has no editor API);
                            video.ts answers GET/HEAD under /images/video/ and /media/video/ with byte ranges,
                            checked first in the handler and apart from every /api/* rule
public/_headers             static response headers: security, plus cache TTLs
                            (hashed build output immutable; /media/*, /media-optimized/* short — see the file)
public/fonts/unageo/        Unageo, the font the engine carries (unageo.woff2 + its license OFL.txt, plan 40 F8):
                            src/lib/bundled-fonts.ts, §8 «Fonts»
.github/workflows/          CI: a `check` job on this repo's own content (the doctor example) — typecheck/lint/test/build/audits — and an `editor-e2e` job (the editor in headless Chrome), see §9 "CI"
```
