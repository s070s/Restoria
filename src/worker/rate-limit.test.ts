import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { enforceRateLimit, type RateLimiter } from "./rate-limit";

/** A fake binding that answers every `limit()` with `success` and records the
 *  keys it was asked about. */
function fakeLimiter(success: boolean): { limiter: RateLimiter; keys: string[] } {
  const keys: string[] = [];
  return {
    keys,
    limiter: {
      async limit({ key }) {
        keys.push(key);
        return { success };
      },
    },
  };
}

function post(ip?: string): Request {
  return new Request("https://example.test/api/newsletter", {
    method: "POST",
    headers: ip ? { "CF-Connecting-IP": ip } : {},
  });
}

test("enforceRateLimit: a limiter that says no gets a 429 with Retry-After 60 and the rate_limited JSON body", async () => {
  const { limiter } = fakeLimiter(false);
  const res = await enforceRateLimit(limiter, "newsletter", post("203.0.113.7"));
  assert.ok(res, "expected a Response");
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("Retry-After"), "60");
  assert.equal(res.headers.get("Content-Type"), "application/json");
  assert.deepEqual(await res.json(), { ok: false, error: "rate_limited" });
});

test("enforceRateLimit: a limiter that says yes lets the request through (null)", async () => {
  const { limiter, keys } = fakeLimiter(true);
  assert.equal(await enforceRateLimit(limiter, "forms", post("203.0.113.7")), null);
  assert.equal(keys.length, 1, "the limiter must actually have been consulted");
});

test("enforceRateLimit: no limiter bound (unit tests, a deploy without the ratelimits block) is not throttled", async () => {
  assert.equal(await enforceRateLimit(undefined, "forms", post("203.0.113.7")), null);
});

test("enforceRateLimit: the key is the route plus CF-Connecting-IP — an IPv6 client by its /64", async () => {
  const { limiter, keys } = fakeLimiter(true);
  await enforceRateLimit(limiter, "forms", post("203.0.113.7"));
  await enforceRateLimit(limiter, "newsletter", post("2001:db8::1"));
  assert.deepEqual(keys, ["forms:203.0.113.7", "newsletter:2001:db8:0:0::/64"]);
});

/** The key `enforceRateLimit` asks the limiter about for a client at `ip`. */
async function keyFor(ip: string, route = "forms"): Promise<string> {
  const { limiter, keys } = fakeLimiter(true);
  await enforceRateLimit(limiter, route, post(ip));
  return keys[0];
}

/** A binding that lets each key through `allowance` times and then says no — what the real one does per period. */
function countingLimiter(allowance: number): RateLimiter {
  const seen = new Map<string, number>();
  return {
    async limit({ key }) {
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      return { success: count <= allowance };
    },
  };
}

test("enforceRateLimit: every address of one IPv6 /64 shares one allowance, not one each", async () => {
  // Three hosts of the same /64 — a home or office network hands a client a whole /64,
  // so keying on the full address gave it billions of allowances.
  const limiter = countingLimiter(2);
  const inOneNetwork = ["2001:db8:1:2::1", "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:0DB8:0001:0002:0000:0000:0000:0003"];
  const statuses: Array<number | null> = [];
  for (const ip of inOneNetwork) {
    const res = await enforceRateLimit(limiter, "newsletter", post(ip));
    statuses.push(res?.status ?? null);
  }
  assert.deepEqual(statuses, [null, null, 429], "the third address, from the same /64, is over the allowance of two");

  // A different /64 is a different client.
  assert.equal(await enforceRateLimit(limiter, "newsletter", post("2001:db8:1:3::1")), null);
  // And the same /64 still has a separate allowance on the other route.
  assert.equal(await enforceRateLimit(limiter, "forms", post("2001:db8:1:2::9")), null);
});

