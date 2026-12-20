import assert from "node:assert/strict";
import { test } from "node:test";
import { KEEPALIVE_EMAIL_SUBJECT, keepBrevoKeyAlive } from "./brevo-keepalive";
import type { EmailMessageBuilder, SendEmail } from "./email";
import { content } from "./forms";
import worker from "./index";

const KEY = "xkeysib-test-0123456789abcdef";
const INBOX = "inbox@example.com";
const LIST_URL = "https://api.brevo.com/v3/contacts/lists/12";

interface FetchCall {
  url: string;
  init: RequestInit;
}

/** A fetch that records its calls; `answer` is what Brevo says (a throw = no answer). */
function fakeFetch(answer: (init: RequestInit) => Response | Promise<Response>) {
  const calls: FetchCall[] = [];
  const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return answer(init ?? {});
  }) as typeof fetch;
  return { calls, fetcher };
}

/** A FORM_EMAIL binding that records the messages sent; `fail` makes `send` throw. */
function fakeEmail(fail = false) {
  const sent: EmailMessageBuilder[] = [];
  const binding: SendEmail = {
    async send(message) {
      if (fail) throw new Error("quota exceeded");
      sent.push(message);
      return { messageId: "m1" };
    },
  };
  return { sent, binding };
}

/** Collects every console line (all levels) while `run` runs. */
async function captureConsole<T>(run: () => Promise<T>): Promise<{ value: T; logged: string[] }> {
  const logged: string[] = [];
  const originals = { log: console.log, info: console.info, warn: console.warn, error: console.error };
  const collect = (...args: unknown[]) => void logged.push(args.map((arg) => (typeof arg === "string" ? arg : JSON.stringify(arg))).join(" "));
  console.log = collect;
  console.info = collect;
  console.warn = collect;
  console.error = collect;
  try {
    return { value: await run(), logged };
  } finally {
    Object.assign(console, originals);
  }
}

/** Runs `run` with the bundled document's Brevo list set to `listId`, then puts it back. */
async function withBrevoList<T>(listId: string | number | null, run: () => Promise<T>): Promise<T> {
  const brevo = content.integrations.brevo;
  const before = brevo.listId;
  brevo.listId = listId;
  try {
    return await run();
  } finally {
    brevo.listId = before;
  }
}

function setUp(answer: (init: RequestInit) => Response | Promise<Response>, key: string | undefined | null = KEY, failEmail = false) {
  const http = fakeFetch(answer);
  const email = fakeEmail(failEmail);
  const env = { BREVO_API_KEY: key ?? undefined, FORM_EMAIL: email.binding, FORM_EMAIL_TO: INBOX };
  return { http, email, env };
}

test("alive: a 2xx answer is one read-only call with the key in the api-key header, one log line, no e-mail", async () => {
  const { http, email, env } = setUp(() => new Response("{}", { status: 200 }));
  const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));

  assert.equal(value, "alive");
  assert.equal(http.calls.length, 1);
  assert.equal(http.calls[0].url, LIST_URL);
  const init = http.calls[0].init;
  assert.equal(init.method === undefined || init.method === "GET", true, "read-only");
  assert.equal(init.body, undefined);
  assert.equal(init.redirect, "manual", "workerd accepts only follow or manual");
  assert.ok(init.signal instanceof AbortSignal, "has a timeout");
  const headers = new Headers(init.headers);
  assert.equal(headers.get("api-key"), KEY);
  assert.equal(headers.get("accept"), "application/json");
  assert.equal(email.sent.length, 0);
  assert.equal(logged.length, 1);
  assert.ok(!logged.join("\n").includes(KEY), "the key is not logged");
});

test("a list id given as text is put into the URL as it is, safely encoded", async () => {
  const { http, env } = setUp(() => new Response("{}", { status: 200 }));
  await captureConsole(() => withBrevoList("7/../x", () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
  assert.equal(http.calls[0].url, "https://api.brevo.com/v3/contacts/lists/7%2F..%2Fx");
});

for (const status of [401, 403]) {
  test(`${status}: the key is refused, so ONE Greek plain-text e-mail goes out through FORM_EMAIL, without the key`, async () => {
    const { http, email, env } = setUp(() => new Response("{}", { status }));
    const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));

    assert.equal(value, "refused");
    assert.equal(http.calls.length, 1);
    assert.equal(email.sent.length, 1);
    const message = email.sent[0];
    assert.equal(message.subject, KEEPALIVE_EMAIL_SUBJECT);
    assert.equal(message.subject, "Το ενημερωτικό δελτίο του ιστότοπου σταμάτησε");
    assert.equal(message.from, `no-reply@${content.identity.domain}`);
    assert.equal(message.to, INBOX, "to is FORM_EMAIL_TO (AUD-05-a-002)");
    assert.equal(message.html, undefined, "plain text");
    assert.match(message.text ?? "", /Brevo/);
    assert.match(message.text ?? "", /δεν λειτουργεί/);
    assert.ok(!JSON.stringify(message).includes(KEY), "the key is not in the e-mail");
    assert.ok(!logged.join("\n").includes(KEY), "the key is not logged");
    assert.ok(logged.length >= 1);
  });
}

