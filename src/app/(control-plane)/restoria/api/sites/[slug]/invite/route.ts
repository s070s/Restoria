import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { inviteColleagues, parseInviteRequest } from "../../../../publish/provision-colleagues";

/**
 * «Πρόσκληση συνεργατών…» of one site (plan 39 task 1): the plan (who of «Συνεργάτες» is not a member of the site's
 * Cloudflare account yet), or, confirmed with its `planHash`, the invitations.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/invite">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json(await inviteColleagues(slug, parseInviteRequest(read.body), operationDeps()));
  });
}
