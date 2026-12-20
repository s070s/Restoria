import { loadPlacePageReader, ratingScanResponse } from "../../../../lib/rating-scan";
import { guard, handle } from "../../../../lib/route-guards";
import { assertSiteExists } from "../../../../lib/sites";

/**
 * «Ανάγνωση αριθμών» of the local editor (plan 36): reads both public pages and
 * answers what it found; it writes nothing (`lib/rating-scan.ts`). The slug places the route under the
 * site's editor base (a folder that is no site is refused); the pages to read come in the body, checked against the two platforms' addresses.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/rating-scan">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => {
    assertSiteExists(slug);
    return ratingScanResponse(request, { fetch, loadReader: () => loadPlacePageReader() });
  });
}
