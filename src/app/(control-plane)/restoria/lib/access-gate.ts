/**
 * Local no-auth fallback for the control-plane surface, per
 * `docs/developer/ACCESS-MODEL/` §8 (written by p28-08, which supersedes this
 * todo's original "no auth needed" line): the local no-auth mode applies
 * only to requests from localhost with no role map (`RESTORIA_STAFF`)
 * present.
 *
 * That is the only thing this scaffold implements. The rest of §8's design
 * — a Cloudflare Tunnel + Access application `restoria` under policy
 * `restoria-staff`, a real `RESTORIA_STAFF` email→role map, and every route
 * re-verifying the `Cf-Access-Jwt-Assertion` header via the Worker's
 * existing `verifyAccessJwt` (`src/worker/access.ts`) — needs that Tunnel
 * and Access application to actually exist (plan 06 provisioning), which is
 * not this scaffold's job. So: when the fallback's two conditions are not
 * both true, this fails closed with a named reason instead of either (a)
 * silently letting everyone through, which would defeat the point, or (b)
 * pretending to verify a JWT against an Access application that was never
 * provisioned. A later p06-* todo wires the real `verifyAccessJwt()` call
 * into the `ok: false` branch below once the Tunnel/Access application
 * exist.
 */
import { headers } from "next/headers";
import { notFound } from "next/navigation";

// The whole Host must be a loopback name with an optional port: a prefix check let `[::1]evil.example` through.
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

/** Is `host` (a `Host` header value, e.g. `"localhost:3000"`) a loopback address? */
export function isLocalhostHost(host: string | null): boolean {
  if (!host) return false;
  return LOOPBACK_HOST.test(host);
}

// A refused request reads no language setting, so the Greek and the English sentence both show.
// ui-text-keep: both languages on purpose
export const REFUSED_PAGE = {
  el: "Ο επεξεργαστής Restoria ανοίγει μόνο στον υπολογιστή όπου τρέχει, στη διεύθυνση 127.0.0.1 ή localhost. Ανοίξτε τον από εκεί.",
  en: "The Restoria editor opens only on the computer it runs on, at 127.0.0.1 or localhost. Open it there.",
} as const;

type ControlPlaneAccess = { ok: true; email: string | null } | { ok: false; reason: string };

/** The environment the gate reads `RESTORIA_STAFF` from (`process.env` in the app, a literal in tests). */
export type ControlPlaneEnv = Readonly<Record<string, string | undefined>>;

/**
 * The gate as a pure function of the request's `Host` header and the
 * environment (plan 34, DESIGN §3.3): allowed only when `Host` names a
 * loopback address (a missing or foreign one — DNS rebinding included —
 * is refused) and no `RESTORIA_STAFF` map is configured. Route Handlers call
 * this with `request.headers.get("host")`: `headers()` throws outside a Next
 * request scope and `request.url` carries the bound hostname, not `Host`.
 */
export function accessFor(host: string | null, env: ControlPlaneEnv): ControlPlaneAccess {
  const staffMapConfigured = Boolean(env.RESTORIA_STAFF && env.RESTORIA_STAFF.trim());
  if (!staffMapConfigured && isLocalhostHost(host)) {
    return { ok: true, email: null };
  }
  return {
    ok: false,
    reason: staffMapConfigured
      ? "RESTORIA_STAFF is configured, so hosted access applies — Access-JWT verification is not wired up yet (see docs/developer/ACCESS-MODEL/ §8, post-scaffold p06-* work)."
      : "this request is not from localhost, and no RESTORIA_STAFF map is configured for hosted access yet.",
  };
}

/**
 * Resolves whether the current request may use the control-plane surface.
 * Reads the real request `Host` header via `next/headers` — this is what
 * makes the route fundamentally dynamic (see `../layout.tsx`'s note on why
 * that is fine here and never allowed to leak into a static export).
 */
export async function controlPlaneAccess(): Promise<ControlPlaneAccess> {
  return accessFor((await headers()).get("host"), process.env);
}

/**
 * For every control-plane **page**, before it reads anything: a layout that
 * hides its children does not stop them rendering or entering the RSC payload
 * (Next 16 authentication guide), so each page checks for itself. Denied ⇒
 * the 404 page, which says nothing about why.
 */
export async function requireControlPlane(): Promise<Extract<ControlPlaneAccess, { ok: true }>> {
  const access = await controlPlaneAccess();
  if (!access.ok) notFound();
  return access;
}
