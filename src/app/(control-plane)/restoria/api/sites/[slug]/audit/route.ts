import { guard, handlePublishing, json } from "../../../../lib/route-guards";
import { validateSiteSlug } from "../../../../lib/sites";
import { readAudit } from "../../../../publish/audit";

/** «Αρχείο ενεργειών…» of one site (plan 35, DESIGN §2 «Audit log», WP7): the newest lines of its audit log, already
 *  redacted when they were written. */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/audit">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(() => {
    validateSiteSlug(slug);
    return json({ ok: true, entries: readAudit(slug) });
  });
}