test("500: Brevo's own trouble is logged only, no e-mail", async () => {
  const { http, email, env } = setUp(() => new Response("oops", { status: 500 }));
  const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
  assert.equal(value, "unexpected");
  assert.equal(email.sent.length, 0);
  assert.equal(logged.length, 1);
  assert.match(logged[0], /500/);
});

test("404 and 429 are no reason to e-mail either", async () => {
  for (const status of [404, 429]) {
    const { http, email, env } = setUp(() => new Response("", { status }));
    const { value } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
    assert.equal(value, "unexpected");
    assert.equal(email.sent.length, 0);
  }
});

test("a network error is logged only, no e-mail, and the key stays out of the log even if the error quotes it", async () => {
  const { http, email, env } = setUp(() => {
    throw new TypeError(`fetch failed while sending ${KEY}`);
  });
  const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
  assert.equal(value, "unreachable");
  assert.equal(email.sent.length, 0);
  assert.equal(logged.length, 1);
  assert.ok(!logged[0].includes(KEY));
});

test("a redirect (redirect: manual hands the 3xx back) is unexpected: logged only, no e-mail", async () => {
  const { http, email, env } = setUp(
    () => new Response(null, { status: 302, headers: { location: "https://example.com/elsewhere" } }),
  );
  const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
  assert.equal(value, "unexpected");
  assert.equal(email.sent.length, 0);
  assert.ok(!logged.join("\n").includes(KEY));
});

test("a timeout: the call is aborted after timeoutMs, logged only, no e-mail", async () => {
  const { http, email, env } = setUp(
    (init) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      }),
  );
  const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher, timeoutMs: 20 })));
  assert.equal(value, "unreachable");
  assert.equal(email.sent.length, 0);
  assert.equal(logged.length, 1);
});

test("not configured: no list id means no call and no e-mail", async () => {
  const { http, email, env } = setUp(() => new Response("{}", { status: 200 }));
  const { value } = await captureConsole(() => withBrevoList(null, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
  assert.equal(value, "not_configured");
  assert.equal(http.calls.length, 0);
  assert.equal(email.sent.length, 0);
});

test("not configured: no BREVO_API_KEY means no call and no e-mail", async () => {
  for (const key of [null, ""]) {
    const { http, email, env } = setUp(() => new Response("{}", { status: 200 }), key);
    const { value } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
    assert.equal(value, "not_configured");
    assert.equal(http.calls.length, 0);
    assert.equal(email.sent.length, 0);
  }
});

test("a refused key whose e-mail cannot be sent is logged, never thrown, and the log has no key", async () => {
  const { http, email, env } = setUp(() => new Response("{}", { status: 401 }), KEY, true);
  const { value, logged } = await captureConsole(() => withBrevoList(12, () => keepBrevoKeyAlive(env, { fetch: http.fetcher })));
  assert.equal(value, "refused");
  assert.equal(email.sent.length, 0);
  assert.ok(logged.some((line) => line.includes("quota exceeded")));
  assert.ok(!logged.join("\n").includes(KEY));
});

test("the worker's scheduled handler runs the keep-alive through ctx.waitUntil", async () => {
  const { http, email, env } = setUp(() => new Response("{}", { status: 401 }));
  const waited: Promise<unknown>[] = [];
  const ctx = { waitUntil: (promise: Promise<unknown>) => void waited.push(promise), passThroughOnException() {} };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = http.fetcher;
  try {
    await captureConsole(async () => {
      await withBrevoList(12, async () => {
        worker.scheduled({ scheduledTime: 0, cron: "23 5 * * MON" }, { ...env, ASSETS: { fetch: async () => new Response() }, TURNSTILE_SECRET_KEY: "t" }, ctx);
        assert.equal(waited.length, 1, "the work is handed to waitUntil");
        await Promise.all(waited);
      });
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(http.calls.length, 1);
  assert.equal(email.sent.length, 1);
});
