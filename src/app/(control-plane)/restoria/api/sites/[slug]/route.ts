import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { parseRenameRequest } from "../../../lib/site-requests";
import { renameSite, trashSite } from "../../../lib/sites";
import { scheduleBackup } from "../../../publish/backup-queue";
import { withSiteLockAfterBackup } from "../../../publish/lock";

/**
 * One site of the workspace (plan 34, DESIGN §3.3): rename it (display name only), or move it to the trash. Both
 * wait for a publishing operation of the site (`busy` meanwhile), which would otherwise write into the wrong site.
 */
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const displayName = parseRenameRequest(read.body).displayName;
    const site = await withSiteLockAfterBackup(slug, "rename", () => renameSite(slug, displayName));
    if (!site.link) scheduleBackup(slug);
    return json({ ok: true, site });
  });
}

export async function DELETE(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handle(async () => json({ ok: true, trash: await withSiteLockAfterBackup(slug, "trash", () => trashSite(slug)) }));
}
