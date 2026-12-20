# 1a. Before a specific site goes public

**Quick checklist**
- [ ] 1. Build cache is on
- [ ] 2. The domain is attached and answers on HTTPS
- [ ] 3. The `workers.dev` address is off
- [ ] 4. No editor on the site
- [ ] 5. Sample content is replaced
- [ ] 6. The chat number is real, the gallery has real photos
- [ ] 7. Legal pages and business details are filled in
- [ ] 8. The newsletter and the contact form are provisioned and tested
- [ ] 9. Analytics token is set (if analytics is wanted)
- [ ] 10. Indexing is switched on (Hidden from search engines («Εκτός μηχανών αναζήτησης») unticked), then published
- [ ] 11. The sitemap is sent to Google Search Console
- [ ] 12. You know how to see a failed build
- [ ] 13. The Google Business Profile, Bing and Cloudflare Crawler Hints point at the domain

**1. Turn on the build cache.** A site the editor makes gets it on from its first publish (`builds.ts`), so check it only. A
site set up by hand (dr-deigmatias) has it off by default and it can only be set in the Cloudflare dashboard. It shortens every
build and every wait after Publish («Δημοσίευση»), and it keeps the encoded photos, so a text-only publish encodes none.
1. In the Doctor's Cloudflare: Workers & Pages, the site's Worker, **Settings → Builds → Build cache → Enable**.
   You should now see: the cache shows as enabled.
2. After the next publish, open the build log.
   You should now see: a line like `(N cached, 0 encoded)` for a text-only publish.

**2. Connect the domain.**
1. Buy the domain in the Doctor's name (registrant = the Doctor).
2. In the editor, follow §2h. It adds the zone, attaches the domain to the Worker, adds `www` with a redirect, turns on
   Always Use HTTPS, turns off `workers.dev` and records the domain.
   You should now see: the card's View published site («Προβολή δημοσιευμένου ιστότοπου») opens the domain, and Publish status… («Κατάσταση δημοσίευσης…») shows
   «Διεύθυνση: https://<domain>».
3. In a terminal run `curl -sI http://<domain>/el`.
   You should now see: `301` pointing to `https://`.
   Done when: both the check and Publish status… («Κατάσταση δημοσίευσης…») agree. A domain whose certificate is not ready yet (up to
   15 minutes after Connect domain… («Σύνδεση τομέα…»)) cannot be read meanwhile.

If Always HTTPS («Πάντα HTTPS») says needs you («χρειάζεται εσάς»), the key lacks the permission *Zone Settings: Edit* (the key's permission list is
in Publish settings… («Ρυθμίσεις δημοσίευσης…») → Key permissions («Άδειες κλειδιού»)). Switch it on by hand: the domain → SSL/TLS → Edge Certificates →
Always Use HTTPS. If the option is hidden, check that SSL/TLS → Overview is not set to Off.

*Trying it with a free test domain (optional, skip it if the provider's rules changed):* DigitalPlat FreeDomain
(dash.domain.digitalplat.org) first asks you to star its GitHub repository. Then register e.g. `<name>.dpdns.org` and
set the two Cloudflare nameservers that Connect domain… («Σύνδεση τομέα…») shows. Wait for «Active» in Cloudflare; «Invalid nameservers»
may stay for a while and is stale.

**3. Check that `workers.dev` is off.** Without this, search engines could find every page twice. Connect domain… («Σύνδεση τομέα…»)
turns it off in the same run: Close the temporary address («Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)») switches off the Worker's `workers.dev` and version-preview
addresses, and wrangler setting («Ρύθμιση wrangler») commits `"workers_dev": false, "preview_urls": false` to the site's `wrangler.jsonc`,
because every deploy would switch them on again (Upgrade engine… («Αναβάθμιση μηχανής…») keeps them off). A site with no domain keeps
`workers.dev`.
1. Run `curl -sI https://<slug>.<subdomain>.workers.dev/el`.
   You should now see: `404`, not `200`.
