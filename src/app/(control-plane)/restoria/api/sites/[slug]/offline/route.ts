import { scheduleBackupIfChanged } from "../../../../publish/backup-queue";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { parseOfflineRequest, setSiteOffline } from "../../../../publish/site-offline";

/**
 * «Απόκρυψη από το κοινό…» (`{offline: true}`) and «Επανεμφάνιση στο κοινό…» (`{offline: false}`) of one site (plan 35,
 * DESIGN §3, WP4): the plan, or, confirmed (the slug typed for going offline), the change.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/offline">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    try {
      return json(await setSiteOffline(slug, parseOfflineRequest(read.body), operationDeps()));
    } finally {
      scheduleBackupIfChanged(slug);
    }
  });
}
