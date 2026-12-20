/**
 * The work of «Google και έλεγχοι» (RS-AUTO-12-b, definition `lib/workflow-google.ts`). Only the first step works: it reads
 * the site's public address (the attached domain, else the workers.dev address of its last publish) into the run's values
 * `address` (the host) and `url` (`https://<host>/`), which fill the cards' links and copy values. It never calls an outside
 * service. The four pages are a person's own clicks, so they have no handler and only wait for «Έλεγχος».
 */
import { SiteError } from "../lib/site-error";
import { GOOGLE_CHECKS } from "../lib/workflow-google";
import { ui } from "@/lib/ui-text";
import { requireProvisioned } from "./operation-base";
import { siteSlugOf } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const NO_ADDRESS_SENTENCE = "Ο ιστότοπος δεν έχει ακόμη δημόσια διεύθυνση· δημοσιεύστε τον πρώτα.";

/** The site's public address: the attached domain, else the host of its published address. */
function publicAddress(ctx: WorkflowStepContext): { address: string; url: string } {
  const { deploy } = requireProvisioned(siteSlugOf(ctx.accountKey));
  const address = deploy.domain ?? hostOf(deploy.url);
  if (!address) throw new SiteError("invalid_request", 409, ui(NO_ADDRESS_SENTENCE), { field: "url" });
  return { address, url: `https://${address}/` };
}

function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export const GOOGLE_CHECKS_IMPL: WorkflowImplementation = {
  definition: GOOGLE_CHECKS,
  handlers: {
    address: {
      async plan(ctx) {
        return { state: "will_create", detail: ui("Διεύθυνση: {url}", { url: publicAddress(ctx).url }) };
      },
      async run(ctx) {
        const found = publicAddress(ctx);
        return { detail: ui("Διεύθυνση: {url}", { url: found.url }), outputs: found };
      },
    },
  },
};
