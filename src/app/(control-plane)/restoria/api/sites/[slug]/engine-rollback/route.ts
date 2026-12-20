import { scheduleBackupIfChanged } from "../../../../publish/backup-queue";
import { releaseIdleWorkingCopy } from "../../../../publish/disk-budget";
import { engineRollbackSite, parseEngineRollbackRequest } from "../../../../publish/engine-rollback";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";

/**
 * «Επαναφορά προηγούμενης μηχανής…» for one site (RS-UPG-SAFE): without `confirm` the plan of going back to the
 * previous verified engine; with `{confirm: true, planHash}` it is built, committed and pushed.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/engine-rollback">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    try {
      const answer = await engineRollbackSite(slug, parseEngineRollbackRequest(read.body));
      if (answer.kind === "done") await releaseIdleWorkingCopy(slug);
      return json(answer);
    } finally {
      scheduleBackupIfChanged(slug);
    }
  });
}
