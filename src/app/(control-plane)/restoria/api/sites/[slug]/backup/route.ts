import { guard, handlePublishing, json } from "../../../../lib/route-guards";
import { backupStatus, flushBackup } from "../../../../publish/backup-queue";

/**
 * One site's GitHub backup (plan 35, DESIGN §7, WP9): `POST` backs it up now — the editor sends it when its tab closes.
 * The backup status (when it last reached GitHub, what is waiting and why) comes with the site info.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: RouteContext<"/restoria/api/sites/[slug]/backup">) {
  const denied = guard(request, "write");
  if (denied) return denied;
  const { slug } = await ctx.params;
  return handlePublishing(async () => {
    await flushBackup(slug);
    return json({ ok: true, backup: backupStatus(slug) });
  });
}
