import { guard, handle, json } from "../../../../lib/route-guards";
import { listHistory, readHistory } from "../../../../lib/sites";

/**
 * A local site's saved versions (plan 34, DESIGN §3.3), in the Worker's `/api/history` shape so the History
 * panel works unchanged: the snapshot list, or `?sha=<id>` one snapshot's document.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/history">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  const sha = new URL(request.url).searchParams.get("sha");
  return handle(() =>
    sha === null ? json({ ok: true, commits: listHistory(slug) }) : json({ ok: true, sha, content: readHistory(slug, sha) }),
  );
}