2. Run `curl -sI https://<domain>/el`.
   You should now see: `200`.
   Done when: the guide's step Close the temporary address («Κλείσιμο της προσωρινής διεύθυνσης (workers.dev)») is ticked.

*By hand, if the editor could not:* Workers & Pages, the Worker, Settings → Domains & Routes; next to `workers.dev`
click Disable, and in «Version URLs» (formerly Preview URLs) click Disable too. If your screen shows a «Domains» tab
instead, use that. (Checked against Cloudflare's help pages 2026-10-30, not clicked.)

4. **No editor on the site**: `https://<domain>/admin` answers `404`, and the site's `wrangler.jsonc` names no KV
namespace, no Cloudflare Access application and no GitHub App (`ACCESS-MODEL.md` §0). A site on an older engine still
lists the retired settings until its next Upgrade engine… («Αναβάθμιση μηχανής…») (§2i). The Doctor asks the Owner for changes; the Owner
publishes from the local editor.
Done when: `curl -s -o /dev/null -w '%{http_code}\n' https://<domain>/admin` prints `404`.

**5. Replace the sample content.** This is a hard blocker. A build-time gate enforces it: an offer or testimonial with
`props.sample: true` fails `npm run build` once `identity.noindex` is `false` (`docs/developer/CONTENT-SCHEMA/`, «Sample
content»). A site made with New client… («Νέος πελάτης…») starts clean (no example social, listing or review link, no header booking
button, no registry number, no rating or featured reviews, no services): add the Doctor's own, then check by eye
before the first publish. An older site or a copy of the example can still carry the example doctor's data; the
publish checks refuse the example links, the registry number «ΠΙΣ-12345», the sample rating (4,9 / 87), the sample
featured reviews («Μαρία Κ.»…) and the unchanged sample services («Κυστεοσκόπηση»…) until they are replaced or
removed. Fake reviews must never go live.
Done when: Publish («Δημοσίευση») shows no sample-content problem.

**6. The chat number and the gallery.**
1. `contact.mobile` is the Doctor's real number (or `null`), not the demo number `+44 7700 900123`. `npm run
   audit-content` reports the demo number, and `scripts/seo-checklist.mjs` fails while `identity.noindex` is `false`
   and the number is still the demo one.
2. Tap both chat links (WhatsApp and Viber) from a real phone, in the footer, the mobile menu and the contact page,
   with and without the apps installed (`docs/developer/CONTENT-SCHEMA/` § WhatsApp / Viber buttons). Do not message the Doctor
   while testing: use your own number in a test site.
3. Doctor sites: the «Ο Χώρος» page shows the office's real photos. `git ls-files content/media/gallery | grep -c
   placeholder` prints `0`, and every photo has alt text in both languages (`docs/developer/CONTENT-SCHEMA/` § The
   `photo-gallery` section).
Done when: the audit prints no placeholder number and the count is `0`.

**7. Legal pages and business details.** The `privacy`, `terms` and `cookies` pages are read by counsel for that
specific business. The footer data `identity.legal` (`legalName`, `vatNumber` (ΑΦΜ), `doy` (ΔΟΥ), `gemi` (ΓΕΜΗ),
`registeredAddress`) is filled in; every field is optional, and the footer shows only what is set. Which fields the law
requires per type of business is still open.
Done when: counsel has approved the texts and the footer shows the Doctor's details.

**8. Provision the newsletter and, only if the client wants one, the contact form.** Both are optional and off by default; a
site without a newsletter has no Brevo step at all. Do the newsletter first.
1. Newsletter: the dashboard site row «⋯» → Brevo key… («Κλειδί Brevo…») → paste the Brevo key → Save («Αποθήκευση»).
   You should now see: «Ο ιστότοπος έχει ήδη κλειδί Brevo» (not «…αλλά όχι έλεγχο Turnstile»). Save («Αποθήκευση») also
   creates or reuses the Turnstile widget for the domain, writes `TURNSTILE_SECRET_KEY`, and refuses to write the Brevo
   key if that fails. The Cloudflare key needs *Turnstile: Edit* (`ACCESS-MODEL.md` §10).
2. In `content.json`, `integrations.brevo.listId`, `integrations.brevo.doiTemplateId` and `identity.domain` are set.
3. Publish once after saving the key (the save puts the Turnstile site key into `content.json`; the publish check
   `newsletter_without_turnstile` warns until it is there).
4. Sign up with your own address on the live site.
   You should now see «Αποστολή…» on the button, then the Brevo double opt-in email (the Turnstile check shows only if Cloudflare asks for a click).
5. Contact form (optional; dr-deigmatias has none): do the steps in this order, because each needs the one before. (a) The
   destination address is verified in the Cloudflare dashboard (Email Service → Email Routing → Destination Addresses; it
   works before the domain exists). (b) After the domain is connected: Email Service → Email Sending → Onboard Domain. (c)
   «Παραλήπτης φόρμας» (or «Email επικοινωνίας») is set and the site published: «Δημοσίευση» writes it as the `send_email` `destination_address` and `vars.FORM_EMAIL_TO` in `wrangler.jsonc`, replacing the placeholder. (d) `identity.domain` is the
   domain, and the Turnstile widget for that hostname exists («Κλειδί Brevo…» makes it, with the Brevo key or alone
   with «Μόνο έλεγχος Turnstile» for a form without a newsletter). `POST /api/forms/:formId` (`src/worker/index.ts`) needs
   `TURNSTILE_SECRET_KEY` as a Worker secret.
6. Last, set `integrations.formDelivery.enabled` to `true` in `content.json` (it ships `false`, and while it is `false`
   the route answers `503 delivery_disabled` to every submission: that cannot be tested first). Switch it on only when
   (a) to (d) are in place, publish, then test with your own address; if the test fails, switch it off again.
Done when: the test signup arrives, and a test form submission reaches the verified address.

> **If it goes wrong:** missing secret or settings show up as `503 newsletter_unavailable` (the form says the signup
> is not available right now), `403 turnstile_failed` or `403`/silent send failures on the contact form. See §2d and
> §4c.

**9. Analytics token (only if analytics is wanted).** Cloudflare dashboard → Web Analytics → add the site → copy the
token into `integrations.analytics.beaconToken`. With the token left `null` (the default) the site loads no analytics
and shows no cookie banner. The banner appears on the first build after the token is set, so this is also the moment
to check that it shows and that Decline loads nothing.
Done when: the banner shows on a fresh browser, Decline loads no analytics, and the «Ρυθμίσεις Cookies» link in the footer's
bottom row brings the banner back after a choice.

**10. Switch indexing on.** First make the pages name the domain, while the site is still hidden (SEO-06). The address
every canonical link, the sitemap and the structured data use is the build variable `RESTORIA_PUBLIC_ORIGIN` first, then
«Τομέας» (`identity.domain`); an attached site has no such variable, so there the field alone decides, and Connect domain… («Σύνδεση τομέα…»)
writes the field only while it is empty. A site whose «Τομέας» still names the `workers.dev` address would tell Google
that `workers.dev` is the real address.
1. In the editor set «Τομέας» (`identity.domain`) to the domain (the field's usual OK; it also changes the form sender
   `no-reply@<domain>`), and Publish («Δημοσίευση»). The publish window warns (`canonical_host_mismatch`) while the field names another
   address than the connected domain.
2. After the deploy run `curl -s https://<domain>/el | grep canonical`.
   You should now see: the domain in the `<link rel="canonical">` (and no `workers.dev`).
3. Open `https://<domain>/sitemap.xml`.
   You should now see: every `<loc>` line on the domain.
   Do not go on until both are right: the post-deploy report compares canonicals with the configured address, not the
   real domain, so it is not this check.

Then, in the editor, tick off Hidden from search engines («Εκτός μηχανών αναζήτησης») (Ctrl K → «Εκτός μηχανών»), and press
Publish («Δημοσίευση»). Unticking changes only the draft; it takes effect after the publish. Until you do this, the publish
window says the site is still hidden once it has its own domain.
1. After the deploy run `curl -sI https://<domain>/el`.
   You should now see: no `X-Robots-Tag` line.
2. Open `https://<domain>/robots.txt`.
   You should now see: `Allow: /` and a `Sitemap:` line.
3. Run `curl -s https://<domain>/el | grep canonical` again.
   You should now see: still the domain.
   Done when: no page carries `noindex`, and the canonical links and every `<loc>` of `sitemap.xml` name the domain. (Ticked is the opposite: every page has `noindex, nofollow` as a meta tag and
   a header, `robots.txt` still says `Allow: /` on purpose so crawlers can read the `noindex`, and the `Sitemap:` line
   is missing.)

**11. Send the sitemap to Google Search Console.** Only after indexing is on; never submit a `noindex` site. A test
domain is not worth verifying. (Checked against Google's help pages 2026-10-30, not clicked.)
The clicks (the Doctor's Google account, the TXT code through «Σύνδεση τομέα…», Verify, the sitemap) are in the Owner's human-steps manual
`HUMAN-AND-HANDOVER-STEPS.md`, «Search Console by hand» (Restoria repository only).
Done when: the guide's step «Search Console» is ticked and Google lists the sitemap.

**12. Failed builds: look, do not wait for an email.** Cloudflare has no ready-made alert for a failed Workers Build
(checked 2026-10-30; it offers event subscriptions with a queue and a small Worker, which is optional and not set up
here). So after each publish open the card's Publish status… («Κατάσταση δημοσίευσης…») (or read the card badge) and check that it is not
Publish failed («Αποτυχία δημοσίευσης») (then press Build again («Νέα κατασκευή»), §2l). No uptime check is set up per client: the handover guide's step «Έλεγχος δημοσιευμένου ιστότοπου» shows the last `npm run fleet-health` report for the site (§ «Fleet health check»). Re-check
Cloudflare's alert types about once a year.

**13. Listings and search settings that must name the domain (free, same day as 10 and 11).** Click paths are from the
services' help pages, not clicked: follow the screen if a label moved.
1. **Google Business Profile** (business.google.com, the Doctor's account): find the office and claim or verify it; then
   Edit profile → Business information → **Website** = `https://<domain>/el`, the appointment link, and hours exactly as
   the site's. The profile is the biggest single lever for «ουρολόγος κοντά μου»-type searches and the map.
2. **Bing Webmaster Tools** (bing.com/webmasters, the same Google account works): **Import your sites from GSC** →
   Continue → allow → select the site → Import (the sitemap comes along). It covers Bing, DuckDuckGo, Yahoo and Ecosia.
   Bing Places: bingplaces.com → Import from Google Business Profile.
3. **Cloudflare Crawler Hints** (the domain's zone): Caching → Configuration → **Crawler Hints** → On (free; tells Bing and
   Yandex through IndexNow what changed). Leave Bot Fight Mode off, or check in Search Console → URL inspection → Test live
   URL that Googlebot gets `200`. Under Security → Bots check «Block AI bots» and AI Crawl Control on purpose. Leave Managed
   robots.txt off; if it is on, confirm `/robots.txt` still ends with the engine's `Sitemap:` line.
4. Add the domain as the website of every profile the Doctor controls (doctoranytime, LinkedIn, his own blog, the free
   directory listings) and keep the name, address and phone identical everywhere.
Done when: the profile shows the website as the domain and Bing's import lists the sitemap.

**Mobile header** (only when `site.header.mobileLayout` is `centered`): open the site at 360×800 and 375×667. The
hamburger is on the left, the mark in the middle and nothing overlaps; open the menu and the × sits where the
hamburger was and the footer stays pinned.

> **If it goes wrong:** an item that will not tick is nearly always a missing key permission (Publish settings… («Ρυθμίσεις
> δημοσίευσης…») → Key permissions («Άδειες κλειδιού») lists them) or a DNS change that has not spread yet. Wait, then run the step
> again; the editor's steps are safe to repeat.
