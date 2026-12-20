import { guard, handle, json } from "../../../../lib/route-guards";
import { readSite } from "../../../../lib/sites";
import { siteMissing } from "../../../../publish/site-checks";

/**
 * «Τι λείπει πριν τη δημοσίευση» of one site (RS-UX-FIX-04): `GET` the pre-publish checks of a real publish, read from
 * the site's files only. No publishing key is needed and nothing is written or sent anywhere.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/missing">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(() => json({ ok: true, missing: { ...siteMissing(slug), displayName: readSite(slug).meta.displayName } }));
}
