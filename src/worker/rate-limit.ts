/**
 * Per-IP throttle for the Worker's two unauthenticated POST routes — `POST
 * /api/forms/:formId` and `POST /api/newsletter` (plan 31, p31-06).
 *
 * Why it exists: `/api/newsletter` has no Turnstile and no other throttle, so
 * once `integrations.brevo` is configured anyone can post an unbounded stream
 * of `{ email }` bodies and make Brevo send a double-opt-in mail to each
 * address from the client's own domain — email-bombing third parties, burning
 * the free Brevo quota and the sender's reputation. `/api/forms/*` leans on
 * Turnstile alone. A `workers.dev` host has no zone, so Cloudflare's WAF
 * rate-limiting rules are not available; Workers' own Rate Limiting binding
 * (`wrangler.jsonc`'s `ratelimits`, bound here as `PUBLIC_RATE_LIMIT`) is the
 * free option.
 *
 * What it is not: Cloudflare documents the binding as permissive and
 * eventually consistent, with a separate counter per key *per Cloudflare
 * location* — "not an accurate accounting system". It blunts one client
 * hammering the routes; it is not a global quota and does not stop an attacker
 * who spreads requests over many addresses. Turnstile on the newsletter form
 * would be the stronger control (a front-end change, not done here).
 *
 * Two deliberate non-failures:
 * - No limiter bound (`undefined`) means "not throttled" — unit tests and any
 *   deploy whose `wrangler.jsonc` lacks the `ratelimits` block run unthrottled,
 *   so the docs (README, RUNBOOK §4) tell an operator to keep that block.
 * - A limiter that *throws* is logged (the error's message only — never the key,
 *   which contains the visitor's IP) and the request is allowed: this guards
 *   abuse, not access, and a limiter fault must not turn into an outage of the
 *   site's contact form.
 */
import { json } from "./response";

/** The one method of Cloudflare's Workers Rate Limiting binding this Worker
 *  uses (hand-typed, like every other binding here — see `./index`'s
 *  docblock on why there is no `@cloudflare/workers-types`). */
export interface RateLimiter {
  limit(opts: { key: string }): Promise<{ success: boolean }>;
}

/** How long a limited client is told to wait — the binding's `period` in
 *  `wrangler.jsonc` (60 s), so `Retry-After` never promises an earlier retry
 *  than the window allows. */
const RETRY_AFTER_SECONDS = "60";

/**
 * The eight 16-bit words of an IPv6 address, or `null` when `ip` is not a
 * well-formed one. Understands `::` (standing for one or more zero words), a
 * trailing dotted IPv4 (`::ffff:203.0.113.7`) and a `%zone` suffix.
 */
function parseIpv6(ip: string): number[] | null {
  const halves = ip.split("%")[0].split("::");
  if (halves.length > 2) return null;

  // `allowIpv4` — only the very end of an address may be a dotted quad.
  const wordsOf = (part: string, allowIpv4: boolean): number[] | null => {
    if (part === "") return [];
    const pieces = part.split(":");
    const words: number[] = [];
    for (const [i, piece] of pieces.entries()) {
      const quad = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(piece);
      if (quad && allowIpv4 && i === pieces.length - 1) {
        const octets = quad.slice(1).map(Number);
        if (octets.some((octet) => octet > 255)) return null;
        words.push(octets[0] * 256 + octets[1], octets[2] * 256 + octets[3]);
      } else if (/^[0-9a-f]{1,4}$/i.test(piece)) {
        words.push(parseInt(piece, 16));
      } else {
        return null;
      }
    }
    return words;
  };

  const head = wordsOf(halves[0], halves.length === 1);
  const tail = halves.length === 2 ? wordsOf(halves[1], true) : [];
  if (!head || !tail) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  return [...head, ...Array<number>(missing).fill(0), ...tail];
}

/**
 * What one client counts as for the throttle. An IPv4 address is itself. An
 * IPv6 client is its /64 — the first four groups, however the address is
 * written — because a network hands a customer a whole /64 (2^64 addresses):
 * keyed on the full address, one client could send from as many "clients" as
 * it liked and every one would get a fresh allowance. An IPv4-mapped address
 * (`::ffff:203.0.113.7`) is the IPv4 client it stands for, not part of the
 * all-zero /64 every such address shares. Anything with a `:` that is not a
 * well-formed IPv6 address, and a missing header, keep their old keys.
 */
function clientKey(ip: string | null): string {
  if (ip === null) return "unknown";
  if (!ip.includes(":")) return ip;

  const words = parseIpv6(ip);
  if (!words) return ip;
  if (words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff) {
    return `${words[6] >> 8}.${words[6] & 255}.${words[7] >> 8}.${words[7] & 255}`;
  }
  return `${words.slice(0, 4).map((word) => word.toString(16)).join(":")}::/64`;
}

/**
 * `null` when the request may proceed; otherwise the `429` response to return
 * instead of running the route. `route` names the route so the same client
 * gets a separate allowance on each (`forms:<client>`, `newsletter:<client>`,
 * where a client is an IPv4 address or an IPv6 /64 — see `clientKey`).
 * `CF-Connecting-IP` is set by Cloudflare's edge and overwrites anything a
 * client sends; it is only ever missing on a local `wrangler dev`, where every
 * request then shares the `unknown` bucket.
 */
export async function enforceRateLimit(
  limiter: RateLimiter | undefined,
  route: string,
  request: Request,
): Promise<Response | null> {
  if (!limiter) return null;

  const key = `${route}:${clientKey(request.headers.get("CF-Connecting-IP"))}`;
  let allowed: boolean;
  try {
    allowed = (await limiter.limit({ key })).success === true;
  } catch (err) {
    console.error(
      `[rate-limit] limiter call failed, request allowed: route=${route} error=${
        err instanceof Error ? err.name : "non-error"
      }`,
    );
    return null;
  }
  if (allowed) return null;

  return json({ ok: false, error: "rate_limited" }, 429, { "Retry-After": RETRY_AFTER_SECONDS });
}
