import { fileResponse, guard, handle, json } from "../../../../lib/route-guards";
import { resolveSiteFile } from "../../../../lib/sites";

/**
 * A local site's `public/images/…` file (intro videos and posters; or the linked repository's), read-only, for
 * the preview (`hostUrls(host).publicBase`). Anything `resolveSiteFile` does not contain is a 404.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/public/[...path]">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug, path } = await ctx.params;
  return handle(() => {
    const file = resolveSiteFile(slug, "public", path);
    return file ? fileResponse(file, "public") : json({ error: "not_found" }, 404);
  });
}