test("enforceRateLimit: the /64 key is the first four groups whatever the spelling — compressed, padded, upper-case or with a zone", async () => {
  const same = [
    "2001:db8:1:2::1",
    "2001:db8:1:2:0:0:0:1",
    "2001:0db8:0001:0002:0000:0000:0000:0001",
    "2001:DB8:1:2:ffff:ffff:ffff:ffff",
    "2001:db8:1:2::",
    "2001:db8:1:2:3:4:5:6%eth0",
  ];
  for (const ip of same) assert.equal(await keyFor(ip), "forms:2001:db8:1:2::/64", ip);

  // `::` can stand for groups inside the /64 as well as after it.
  assert.equal(await keyFor("2001:db8::5:6:7:8"), "forms:2001:db8:0:0::/64");
  assert.equal(await keyFor("2001::1:2:3"), "forms:2001:0:0:0::/64");
  assert.equal(await keyFor("::1"), "forms:0:0:0:0::/64");
  assert.equal(await keyFor("::"), "forms:0:0:0:0::/64");
  assert.equal(await keyFor("fe80::1"), "forms:fe80:0:0:0::/64");
  assert.equal(await keyFor("1:2:3:4:5:6:7::"), "forms:1:2:3:4::/64");

  // The fourth group is the last one that counts.
  assert.notEqual(await keyFor("2001:db8:1:2::1"), await keyFor("2001:db8:1:3::1"));
  assert.notEqual(await keyFor("2001:db8:1:2::1"), await keyFor("2001:db8:2:2::1"));
  assert.notEqual(await keyFor("2001:db8:1:2::1"), await keyFor("2001:db9:1:2::1"));
});

test("enforceRateLimit: an IPv4-mapped IPv6 address is counted as the IPv4 client it is, never pooled into one /64", async () => {
  for (const mapped of ["::ffff:203.0.113.7", "::ffff:cb00:7107", "0:0:0:0:0:ffff:203.0.113.7", "::FFFF:203.0.113.7"]) {
    assert.equal(await keyFor(mapped), "forms:203.0.113.7", mapped);
  }
  // Their /64 is all zeros, so treating them as IPv6 would put every IPv4 client
  // behind a dual-stack socket into one bucket.
  assert.notEqual(await keyFor("::ffff:203.0.113.7"), await keyFor("::ffff:198.51.100.9"));
});

test("enforceRateLimit: an IPv4 address is keyed exactly as it was", async () => {
  for (const ip of ["203.0.113.7", "198.51.100.200", "10.0.0.1"]) assert.equal(await keyFor(ip), `forms:${ip}`, ip);
});

test("enforceRateLimit: a value that is not a well-formed IPv6 address is keyed as sent, as before", async () => {
  for (const odd of ["not-an-address:zz", "1:2:3", ":::", "1::2::3", "12345::1", "1:2:3:4:5:6:7:8:9", "g::1", "1.2.3.4::", "::1.2.3"]) {
    assert.equal(await keyFor(odd), `forms:${odd}`, odd);
  }
});

test("enforceRateLimit: the same client has a separate allowance on each route", async () => {
  const { limiter, keys } = fakeLimiter(true);
  await enforceRateLimit(limiter, "forms", post("203.0.113.7"));
  await enforceRateLimit(limiter, "newsletter", post("203.0.113.7"));
  assert.equal(new Set(keys).size, 2);
});

test("enforceRateLimit: without CF-Connecting-IP (a local wrangler dev) every request shares the 'unknown' bucket", async () => {
  const { limiter, keys } = fakeLimiter(true);
  await enforceRateLimit(limiter, "forms", post());
  assert.deepEqual(keys, ["forms:unknown"]);
});

test("enforceRateLimit: only an explicit success: true passes — an odd answer from the binding is not a free pass", async () => {
  const odd: RateLimiter = { limit: async () => ({}) as { success: boolean } };
  const res = await enforceRateLimit(odd, "forms", post("203.0.113.7"));
  assert.equal(res?.status, 429);
});

test("enforceRateLimit: a limiter that throws is logged without the visitor's IP and does not block the request", async () => {
  const logged = mock.method(console, "error", () => {});
  try {
    const broken: RateLimiter = {
      limit: async () => {
        throw new Error("binding unavailable");
      },
    };
    assert.equal(await enforceRateLimit(broken, "forms", post("203.0.113.7")), null);
    assert.equal(logged.mock.callCount(), 1);
    const line = String(logged.mock.calls[0].arguments[0]);
    assert.match(line, /error=Error/);
    assert.doesNotMatch(line, /binding unavailable/, "the error's message never reaches the log (AUD-15-d-003)");
    assert.doesNotMatch(line, /203\.0\.113\.7/, "the key holds the visitor's IP; it must never reach the logs");
  } finally {
    logged.mock.restore();
  }
});
