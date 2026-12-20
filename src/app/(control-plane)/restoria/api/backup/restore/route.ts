import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../../lib/route-guards";
import { parseGithubRestoreRequest, restoreFromGithub } from "../../../publish/backup-restore";

/**
 * «Επαναφορά από GitHub…» (plan 35, DESIGN §7, WP9): every site restored from its `restoria-draft` branch. Without
 * `confirm` the answer is the plan; with `{confirm: true, planHash}` the restore runs. Sites already on this
 * computer are never overwritten.
 */
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json(await restoreFromGithub(parseGithubRestoreRequest(read.body)));
  });
}
