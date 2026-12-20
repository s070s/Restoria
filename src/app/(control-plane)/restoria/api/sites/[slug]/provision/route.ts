import { scheduleBackupIfChanged } from "../../../../publish/backup-queue";
import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { operationDeps } from "../../../../publish/operation-deps";
import { parseProvisionRequest, provisionSite } from "../../../../publish/provision";

/**
 * «Πρώτη δημοσίευση…» (plan 35, DESIGN §2, WP3): without `confirm` the
 * plan (GET calls only), with `{confirm: true, planHash}` the plan executed. Answers an `OperationResponse`, or a
 * refusal `{error, message, …details}`.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/provision">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const input = parseProvisionRequest(read.body);
    // The same fetch, runner and pre-publish checks as «Δημοσίευση».
    try {
      return json(await provisionSite(slug, input, operationDeps()));
    } finally {
      scheduleBackupIfChanged(slug);
    }
  });
}
