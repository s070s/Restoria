import assert from "node:assert/strict";
import { test } from "node:test";
import { content as bundledContent } from "./forms";
import { handleNewsletterSignup, newsletterStatus, returnPathFor, type NewsletterSettings } from "./newsletter";
import { MAX_NEWSLETTER_BYTES } from "./request-guards";

const KEY = "xkeysib-test-0123456789abcdef";
const BREVO_URL = "https://api.brevo.com/v3/contacts/doubleOptinConfirmation";

/** A site whose Brevo list, confirmation template and domain are all set. */
const CONFIGURED: NewsletterSettings = {
  brevo: { listId: 12, doiTemplateId: 3, returnPage: null },
  domain: "iatreio.example",
  pages: [
    { slug: "home", enabled: true },
    { slug: "services", enabled: true },
    { slug: "about", enabled: false },
  ],
};

interface FetchCall {
  url: string;
  init: RequestInit;
}

/** Replaces `fetch` so no call ever leaves the process; `answer` is what Brevo says (a throw = no answer). */
function mockFetch(answer: () => Response = () => new Response(null, { status: 201 })) {
  const calls: FetchCall[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return answer();
  }) as typeof fetch;
  return { calls, restore: () => (globalThis.fetch = original) };
}

/** Collects `console.error` lines while `run` runs. */
async function captureErrors<T>(run: () => Promise<T>): Promise<{ value: T; logged: string[] }> {
  const logged: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => logged.push(args.map((arg) => JSON.stringify(arg)).join(" "));
  try {
    return { value: await run(), logged };
  } finally {
    console.error = original;
  }
}

function signupRequest(body: BodyInit, headers: Record<string, string> = {}, extra: RequestInit = {}): Request {
  return new Request("https://example.test/api/newsletter", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
    ...extra,
  });
}

const VALID_SIGNUP = JSON.stringify({ email: "visitor@example.com" });

test("newsletterStatus: 200 for a signup, 503 while Brevo is not set up, 502 when Brevo failed, 400 for a bad request", () => {
  assert.equal(newsletterStatus({ ok: true }), 200);
  assert.equal(newsletterStatus({ ok: false, error: "newsletter_unavailable" }), 503);
  assert.equal(newsletterStatus({ ok: false, error: "newsletter_failed" }), 502);
  assert.equal(newsletterStatus({ ok: false }), 400);
});

