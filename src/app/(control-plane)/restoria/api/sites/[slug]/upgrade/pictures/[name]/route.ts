import { readFileSync } from "node:fs";
import { guard, handlePublishing } from "../../../../../../lib/route-guards";
import { picturePath } from "../../../../../../publish/compare-store";

/** One picture of the site's last page compare (RS-UPG-SAFE): a PNG the compare wrote, never any other file. */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/upgrade/pictures/[name]">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug, name } = await ctx.params;
  return handlePublishing(() => {
    const kind = new URL(request.url).searchParams.get("kind") === "live" ? "live" : "before_push";
    const file = picturePath(slug, name, kind);
    if (!file) return new Response(null, { status: 404 });
    return new Response(readFileSync(file), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
  });
}
