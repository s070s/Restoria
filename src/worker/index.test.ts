import assert from "node:assert/strict";
import { after as afterAll, before as beforeAll, test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import { parseContent } from "@/lib/schema";
import { content as bundledContent } from "./forms";
import worker from "./index";
import type { RateLimiter } from "./rate-limit";

/** `Env` is deliberately not exported from `index.ts`; this is its type. */
type WorkerEnv = Parameters<typeof worker.fetch>[1];

/**
 * A site repository's own `content/content.json` may already have its Brevo list,
 * confirmation template and Turnstile key set (a live site does), which would turn
 * every newsletter request below into a Turnstile refusal. The tests start from the
 * engine's own state (none of the three set) and `withBrevo` sets only the Brevo pair.
 */
const savedSiteIntegrations = {
  listId: bundledContent.integrations.brevo.listId,
  doiTemplateId: bundledContent.integrations.brevo.doiTemplateId,
  turnstileSiteKey: bundledContent.integrations.turnstile.siteKey,
};
beforeAll(() => {
  bundledContent.integrations.brevo.listId = null;
  bundledContent.integrations.brevo.doiTemplateId = null;
  bundledContent.integrations.turnstile.siteKey = null;
});
afterAll(() => {
  bundledContent.integrations.brevo.listId = savedSiteIntegrations.listId;
  bundledContent.integrations.brevo.doiTemplateId = savedSiteIntegrations.doiTemplateId;
  bundledContent.integrations.turnstile.siteKey = savedSiteIntegrations.turnstileSiteKey;
});

/** The doctor example's forms, its `contact` form among them: a site's own document may declare none. */
const EXAMPLE_FORMS = parseContent(doctorExample).forms;

/** The same forms, with an optional `attachment` file field on `contact`: the one key a file may come under. */
const FORMS_WITH_ATTACHMENT = EXAMPLE_FORMS.map((form) =>
  form.id === "contact"
    ? { ...form, fields: [...form.fields, { id: "attachment", type: "file" as const, label: { el: "Αρχείο", en: "File" }, required: false, placeholder: null, options: [] }] }
    : form,
);

/**
 * Runs `run` with the bundled document's `integrations.formDelivery.enabled` set
 * to `enabled` and its forms set to the doctor example's, then puts both back.
 * Delivery is off by default (the schema's
 * default, and what the bundled document holds unless an operator has switched
 * it on), and while it is off the forms route refuses everything with a 503
 * before it reads a byte — so every test of the pipeline behind that gate says
 * `true`, and the gate's own tests say `false` rather than trust whatever
 * `content/content.json` happens to hold.
 */
async function withDelivery<T>(enabled: boolean, run: () => Promise<T>, forms = EXAMPLE_FORMS): Promise<T> {
  const flag = bundledContent.integrations.formDelivery;
  const before = flag.enabled;
  const formsBefore = bundledContent.forms;
  flag.enabled = enabled;
  bundledContent.forms = forms;
  try {
    return await run();
  } finally {
    flag.enabled = before;
    bundledContent.forms = formsBefore;
  }
}

/**
 * Runs `run` with the bundled document's Brevo list and confirmation template set (its `identity.domain` is
 * already set), then puts them back: while they are unset the newsletter route answers 503
 * `newsletter_unavailable` before it reads a byte, so every test of what lies behind that gate sets them, and
 * passes `BREVO_KEY` as the Worker's `BREVO_API_KEY`.
 */
async function withBrevo<T>(run: () => Promise<T>): Promise<T> {
  const brevo = bundledContent.integrations.brevo;
  const before = { listId: brevo.listId, doiTemplateId: brevo.doiTemplateId };
  brevo.listId = 12;
  brevo.doiTemplateId = 3;
  try {
    return await run();
  } finally {
    brevo.listId = before.listId;
    brevo.doiTemplateId = before.doiTemplateId;
  }
}

const BREVO_KEY = "xkeysib-index-test-0123456789abcdef";
const BREVO_URL = "https://api.brevo.com/v3/contacts/doubleOptinConfirmation";

const CLIENT_IP = "203.0.113.7";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Only the bindings the public routes touch; every test that needs another
 *  one passes it in `extra`. */
function env(extra: Record<string, unknown> = {}): WorkerEnv {
  return {
    ASSETS: { fetch: async () => new Response("asset") },
    TURNSTILE_SECRET_KEY: "turnstile-test-secret",
    FORM_EMAIL_TO: "inbox@example.com",
    ...extra,
  } as unknown as WorkerEnv;
}

/** A fake Workers Rate Limiting binding answering every call with `success`,
 *  recording the keys it was asked about. */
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

/** Replaces `fetch` so Turnstile's siteverify (and Brevo, if it were ever
 *  reached) never leaves the process. `turnstileSuccess` is the verdict it
 *  answers with. */
function stubFetch(turnstileSuccess: boolean) {
  const urls: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return { ok: true, json: async () => ({ success: turnstileSuccess }) } as Response;
  }) as typeof fetch;
  return { urls, restore: () => (globalThis.fetch = original) };
}

