# 2f-bis. Disk space and the cleanup of `data/repos/`

**Symptom:** the dashboard shows a red line «Ο ελεύθερος χώρος του δίσκου είναι μόνο … GB, κάτω από το όριο των 20 GB…» (RS-SCALE-06).

The line shows when the drive of `data` has under 20 GB free: a wave of 3 builds (1.2 GB), 100 new sites (13 GB) and the
working copies of about 40 sites that wait for their upgrade in a «Αναβάθμιση όλων…» run (0.14 GB each) add up to 20 GB
(DEVELOPER-GUIDE §9). A typical site takes about 126 MB for good
(its folder `data/sites/<slug>` and its backup history `data/repos/<slug>.backup.git`), so 2,000 sites take about 246 GB (measured
2026-11-19; before this change a site also kept a 173 MB working copy and, after an upgrade build, a 109 MB build cache: about 300 MB).

1. **The editor cleans by itself.** After a publish or an upgrade that finished, and after a check in «Αναβάθμιση όλων…» that
   finds nothing to upgrade, the site's working copy `data/repos/<slug>/` is removed; when the red line shows, every idle site's
   copy is removed at the next dashboard refresh (also those of sites that wait for their upgrade in a run: it clones them again).
   Nothing to do.
2. **Never delete by hand** `data/sites/<slug>` (the editor's own copy of the site) or `data/repos/<slug>.backup.git` (it may hold a
   backup GitHub does not have yet). A working copy `data/repos/<slug>/` may be deleted by hand only when `git status --short`,
   `git stash list` and `git log --branches --not --remotes` in it print nothing; the editor keeps by itself any copy with a
   changed file, a stash or a commit GitHub does not have, and any site whose publish or upgrade is running.
3. If the line stays after the cleanup, the disk is full of other things: free space on the drive, or move `data` to another drive
   (`RESTORIA_SITES_DIR`, `RESTORIA_REPOS_DIR`; see DEVELOPER-GUIDE §9).
   You should now see: the red line is gone after the dashboard is refreshed.

The next publish or upgrade of a site clones its working copy again (a shallow clone, seconds to a minute for a site with many photos).
