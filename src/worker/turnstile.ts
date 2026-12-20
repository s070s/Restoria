/**
 * Server-side Cloudflare Turnstile verification (plan 23 §3.2 step 2 / §4
 * Task 4). Must run and reject BEFORE any field validation — a bot must
 * never learn the form's field requirements from a validation error, which
 * `withTurnstileGuard` below makes structurally true rather than merely a
 * convention callers have to remember.
 *
 * Request/response shape re-verified 2026-09-06 against
 * developers.cloudflare.com/turnstile/get-started/server-side-validation/:
 * POST `secret` + `response` (the client token) + optional `remoteip` as
 * `application/x-www-form-urlencoded` to
 * `https://challenges.cloudflare.com/turnstile/v0/siteverify`; the JSON
 * response's `success` field is the only thing this file trusts.
 */
export async function verifyTurnstile(
  token: string,
  secret: string,
  remoteip?: string,
): Promise<boolean> {
  const body = new URLSearchParams({ secret, response: token });
  if (remoteip) body.set("remoteip", remoteip);

  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) return false;

    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    // A Turnstile outage or a non-JSON answer is a failed check (403), never a 500. Only the error's name is logged, never its message (AUD-15-d-003).
    console.error(`[turnstile] siteverify failed: error=${error instanceof Error ? error.name : "unknown"}`);
    return false;
  }
}

/** The shape `/api/forms/:formId` (p23-05) returns, 403, on a failed check. */
interface TurnstileFailure {
  ok: false;
  error: "turnstile_failed";
}

/**
 * Verifies first; only runs `onVerified` (field validation + submission,
 * p23-05) when verification passes. Exists so the ordering guarantee this
 * task requires is enforced by the type of this function, not by every
 * future caller remembering to check first.
 */
export async function withTurnstileGuard<T>(
  token: string,
  secret: string,
  remoteip: string | undefined,
  onVerified: () => Promise<T>,
): Promise<T | TurnstileFailure> {
  const verified = await verifyTurnstile(token, secret, remoteip);
  if (!verified) return { ok: false, error: "turnstile_failed" };
  return onVerified();
}
