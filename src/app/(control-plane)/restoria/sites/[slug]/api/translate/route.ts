import { translateResponse } from "../../../../lib/machine-translation";
import { guard, handle } from "../../../../lib/route-guards";
import { assertSiteExists } from "../../../../lib/sites";

/**
 * «Αυτόματη μετάφραση» of the local editor (todo p27-04): translates the Greek texts in the body through the
 * Owner's local LibreTranslate (`LIBRETRANSLATE_URL`) and answers the English; it writes nothing
 * (`lib/machine-translation.ts`). The slug places the route under the site's editor base; a folder that is no site is refused.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/translate">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => {
    assertSiteExists(slug);
    return translateResponse(request, { fetch, env: process.env });
  });
}