function formRequest(): Request {
  const body = new FormData();
  body.set("cf-turnstile-response", "a-token");
  return new Request("https://example.test/api/forms/contact", {
    method: "POST",
    headers: { "CF-Connecting-IP": CLIENT_IP },
    body,
  });
}

function newsletterRequest(): Request {
  return new Request("https://example.test/api/newsletter", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": CLIENT_IP },
    body: JSON.stringify({ email: "visitor@example.com" }),
  });
}

test("POST /api/newsletter answers 429 when the rate limiter says no, before reading the body or calling anything", async () => {
  const { limiter, keys } = fakeLimiter(false);
  const { urls, restore } = stubFetch(true);
  try {
    const request = newsletterRequest();
    const res = await worker.fetch(request, env({ PUBLIC_RATE_LIMIT: limiter }));
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "60");
    assert.deepEqual(await res.json(), { ok: false, error: "rate_limited" });
    assert.deepEqual(keys, [`newsletter:${CLIENT_IP}`]);
    assert.equal(request.bodyUsed, false, "a throttled request's body is never read");
    assert.deepEqual(urls, []);
  } finally {
    restore();
  }
});

test("POST /api/forms/:formId answers 429 when the rate limiter says no, before parsing the body or verifying Turnstile", async () => {
  const { limiter, keys } = fakeLimiter(false);
  const { urls, restore } = stubFetch(true);
  try {
    const request = formRequest();
    const res = await worker.fetch(request, env({ PUBLIC_RATE_LIMIT: limiter }));
    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "60");
    assert.deepEqual(await res.json(), { ok: false, error: "rate_limited" });
    assert.deepEqual(keys, [`forms:${CLIENT_IP}`]);
    assert.equal(request.bodyUsed, false, "a throttled request's body is never read");
    assert.deepEqual(urls, [], "Turnstile's siteverify must not be called for a throttled request");
  } finally {
    restore();
  }
});

test("a request the rate limiter allows still runs the whole route", async () => {
  const forms = fakeLimiter(true);
  const stub = stubFetch(false);
  try {
    const formRes = await withDelivery(true, () =>
      worker.fetch(formRequest(), env({ PUBLIC_RATE_LIMIT: forms.limiter })),
    );
    // Reached Turnstile, which (stubbed) refused the token.
    assert.equal(formRes.status, 403);
    assert.deepEqual(await formRes.json(), { ok: false, error: "turnstile_failed" });
    assert.deepEqual(stub.urls, [TURNSTILE_URL]);
    assert.deepEqual(forms.keys, [`forms:${CLIENT_IP}`]);

    const news = fakeLimiter(true);
    const newsRes = await withBrevo(() => worker.fetch(newsletterRequest(), env({ PUBLIC_RATE_LIMIT: news.limiter, BREVO_API_KEY: BREVO_KEY })));
    assert.equal(newsRes.status, 200);
    assert.deepEqual(await newsRes.json(), { ok: true });
    assert.equal(stub.urls.at(-1), BREVO_URL);
    assert.deepEqual(news.keys, [`newsletter:${CLIENT_IP}`]);
  } finally {
    stub.restore();
  }
});

test("with no PUBLIC_RATE_LIMIT bound the two public routes run unthrottled", async () => {
  const stub = stubFetch(false);
  try {
    assert.equal((await withDelivery(true, () => worker.fetch(formRequest(), env()))).status, 403);
    assert.equal((await withBrevo(() => worker.fetch(newsletterRequest(), env({ BREVO_API_KEY: BREVO_KEY })))).status, 200);
  } finally {
    stub.restore();
  }
});

