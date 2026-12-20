/**
 * The live checks of «Οδηγός παράδοσης…» (plan 62 Phase 3): for a site with an attached domain, whether «Always Use
 * HTTPS» is on, whether workers.dev is off (now and in `wrangler.jsonc`) and whether a Google Search Console TXT
 * record answers in public DNS. Read-only: the HTTPS and workers.dev answers come from the plan (GET calls only) of
 * «Σύνδεση τομέα…» (`connectSiteDomain` without a confirmation), the TXT from Cloudflare's public resolver. Anything
 * that cannot be read answers `null`, so the guide waits instead of claiming a step. Server only.
 *
 * Also the link-preview check of «Προεπισκόπηση συνδέσμου» (RS-ONBOARD-06): the live home page's Open Graph tags and
 * share image, GET calls to the site's own addresses only (`publish/link-preview-check.ts`).
 */
import { appendAuditSafely } from "../publish/audit";
import { auditAction } from "../publish/audit-actions";
import { checkLinkPreview } from "../publish/link-preview-check";
import { liveAddresses } from "../publish/live-build-info";
import type { OperationDeps } from "../publish/operation-base";
import { readPublicTxt } from "../publish/public-dns";
import { connectSiteDomain } from "../publish/site-domain";
import type { StepReport } from "../publish/types";
import type { HandoverChecks, LinkPreviewCheck } from "./handover";
import { SiteError } from "./site-error";
import { readSite, readSiteDeploy, validateSiteSlug } from "./sites";
import { ui } from "@/lib/ui-text";

/** What a Search Console «Domain» property asks to put in DNS. */
const GOOGLE_VERIFICATION_PREFIX = "google-site-verification=";

export const NOTHING_CHECKED: HandoverChecks = { https: null, workersDevOff: null, googleTxt: null };

/** A step of «Σύνδεση τομέα…» that is already in place (`exists`, or `done` in a finished run). */
function stepInPlace(steps: readonly StepReport[], id: string): boolean {
  const state = steps.find((step) => step.id === id)?.state;
  return state === "exists" || state === "done";
}

/**
 * The checks from the domain plan's steps (D6 HTTPS, D7 workers.dev now, D8 workers.dev in `wrangler.jsonc`) and the
 * domain's public TXT values; `null` for either source that could not be read.
 */
export function checksFromDomainPlan(steps: readonly StepReport[] | null, txtValues: readonly string[] | null): HandoverChecks {
  return {
    https: steps ? stepInPlace(steps, "D6") : null,
    workersDevOff: steps ? stepInPlace(steps, "D7") && stepInPlace(steps, "D8") : null,
    googleTxt: txtValues ? txtValues.some((value) => value.startsWith(GOOGLE_VERIFICATION_PREFIX)) : null,
  };
}

/** The plan of «Σύνδεση τομέα…» for the attached domain (GET calls only), or `null` when it could not be made. */
async function domainPlanSteps(slug: string, domain: string, deps: OperationDeps): Promise<StepReport[] | null> {
  try {
    const answer = await connectSiteDomain(slug, { domain }, deps);
    return answer.kind === "plan" ? [...answer.plan.steps] : null;
  } catch {
    // No key, another operation holding the site, Cloudflare unreachable: the steps wait, nothing is claimed.
    return null;
  }
}

async function publicTxt(domain: string, deps: OperationDeps): Promise<string[] | null> {
  try {
    return await readPublicTxt(deps.fetch, domain);
  } catch {
    return null;
  }
}

/** The live checks of site `slug`; nothing is asked before a domain is attached. */
export async function readHandoverChecks(slug: string, deps: OperationDeps): Promise<HandoverChecks> {
  validateSiteSlug(slug);
  const domain = readSiteDeploy(slug)?.domain ?? null;
  if (!domain) return NOTHING_CHECKED;
  const [steps, txtValues] = await Promise.all([domainPlanSteps(slug, domain, deps), publicTxt(domain, deps)]);
  return checksFromDomainPlan(steps, txtValues);
}

/** The sentence of «Έλεγχος παράδοσης» (`handover-verify.ts`) for a site linked to a separate repository. */
const LINKED_SITE = "Ο ιστότοπος είναι συνδεδεμένος με ξεχωριστό αποθετήριο· ο έλεγχος παράδοσης αφορά ιστότοπους που δημοσιεύει ο επεξεργαστής.";

/** The link preview of site `slug`'s live home page; «δεν διαβάστηκε» before it has an address. The GETs go to the site's audit log. */
export async function readLinkPreview(slug: string, deps: Pick<OperationDeps, "fetch">): Promise<LinkPreviewCheck> {
  validateSiteSlug(slug);
  if (readSite(slug).readOnly) throw new SiteError("read_only", 403, ui(LINKED_SITE));
  const deploy = readSiteDeploy(slug);
  const result = await checkLinkPreview(deps.fetch, deploy ? liveAddresses(deploy) : []);
  appendAuditSafely(slug, { operation: "status", action: auditAction.linkPreviewRead(), ok: result.state === "pass", detail: result.state });
  return result;
}
