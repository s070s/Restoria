/**
 * The work of «Παράδοση ιστότοπου» (`lib/workflow-handover.ts`): the parts run as they do alone, and a part whose plan
 * needs an earlier part's result (a domain, a zone) is checked when its turn comes. The Doctor's-account step is skipped
 * once a site made in this editor has a Cloudflare account (its Worker lives only in the Doctor's account, ACCESS-MODEL
 * §0a; live run 2026-12-10 asked for it anyway); the attached-site step is skipped for a site made in this editor;
 * «Σύνδεση τομέα» is accepted once the site's domain is a zone on Cloudflare.
 */
import { ui } from "@/lib/ui-text";
import { readSite, readSiteDeploy } from "../lib/sites";
import { HANDOVER_ATTACHED_STEP, HANDOVER_CONNECT_DOMAIN_STEP, HANDOVER_DOCTOR_ACCOUNT_STEP, SITE_HANDOVER } from "../lib/workflow-handover";
import { SiteError } from "../lib/site-error";
import { BREVO_NEWSLETTER_IMPL } from "./workflow-brevo-newsletter-impl";
import { BUILD_ALERT_IMPL } from "./workflow-build-alert-impl";
import { composeImplementation } from "./workflow-compose-impl";
import { DOMAIN_DKIM_IMPL } from "./workflow-domain-dkim-impl";
import { DOMAIN_EMAIL_IMPL } from "./workflow-domain-email-impl";
import { DOMAIN_NAMESERVERS_IMPL } from "./workflow-domain-nameservers-impl";
import { GOOGLE_CHECKS_IMPL } from "./workflow-google-impl";
import { CLINIC_LISTINGS_IMPL } from "./workflow-listings-impl";
import type { WorkflowImplementation, WorkflowStepHandler } from "./workflow-runner";
import { SITE_BUILD_KEY_IMPL } from "./workflow-site-build-key-impl";
import { requireSiteDomainZone } from "./workflow-site-domain";
import { siteSlugOf } from "./workflow-site";
import { TURNSTILE_HOSTS_IMPL } from "./workflow-turnstile-hosts-impl";
import { ZONE_PUBLIC_IMPL } from "./workflow-zone-public-impl";

/** A site made here is published only into the Doctor's own account, so its account id proves that account exists. */
const DOCTOR_ACCOUNT: WorkflowStepHandler = {
  plan: async (ctx) => {
    const slug = siteSlugOf(ctx.accountKey);
    const accountId = readSiteDeploy(slug)?.cloudflare?.accountId;
    const attached = readSite(slug).meta.source.kind === "attached";
    if (attached || !accountId) return { state: "needs_you" };
    return { state: "exists", detail: ui("Ο ιστότοπος είναι ήδη στον λογαριασμό Cloudflare του γιατρού ({account}).", { account: accountId }) };
  },
};

/** Only a site joined from a folder («Επεξεργασία εδώ…») was built elsewhere and has to move. */
const ATTACHED_SITE: WorkflowStepHandler = {
  plan: async (ctx) => {
    const attached = readSite(siteSlugOf(ctx.accountKey)).meta.source.kind === "attached";
    return attached ? { state: "needs_you" } : { state: "skipped", detail: ui("Ο ιστότοπος φτιάχτηκε σε αυτόν τον επεξεργαστή· δεν χρειάζεται μεταφορά.") };
  },
};

const CONNECT_DOMAIN: WorkflowStepHandler = {
  plan: async () => ({ state: "needs_you" }),
  check: async (ctx) => {
    try {
      const { domain } = await requireSiteDomainZone(ctx);
      return { ok: true, detail: ui("Ο τομέας {domain} είναι στο Cloudflare.", { domain }) };
    } catch (err) {
      // The refusal is the answer the Owner needs («δεν έχει τομέα», «δεν είναι ακόμη στο Cloudflare»).
      if (err instanceof SiteError) return { ok: false, detail: err.message };
      throw err;
    }
  },
};

export const SITE_HANDOVER_IMPL: WorkflowImplementation = composeImplementation(
  SITE_HANDOVER,
  [
    { stepId: HANDOVER_DOCTOR_ACCOUNT_STEP, handler: DOCTOR_ACCOUNT },
    { stepId: HANDOVER_ATTACHED_STEP, handler: ATTACHED_SITE },
    { prefix: "build", impl: SITE_BUILD_KEY_IMPL },
    { stepId: HANDOVER_CONNECT_DOMAIN_STEP, handler: CONNECT_DOMAIN },
    { prefix: "dkim", impl: DOMAIN_DKIM_IMPL },
    { prefix: "ns", impl: DOMAIN_NAMESERVERS_IMPL },
    { prefix: "brevo", impl: BREVO_NEWSLETTER_IMPL },
    { prefix: "turnstile", impl: TURNSTILE_HOSTS_IMPL },
    { prefix: "email", impl: DOMAIN_EMAIL_IMPL },
    { prefix: "public", impl: ZONE_PUBLIC_IMPL },
    { prefix: "google", impl: GOOGLE_CHECKS_IMPL },
    { prefix: "listings", impl: CLINIC_LISTINGS_IMPL },
    { prefix: "alert", impl: BUILD_ALERT_IMPL },
  ],
  { deferPlanErrors: true },
);