test("only the two public POST routes consult the limiter — the retired editor routes, non-POST methods and assets never do", async () => {
  const { limiter, keys } = fakeLimiter(false);
  const stub = stubFetch(false);
  try {
    const bound = env({ PUBLIC_RATE_LIMIT: limiter });
    const draft = await worker.fetch(new Request("https://example.test/api/draft"), bound);
    const publish = await worker.fetch(new Request("https://example.test/api/publish", { method: "POST" }), bound);
    const history = await worker.fetch(new Request("https://example.test/api/history"), bound);
    assert.deepEqual([draft.status, publish.status, history.status], [404, 404, 404], "the /admin routes are gone (plan 62)");

    const getForm = await worker.fetch(new Request("https://example.test/api/forms/contact"), bound);
    assert.equal(getForm.status, 405);
    const getNewsletter = await worker.fetch(new Request("https://example.test/api/newsletter"), bound);
    assert.equal(getNewsletter.status, 405);
    const asset = await worker.fetch(new Request("https://example.test/menu"), bound);
    assert.equal(await asset.text(), "asset");

    assert.deepEqual(keys, [], "none of those may spend a visitor's public-route allowance");
  } finally {
    stub.restore();
  }
});

/** A `FORM_EMAIL` binding that records every message it is asked to send. */
function fakeMailer(): { sent: unknown[]; FORM_EMAIL: { send(message: unknown): Promise<{ messageId: string }> } } {
  const sent: unknown[] = [];
  return {
    sent,
    FORM_EMAIL: {
      async send(message) {
        sent.push(message);
        return { messageId: "test-message" };
      },
    },
  };
}

/** A contact-form submission that gets past Turnstile (when `stubFetch(true)`
 *  is in force) and validation, unless `overrides` break a field. */
function contactSubmission(overrides: Record<string, string> = {}, files: File[] = []): Request {
  const body = new FormData();
  body.set("cf-turnstile-response", "a-token");
  const fields = {
    name: "Maria",
    email: "maria@example.com",
    phone: "+302101234567",
    message: "Hello there",
    consent: "true",
    ...overrides,
  };
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  for (const file of files) body.append("attachment", file);
  return new Request("https://example.test/api/forms/contact", {
    method: "POST",
    headers: { "CF-Connecting-IP": CLIENT_IP },
    body,
  });
}

test("POST /api/forms/:formId: a well-formed submission is sent", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    const res = await withDelivery(true, () => worker.fetch(contactSubmission(), env({ FORM_EMAIL: mailer.FORM_EMAIL })));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(mailer.sent.length, 1);
    assert.equal((mailer.sent[0] as { to?: string }).to, "inbox@example.com", "the mail goes to FORM_EMAIL_TO (AUD-05-a-002)");
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: no TURNSTILE_SECRET_KEY is a 503 delivery_disabled with no Turnstile call and nothing sent (AUD-05-d-002)", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  const originalError = console.error;
  console.error = () => {};
  try {
    const res = await withDelivery(true, () =>
      worker.fetch(contactSubmission(), env({ FORM_EMAIL: mailer.FORM_EMAIL, TURNSTILE_SECRET_KEY: undefined })),
    );
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { ok: false, error: "delivery_disabled" });
    assert.equal(stub.urls.length, 0);
    assert.equal(mailer.sent.length, 0);
  } finally {
    console.error = originalError;
    stub.restore();
  }
});

test("POST /api/forms/:formId: a rejecting Turnstile fetch is a 403 turnstile_failed, not a 500 (AUD-05-a-001)", async () => {
  const mailer = fakeMailer();
  const original = globalThis.fetch;
  const originalError = console.error;
  console.error = () => {};
  globalThis.fetch = (async () => {
    throw new TypeError("network down");
  }) as typeof fetch;
  try {
    const res = await withDelivery(true, () => worker.fetch(contactSubmission(), env({ FORM_EMAIL: mailer.FORM_EMAIL })));
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { ok: false, error: "turnstile_failed" });
    assert.equal(mailer.sent.length, 0);
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
  }
});

