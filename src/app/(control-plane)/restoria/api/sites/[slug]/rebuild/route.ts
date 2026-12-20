import { guard, handlePublishing, json } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { rebuildSite } from "../../../../publish/site-publish";

/**
 * «Νέα κατασκευή» of one site (plan 62 item 20): the published commit is built again on Cloudflare, or, for a direct-deploy site,
 * built on this PC and uploaded (U3 done), after a build that failed or never started — one click, no plan, no empty
 * commit (`rebuildSite`). Answers `{kind: "done", …}` with U3 running.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/rebuild">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => json(await rebuildSite(slug, operationDeps())));
}
