/**
 * A prospect's sample site (plan 39 task 6, `prospect-sample.ts`): the folder `prospect-<name>`, named «Δείγμα — <name>».
 * It is throwaway and can be made again from the prospect's details («Δείγμα ιστότοπου»), so the GitHub backup skips
 * it (plan 40, `publish/backup.ts`) — until it is published: then it is the client's real site and is backed up.
 * One home for the two names that mark a sample, shared by the sample maker and the backup.
 */
import { isProvisioned, type SiteDeploy } from "./deploy-settings";

/** The folder name of every sample site starts so (`prospectSlug`). */
export const PROSPECT_SLUG_PREFIX = "prospect-";
/** Every sample site is named so; a folder of that name that is not called so is someone else's site, never replaced. */
export const SAMPLE_NAME_PREFIX = "Δείγμα — "; // ui-text-keep: stored in the site name, so it must not change with the editor language

/** What tells a sample site: its folder name and its name. */
export interface SiteNames {
  readonly slug: string;
  readonly displayName: string;
}

/** A site the sample maker made: by its folder name and its name (renaming it makes it an ordinary site). */
export function isSampleSite(site: SiteNames): boolean {
  return site.slug.startsWith(PROSPECT_SLUG_PREFIX) && site.displayName.startsWith(SAMPLE_NAME_PREFIX);
}

/** A sample that was never published (`isProvisioned`): the one the backup leaves out. `deploy` is the site's `deploy` block. */
export function isThrowawaySample(site: SiteNames, deploy: SiteDeploy | null): boolean {
  return isSampleSite(site) && !isProvisioned(deploy);
}