test("POST /api/forms/:formId: a cross-site request is a 403 forbidden_origin and a non-form content type a 415, before any parsing or Turnstile call (AUD-15-d-002)", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    const crossSite = contactSubmission();
    crossSite.headers.set("Sec-Fetch-Site", "cross-site");
    const otherOrigin = contactSubmission();
    otherOrigin.headers.set("Origin", "https://evil.example");
    for (const request of [crossSite, otherOrigin]) {
      const res = await withDelivery(true, () => worker.fetch(request, env({ FORM_EMAIL: mailer.FORM_EMAIL })));
      assert.equal(res.status, 403);
      assert.deepEqual(await res.json(), { ok: false, error: "forbidden_origin" });
      assert.equal(request.bodyUsed, false, "the body is never read");
    }

    for (const contentType of ["text/plain", "application/json", ""]) {
      const request = new Request("https://example.test/api/forms/contact", {
        method: "POST",
        headers: contentType ? { "Content-Type": contentType } : {},
        body: "name=Maria",
      });
      const res = await withDelivery(true, () => worker.fetch(request, env({ FORM_EMAIL: mailer.FORM_EMAIL })));
      assert.equal(res.status, 415, contentType);
      assert.deepEqual(await res.json(), { ok: false, error: "unsupported_content_type" }, contentType);
      assert.equal(request.bodyUsed, false, "the body is never read");
    }

    const urlEncoded = new Request("https://example.test/api/forms/contact", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=utf-8", "Sec-Fetch-Site": "same-origin" },
      body: new URLSearchParams({ "cf-turnstile-response": "a-token", name: "Maria" }).toString(),
    });
    const accepted = await withDelivery(true, () => worker.fetch(urlEncoded, env({ FORM_EMAIL: mailer.FORM_EMAIL })));
    assert.equal(accepted.status, 400, "a form type passes the guards and reaches validation");
    assert.equal(stub.urls.length, 1, "only the same-origin form reached Turnstile");
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: a value over its length cap is a 400 validation_failed naming the field, and nothing is sent", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    const res = await withDelivery(true, () =>
      worker.fetch(contactSubmission({ message: "x".repeat(5001) }), env({ FORM_EMAIL: mailer.FORM_EMAIL })),
    );
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { ok: false, error: "validation_failed", fields: ["message"] });
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: an attachment that is not allow-listed is a 415 unsupported_file, and nothing is sent", async () => {
  const stub = stubFetch(true);
  try {
    const refused = [
      new File(["MZ"], "setup.exe", { type: "application/x-msdownload" }),
      new File(["<script>"], "page.html", { type: "text/html" }),
      new File(["<script>"], "report.pdf", { type: "text/html" }), // right extension, wrong type
    ];
    for (const file of refused) {
      const mailer = fakeMailer();
      const res = await withDelivery(
        true,
        () => worker.fetch(contactSubmission({}, [file]), env({ FORM_EMAIL: mailer.FORM_EMAIL })),
        FORMS_WITH_ATTACHMENT,
      );
      assert.equal(res.status, 415, file.name);
      assert.deepEqual(await res.json(), { ok: false, error: "unsupported_file" }, file.name);
      assert.equal(mailer.sent.length, 0, file.name);
    }
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: a text value under a required file field's id is a 400 validation_failed and nothing is sent (ENGINE-09)", async () => {
  const stub = stubFetch(true);
  const required = FORMS_WITH_ATTACHMENT.map((form) => ({
    ...form,
    fields: form.fields.map((field) => (field.id === "attachment" ? { ...field, required: true } : field)),
  }));
  try {
    const mailer = fakeMailer();
    const res = await withDelivery(
      true,
      () => worker.fetch(contactSubmission({ attachment: "hello" }), env({ FORM_EMAIL: mailer.FORM_EMAIL })),
      required,
    );
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { ok: false, error: "validation_failed", fields: ["attachment"] });
    assert.equal(mailer.sent.length, 0);

    // The same field with a real file part still goes through.
    const sent = fakeMailer();
    const file = new File(["%PDF-1.7"], "cv.pdf", { type: "application/pdf" });
    const ok = await withDelivery(true, () => worker.fetch(contactSubmission({}, [file]), env({ FORM_EMAIL: sent.FORM_EMAIL })), required);
    assert.equal(ok.status, 200);
    assert.equal(sent.sent.length, 1);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: more than 5 attachments, however small, is a 413 upload_too_large and nothing is sent — 5 go through", async () => {
  const stub = stubFetch(true);
  try {
    const pdfs = (count: number) =>
      Array.from({ length: count }, (_, i) => new File(["%PDF-1.7"], `report-${i + 1}.pdf`, { type: "application/pdf" }));

    const five = fakeMailer();
    const accepted = await withDelivery(true, () => worker.fetch(contactSubmission({}, pdfs(5)), env({ FORM_EMAIL: five.FORM_EMAIL })), FORMS_WITH_ATTACHMENT);
    assert.equal(accepted.status, 200);
    assert.equal(five.sent.length, 1);

    const six = fakeMailer();
    const refused = await withDelivery(true, () => worker.fetch(contactSubmission({}, pdfs(6)), env({ FORM_EMAIL: six.FORM_EMAIL })), FORMS_WITH_ATTACHMENT);
    assert.equal(refused.status, 413);
    assert.deepEqual(await refused.json(), { ok: false, error: "upload_too_large" });
    assert.equal(six.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: a body declared over 11 MiB is a 413 upload_too_large, refused before it is read or Turnstile is called", async () => {
  const stub = stubFetch(true);
  try {
    const mailer = fakeMailer();
    const body = new FormData();
    body.set("cf-turnstile-response", "a-token");
    const request = new Request("https://example.test/api/forms/contact", {
      method: "POST",
      headers: { "CF-Connecting-IP": CLIENT_IP, "Content-Length": String(12 * 1024 * 1024) },
      body,
    });
    const res = await withDelivery(true, () => worker.fetch(request, env({ FORM_EMAIL: mailer.FORM_EMAIL })));
    assert.equal(res.status, 413);
    assert.deepEqual(await res.json(), { ok: false, error: "upload_too_large" });
    assert.equal(request.bodyUsed, false);
    assert.deepEqual(stub.urls, [], "Turnstile's siteverify must not be called for a body that is never read");
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId answers 503 delivery_disabled first while the flag is off: no body read, no Turnstile call, no form lookup, nothing sent", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    await withDelivery(false, async () => {
      const requests: Array<[string, Request]> = [
        ["a valid submission", contactSubmission()],
        ["an unknown form id", new Request("https://example.test/api/forms/no-such-form", { method: "POST", body: new FormData() })],
        [
          "a body that is not multipart",
          new Request("https://example.test/api/forms/contact", {
            method: "POST",
            headers: { "Content-Type": "text/plain" },
            body: "not a multipart body",
          }),
        ],
      ];
      for (const [label, request] of requests) {
        const res = await worker.fetch(request, env({ FORM_EMAIL: mailer.FORM_EMAIL }));
        assert.equal(res.status, 503, label);
        assert.deepEqual(await res.json(), { ok: false, error: "delivery_disabled" }, label);
        assert.equal(request.bodyUsed, false, `${label}: the body is never read`);
      }
    });
    assert.deepEqual(stub.urls, [], "Turnstile's siteverify is never called while delivery is off");
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/newsletter: a body over 4 KiB is a 400 {ok:false}, however valid the address inside it is", async () => {
  const stub = stubFetch(true);
  try {
    const signup = JSON.stringify({ email: "visitor@example.com" });
    const oversized = new Request("https://example.test/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": CLIENT_IP },
      body: signup + " ".repeat(1024 * 1024),
    });
    const configured = env({ BREVO_API_KEY: BREVO_KEY });
    const res = await withBrevo(() => worker.fetch(oversized, configured));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { ok: false });
    assert.equal((await withBrevo(() => worker.fetch(newsletterRequest(), configured))).status, 200, "an ordinary signup is unaffected");
  } finally {
    stub.restore();
  }
});

