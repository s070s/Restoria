import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { parseStatusRequest, readPublishStatus } from "../../../../publish/site-status";

/** «Κατάσταση δημοσίευσης…» of one site (plan 35, DESIGN §3, WP4): read-only; `{report: true}` adds the SEO report once live. */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/status">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json(await readPublishStatus(slug, parseStatusRequest(read.body), operationDeps()));
  });
}
