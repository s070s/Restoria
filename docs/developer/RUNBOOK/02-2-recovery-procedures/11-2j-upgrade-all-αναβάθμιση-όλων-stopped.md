# 2j. Upgrade all… («Αναβάθμιση όλων…») stopped

**Symptom:** the all-sites upgrade shows a stop message.

The run is kept in the editor's database (`data/control-plane.db`, tables `upgrade_runs` and `upgrade_run_sites`), so
nothing is lost when it stops. Open Upgrade all… («Αναβάθμιση όλων…») again to see it; every site keeps its own line. Find the
message in the table.

| Message | What it means | What to do |
|---|---|---|
| «Η αναβάθμιση σταμάτησε μόνη της…» | A site's new version did not go online (its build failed, or its live `/build-info.json` did not show the new commit within 15 minutes). The sites after it were not touched | Open that site's Publish status… («Κατάσταση δημοσίευσης…») and the build's log in Cloudflare. A broken engine: fix it on `main`, then New check («Νέος έλεγχος») (a new check brings the fix to every site, the broken one too). A one-off (Cloudflare was down): Continue («Συνέχεια») |
| «…έκλεισε ο επεξεργαστής» | The editor closed mid-run. The run is a background job, so closing its window does not stop it | Continue («Συνέχεια») goes on from the next site; a site whose upgrade was already pushed is followed until it is online |
| «…βρέθηκαν διαφορές σε σελίδες ενός ιστότοπου…» | A compared (sample) site's upgraded pages differ from the present ones. Nothing of it was sent; its line says differs («διαφέρει») | Open Upgrade engine… («Αναβάθμιση μηχανής…») from that site's menu and look at the pictures (see «Page differences, live re-check and going back»). A broken engine: fix it on `main`, then New check («Νέος έλεγχος»). Differences the change is meant to make: accept them there, then Continue («Συνέχεια») goes on with the other sites. The site stays marked in this run |
| «Η αναβάθμιση σταμάτησε: ο δημοσιευμένος ιστότοπος διαφέρει…» | A compared site is online, but its live pages differ from the build that was sent; its line says published site differs («διαφέρει ο δημοσιευμένος ιστότοπος») | Look at its pictures under Need attention («Χρειάζονται προσοχή»), then keep the new version or go back. Continue («Συνέχεια») goes on with the other sites; with a broken engine, fix it first and press New check («Νέος έλεγχος») |
| «…δεν κατασκευάστηκε σε αυτόν τον υπολογιστή…» | A compared (sample) site's upgrade is built in the site's working copy (`data/repos/<slug>`, with the engine's `node_modules` linked in) before its push (see «How long Upgrade all… takes» below), and this build failed, so nothing was sent. The line ends with the build's last lines | See the steps below |
| «Το GitHub ζήτησε να περιμένουμε (όριο αιτημάτων)…» | Not a stop. The run waits 5 minutes, then 10, 20… (at most an hour) and tries the same site again | Wait |
| «Ο αυτόματος έλεγχος (CI) της μηχανής…» | An upgrade only brings an engine commit whose GitHub CI passed (read only). Still running: wait about 6 minutes, then Continue («Συνέχεια»). Failed: fix `main` first. The engine folder must be a clone of the GitHub repository (its `origin`) | Continue («Συνέχεια»), or fix `main` |
| «Η μηχανή Restoria άλλαξε μετά τον έλεγχο…» | The plans were made for an older engine | New check («Νέος έλεγχος») |
| A refusal about the engine folder, the publishing settings or the GitHub login (`engine_dirty`, `not_configured`, `provider_auth`, §2g) | The whole run stops | Fix it, then Continue («Συνέχεια») |
| Any other refusal | Only that site is marked (failed («απέτυχε»)) and the run goes on | Upgrade it later from its own menu, or with the next New check («Νέος έλεγχος») |

**To see a failed build in full**
1. In Git Bash, in `data/repos/<slug>` (it still holds the upgraded tree) run `npm ci && npm run build`. Add
   `NEXT_PUBLIC_SERVER_URL=https://<live address>` in front of the build if it asks for it (as in §2a, route C).
2. Delete that folder's `node_modules`, so the next upgrade links the engine's packages again.
3. Fix the engine (then New check («Νέος έλεγχος»)) or the site, then Continue («Συνέχεια»). The next run resets the working copy by itself.

> **If it goes wrong:** never build in the engine folder with a site's `content/`: that leaves the engine dirty, and
> every upgrade is then refused `engine_dirty`.

**How long Upgrade all… takes, and which sites this computer builds (RS-SCALE-03)**

Upgrade engine… («Αναβάθμιση μηχανής…») from a site's own menu **always** builds the site twice (as it is now and as
upgraded) and compares every page of the two (RS-UPG-SAFE). Upgrade all… («Αναβάθμιση όλων…») does so only for a
**sample** (Owner 2026-11-29: a compare takes too long to run on every site), the sample of RS-SCALE-03
(`lib/upgrade-sample.ts`): the first three sites, one site per theme or layout feature, a random 2 percent. A site whose
content cannot be read is always in it. The sample is chosen when the check ends, so before pressing Upgrade the dialog
says how many sites will be compared, and each line says whether that site will be («Θα συγκριθούν οι σελίδες του.» or
«Χωρίς σύγκριση σελίδων.»); after the run each line says which were compared. A difference in a sample site stops the
run, before its push or on its live pages. So does a sample site that cannot be checked (no Chrome or Edge, no npm, a
build or compare that fails, any other refusal except GitHub's rate limit): its line is refused with the reason, and
«Συνέχεια» goes on with the next. No site outside the sample is sent until three compared sites are online (or, with no
compared site left to send, at least one); when no sample site got that far, the run stops and needs a new check
(«Νέος έλεγχος»). Every other site is sent with no build and no compare on this computer (a direct-deploy site is still
built here before its push, since nothing else builds it first). Each
pushed site is checked by its own Cloudflare build; the first failed one stops the run («Η αναβάθμιση σταμάτησε μόνη
της…»), and a failed Workers build leaves the site's previous version online.

**Going back after an upgrade without a compare.** Such a site's new engine stays unchecked (`verifiedLive: null` in
`github.engineHistory`), so Go back to the previous engine… («Επαναφορά προηγούμενης μηχανής…») never returns **to**
it, also after later upgrades. **From** it the command offers the newest earlier engine whose live pages passed (or the
one the site ran before its first recorded upgrade), which may be more than one version back; with none among the last 10
recorded upgrades the command is not listed. To make a later engine a way back, upgrade the site from its own menu while
there is a change to send: only an upgrade with a compare gets the live re-check that marks an engine verified.