test("POST /api/newsletter: 503 newsletter_unavailable while Brevo is not set up (no key, or no list and template), 502 newsletter_failed when Brevo refuses", async () => {
  const stub = stubFetch(true);
  try {
    const keyOnly = await worker.fetch(newsletterRequest(), env({ BREVO_API_KEY: BREVO_KEY }));
    assert.equal(keyOnly.status, 503, "the bundled document has no Brevo list or template");
    assert.deepEqual(await keyOnly.json(), { ok: false, error: "newsletter_unavailable" });
    const noKey = await withBrevo(() => worker.fetch(newsletterRequest(), env()));
    assert.equal(noKey.status, 503);
    assert.deepEqual(await noKey.json(), { ok: false, error: "newsletter_unavailable" });
    assert.deepEqual(stub.urls, [], "Brevo is never called while the site is not set up");
  } finally {
    stub.restore();
  }

  const original = globalThis.fetch;
  const originalError = console.error;
  globalThis.fetch = (async () => new Response(JSON.stringify({ code: "unauthorized" }), { status: 401 })) as typeof fetch;
  console.error = () => {};
  try {
    const refused = await withBrevo(() => worker.fetch(newsletterRequest(), env({ BREVO_API_KEY: BREVO_KEY })));
    assert.equal(refused.status, 502);
    assert.deepEqual(await refused.json(), { ok: false, error: "newsletter_failed" });
  } finally {
    globalThis.fetch = original;
    console.error = originalError;
  }
});

