import { guard, handlePublishing, json } from "../../../../../lib/route-guards";
import { readHandoverVerification } from "../../../../../lib/handover-verify";
import { operationDeps } from "../../../../../publish/operation-deps";

/**
 * «Έλεγχος παράδοσης» (RS-ONBOARD-01): every check of `docs/developer/ACCESS-MODEL/` §0b that a machine can make, read with GET
 * calls only (`handover-verify.ts`). A POST like «Κατάσταση δημοσίευσης…», since it asks Cloudflare, GitHub and the
 * live site; it writes nothing.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/verify">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => json({ ok: true, verification: await readHandoverVerification(slug, operationDeps()) }));
}
