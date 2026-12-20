import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { parseRestoreRequest, parseTrashEntry } from "../../../lib/site-requests";
import { deleteTrashEntry, restoreSite } from "../../../lib/sites";
import { withSiteLockAfterBackup } from "../../../publish/lock";

/**
 * Restore a trashed site (plan 34, DESIGN §3.3), under its own folder name or under `{slug}` from the body —
 * holding that folder name's publishing lock, so it never lands under a publishing operation still running.
 * DELETE removes the entry from this computer for good (plan 41, `deleteTrashEntry`), holding the same lock, so it
 * never runs while the entry is being restored.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/trash/[entry]">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { entry } = await ctx.params;
  return handle(async () => {
    const valid = parseTrashEntry(entry);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const options = parseRestoreRequest(read.body);
    const target = options.slug ?? valid.slug;
    return json({ ok: true, site: await withSiteLockAfterBackup(target, "restore", () => restoreSite(valid.entry, options)) });
  });
}

export async function DELETE(request: Request, ctx: RouteContext<"/restoria/api/trash/[entry]">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { entry } = await ctx.params;
  return handle(async () => {
    const valid = parseTrashEntry(entry);
    return json({ ok: true, deleted: await withSiteLockAfterBackup(valid.slug, "delete", () => deleteTrashEntry(valid.entry)) });
  });
}