test("the delivery flag alone decides between the 503 and the pipeline: the same request is refused off and reaches Turnstile on", async () => {
  const stub = stubFetch(false);
  try {
    const off = await withDelivery(false, () => worker.fetch(formRequest(), env()));
    assert.equal(off.status, 503);
    assert.deepEqual(stub.urls, []);

    const on = await withDelivery(true, () => worker.fetch(formRequest(), env()));
    assert.equal(on.status, 403, "reached Turnstile, which (stubbed) refused the token");
    assert.deepEqual(stub.urls, [TURNSTILE_URL]);
  } finally {
    stub.restore();
  }
});

test("the per-IP throttle still runs before the delivery gate, and only /api/forms is gated — the newsletter and the assets answer as usual while it is off", async () => {
  const stub = stubFetch(false);
  try {
    const limited = fakeLimiter(false);
    const throttled = await withDelivery(false, () =>
      worker.fetch(formRequest(), env({ PUBLIC_RATE_LIMIT: limited.limiter })),
    );
    assert.equal(throttled.status, 429, "a throttled client is told to slow down, not that delivery is off");
    assert.deepEqual(limited.keys, [`forms:${CLIENT_IP}`]);

    const allowed = fakeLimiter(true);
    const refused = await withDelivery(false, () =>
      worker.fetch(formRequest(), env({ PUBLIC_RATE_LIMIT: allowed.limiter })),
    );
    assert.equal(refused.status, 503);
    assert.deepEqual(allowed.keys, [`forms:${CLIENT_IP}`], "an allowed request is counted, then refused by the gate");

    await withDelivery(false, async () => {
      assert.equal((await withBrevo(() => worker.fetch(newsletterRequest(), env({ BREVO_API_KEY: BREVO_KEY })))).status, 200);
      assert.equal(await (await worker.fetch(new Request("https://example.test/menu"), env())).text(), "asset");
    });
  } finally {
    stub.restore();
  }
});

test("every JSON answer the Worker gives, from any route and any status, is nosniff and no-store", async () => {
  const limited = fakeLimiter(false);
  const stub = stubFetch(false);
  try {
    const plain = env();
    const notMultipart = new Request("https://example.test/api/forms/contact", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "not a multipart body",
    });
    const badEmail = new Request("https://example.test/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "not-an-email" }),
    });
    const answers: Array<[string, Response]> = [
      ["forms 415 (not a form body type)", await withDelivery(true, () => worker.fetch(notMultipart, plain))],
      ["forms 403 (Turnstile refused)", await withDelivery(true, () => worker.fetch(formRequest(), plain))],
      ["forms 503 (delivery disabled)", await withDelivery(false, () => worker.fetch(formRequest(), plain))],
      ["forms 429 (throttled)", await worker.fetch(formRequest(), env({ PUBLIC_RATE_LIMIT: limited.limiter }))],
      ["newsletter 200", await withBrevo(() => worker.fetch(newsletterRequest(), env({ BREVO_API_KEY: BREVO_KEY })))],
      ["newsletter 400", await withBrevo(() => worker.fetch(badEmail, env({ BREVO_API_KEY: BREVO_KEY })))],
      ["newsletter 503 (Brevo not set up)", await worker.fetch(newsletterRequest(), plain)],
      ["newsletter 429 (throttled)", await worker.fetch(newsletterRequest(), env({ PUBLIC_RATE_LIMIT: limited.limiter }))],
      ["draft 404 (retired)", await worker.fetch(new Request("https://example.test/api/draft"), plain)],
      ["publish 404 (retired)", await worker.fetch(new Request("https://example.test/api/publish", { method: "POST" }), plain)],
      ["history 404 (retired)", await worker.fetch(new Request("https://example.test/api/history"), plain)],
      ["forms 405 (GET)", await worker.fetch(new Request("https://example.test/api/forms/contact"), plain)],
      ["newsletter 405 (GET)", await worker.fetch(new Request("https://example.test/api/newsletter"), plain)],
      ["unknown /api 404", await worker.fetch(new Request("https://example.test/api/nothing-here"), plain)],
    ];
    assert.deepEqual(
      answers.map(([, res]) => res.status),
      [415, 403, 503, 429, 200, 400, 503, 429, 404, 404, 404, 405, 405, 404],
    );
    for (const [label, res] of answers) {
      assert.equal(res.headers.get("Content-Type"), "application/json", label);
      assert.equal(res.headers.get("X-Content-Type-Options"), "nosniff", label);
      assert.equal(res.headers.get("Cache-Control"), "no-store", label);
    }
  } finally {
    stub.restore();
  }
});

