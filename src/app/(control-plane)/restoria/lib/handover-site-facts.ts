/**
 * The facts «Οδηγός παράδοσης…» is built from that one site's files hold (`HandoverFacts`, `handover.ts`): its `deploy`
 * block, its `handoff` block and three fields of its document. Read from disk only, no provider is asked and no
 * secret is read, so «Πελάτες» can also use them (`client-site-state.ts`). Server only.
 */
import { primaryAddress } from "../publish/live-build-info";
import { isProvisioned } from "./deploy-settings";
import { missingLegalDetails, type HandoverFacts } from "./handover";
import { shownFullAddress } from "@/lib/address";
import { missingCount } from "./missing-copy";
import { siteMissing } from "../publish/site-checks";
import { isFormPlaced } from "@/lib/form-placed";
import { isNewsletterShown } from "@/lib/newsletter-setup";
import { turnstileHostsOf } from "./turnstile-hosts";
import { readSite, readSiteDeployAndHandoff } from "./sites";

/** What the guide shows about the site's own files; the editor's Cloudflare e-mail (`developerEmail`) is read apart. */
export type SiteHandoverFacts = Omit<HandoverFacts, "developerEmail">;

/** How many fields stop a real publish now, from the site's files alone; `undefined` when they cannot be read (the step then claims nothing). */
function blockingCountOf(slug: string): number | undefined {
  try {
    return missingCount(siteMissing(slug));
  } catch {
    return undefined;
  }
}

/**
 * The guide's facts of site `slug`, from its files. `accountsRecorded`: the client's «Λογαριασμοί» have the Cloudflare
 * login written (they live on his «Πελάτες» record, not in the site). `site` is the site when the caller has read it.
 */
export function readSiteHandoverFacts(slug: string, accountsRecorded: boolean, site: Pick<ReturnType<typeof readSite>, "content"> = readSite(slug)): SiteHandoverFacts {
  // One read of `site.json`, kept until the file changes (the dashboard and the client list ask for every site).
  const { deploy, handoff } = readSiteDeployAndHandoff(slug);
  const identity = site.content.identity;
  const legalMissing = missingLegalDetails(identity.legal, shownFullAddress(site.content.contact.address));
  return {
    provisioned: isProvisioned(deploy),
    accountId: deploy?.cloudflare?.accountId ?? handoff.accountId,
    url: deploy ? primaryAddress(deploy) : null,
    test: deploy?.test === true,
    attachedDomain: deploy?.domain ?? null,
    plannedDomain: identity.domain ?? handoff.domain,
    fromPreset: handoff.fromPreset,
    unfilled: handoff.unfilled,
    noindex: identity.noindex !== false,
    // «έγινε» only when every required detail is there: a lone ΑΦΜ is not the footer the law asks for.
    legalDetails: legalMissing.length === 0,
    legalMissing,
    accountsRecorded,
    blockingCount: blockingCountOf(slug),
    turnstile: { required: isNewsletterShown(site.content) || isFormPlaced(site.content), ...turnstileHostsOf(deploy) },
  };
}
