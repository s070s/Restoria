/**
 * Asks a service's page whether it still exists (RS-AUTO-01-g), so a deep link that a service moved is found before
 * the Owner clicks it. One HEAD (a GET when the page answers 405), no redirect followed, no cookie sent, 10 seconds at
 * most. The `fetch` is a parameter: tests pass a fake, the route passes the global one on purpose. The address comes
 * only from `deepLink` (https, a fixed host), never from the browser.
 */
export type LinkState = "present" | "missing" | "unknown";

export type LinkFetch = (url: string, init: { method: string; redirect: "manual"; credentials: "omit"; signal: AbortSignal }) => Promise<{ status: number }>;

export const LINK_CHECK_TIMEOUT_MS = 10_000;

/** 404 and 410 mean the page is gone; any 2xx or 3xx (a sign-in redirect included) means it is there; anything else is no answer. */
export function linkStateOf(status: number): LinkState {
  if (status === 404 || status === 410) return "missing";
  if (status >= 200 && status < 400) return "present";
  return "unknown";
}

async function statusOf(url: string, method: string, fetchPage: LinkFetch): Promise<number> {
  const response = await fetchPage(url, { method, redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(LINK_CHECK_TIMEOUT_MS) });
  return response.status;
}

/** The state of the page at `url`; a network error or a timeout is `unknown`, never a throw. */
export async function checkLink(url: string, fetchPage: LinkFetch): Promise<LinkState> {
  try {
    const head = await statusOf(url, "HEAD", fetchPage);
    if (head !== 405) return linkStateOf(head);
    return linkStateOf(await statusOf(url, "GET", fetchPage));
  } catch {
    return "unknown";
  }
}
