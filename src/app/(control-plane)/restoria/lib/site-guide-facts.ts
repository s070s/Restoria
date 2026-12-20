/**
 * The facts «Οδηγός παράδοσης…» is built from, of each local site (`readSiteHandoverFacts`, disk only), kept in memory
 * while the site's files have the same stamp (`siteFilesStamp`). «Πίνακας παράδοσης» and the rows of «Πελάτες» both read
 * them here (UXF2-B12-A), so the two name the same next step and a site is read once per start, not once per screen.
 * Server only.
 */
import { lstatSync } from "node:fs";
import { join } from "node:path";
import { readSiteHandoverFacts, type SiteHandoverFacts } from "./handover-site-facts";
import { SiteError } from "./site-error";
import { isLinkedSite, readSite, readSiteDeployAndHandoff, siteDir, siteFilesStamp, visitSitesReadingAhead } from "./sites";

/** What a site's files give the guide: its facts and the time of its last deploy change (`null`: none yet). */
interface SiteGuideFacts {
  readonly facts: SiteHandoverFacts;
  readonly changedAt: string | null;
}

/** A site's guide facts as read with the stamp of its files; `guide` `null`: no guide (a linked repository or a broken site). */
interface KeptGuide {
  readonly stamp: string;
  readonly guide: SiteGuideFacts | null;
}

/** Each local site's last read, by folder name. */
const keptGuides = new Map<string, KeptGuide>();

/** Forget every kept read, as a restart does (`forgetKeptClientSiteFacts`, `forgetOnboardingFacts`, tests). */
export function forgetSiteGuideFacts(): void {
  keptGuides.clear();
}

/** The guide facts read from the site's files now, and whether that answer may be kept with the stamp. */
function readGuide(slug: string): { guide: SiteGuideFacts | null; keepable: boolean } {
  try {
    // A linked site (read-only) has no guide; its `site.json`, which the stamp covers, says so: its document is not opened.
    if (isLinkedSite(slug)) return { guide: null, keepable: true };
    const site = readSite(slug);
    // `accountsRecorded` is the client's own flag, laid over by the caller: the site's files do not hold it.
    const facts = readSiteHandoverFacts(slug, false, site);
    return { guide: { facts, changedAt: readSiteDeployAndHandoff(slug).deploy?.changedAt ?? null }, keepable: true };
  } catch (err) {
    // A site that is gone or broken has no guide. A failure of the disk itself (a file locked for a moment) says nothing
    // about the site, so it is not kept and the next read tries again.
    return { guide: null, keepable: err instanceof SiteError };
  }
}

/**
 * The site's files stamp (`siteFilesStamp`, `null`: no site) and the stamp of its media folder: the missing-fields count
 * in the facts also reads the media library, which `siteFilesStamp` (shared with other caches) does not cover.
 */
function guideStampOf(slug: string): string | null {
  const filesStamp = siteFilesStamp(slug);
  if (filesStamp === null) return null;
  try {
    const media = lstatSync(join(siteDir(slug), "content", "media"), { bigint: true });
    return `${filesStamp}|${media.ino}:${media.mtimeNs}:${media.ctimeNs}:${media.size}`;
  } catch {
    // No media folder (yet): a folder that appears later changes the stamp.
    return `${filesStamp}|-`;
  }
}

/** Site `slug`'s guide facts without the client's flag: the kept read while its files have the same stamp, else read now. */
function keptGuideOf(slug: string): SiteGuideFacts | null {
  // Taken before reading: a write landing during the read changes the stamp, so the next call reads again.
  const stamp = guideStampOf(slug);
  if (stamp === null) {
    keptGuides.delete(slug);
    return null;
  }
  const kept = keptGuides.get(slug);
  if (kept?.stamp === stamp) return kept.guide;
  const read = readGuide(slug);
  if (read.keepable) keptGuides.set(slug, { stamp, guide: read.guide });
  else keptGuides.delete(slug);
  return read.guide;
}

/**
 * Site `slug`'s guide facts for a client whose «Λογαριασμοί» have (`accountsRecorded`) or lack the Cloudflare login;
 * `null` when it is no editable, readable local site (gone, broken, linked to a repository, or no folder).
 */
export function readSiteGuideFacts(slug: string, accountsRecorded: boolean): SiteGuideFacts | null {
  if (slug === "") return null;
  const guide = keptGuideOf(slug);
  return guide && { facts: { ...guide.facts, accountsRecorded }, changedAt: guide.changedAt };
}

/**
 * The guide facts of every site in `slugs` ready in memory, many files at a time for the sites not kept yet: for the
 * first open of «Πελάτες» after a start, so `listClients` that follows reads no site.
 */
export async function prefetchSiteGuideFacts(slugs: readonly string[]): Promise<void> {
  const unread = slugs.filter((slug) => {
    const stamp = guideStampOf(slug);
    return stamp !== null && keptGuides.get(slug)?.stamp !== stamp;
  });
  await visitSitesReadingAhead(unread, (slug) => void keptGuideOf(slug));
}
