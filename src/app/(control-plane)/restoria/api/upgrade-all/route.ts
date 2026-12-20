import { guard, handlePublishing, json, MAX_SMALL_BODY_BYTES, readJson } from "../../lib/route-guards";
import { parseUpgradeAllAction, runUpgradeAllAction, watchUpgradeRun } from "../../publish/upgrade-queue";

/**
 * «Αναβάθμιση όλων…» (plan 40), the run the editor keeps in its database (`publish/upgrade-queue.ts`): `GET` answers
 * it as it stands; `POST {action}` starts a new check (`start`), starts the upgrades (`upgrade`), or stops and resumes
 * it (`stop`, `resume`); `advance` only answers it (older windows). A run that moves on is moved by a background job
 * of the editor (plan 45, A-08), so closing the dialog never stops it. Each answers `{run, nextInMs}`.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  return handlePublishing(() => json(watchUpgradeRun()));
}

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handlePublishing(async () => {
    const read = await readJson(request, MAX_SMALL_BODY_BYTES);
    if (!read.ok) return read.response;
    return json(await runUpgradeAllAction(parseUpgradeAllAction(read.body)));
  });
}
