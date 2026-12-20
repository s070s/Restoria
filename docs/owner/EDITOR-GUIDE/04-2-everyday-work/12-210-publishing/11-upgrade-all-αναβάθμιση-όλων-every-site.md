# Upgrade all… («Αναβάθμιση όλων…») (every site)

The numbered steps, also for a site that stops on differences and for going back, are in
[Upgrade engine… (one site), «Upgrade all sites»](10-upgrade-engine-αναβάθμιση-μηχανής-one-site.md#upgrade-all-sites).
This page says how the run works.

- Open Upgrade all… («Αναβάθμιση όλων…»): it checks every site first and lists what would change on each, one line per
  site. A site that «χρειάζεται επιβεβαίωση» or «κάτι από εσάς» is upgraded later from its own menu; attached sites are
  upgraded only from their own menu.
- It upgrades the sites one at a time, with a short pause between sites. First the first three (sites whose last publish
  was a test come first); the rest wait until those are online. At most five build at once.
- It compares the pages of a **sample** of the sites, not of every site: the first three, one for each different layout or
  look, and a few at random. For each of those this computer builds the site as it is now and as upgraded before sending
  it and compares every page, so it takes many minutes (about 22 for a site of dr-deigmatias' size; Chrome or Edge
  needed). The other sites are sent without a comparison; Cloudflare's own build still checks each of them. When the
  check ends, the window says how many sites will be compared and each line says which; afterwards each line says
  whether its pages were compared.
- A compared site whose pages differ shows differs («διαφέρει»): nothing of it is sent and the run **stops** so that you
  can look.
- Each upgraded site is followed until its live site shows the new version («αναβαθμίστηκε και είναι δημοσιευμένος»,
  upgraded and published). For a compared site the run then compares the live pages with the build it sent and waits for
  the result; if they differ, the line shows published site differs («διαφέρει ο δημοσιευμένος ιστότοπος») and the run stops.
- A site sent without a comparison does not count as checked: Go back to the previous engine… («Επαναφορά προηγούμενης
  μηχανής…») never returns to the version it got this way. From it you can go back to the newest earlier version that
  was checked, if there is one.
- While it runs, a thin bar under the window's first line shows the share of sites that are done; it ends full and green
  after a clean run, and amber when something needs a look.
- It runs by itself inside the editor: you may close its window (hundreds of sites take hours); a box in the corner then
  shows what it does now (see The progress box), and Details («Λεπτομέρειες») or Upgrade all… («Αναβάθμιση όλων…») again
  shows where it stands. Only the editor itself must stay open. If GitHub asks to slow down (its request limit), it waits
  and goes on by itself.

> **If it goes wrong:** if a site's build fails, or it does not show the new version in time, or its new version does
> not build on this computer, the upgrade **stops by itself**: the red sentence says so and the site's line gives the
> reason. Open that site's Publish status… («Κατάσταση δημοσίευσης…»), fix the cause, then press **Continue («Συνέχεια»)**.
> **Stop after the current site («Διακοπή μετά τον τρέχοντα ιστότοπο»)** stops it; the site in progress finishes first.
> The progress is kept on this computer: after the editor restarts, open Upgrade all… («Αναβάθμιση όλων…») again and
> press Continue («Συνέχεια»). **New check («Νέος έλεγχος»)** starts over (needed when the engine changed meanwhile).