What the page compare takes, and its disk: see «Page differences, live re-check and going back» at the end of this section.

| Measured on 2026-11-19 | Value |
|---|---|
| What was built | Five site working copies, cut from this engine's `main` as an upgrade cuts them (Restoria-only paths removed), each with another look: the doctor example as it is; centered header with the tabs menu; square corners with lively motion; bar menu with calm motion and round corners; normal letter case with the floating menu bar |
| How | The editor's own local build (`siteBuilder` in `publish/site-build.ts`: `npm run postinstall`, then `npm run build`, the engine's `node_modules` linked in) on this PC (i5-9600K, 6 cores, NVMe), nothing else heavy running, cold (no image cache). The run took 189 s with the clones. The Node version of that run was not recorded; the project pins 24.22.1 (`.nvmrc`), so time it again under that version before relying on the number |
| Local build time per site | 25.4, 26.8, 29.1, 29.5 and 29.8 s: **28.1 s on average** (25.4 to 29.8 s) |

To time it again, run this in the engine checkout (a Windows path or a forward-slash path in `COPIES`, several copies
separated by `;`; each is a prepared site working copy, such as `data/repos/<slug>` after an upgrade has cut it):

```
COPIES="<copy 1>;<copy 2>" npx tsx -e '(async()=>{const {siteBuilder}=await import("./src/app/(control-plane)/restoria/publish/site-build.ts");const {runCommand}=await import("./src/app/(control-plane)/restoria/publish/run-command.ts");const build=siteBuilder(runCommand,process.cwd());for(const dir of process.env.COPIES.split(";")){const start=performance.now();await build(dir);console.log(dir,((performance.now()-start)/1000).toFixed(1)+" s")}})()'
```

(Checked on 2026-11-19 only up to the point that it starts and reports on an empty folder in 0.3 s; the five builds were
not repeated.)

The example is a small site (a few pages, few photos). A real site with many photos and videos takes longer: the earlier
estimate was 1 to 3 minutes, and Cloudflare's own build step took 59 s on 2026-09-12 for a real one. The git work of each
site (fetch, reset, engine tree, push) needs GitHub and was **not measured**.

