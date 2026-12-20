import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { listRollbackVersions, parseRollbackRequest, rollbackSite } from "../../../../publish/site-rollback";

/**
 * «Επαναφορά έκδοσης…» of one site (plan 35, DESIGN §3, WP4): `GET` lists the Worker's versions for the dialog;
 * `POST {versionId, confirm?, planHash?}` answers the plan or, confirmed, serves that version to every visitor.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/rollback">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => json({ versions: await listRollbackVersions(slug, operationDeps()) }));
}

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/rollback">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json(await rollbackSite(slug, parseRollbackRequest(read.body), operationDeps()));
  });
}