test("a wrong method on a public route is 405 JSON with Allow, an unknown /api path 404 JSON — neither spends the visitor's allowance", async () => {
  const { limiter, keys } = fakeLimiter(false);
  const bound = env({ PUBLIC_RATE_LIMIT: limiter });
  for (const [path, method] of [["/api/newsletter", "GET"], ["/api/newsletter", "PUT"], ["/api/forms/contact", "GET"], ["/api/forms/contact", "DELETE"]]) {
    const res = await worker.fetch(new Request(`https://example.test${path}`, { method }), bound);
    assert.equal(res.status, 405, `${method} ${path}`);
    assert.equal(res.headers.get("Allow"), "POST", `${method} ${path}`);
    assert.deepEqual(await res.json(), { error: "method_not_allowed" }, `${method} ${path}`);
  }
  for (const path of ["/api/nothing-here", "/api/forms", "/api/forms/contact/extra"]) {
    const res = await worker.fetch(new Request(`https://example.test${path}`, { method: "POST" }), bound);
    assert.equal(res.status, 404, path);
    assert.deepEqual(await res.json(), { error: "not_found" }, path);
  }
  assert.deepEqual(keys, []);
});

test("POST /api/newsletter from another site's page is 403 forbidden_origin, and Brevo is never called", async () => {
  const stub = stubFetch(true);
  try {
    const crossSite = new Request("https://example.test/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example", "CF-Connecting-IP": CLIENT_IP },
      body: JSON.stringify({ email: "visitor@example.com" }),
    });
    const res = await withBrevo(() => worker.fetch(crossSite, env({ BREVO_API_KEY: BREVO_KEY })));
    assert.equal(res.status, 403);
    assert.deepEqual(await res.json(), { ok: false, error: "forbidden_origin" });
    assert.deepEqual(stub.urls, []);
  } finally {
    stub.restore();
  }
});

test("SEC-003: a file the form does not ask for is a 400 undeclared_file, and nothing is sent", async () => {
  const stub = stubFetch(true);
  try {
    const pdf = new File(["%PDF-1.7"], "evil.pdf", { type: "application/pdf" });
    // The doctor example's contact form has text fields only.
    const textOnly = fakeMailer();
    const refused = await withDelivery(true, () => worker.fetch(contactSubmission({}, [pdf]), env({ FORM_EMAIL: textOnly.FORM_EMAIL })));
    assert.equal(refused.status, 400);
    assert.deepEqual(await refused.json(), { ok: false, error: "undeclared_file" });
    assert.equal(textOnly.sent.length, 0);

    // A form with a file field takes it under that field's id only.
    const declared = fakeMailer();
    const accepted = await withDelivery(true, () => worker.fetch(contactSubmission({}, [pdf]), env({ FORM_EMAIL: declared.FORM_EMAIL })), FORMS_WITH_ATTACHMENT);
    assert.equal(accepted.status, 200);
    assert.equal(declared.sent.length, 1);
    const otherKey = contactSubmission();
    const body = await otherKey.formData();
    body.append("x", pdf);
    const sneaked = fakeMailer();
    const request = new Request(otherKey.url, { method: "POST", headers: { "CF-Connecting-IP": CLIENT_IP }, body });
    const refusedKey = await withDelivery(true, () => worker.fetch(request, env({ FORM_EMAIL: sneaked.FORM_EMAIL })), FORMS_WITH_ATTACHMENT);
    assert.equal(refusedKey.status, 400);
    assert.equal(sneaked.sent.length, 0);
  } finally {
    stub.restore();
  }
});

/** The same forms, with an optional `topic` dropdown on `contact`: the one field an unknown option can fail. */
const FORMS_WITH_DROPDOWN = EXAMPLE_FORMS.map((form) =>
  form.id === "contact"
    ? { ...form, fields: [...form.fields, { id: "topic", type: "dropdown" as const, label: { el: "Θέμα", en: "Topic" }, required: false, placeholder: null, options: [{ id: "general", label: { el: "Γενικό", en: "General" } }] }] }
    : form,
);

