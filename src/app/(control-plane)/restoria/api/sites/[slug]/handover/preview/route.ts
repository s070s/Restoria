import { guard, handlePublishing, json } from "../../../../../lib/route-guards";
import { readLinkPreview } from "../../../../../lib/handover-checks";
import { operationDeps } from "../../../../../publish/operation-deps";

/**
 * The link-preview check of «Προεπισκόπηση συνδέσμου» (RS-ONBOARD-06): the live home page's Open Graph tags and share
 * image, read with GET calls to the site's own address only (`publish/link-preview-check.ts`). A POST like
 * «Έλεγχος παράδοσης» (it asks the live site and needs the JSON body `guard` wants); it writes nothing.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/handover/preview">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => json({ ok: true, preview: await readLinkPreview(slug, operationDeps()) }));
}
