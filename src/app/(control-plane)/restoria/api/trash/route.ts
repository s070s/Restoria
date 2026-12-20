import { isJsonRequest } from "@/worker/request-guards";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";
import { SiteError } from "../../lib/site-error";
import { parseEmptyTrashRequest } from "../../lib/site-requests";
import { deleteTrashEntry, listTrash, type KeptTrashEntry, type TrashEntry } from "../../lib/sites";
import { withSiteLockAfterBackup } from "../../publish/lock";

/** What is in the workspace's trash (plan 34, DESIGN §3.3), most recently deleted first. */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handle(() => json({ ok: true, entries: listTrash() }));
}

/**
 * «Άδειασμα κάδου» (plan 41): remove the entries the request lists (the ones the Owner was asked about) from this
 * computer for good, one at a time and each under its folder name's lock, exactly as a single «Οριστική διαγραφή». An
 * entry that is refused (in use, holding a link) stays and is answered in `kept`; the others are still removed. An
 * entry that came into the trash after the question stays too and is answered in `notListed` (CP2-01).
 */
export async function DELETE(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => {
    // `guard` checks the content type only of POST/PUT/PATCH: this DELETE carries a body, so it checks it the same way.
    if (request.body !== null && !isJsonRequest(request)) return json({ error: "unsupported_media_type" }, 415);
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const asked = new Set(parseEmptyTrashRequest(read.body).entries);
    const deleted: TrashEntry[] = [];
    const kept: KeptTrashEntry[] = [];
    const notListed: TrashEntry[] = [];
    for (const item of listTrash()) {
      if (!asked.has(item.entry)) {
        notListed.push(item);
        continue;
      }
      try {
        deleted.push(await withSiteLockAfterBackup(item.slug, "delete", () => deleteTrashEntry(item.entry)));
      } catch (err) {
        if (!(err instanceof SiteError)) throw err;
        // Gone since the list (restored, or deleted by another request while this one waited): nothing to delete or keep.
        if (err.code === "not_found") continue;
        kept.push({ entry: item.entry, displayName: item.displayName, message: err.message });
      }
    }
    return json({ ok: true, deleted, kept, notListed });
  });
}
