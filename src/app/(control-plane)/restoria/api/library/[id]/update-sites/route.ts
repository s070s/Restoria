import { planSitesFromLibrary, updateSitesFromLibrary } from "../../../../lib/component-library";
import { badRequest, bodyRecord, optionalSlugList, optionalVersion } from "../../../../lib/library-requests";
import { guard, handle, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { scheduleBackup } from "../../../../publish/backup-queue";

/**
 * «Ενημέρωση όλων» for one library component (D11 a, never automatic), in two steps: `POST {dryRun: true}` answers
 * `{plan}`, the site components it would update (nothing is written); `POST {slugs?}` then updates every writable
 * site (or the ones named, as the dialog sends the planned ones) whose copy is older, and answers `{outcomes}` per
 * site component: `updated`, `needs_confirm` (its overrides would be dropped: left for that site's own
 * «Ενημέρωση») or `failed`. Sending it again after a stop goes on where it was. `{slugs, version}`: the `version`
 * is the plan's `toVersion`; a library whose newest version is another one answers 409 and writes nothing.
 * A `dryRun` that is not a boolean, or `slugs` that are not site folder names, answer 400.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/library/[id]/update-sites">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { id } = await ctx.params;
  return handle(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const body = bodyRecord(read.body);
    const slugs = optionalSlugList(body, "slugs");
    if (body.dryRun !== undefined && typeof body.dryRun !== "boolean") throw badRequest();
    if (body.dryRun === true) return json({ ok: true, plan: planSitesFromLibrary(id, slugs) });
    const outcomes = updateSitesFromLibrary(id, slugs, optionalVersion(body.version));
    for (const slug of new Set(outcomes.filter((entry) => entry.outcome === "updated").map((entry) => entry.slug))) scheduleBackup(slug);
    return json({ ok: true, outcomes });
  });
}
