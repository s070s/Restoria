/**
 * The one JSON response builder every Worker route uses (plan 31, p31-09).
 *
 * `public/_headers` only reaches responses served from the static-asset layer —
 * Cloudflare documents that headers there are not applied to responses your
 * Worker code generates, even on a URL the file matches — so the API's own
 * hardening headers have to be set here, in one place, instead of by four
 * copies of a private `json()` that each forgot something:
 *
 * - `X-Content-Type-Options: nosniff` — an answer is data, never something a
 *   browser may second-guess into HTML or script.
 * - `Cache-Control: no-store` — these answers are per-request and, on the
 *   editor routes, operator-only (the draft, the lock, the commit history);
 *   neither the browser nor an intermediary may keep or replay one.
 *
 * `extra` adds or overrides a header for one response (`Retry-After` on a 429).
 * The local control plane's sites routes answer through it too (`(control-plane)/restoria/lib/route-guards.ts`).
 */
export function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
      ...extra,
    },
  });
}

/** A route asked with a method it does not take: 405 JSON that names the ones it does take (`Allow`, as HTTP asks). */
export function methodNotAllowed(allowedMethods: readonly string[]): Response {
  return json({ error: "method_not_allowed" }, 405, { Allow: allowedMethods.join(", ") });
}

/** An `/api/*` path no route answers: 404 JSON, so a caller always reads JSON (never the platform's plain text). */
export function apiNotFound(): Response {
  return json({ error: "not_found" }, 404);
}

/**
 * `route`'s answer, or a JSON 500 when it throws, instead of Cloudflare's HTML error page: the editor and the forms
 * always read an answer. It carries no `error` code on purpose, so the editor never claims that nothing changed.
 */
export async function answerEvenOnThrow(route: () => Promise<Response>): Promise<Response> {
  try {
    return await route();
  } catch (err) {
    // The error's name only: its message can carry a visitor's text or an address.
    console.error(`[worker] an /api route failed: error=${err instanceof Error ? err.name : "non-error"}`);
    return json({ ok: false }, 500);
  }
}