**Projected duration for 2,000 sites** (editor open and awake the whole time). Only the sample is built and compared on this
computer. At least 43 sites of 2,000 are in it (the first three and the random 40; each other distinct feature adds at
most one):

| Part | Calculation | Time |
|---|---|---|
| Both builds and the page compare, before the push | 43 sites x 22.3 min (a site of dr-deigmatias' size) | 16 h |
| Live page compare | 43 sites x about 20 min (the compare without the builds), which the run waits for | 14 h |
| Pause between sites | 2,000 x 30 s (`PAUSE_BETWEEN_SITES_MS`) | 16.7 h |
| Cloudflare builds | at most 5 at once (`MAX_BUILDING_SITES`), each 3 to 4.5 min, beside the work above | 20 to 30 h |

So a fleet of sites of that size takes at least about **47 hours** (the two compares and the pauses) before git time,
which was not measured; every further sample site adds about 42 minutes. These are sums of the measured single-site
times, not a measured run, and smaller sites are faster (their compare time was **not measured**). Keep the PC awake; a stop (reboot,
sleep, closed editor) shows the run as stopped and «Συνέχεια» goes on without redoing a finished site.

**Owner check, on a throw-away test site (not done yet, RS-SCALE-03 AC-003):** a site whose Cloudflare build fails relies on
this: the previous version must stay live. On a test site made for this (never a client's), note the live
`/build-info.json?x=<random>` commit, push a commit to its repository's `main` that breaks the build (for example a
syntax error in `src/app/[locale]/layout.tsx`), wait for the build to fail in the Cloudflare dashboard (Workers & Pages →
the Worker → Deployments / Builds), then open the live site and `/build-info.json?x=<random>` again: both must still show the
earlier commit. Then revert the commit. Write the date and result here.

#### Page differences, live re-check and going back

**What is compared (RS-UPG-SAFE).** Before an upgrade is sent (in Upgrade all… («Αναβάθμιση όλων…»), a sample site's), this computer builds the site as it is and as upgraded.
Both are built with the engine's packages as they are now: «before» is the site's present files, not a copy of what is
online. If that present build fails, the refusal says so («Ο σημερινός ιστότοπος δεν μπόρεσε να κατασκευαστεί εδώ»,
`present_build_failed`): the upgraded version was not built, and Upgrade all… («Αναβάθμιση όλων…») marks only that site
and goes on. It then
serves both builds to the installed Chrome or Edge (without one the upgrade is refused and nothing is sent) and reads
every page of both sitemaps at 390 and 1280 px, light and dark. It compares what each page shows as data, not pixels:
title, visible text, element positions, widths, colors and fonts, accessible names, picture addresses, the page's color
values and its height. What an embedded frame shows is not read. Two differences are expected and do not count: the
footer's «Τελευταία ενημέρωση» month and the year after ©. A page that does not load counts as a difference. Both here
and in the live re-check, only a GET to the two compared sites' own hosts leaves the browser: no form, beacon or
analytics call is sent and no third party (maps, videos) is asked.

**A difference before sending.** Nothing is sent. Upgrade engine… («Αναβάθμιση μηχανής…») shows Page differences
(«Διαφορές σελίδων»): each differing view with its pictures Before («Πριν») and After («Μετά»), Cancel («Άκυρο»; it has
the focus and sends nothing) and Accept these differences («Αποδοχή αυτών των διαφορών»). Look at
every pair; accept only differences the engine change is meant to make, else cancel and fix the engine. An acceptance
names a hash of the engine commit and the differing views: the next run builds and compares again, and goes on only if
the hash is the same. In Upgrade all… («Αναβάθμιση όλων…») such a site's line is differs («διαφέρει») with «Βρέθηκαν διαφορές σε σελίδες και
δεν στάλθηκε τίποτα.» and the run stops by itself; upgrade the site from its own menu, which shows the pictures.

**Activity log… («Αρχείο ενεργειών…»)** has one line per compare: «Σύγκριση σελίδων: … προβολές ίδιες.», «Βρέθηκαν
διαφορές σε … προβολές σελίδων· δεν στάλθηκε τίποτα.», or «Αποδεχτήκατε τις διαφορές σελίδων: …» naming each accepted
view. The live re-check writes its own lines, each starting «Έλεγχος σελίδων μετά τη δημοσίευση:»: one when it starts
comparing, then «… και οι N προβολές είναι ίδιες με τη δοκιμασμένη κατασκευή.», or, when live pages differ, «Η
αναβάθμιση στάλθηκε· ο δημοσιευμένος ιστότοπος διαφέρει από τη δοκιμασμένη κατασκευή (σελίδες με διαφορές: …).», or
«… δεν έγινε, γιατί …» with the reason (audit action `live pages not compared: <reason>`: `not_online`,
`build_failed`, `no_kept_build`, `no_browser`, `no_address`, `site_changed`, `replaced`, `editor_closed`, `error`).
Every re-check the editor was asked for ends in one of these lines; none ends silently.

**Live re-check.** After an Upgrade engine… («Αναβάθμιση μηχανής…») from a site's own menu, the editor waits until the pushed commit is
online (15 minutes at most) and compares every live page, asked past the cache, with the build it sent. The result goes to
`site.json` (`github.liveCompare`, and `verifiedLive` in `github.engineHistory`). A difference adds a row under
Need attention («Χρειάζονται προσοχή») saying how many views differ, with Pictures… («Εικόνες…», to look at only).
Right after a rollout Cloudflare's edge may still answer with the earlier commit now and then: before and after the
compare the editor asks `/build-info.json` up to 3 times, 30 seconds apart, and gives up as `site_changed` only when
the pushed commit is never seen, or when the site's record shows a later push or rollback. An acceptance of
differences re-checks the live pages against the accepted build. It runs only while the editor is open; a re-check
the editor was asked for and never ended (the editor was closed) is noted in `data/compare/<slug>/live/pending-<commit>.json`,
and the next dashboard load writes its «… δεν έγινε, γιατί ο επεξεργαστής έκλεισε …» line and removes the kept build,
unless the stored Upgrade all… («Αναβάθμιση όλων…») run still waits for that sample site's push: the resumed run compares it.
If it did not run, the engine stays unchecked (`verifiedLive: null`). Upgrade all…
(«Αναβάθμιση όλων…») runs it for each sample site it sends, too, and once that site is online waits for the result before
it decides the next step: a live difference marks the line published site differs («διαφέρει ο δημοσιευμένος ιστότοπος») and stops the run; a
compare that could not run is said on the line. The editor compares one site's live pages at a time, and each keeps its
upgraded build on the disk until its own check ends. While a site's live pages are being compared, a new upgrade of that site is refused as `busy`
(the check reads the folder a new compare would empty); try again when it has ended.

**Going back.** Row «⋯» → Go back to the previous engine… («Επαναφορά προηγούμενης μηχανής…») makes the site's tree again with the newest earlier engine
whose live pages passed the re-check (the engine a site ran before its first recorded upgrade counts as passed), keeps the
content as it is now, builds it here and pushes it as a new commit on `main` (never a forced push). It does not compare
pages. Unlike an upgrade it does not ask that the engine folder be clean, on `main`, equal to GitHub or passed by CI,
since a broken newest engine is when the way back is needed: only the earlier commit must be in the engine folder, and
the build here is the check. An engine the site went back from is not offered again (`rolledBack` in `engineHistory`). An engine whose live
pages differed, or were never checked, is never offered. For the last published version at Cloudflare, without an engine
change, see §2a.

**Time limit.** The compare's browser is stopped after 10 minutes plus 30 s for each view (`compareTimeoutMs`; 90 minutes
for 160 views, more than four times the compare time measured below) and the upgrade then sends nothing. The 30 s allow
for a site where every view differs (a differing view takes about 18 s: four showings and two full-page pictures).

Page compare (RS-UPG-SAFE, measured 2026-11-28): 22.3 min and 444 MB per site of dr-deigmatias' size (160 views)

How it was measured: two local copies of the dr-deigmatias repository with no push remote, one as its `main` and one
upgraded to this engine's `main`, on this PC (i5-9600K, 6 cores, NVMe) while it was also in other use (another heavy job
ran during the first two minutes), so read it as the high side. The two builds took 69 s and 87 s, the compare of 40 pages
x 2 widths x light and dark 19.6 min; all 160 views were identical. The compare cannot be much shorter: its 1.2 s wait
before each of the 320 page reads is 6.4 min alone, so a site of this size takes over 10 minutes. The disk, all of it
under `data/compare/<slug>/`: the two built `out/` folders (121 MB each) and the present site's folder (201 MB); no
pictures, as nothing differed (each differing view adds two full-page PNGs).