test("handleNewsletterSignup returns {ok:false} on a malformed JSON body", async () => {
  const { calls, restore } = mockFetch();
  try {
    assert.deepEqual(await handleNewsletterSignup(signupRequest("not json"), KEY, CONFIGURED), { ok: false });
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup returns {ok:false} when the email fails newsletterSchema", async () => {
  const { calls, restore } = mockFetch();
  try {
    const request = signupRequest(JSON.stringify({ email: "not-an-email" }));
    assert.deepEqual(await handleNewsletterSignup(request, KEY, CONFIGURED), { ok: false });
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup answers newsletter_unavailable, without calling Brevo, while the bundled content.json has no Brevo set-up", async () => {
  const { calls, restore } = mockFetch();
  // The default settings read the bundled content/content.json. A site repository's own copy may already
  // have its Brevo list, template and Turnstile key set, so the test clears them for its own run.
  const integrations = bundledContent.integrations;
  const saved = { listId: integrations.brevo.listId, doiTemplateId: integrations.brevo.doiTemplateId, siteKey: integrations.turnstile.siteKey };
  integrations.brevo.listId = null;
  integrations.brevo.doiTemplateId = null;
  integrations.turnstile.siteKey = null;
  try {
    const result = await handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY);
    assert.deepEqual(result, { ok: false, error: "newsletter_unavailable" });
    assert.equal(calls.length, 0);
  } finally {
    integrations.brevo.listId = saved.listId;
    integrations.brevo.doiTemplateId = saved.doiTemplateId;
    integrations.turnstile.siteKey = saved.siteKey;
    restore();
  }
});

test("handleNewsletterSignup answers newsletter_unavailable when any one of the key, the list, the template or the domain is missing", async () => {
  const { calls, restore } = mockFetch();
  try {
    const unavailable = { ok: false, error: "newsletter_unavailable" };
    assert.deepEqual(await handleNewsletterSignup(signupRequest(VALID_SIGNUP), undefined, CONFIGURED), unavailable, "no key");
    assert.deepEqual(await handleNewsletterSignup(signupRequest(VALID_SIGNUP), "", CONFIGURED), unavailable, "an empty key");
    const gaps: NewsletterSettings[] = [
      { ...CONFIGURED, brevo: { listId: null, doiTemplateId: 3, returnPage: null } },
      { ...CONFIGURED, brevo: { listId: 12, doiTemplateId: null, returnPage: null } },
      { ...CONFIGURED, domain: null },
    ];
    for (const settings of gaps) {
      assert.deepEqual(await handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY, settings), unavailable, JSON.stringify(settings));
    }
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup refuses before reading the body while Brevo is not set up", async () => {
  const request = signupRequest(VALID_SIGNUP);
  assert.deepEqual(await handleNewsletterSignup(request, undefined, CONFIGURED), { ok: false, error: "newsletter_unavailable" });
  assert.equal(request.bodyUsed, false);
});

test("handleNewsletterSignup sends one double opt-in call to Brevo with the key, the list and the template, and answers {ok:true}", async () => {
  const { calls, restore } = mockFetch();
  try {
    assert.deepEqual(await handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY, CONFIGURED), { ok: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, BREVO_URL);
    assert.equal(calls[0].init.method, "POST");
    assert.equal((calls[0].init.headers as Record<string, string>)["api-key"], KEY);
    assert.deepEqual(JSON.parse(String(calls[0].init.body)), {
      email: "visitor@example.com",
      includeListIds: [12],
      redirectionUrl: "https://iatreio.example/",
      templateId: 3,
    });
  } finally {
    restore();
  }
});

test("returnPathFor: the chosen page in the visitor's language, else the site's root", () => {
  const choosing = (returnPage: string | null): NewsletterSettings => ({ ...CONFIGURED, brevo: { ...CONFIGURED.brevo, returnPage } });
  assert.equal(returnPathFor(choosing("services"), "el"), "/el/services");
  assert.equal(returnPathFor(choosing("services"), "en"), "/en/services");
  assert.equal(returnPathFor(choosing("services"), undefined), "/el/services", "an older form sends no language: Greek");
  assert.equal(returnPathFor(choosing(null), "en"), "/", "none chosen: the root, as before the field existed");
  assert.equal(returnPathFor(choosing("home"), "en"), "/");
  assert.equal(returnPathFor(choosing("about"), "el"), "/", "a page switched off");
  assert.equal(returnPathFor(choosing("deleted-page"), "el"), "/", "a page that no longer exists");
});

test("handleNewsletterSignup sends Brevo the chosen return page in the language the visitor signed up in", async () => {
  const { calls, restore } = mockFetch();
  try {
    const settings: NewsletterSettings = { ...CONFIGURED, brevo: { ...CONFIGURED.brevo, returnPage: "services" } };
    const request = signupRequest(JSON.stringify({ email: "visitor@example.com", locale: "en" }));
    assert.deepEqual(await handleNewsletterSignup(request, KEY, settings), { ok: true });
    assert.equal(JSON.parse(String(calls[0].init.body)).redirectionUrl, "https://iatreio.example/en/services");
  } finally {
    restore();
  }
});

test("handleNewsletterSignup treats Brevo's «already subscribed» as a success: the visitor is on the list", async () => {
  const duplicate = () => new Response(JSON.stringify({ code: "duplicate_parameter", message: "Contact already exist" }), { status: 400 });
  const { restore } = mockFetch(duplicate);
  try {
    const { value, logged } = await captureErrors(() => handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY, CONFIGURED));
    assert.deepEqual(value, { ok: true });
    assert.deepEqual(logged, []);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup answers newsletter_failed for any other Brevo refusal, and logs it without the key", async () => {
  const refusals = [
    () => new Response(JSON.stringify({ code: "unauthorized", message: "Key not found" }), { status: 401 }),
    () => new Response(JSON.stringify({ code: "invalid_parameter", message: "templateId is not valid" }), { status: 400 }),
    () => new Response("upstream error", { status: 500 }),
  ];
  for (const refusal of refusals) {
    const { restore } = mockFetch(refusal);
    try {
      const { value, logged } = await captureErrors(() => handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY, CONFIGURED));
      assert.deepEqual(value, { ok: false, error: "newsletter_failed" });
      assert.equal(logged.length, 1);
      assert.ok(!logged[0].includes(KEY), "the Brevo key never reaches the log");
    } finally {
      restore();
    }
  }
});

