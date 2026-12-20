import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../../lib/route-guards";
import { scheduleBackup } from "../../../../publish/backup-queue";
import { runCommand } from "../../../../publish/run-command";
import { attachLinkedSite } from "../../../../publish/site-attach";

/**
 * «Επεξεργασία εδώ…» of a linked, read-only site (plan 36, `site-attach.ts`): `{}` copies it
 * into an editable site that publishes to its own GitHub repository, and answers `{ok, site, url, repo, siteUrl,
 * cloudflareAccess}` (`url` is its editor). The linked folder is only read.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/attach">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    const attached = await attachLinkedSite(slug, { fetch: (url, init) => fetch(url, init), run: runCommand });
    // The first GitHub backup of the now editable site goes to the same repository's backup branch, never main.
    scheduleBackup(slug);
    return json({
      ok: true,
      site: attached.site,
      url: `/restoria/sites/${slug}`,
      repo: attached.repo,
      siteUrl: attached.url,
      cloudflareAccess: attached.cloudflareAccess,
    });
  });
}
