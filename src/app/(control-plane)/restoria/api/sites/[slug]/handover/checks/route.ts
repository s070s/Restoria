import { guard, handlePublishing, json } from "../../../../../lib/route-guards";
import { readHandoverChecks } from "../../../../../lib/handover-checks";
import { operationDeps } from "../../../../../publish/operation-deps";

/**
 * The live checks of «Οδηγός παράδοσης…» (plan 62 Phase 3): «Always Use HTTPS», workers.dev off and the Google TXT
 * of the attached domain, read with GET calls only (`handover-checks.ts`). A POST like «Κατάσταση δημοσίευσης…»,
 * since it asks Cloudflare.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/checks">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => json({ ok: true, checks: await readHandoverChecks(slug, operationDeps()) }));
}
