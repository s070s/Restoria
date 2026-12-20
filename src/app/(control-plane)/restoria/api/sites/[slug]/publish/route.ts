import { scheduleBackupIfChanged } from "../../../../publish/backup-queue";
import { releaseIdleWorkingCopy } from "../../../../publish/disk-budget";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { parsePublishRequest, publishSite } from "../../../../publish/site-publish";

/**
 * «Δημοσίευση» of one site (plan 35, DESIGN §3, WP4): `{confirm?, planHash?, rebuild?}` answers the plan or, confirmed,
 * pushes the site to its repository; `{importRemote: true}` is «Λήψη αλλαγών».
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/publish">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    try {
      const answer = await publishSite(slug, parsePublishRequest(read.body), operationDeps());
      // The site is idle again: its working copy is a cache of GitHub and goes (RS-SCALE-06).
      if (answer.kind === "done") await releaseIdleWorkingCopy(slug);
      return json(answer);
    } finally {
      scheduleBackupIfChanged(slug);
    }
  });
}