test("handleNewsletterSignup logs only Brevo's status and error code, never its message or body (AUD-15-d-003)", async () => {
  const body = { code: "invalid_parameter", message: "visitor@example.com is not a valid contact for list 12" };
  const { restore } = mockFetch(() => new Response(JSON.stringify(body), { status: 400 }));
  try {
    const { logged } = await captureErrors(() => handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY, CONFIGURED));
    assert.equal(logged.length, 1);
    assert.match(logged[0], /status=400/);
    assert.match(logged[0], /code=invalid_parameter/);
    assert.doesNotMatch(logged[0], /visitor@example\.com|not a valid contact/);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup answers newsletter_failed when Brevo does not answer at all", async () => {
  const { restore } = mockFetch(() => {
    throw new TypeError("network down");
  });
  try {
    const { value } = await captureErrors(() => handleNewsletterSignup(signupRequest(VALID_SIGNUP), KEY, CONFIGURED));
    assert.deepEqual(value, { ok: false, error: "newsletter_failed" });
  } finally {
    restore();
  }
});

test("handleNewsletterSignup returns {ok:false} for an otherwise valid signup whose body is not declared application/json", async () => {
  const { calls, restore } = mockFetch();
  try {
    // `text/plain` is what a cross-site HTML form (or a string body with no
    // explicit type) sends; without the guard each of these would be signed up.
    for (const contentType of ["text/plain;charset=UTF-8", "application/x-www-form-urlencoded", ""]) {
      const request = signupRequest(VALID_SIGNUP, { "Content-Type": contentType });
      assert.deepEqual(await handleNewsletterSignup(request, KEY, CONFIGURED), { ok: false }, contentType);
    }
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup answers forbidden_origin (403) for a request the browser labels cross-site, or with a foreign Origin", async () => {
  const { calls, restore } = mockFetch();
  try {
    const foreign: Array<Record<string, string>> = [{ "Sec-Fetch-Site": "cross-site" }, { Origin: "https://evil.example" }];
    for (const headers of foreign) {
      const result = await handleNewsletterSignup(signupRequest(VALID_SIGNUP, headers), KEY, CONFIGURED);
      assert.deepEqual(result, { ok: false, error: "forbidden_origin" }, JSON.stringify(headers));
      assert.equal(newsletterStatus(result), 403);
    }
    assert.equal(calls.length, 0);
  } finally {
    restore();
  }
});

test("handleNewsletterSignup still accepts the signup exactly as src/lib/submit.ts sends it (same-origin, application/json)", async () => {
  const { calls, restore } = mockFetch();
  try {
    const request = signupRequest(VALID_SIGNUP, { Origin: "https://example.test", "Sec-Fetch-Site": "same-origin" });
    assert.deepEqual(await handleNewsletterSignup(request, KEY, CONFIGURED), { ok: true });
    assert.equal(calls.length, 1);
  } finally {
    restore();
  }
});

/** A perfectly valid signup padded with trailing whitespace (legal JSON) to exactly `bytes` bytes. */
function paddedSignup(bytes: number): string {
  return VALID_SIGNUP + " ".repeat(bytes - VALID_SIGNUP.length);
}

test("handleNewsletterSignup reads at most 4 KiB: exactly 4096 bytes is still a signup, one more is {ok:false}", async () => {
  const { restore } = mockFetch();
  try {
    assert.equal(MAX_NEWSLETTER_BYTES, 4 * 1024);
    const signup = (bytes: number) => handleNewsletterSignup(signupRequest(paddedSignup(bytes)), KEY, CONFIGURED);
    assert.deepEqual(await signup(MAX_NEWSLETTER_BYTES), { ok: true });
    assert.deepEqual(await signup(MAX_NEWSLETTER_BYTES + 1), { ok: false });
    // A megabyte of a body that is otherwise a perfectly good signup.
    assert.deepEqual(await signup(1024 * 1024), { ok: false });
  } finally {
    restore();
  }
});

test("handleNewsletterSignup refuses a Content-Length over the cap without reading the body", async () => {
  const request = signupRequest(VALID_SIGNUP, { "Content-Length": String(1024 * 1024) });
  assert.deepEqual(await handleNewsletterSignup(request, KEY, CONFIGURED), { ok: false });
  assert.equal(request.bodyUsed, false);
});

test("handleNewsletterSignup stops reading a chunked body (no Content-Length) at the cap instead of buffering it whole", async () => {
  let pulled = 0;
  const chunks = 5000;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      controller.enqueue(new Uint8Array(1024).fill(0x20));
      if (pulled >= chunks) controller.close();
    },
  });
  const request = signupRequest(stream, {}, { duplex: "half" } as RequestInit);
  assert.deepEqual(await handleNewsletterSignup(request, KEY, CONFIGURED), { ok: false });
  assert.ok(pulled < 100, `read ${pulled} of ${chunks} 1 KiB chunks — it should stop right after the 4 KiB cap`);
});
