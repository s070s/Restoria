import type { DraftResponse } from "@/app/admin/types";
import { MAX_DRAFT_BYTES } from "@/worker/request-guards";
import { guard, handle, json, readJson, timedStep } from "../../../../lib/route-guards";
import { SAVE_ID_HEADER, UNANSWERED_SAVE_HEADER } from "@/app/admin/host";
import { parseIfMatch, parseSaveId, parseSaveReason } from "../../../../lib/site-requests";
import { assertWritableSite, readSite, saveSiteContent } from "../../../../lib/sites";
import { scheduleBackup } from "../../../../publish/backup-queue";

/**
 * A local site's document for the editor (plan 34, DESIGN §3.3): `GET` answers the `DraftResponse` (the saved site,
 * its `revision` and `siteId`); `PUT` saves it.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/draft">) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    const site = await timedStep("readSite", () => readSite(slug));
    const body: DraftResponse = {
      base: site.content,
      revision: site.meta.revision,
      siteId: site.meta.siteId,
    };
    return json(body);
  });
}

/**
 * `PUT ?reason=auto|manual|restore` with `If-Match: <siteId>:<revision>`. A linked site is refused (403
 * `read_only`) before anything else is read, so a probe with an unparsable body still answers `read_only`.
 */
export async function PUT(request: Request, ctx: RouteContext<"/restoria/sites/[slug]/api/draft">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    assertWritableSite(slug);
    const reason = parseSaveReason(new URL(request.url).searchParams.get("reason"));
    const ifMatch = parseIfMatch(request.headers.get("if-match"));
    const read = await readJson(request, MAX_DRAFT_BYTES);
    if (!read.ok) return read.response;
    const saveId = parseSaveId(request.headers.get(SAVE_ID_HEADER));
    const unansweredSaveId = parseSaveId(request.headers.get(UNANSWERED_SAVE_HEADER));
    const saved = saveSiteContent(slug, read.body, { ifMatch, reason, saveId, unansweredSaveId });
    // The GitHub backup follows within a few minutes (plan 35 WP9).
    scheduleBackup(slug);
    return json({ ok: true, ...saved });
  });
}
