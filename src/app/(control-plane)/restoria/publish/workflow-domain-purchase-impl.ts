/**
 * The work of «Αγορά τομέα» (RS-AUTO-08-e, definition `lib/workflow-domain-purchase.ts`).
 * - The first step only names the site's domain (`defaultDomain`) and hands it on as the input `domain`.
 * - The purchase is the person's: this file never calls a registrar or Cloudflare.
 * - The last step asks the public resolver for the domain's NS records (`readPublicNameServers`, GET only): an answer with
 *   nameservers means the domain is bought; NXDOMAIN means not yet; no answer means the DNS could not be read.
 */
import { DOMAIN_PURCHASE } from "../lib/workflow-domain-purchase";
import { SiteError } from "../lib/site-error";
import { ui } from "@/lib/ui-text";
import { requireProvisioned } from "./operation-base";
import { readPublicNameServers } from "./public-dns";
import { defaultDomain } from "./site-domain";
import { siteSlugOf } from "./workflow-site";
import { NO_DOMAIN_SENTENCE } from "./workflow-site-domain";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

/** The DNS answer code of a name that is not registered. */
const NXDOMAIN = 3;

function siteDomainOf(ctx: WorkflowStepContext): string {
  const slug = siteSlugOf(ctx.accountKey);
  const domain = defaultDomain(slug, requireProvisioned(slug));
  if (!domain) throw new SiteError("invalid_request", 409, ui(NO_DOMAIN_SENTENCE), { field: "domain" });
  return domain;
}

export const DOMAIN_PURCHASE_IMPL: WorkflowImplementation = {
  definition: DOMAIN_PURCHASE,
  handlers: {
    domain: {
      async plan(ctx) {
        return { state: "will_create", detail: ui("Τομέας: {domain}", { domain: siteDomainOf(ctx) }) };
      },
      async run(ctx) {
        const domain = siteDomainOf(ctx);
        return { detail: ui("Τομέας: {domain}", { domain }), outputs: { domain } };
      },
    },
    exists: {
      async plan() {
        return { state: "will_create", detail: ui("Θα ελεγχθεί στο δημόσιο DNS αν ο τομέας υπάρχει.") };
      },
      async check(ctx) {
        const domain = ctx.inputs.domain ?? siteDomainOf(ctx);
        const answer = await readPublicNameServers(ctx.deps.fetch, domain);
        if (answer === null) return { ok: false, detail: ui("Δεν διαβάστηκε το DNS αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.") };
        if (answer.status === NXDOMAIN) {
          return { ok: false, detail: ui("Ο τομέας δεν φαίνεται ακόμη αγορασμένος. Ολοκληρώστε την αγορά στον καταχωρητή και δοκιμάστε ξανά σε λίγα λεπτά.") };
        }
        if (answer.servers.length === 0) return { ok: true, detail: ui("Ο τομέας {domain} υπάρχει.", { domain }) };
        return { ok: true, detail: ui("Ο τομέας {domain} υπάρχει· nameservers: {servers}", { domain, servers: answer.servers.join(", ") }) };
      },
    },
  },
};
