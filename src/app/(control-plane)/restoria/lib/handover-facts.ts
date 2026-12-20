/**
 * The facts «Οδηγός παράδοσης…» is built from (`handover.ts`, plan 36 task 6), read from disk only: the site's
 * `deploy` block, its `handoff` block and three fields of its document. No provider is asked here; the dialog adds
 * the live badge of «Κατάσταση δημοσίευσης…» itself. Server only.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { primaryAddress } from "../publish/live-build-info";
import { EMPTY_ACCOUNTS, type ClientAccounts } from "./client-accounts";
import { readSiteHandoverClient, readSiteRecordedSteps, siteClientAccounts } from "./clients";
import { secretsStatus } from "../publish/secrets";
import { isProvisioned } from "./deploy-settings";
import { readFleetLastReport } from "./fleet-last-report";
import type { HandoverFacts } from "./handover";
import type { HandoverPackFacts } from "./handover-pack";
import { readSiteHandoverFacts } from "./handover-site-facts";
import { listingFacts } from "./listing-kit";
import { moveHandoffAccountsToRecord } from "./handoff-accounts";
import { SiteError } from "./site-error";
import { controlPlaneDataDir } from "@/lib/data-dir";
import { MANUALS } from "@/lib/docs-map";
import { effectiveSiteName } from "@/lib/derived-identity";
import { ui } from "@/lib/ui-text";
import { turnstileNeededHosts } from "./turnstile-hosts";
import { assertWritableSite, engineRoot, readSite, readSiteDeploy, updateSiteDeploy, validateSiteSlug } from "./sites";

const LINKED_SITE = "Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο· ο οδηγός παράδοσης αφορά ιστότοπους που δημοσιεύει ο επεξεργαστής.";

/**
 * The site's «Λογαριασμοί»: its «Πελάτες» client's, the one place they are written; empty when he has none. An older
 * site that still holds them in `site.json` (`handoff.accounts`) moves them into the record first.
 */
function readSiteAccounts(slug: string): ClientAccounts {
  moveHandoffAccountsToRecord(slug);
  return siteClientAccounts(slug) ?? EMPTY_ACCOUNTS;
}

/** The last fleet-health report cut down to `slug`: the guide never carries the other clients' sites. */
function siteFleetReport(slug: string): NonNullable<HandoverFacts["fleetReport"]> {
  const report = readFleetLastReport(controlPlaneDataDir());
  const github = readSiteDeploy(slug)?.github;
  const publishedAt = github?.lastPublishedAt ?? null;
  const recordedSha = github?.lastPublishedSha ?? null;
  return { slug, report: report && { ...report, sites: report.sites.filter((site) => site.slug === slug) }, publishedAt, recordedSha };
}

export async function readHandoverFacts(slug: string): Promise<HandoverFacts> {
  validateSiteSlug(slug);
  const site = readSite(slug);
  if (site.readOnly) throw new SiteError("read_only", 403, LINKED_SITE);
  // «έγινε» once the Cloudflare login is written: the account every other one hangs on.
  const client = readSiteHandoverClient(slug);
  const siteFacts = readSiteHandoverFacts(slug, readSiteAccounts(slug).cloudflare.login !== "", site);
  return {
    ...siteFacts,
    // The listing kit's facts (RS-ONBOARD-06): the content's own, the domain the site has or is meant to have.
    listing: listingFacts({ name: effectiveSiteName(site.content), domain: siteFacts.attachedDomain ?? siteFacts.plannedDomain, contact: site.content.contact }),
    clientId: client.clientId,
    // The steps ticked on the client's record (the lawyer and mail steps, the last live «Έλεγχος online»), and his hand-over.
    recorded: readSiteRecordedSteps(slug),
    handedOver: client.handedOver,
    activeClient: client.hasActiveClient,
    // Not secret: the settings' check read it from Cloudflare (`GET /user`), for the Doctor's message.
    developerEmail: (await secretsStatus()).cloudflareEmail ?? null,
    fleetReport: siteFleetReport(slug),
  };
}

const NO_ADDRESS_YET = "Ο ιστότοπος δεν έχει ακόμη διεύθυνση (δεν δημοσιεύτηκε και δεν έχει τομέα), οπότε δεν υπάρχει τι να επιβεβαιωθεί για το Turnstile.";

/**
 * The Owner's tick of the guide's Turnstile step (RS-TURNSTILE-HANDOVER): records the addresses the site has now
 * (`turnstileNeededHosts`) as the ones its widget lists and its Worker's secret serves, or clears the record. Nothing is
 * read from Cloudflare or a secret file. Returns the stored hostnames; `not_provisioned` 409 when there is no address.
 */
export function setTurnstileConfirmed(slug: string, confirmed: boolean): string[] {
  validateSiteSlug(slug);
  assertWritableSite(slug);
  const needed = turnstileNeededHosts(readSiteDeploy(slug));
  if (confirmed && needed.length === 0) throw new SiteError("not_provisioned", 409, ui(NO_ADDRESS_YET));
  const hosts = confirmed ? needed : [];
  updateSiteDeploy(slug, { turnstileHosts: hosts });
  return hosts;
}

const NOT_PUBLISHED = "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη· το «Πακέτο παράδοσης» φτιάχνεται μετά την πρώτη δημοσίευση.";
/** An attached site whose Cloudflare account the key cannot reach (plan 56): the pack names that account. */
const PACK_NEEDS_ACCOUNT =
  "Το «Πακέτο παράδοσης» γράφει τον λογαριασμό Cloudflare του ιστότοπου, που το κλειδί των «Ρυθμίσεων δημοσίευσης…» δεν βλέπει. Δώστε πρόσβαση στο κλειδί και επιλέξτε «Κατάσταση δημοσίευσης…» για νέο έλεγχο.";

/** What «Πακέτο παράδοσης» names about site `slug` (todo p06-11); `not_provisioned` 409 before its first publish. */
export function readHandoverPackFacts(slug: string, date: string): HandoverPackFacts {
  validateSiteSlug(slug);
  const site = readSite(slug);
  if (site.readOnly) throw new SiteError("read_only", 403, LINKED_SITE);
  const deploy = readSiteDeploy(slug);
  if (isProvisioned(deploy) && deploy?.mode === "attached" && !deploy.cloudflare) throw new SiteError("not_provisioned", 409, ui(PACK_NEEDS_ACCOUNT));
  if (!isProvisioned(deploy) || !deploy?.url || !deploy.cloudflare) throw new SiteError("not_provisioned", 409, NOT_PUBLISHED);
  return {
    displayName: site.meta.displayName,
    url: primaryAddress(deploy) ?? deploy.url,
    domain: deploy.domain,
    accountId: deploy.cloudflare.accountId,
    workerName: deploy.cloudflare.workerName ?? null,
    repo: deploy.github?.repo ?? null,
    newsletter: site.content.integrations.brevo.listId !== null,
    date,
    accounts: readSiteAccounts(slug),
  };
}

/** The text of the Doctor's guide (`MANUALS.doctorGuide`) in the engine checkout the editor runs from; the pack carries it after its account sheet, byte for byte. */
export function readDoctorGuide(): string {
  return readFileSync(join(engineRoot(), MANUALS.doctorGuide), "utf8");
}
