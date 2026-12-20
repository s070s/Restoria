/**
 * «Έλεγχος online» on the server (UXF-20 review): the editor derives the live answer itself and never takes the browser's
 * word for it. The read is the one «Κατάσταση δημοσίευσης…» makes (`readPublishStatus`: GET calls to Cloudflare and to the
 * site's own public address, nothing written), with a time limit. Server only.
 */
import type { DatabaseSync } from "node:sqlite";
import { operationDeps } from "../publish/operation-deps";
import { readPublishStatus } from "../publish/site-status";
import type { PublishBadge } from "../publish/types";
import { readSiteRecordedSteps, setSiteStepDone } from "./clients";
import { ONLINE_STEP_ID, onlineVerdict } from "./handover";

/** How long the live read may take before the guide gives no answer (the Owner is waiting on a button). */
export const LIVE_READ_TIMEOUT_MS = 15_000;

/** The badge of one live read of site `slug`; `null` when it could not be read in time or at all (no key, no network). */
export type LiveBadgeReader = (slug: string) => Promise<PublishBadge | null>;

/** The real reader: `readPublishStatus` with the real dependencies, its `fetch` and the whole read limited to `LIVE_READ_TIMEOUT_MS`. */
const readLiveBadge: LiveBadgeReader = async (slug) => {
  const signal = AbortSignal.timeout(LIVE_READ_TIMEOUT_MS);
  const deps = operationDeps();
  const limited = new Promise<never>((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("live read timed out")), { once: true }));
  const read = readPublishStatus(slug, {}, { ...deps, fetch: (url, init) => deps.fetch(url, { ...init, signal }) });
  try {
    return (await Promise.race([read, limited])).badge;
  } catch {
    // An unreadable status is no answer: the callers fall back to the record, never to a guess.
    return null;
  }
};

/** What the server's own live read says about «Έλεγχος online» (`onlineVerdict`): `true`, `false`, or `null` for no clear answer. */
export async function readLiveOnline(slug: string, read: LiveBadgeReader = readLiveBadge): Promise<boolean | null> {
  return onlineVerdict(await read(slug));
}

/**
 * Records the server's own live answer as the «Έλεγχος online» task of site `slug`'s client: written only on a clear answer
 * and only when it differs from the record. Whatever the browser sent is not an input. Answers the recorded steps.
 */
export async function recordLiveOnlineStep(slug: string, read: LiveBadgeReader = readLiveBadge, given?: DatabaseSync): Promise<string[]> {
  const verdict = await readLiveOnline(slug, read);
  const recorded = readSiteRecordedSteps(slug, given);
  if (verdict === null || verdict === recorded.includes(ONLINE_STEP_ID)) return recorded;
  return setSiteStepDone(slug, ONLINE_STEP_ID, verdict, given);
}
