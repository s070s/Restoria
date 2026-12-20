import { scheduleBackupIfChanged } from "../../../../publish/backup-queue";
import { releaseIdleWorkingCopy } from "../../../../publish/disk-budget";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { scheduleLiveCompare } from "../../../../publish/live-compare";
import { parseUpgradeRequest, upgradeSiteOutcome } from "../../../../publish/upgrade";

/**
 * «Αναβάθμιση μηχανής…» for one site (plan 35, DESIGN §3, WP6): without `confirm` the plan (engine checks,
 * «N commits πίσω», `git diff --stat`); with `{confirm: true, planHash}` the upgrade is committed and pushed. After
 * a push the live pages are compared in the background once the new commit is online (`live-compare.ts`).
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/upgrade">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    try {
      const { answer, pushedSha } = await upgradeSiteOutcome(slug, parseUpgradeRequest(read.body));
      if (answer.kind === "done" && pushedSha) void scheduleLiveCompare(slug, pushedSha);
      if (answer.kind === "done") await releaseIdleWorkingCopy(slug);
      return json(answer);
    } finally {
      scheduleBackupIfChanged(slug);
    }
  });
}
