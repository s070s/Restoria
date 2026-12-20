import { checkWaitingDns, readOnboardingBoard } from "../../../lib/onboarding-board-read";
import { guard, handle, json } from "../../../lib/route-guards";

/**
 * «Έλεγχος ξανά» of the sites waiting for the DNS (RS-ONBOARD-07): where each planned domain's nameservers point now,
 * read with GET calls to the public resolver only. A POST like «Έλεγχος παράδοσης», since it reaches the internet; it
 * writes nothing and runs no plan (running one stays per site, «Σύνδεση τομέα…»). Only domain names leave this computer.
 */
export const dynamic = "force-dynamic";

const realFetch = (url: string, init: RequestInit) => fetch(url, init);

export async function POST(request: Request) {
  const denied = guard(request, "write");
  if (denied) return denied;
  return handle(async () => json({ ok: true, checks: await checkWaitingDns(readOnboardingBoard(Date.now()), realFetch) }));
}
