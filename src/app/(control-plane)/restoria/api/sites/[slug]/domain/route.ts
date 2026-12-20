import { scheduleBackupIfChanged } from "../../../../publish/backup-queue";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { connectSiteDomain, parseDomainRequest } from "../../../../publish/site-domain";

/**
 * «Σύνδεση τομέα…» of one site (plan 39 task 2b): `{domain?}` answers the plan (GET calls only); confirmed with its
 * `planHash`, the domain is put on the site's Cloudflare account and attached to its Worker (`site-domain.ts`).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/domain">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    try {
      return json(await connectSiteDomain(slug, parseDomainRequest(read.body), operationDeps()));
    } finally {
      scheduleBackupIfChanged(slug);
    }
  });
}
