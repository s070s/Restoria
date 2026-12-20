/**
 * What the dashboard and the editor show about publishing without calling Cloudflare or GitHub (plan 35, WP7): each
 * site's `deploy` block (`site.json`) cut to `SitePublishInfo`, and the settings' status (no token). Server only:
 * it reads the disk. The page hands the first overview to the dashboard; `GET /restoria/api/publish-overview`
 * gives it again after every action.
 */
import { backupProblem, backupTechnician } from "../publish/backup-queue";
import { readDiskStatus } from "../publish/disk-budget";
import { liveAddresses } from "../publish/live-build-info";
import { secretsStatus } from "../publish/secrets";
import { attachedOperationProblem, isProvisioned, previousVerifiedEngine, type SiteDeploy } from "./deploy-settings";
import { UNPUBLISHED_INFO, type PublishOverview, type SitePublishInfo } from "./publish-copy";
import { SiteError } from "./site-error";
import { listSites, readSiteDeployAndHandoff, validateSiteSlug, type SiteSummary } from "./sites";

const GITHUB_WEB = "https://github.com";

/** The UI's view of one `deploy` block (`null` = never set up). */
export function publishInfoOf(deploy: SiteDeploy | null): SitePublishInfo {
  if (!deploy) return UNPUBLISHED_INFO;
  const github = deploy.github;
  const cloudflare = deploy.cloudflare;
  const previousEngine = previousVerifiedEngine(deploy);
  return {
    // The same rule as the operations' `requireProvisioned`: the first publish finished.
    provisioned: isProvisioned(deploy),
    accountId: cloudflare?.accountId ?? null,
    // The address people open: the connected domain, else workers.dev (which is turned off once the domain works).
    url: liveAddresses(deploy)[0] ?? null,
    repoUrl: github ? `${GITHUB_WEB}/${github.repo}` : null,
    offline: deploy.offline,
    publishedRevision: github?.publishedRevision ?? null,
    lastBackupAt: github?.lastBackupAt ?? null,
    backupProblem: null,
    backupTechnician: null,
    test: deploy.test,
    // For «Πελάτες» (plan 39 task 6): the Worker and the last publish, only when known.
    ...(cloudflare?.workerName ? { workerName: cloudflare.workerName } : {}),
    ...(github?.lastPublishedAt ? { lastPublishedAt: github.lastPublishedAt } : {}),
    // The spam check needs it (UXF2-B5-C): absent while no domain is connected.
    ...(deploy.domain ? { domain: deploy.domain } : {}),
    // «Επαναφορά προηγούμενης μηχανής…» is offered only when there is an engine to go back to.
    ...(previousEngine ? { previousEngine: previousEngine.engineSha } : {}),
    // «Χρειάζονται προσοχή» (RS-UPG-SAFE): the last live compare after an upgrade found differences.
    ...(github?.liveCompare && !github.liveCompare.identical ? { liveDiffering: github.liveCompare.differing } : {}),
    ...(deploy.mode === "attached"
      ? {
          attached: true,
          cloudflareProblem: attachedOperationProblem(deploy, "rollback"),
          upgradeProblem: attachedOperationProblem(deploy, "upgrade"),
        }
      : {}),
  };
}

/**
 * One site's info, with why its backup is failing and the account its client preset named (plan 36 task 6); a site
 * that cannot be read (or is linked) counts as never set up.
 */
export function readSitePublishInfo(slug: string): SitePublishInfo {
  try {
    // One read of site.json per site: the dashboard asks this for every site it lists.
    const { deploy, handoff } = readSiteDeployAndHandoff(slug);
    const problem = backupProblem(slug);
    const info = { ...publishInfoOf(deploy), backupProblem: problem, backupTechnician: problem === null ? null : backupTechnician(slug) };
    return handoff.fromPreset ? { ...info, suggestedAccountId: handoff.accountId } : info;
  } catch (err) {
    if (err instanceof SiteError) return UNPUBLISHED_INFO;
    throw err;
  }
}

/** One site's info (a valid folder name) and the settings' status: what the editor reads after an operation. */
export async function readSiteOverview(slug: string): Promise<PublishOverview> {
  validateSiteSlug(slug);
  return { settings: await secretsStatus(), sites: { [slug]: readSitePublishInfo(slug) }, disk: readDiskStatus() };
}

/**
 * The sites as the overview after an action needs them: listed through `listSites`, whose memory re-reads only the
 * folders that changed (audit 37 L-3), but never counted `broken` — a document that no longer parses does not hide
 * the publishing facts, which live in `site.json`.
 */
function listedForOverview(): Pick<SiteSummary, "slug" | "readOnly" | "broken">[] {
  return listSites().map((site) => ({ slug: site.slug, readOnly: site.readOnly, broken: null }));
}

/**
 * Every site's info and the settings' status. The dashboard passes the sites it has just listed; after an action the
 * route lists them again (`listedForOverview`).
 */
export async function readPublishOverview(sites: readonly Pick<SiteSummary, "slug" | "readOnly" | "broken">[] = listedForOverview()): Promise<PublishOverview> {
  const entries = sites.map((site): [string, SitePublishInfo] => [
    site.slug,
    site.broken || site.readOnly ? UNPUBLISHED_INFO : readSitePublishInfo(site.slug),
  ]);
  return { settings: await secretsStatus(), sites: Object.fromEntries(entries), disk: readDiskStatus() };
}