test("POST /api/forms/:formId: an unknown form id is a 404 form_not_found, and nothing is sent (AUD-05-d-001)", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    const original = contactSubmission();
    const request = new Request("https://example.test/api/forms/nope", {
      method: "POST",
      headers: { "CF-Connecting-IP": CLIENT_IP },
      body: await original.formData(),
    });
    const res = await withDelivery(true, () => worker.fetch(request, env({ FORM_EMAIL: mailer.FORM_EMAIL })));
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { ok: false, error: "form_not_found" });
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: a malformed multipart body is a 400 parse_failed, before Turnstile is called (AUD-05-d-001)", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    const request = new Request("https://example.test/api/forms/contact", {
      method: "POST",
      headers: { "Content-Type": "multipart/form-data; boundary=missing", "CF-Connecting-IP": CLIENT_IP },
      body: "this is not a multipart body",
    });
    const res = await withDelivery(true, () => worker.fetch(request, env({ FORM_EMAIL: mailer.FORM_EMAIL })));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { ok: false, error: "parse_failed" });
    assert.deepEqual(stub.urls, []);
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: a missing required name, a bad email and an unknown dropdown option are each a 400 validation_failed naming the field (AUD-05-d-001)", async () => {
  const stub = stubFetch(true);
  try {
    const cases: Array<[Record<string, string>, string]> = [
      [{ name: "" }, "name"],
      [{ email: "not-an-email" }, "email"],
      [{ topic: "no-such-option" }, "topic"],
    ];
    for (const [overrides, failedField] of cases) {
      const mailer = fakeMailer();
      const res = await withDelivery(
        true,
        () => worker.fetch(contactSubmission(overrides), env({ FORM_EMAIL: mailer.FORM_EMAIL })),
        FORMS_WITH_DROPDOWN,
      );
      assert.equal(res.status, 400, failedField);
      assert.deepEqual(await res.json(), { ok: false, error: "validation_failed", fields: [failedField] }, failedField);
      assert.equal(mailer.sent.length, 0, failedField);
    }
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: files over 10 MiB in total (under 5 files, under the body cap) are a 413 upload_too_large and nothing is sent (AUD-05-d-001)", async () => {
  const mailer = fakeMailer();
  const stub = stubFetch(true);
  try {
    const halfOfTotal = Math.floor(5.2 * 1024 * 1024);
    const pdfs = [1, 2].map((n) => new File([new Uint8Array(halfOfTotal)], `big-${n}.pdf`, { type: "application/pdf" }));
    const res = await withDelivery(true, () => worker.fetch(contactSubmission({}, pdfs), env({ FORM_EMAIL: mailer.FORM_EMAIL })), FORMS_WITH_ATTACHMENT);
    assert.equal(res.status, 413);
    assert.deepEqual(await res.json(), { ok: false, error: "upload_too_large" });
    assert.equal(stub.urls.length, 1, "the body was small enough to be read, so this is the total-size check, not the body cap");
    assert.equal(mailer.sent.length, 0);
  } finally {
    stub.restore();
  }
});

test("POST /api/forms/:formId: a mailer whose send throws is a 502 send_failed (AUD-05-d-001)", async () => {
  const stub = stubFetch(true);
  const originalError = console.error;
  console.error = () => {};
  try {
    const failing = {
      async send(): Promise<never> {
        throw new Error("mail service down");
      },
    };
    const res = await withDelivery(true, () => worker.fetch(contactSubmission(), env({ FORM_EMAIL: failing })));
    assert.equal(res.status, 502);
    assert.deepEqual(await res.json(), { ok: false, error: "send_failed" });
  } finally {
    console.error = originalError;
    stub.restore();
  }
});

test("POST /api/forms/:formId: a request whose headers.get throws is a JSON 500 {ok:false}, not an HTML error page (AUD-05-d-001)", async () => {
  const originalError = console.error;
  console.error = () => {};
  try {
    const real = contactSubmission();
    const request = new Proxy(real, {
      get(target, property) {
        if (property === "headers") {
          return {
            get() {
              throw new TypeError("headers broke");
            },
          };
        }
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const res = await withDelivery(true, () => worker.fetch(request, env()));
    assert.equal(res.status, 500);
    assert.deepEqual(await res.json(), { ok: false });
  } finally {
    console.error = originalError;
  }
});
