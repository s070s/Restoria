import { LOCAL_REQUEST_TIMEOUT_MS } from "@/lib/save-policy";
import { loadFailureMessage } from "./host";

/** The parts of the platform `fetchWithinLimit` uses, replaceable by a test. */
interface RequestDeps {
  fetch: typeof fetch;
  timeoutSignal: (ms: number) => AbortSignal;
}

/**
 * A request to the local server with the same time limit as the saves (`LOCAL_REQUEST_TIMEOUT_MS`): a server that
 * accepts it and never answers must not keep «Μεταφόρτωση…» or a history list loading for ever. A rejection —
 * no answer in time or none at all — is rethrown as the load screen's own sentence (`loadFailureMessage`).
 */
export async function fetchWithinLimit(
  url: string,
  init: RequestInit = {},
  deps: RequestDeps = { fetch: (...args) => fetch(...args), timeoutSignal: (ms) => AbortSignal.timeout(ms) },
): Promise<Response> {
  const signal = deps.timeoutSignal(LOCAL_REQUEST_TIMEOUT_MS);
  try {
    return await deps.fetch(url, { ...init, signal });
  } catch {
    throw new Error(loadFailureMessage({ kind: signal.aborted ? "timeout" : "unavailable" }));
  }
}
