import { BOARD_ROW_LIMIT } from "../../lib/onboarding-board";
import { readOnboardingBoardPage } from "../../lib/onboarding-board-read";
import { guard, handle, json } from "../../lib/route-guards";

/**
 * «Πίνακας παράδοσης» (RS-ONBOARD-07): the clients still in onboarding, each with the first open step of his guide, who
 * holds it and the days it has waited. Reads the disk only; nothing is asked of the internet (`dns/route.ts` does that).
 * The first `BOARD_ROW_LIMIT` rows with the whole count (UXF-26); `?all=1` answers every row («Όλα ({n})»).
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = guard(request, "read");
  if (denied) return denied;
  const all = new URL(request.url).searchParams.get("all") === "1";
  return handle(() => json({ ok: true, ...readOnboardingBoardPage(Date.now(), all ? null : BOARD_ROW_LIMIT) }));
}
