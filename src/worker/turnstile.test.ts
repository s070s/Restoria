import assert from "node:assert/strict";
import { test } from "node:test";
import { verifyTurnstile, withTurnstileGuard } from "./turnstile";

function mockFetch(response: unknown, ok = true) {
  const calls: [RequestInfo | URL, RequestInit | undefined][] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    calls.push([input, init]);
    return {
      ok,
      json: async () => response,
    } as Response;
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

test("verifyTurnstile posts secret/response/remoteip to the siteverify endpoint", async () => {
  const { calls, restore } = mockFetch({ success: true });
  try {
    const ok = await verifyTurnstile("the-token", "the-secret", "1.2.3.4");
    assert.equal(ok, true);
    assert.equal(calls.length, 1);
    const [url, init] = calls[0];
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    assert.equal(init?.method, "POST");
    const body = init?.body as URLSearchParams;
    assert.equal(body.get("secret"), "the-secret");
    assert.equal(body.get("response"), "the-token");
    assert.equal(body.get("remoteip"), "1.2.3.4");
  } finally {
    restore();
  }
});

test("verifyTurnstile omits remoteip entirely when not given", async () => {
  const { calls, restore } = mockFetch({ success: true });
  try {
    await verifyTurnstile("the-token", "the-secret");
    const body = calls[0][1]?.body as URLSearchParams;
    assert.equal(body.has("remoteip"), false);
  } finally {
    restore();
  }
});

test("verifyTurnstile returns false when Cloudflare reports success: false", async () => {
  const { restore } = mockFetch({ success: false, "error-codes": ["invalid-input-response"] });
  try {
    assert.equal(await verifyTurnstile("bad-token", "secret"), false);
  } finally {
    restore();
  }
});

test("verifyTurnstile returns false on a non-ok HTTP response, not a throw", async () => {
  const { restore } = mockFetch({}, false);
  try {
    assert.equal(await verifyTurnstile("token", "secret"), false);
  } finally {
    restore();
  }
});

test("verifyTurnstile returns false when fetch rejects or the answer is not JSON, never a throw (AUD-05-a-001)", async () => {
  const original = globalThis.fetch;
  const originalError = console.error;
  const logged: string[] = [];
  console.error = (...args: unknown[]) => logged.push(args.join(" "));
  try {
    globalThis.fetch = (async () => {
      throw new TypeError("network down secret-detail");
    }) as typeof fetch;
    assert.equal(await verifyTurnstile("token", "secret"), false);

    globalThis.fetch = (async () => ({
      ok: true,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    })) as unknown as typeof fetch;
    assert.equal(await verifyTurnstile("token", "secret"), false);
    assert.deepEqual(logged, [
      "[turnstile] siteverify failed: error=TypeError",
      "[turnstile] siteverify failed: error=SyntaxError",
    ]);
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
  }
});

test("withTurnstileGuard: a failed check short-circuits before onVerified ever runs", async () => {
  const { restore } = mockFetch({ success: false });
  let onVerifiedCalls = 0;
  try {
    const result = await withTurnstileGuard("bad-token", "secret", undefined, async () => {
      onVerifiedCalls += 1;
      return { ok: true as const };
    });
    assert.deepEqual(result, { ok: false, error: "turnstile_failed" });
    assert.equal(onVerifiedCalls, 0, "onVerified (field validation) must never run after a failed check");
  } finally {
    restore();
  }
});

test("withTurnstileGuard: a passing check runs onVerified and returns its result", async () => {
  const { restore } = mockFetch({ success: true });
  try {
    const result = await withTurnstileGuard("good-token", "secret", undefined, async () => ({
      ok: true as const,
      formId: "contact",
    }));
    assert.deepEqual(result, { ok: true, formId: "contact" });
  } finally {
    restore();
  }
});
