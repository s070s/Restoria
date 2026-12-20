import { guard, handlePublishing, json } from "../../../../../lib/route-guards";
import { readCompare } from "../../../../../publish/compare-store";

/** The site's last page compare (RS-UPG-SAFE; the live one, the only one the editor asks for), or `{compare: null}` when there is none. */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/upgrade/compare">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(() => json(readCompare(slug, "live") ?? { compare: null }));
}
