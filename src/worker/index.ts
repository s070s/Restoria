/**
 * Cloudflare Worker entrypoint (plan 23 §3.6 Task 2) — the routing primitive
 * the rest of plan 23's Worker logic builds on. `wrangler.jsonc`'s
 * `run_worker_first: ["/api/*", "/images/video/*", "/media/video/*"]` means this script is
 * invoked ONLY for `/api/*` requests and for the self-hosted video under
 * `/images/video/` (below); every other path is served directly from the
 * static asset layer with zero Worker invocation, so this file has no cost
 * for the overwhelming majority of traffic.
 *
 * `GET`/`HEAD /images/video/*` (plan 33) is answered with HTTP byte ranges
 * (`206`) by `./video` — Workers Static Assets never does, and Safari and
 * every iPhone need it for the intro video. It is checked first, before and
 * apart from every `/api/*` rule below.
 *
 * `POST /api/forms/:formId` (plan 23 §3.2/§4 Tasks 5-7) — its step order is
 * deliberate and MUST NOT be reordered: the delivery flag (503 while
 * `integrations.formDelivery.enabled` is off) → parse the body (cheapest reject; one
 * over 11 MiB is refused before it is parsed) → Turnstile → resolve the form
 * definition → validate its fields → the upload cap (10 MiB and 5 files) →
 * compose and send the email. The route stores nothing (no KV, no database): the
 * emailed notification is the only copy of a submission.
 *
 * `POST /api/newsletter` (plan 23 §9) is separate — a Brevo double opt-in
 * call, not this pipeline's owner-notification email, ported from
 * `functions/api/newsletter.ts` (see `./newsletter`'s own docblock for why
 * it isn't just another `forms[]` entry). It fails closed like the delivery
 * flag: 503 `newsletter_unavailable` while Brevo is not set up, 502
 * `newsletter_failed` when Brevo refuses — never a «thanks» for a lost address.
 *
 * Those two are the Worker's only API routes, both public, so each is throttled per IP
 * before anything else runs — a `429 { ok: false, error: "rate_limited" }` from
 * the `PUBLIC_RATE_LIMIT` binding (`./rate-limit`; p31-06).
 *
 * The `/admin` editor's routes (`/api/draft`, `/api/publish`, `/api/history`) went with `/admin` itself
 * (plan 62): a client site carries no editor, so they answer the 404 below like any other unknown path.
 * A known route asked with a method it does not take answers 405 JSON with
 * `Allow`; anything else under `/api/*` is a 404 JSON — both through
 * `./response`, so they carry the same nosniff + no-store headers.
 *
 * `scheduled` (the weekly cron in `wrangler.jsonc`'s `triggers.crons`) is the Worker's one non-HTTP handler: it makes
 * a read-only Brevo call so the sign-up key is never unused for the 90 days after which Brevo deletes it, and e-mails
 * the Doctor when Brevo refuses the key (`./brevo-keepalive`); on the first Monday of January, May and September it also
 * e-mails him once to log in to Brevo, stateless, by calendar date (`./brevo-idle-reminder`).
 *
 * No `@cloudflare/workers-types` dependency: this repo has never needed one
 * (assets-only before plan 23), and adding a new dependency wasn't any of
 * plan 23's tasks' scope. `Env` is hand-typed to exactly the bindings this
 * file touches, and `Request`/`Response`/`URL` already come from the DOM lib
 * every other file in this repo typechecks against. `@/lib/schema` (used by
 * `./forms`/`./email`) *is* importable here even so — confirmed via
 * `wrangler deploy --dry-run`, which bundles it into the Worker like any
 * other esbuild-style import; there is nothing Next.js-specific about that
 * module. `SendEmail` itself is hand-typed in `./email` (re-verified
 * 2026-09-06 against developers.cloudflare.com's current docs) — see that
 * file's own docblock for the attachment-encoding ambiguity plan 23 §7
 * flagged, and how it was resolved.
 */
import {
  checkAttachments,
  checkDeclaredFiles,
  checkUploadSize,
  isDeliveryEnabled,
  parseSubmission,
  resolveFormDefinition,
  validateSubmission,
  type DeliveryDisabled,
} from "./forms";
import { runWeeklyCron } from "./brevo-idle-reminder";
import { sendFormEmail, type SendEmail } from "./email";
import { withTurnstileGuard } from "./turnstile";
import { handleNewsletterSignup, newsletterStatus } from "./newsletter";
import { enforceRateLimit, type RateLimiter } from "./rate-limit";
import { isSameOriginRequest } from "./request-guards";
import { answerEvenOnThrow, apiNotFound, json, methodNotAllowed } from "./response";
import { handleVideoRequest, isVideoPath } from "./video";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  FORM_EMAIL: SendEmail;
  /** The inbox the Worker mails: written next to the binding by the publish step (`wrangler.jsonc` `vars`). */
  FORM_EMAIL_TO?: string;
  /** Optional: a half-finished set-up has no secret, and the contact form then answers 503 `delivery_disabled`. */
  TURNSTILE_SECRET_KEY?: string;
  BREVO_API_KEY?: string;
  /** Workers Rate Limiting binding (`wrangler.jsonc`'s `ratelimits`) behind the
   *  per-IP throttle on the two public POST routes. Optional: unit tests, and
   *  any deploy whose config lacks the block, run unthrottled (`./rate-limit`). */
  PUBLIC_RATE_LIMIT?: RateLimiter;
}

/** The two arguments of a `scheduled` run this file touches (hand-typed like `Env`: no `@cloudflare/workers-types`). */
interface ScheduledController {
  scheduledTime: number;
  cron: string;
}
interface ScheduledContext {
  waitUntil(promise: Promise<unknown>): void;
}

const FORM_ROUTE = /^\/api\/forms\/([^/]+)$/;
const NEWSLETTER_PATH = "/api/newsletter";
const FORM_MEDIA_TYPES = ["multipart/form-data", "application/x-www-form-urlencoded"];

/** `true` only for the two body types a browser form posts (`submitToWorker` sends multipart). */
function isFormContentType(request: Request): boolean {
  const mediaType = (request.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase();
  return FORM_MEDIA_TYPES.includes(mediaType);
}
/**
 * `POST /api/forms/:formId` (plan 23 §3.2/§4 Task 5). Step order is the
 * contract this function exists to enforce: the delivery flag (503
 * `delivery_disabled` while `integrations.formDelivery.enabled` is off — first,
 * cheaper than parsing and it leaks nothing: no Turnstile call, no form
 * lookup, no field errors; the same 503 when the Worker has no
 * `TURNSTILE_SECRET_KEY`) → the origin (403 `forbidden_origin` for another
 * site's page) → the content type (415 `unsupported_content_type` unless
 * multipart or urlencoded) → parse (400 on a malformed
 * body, 413 on one over `MAX_FORM_BODY_BYTES`, which is refused before it
 * is parsed) → Turnstile (403 on a failed/missing check, via
 * `withTurnstileGuard` — never reaches formId resolution or field
 * validation until this passes) → resolve `:formId` against `content.
 * json`'s `forms[]` (404 if unknown) → validate every field (400,
 * naming the failed ones — a value over its type's length cap is one),
 * then the upload cap (413: over 10 MiB in total or more than 5 files) —
 * defense in depth against a client that skips or lies about its own
 * client-side check — then the attachment allow-list (415
 * `unsupported_file`, `checkAttachments`), and only then composes and sends
 * the notification email (`sendFormEmail`, email.ts), which never reports
 * success back to the visitor unless `send()` genuinely resolved (502
 * `send_failed` otherwise, plan 23 §3.5/§4 Task 8 — a static site has no
 * database, so a swallowed send failure here means the lead is gone with zero
 * record).
 */
async function handleFormSubmission(
  request: Request,
  env: Env,
  formId: string,
): Promise<Response> {
  if (!isDeliveryEnabled()) {
    const refusal: DeliveryDisabled = { ok: false, error: "delivery_disabled" };
    return json(refusal, 503);
  }

  // A half-finished set-up fails closed like the newsletter: with no secret no Turnstile check could ever pass, so a retry is pointless.
  if (!env.TURNSTILE_SECRET_KEY) {
    console.error("[forms] the Worker has no TURNSTILE_SECRET_KEY");
    return json({ ok: false, error: "delivery_disabled" }, 503);
  }

  // Same refusal as the newsletter for a request another site's page sent; Turnstile stays the real gate (AUD-15-d-002).
  if (!isSameOriginRequest(request)) return json({ ok: false, error: "forbidden_origin" }, 403);
  if (!isFormContentType(request)) return json({ ok: false, error: "unsupported_content_type" }, 415);

  const parsed = await parseSubmission(request);
  if ("error" in parsed) {
    return json(parsed, parsed.error === "upload_too_large" ? 413 : 400);
  }

  const token = parsed.fields["cf-turnstile-response"] ?? "";
  const remoteip = request.headers.get("CF-Connecting-IP") ?? undefined;

  const result = await withTurnstileGuard(token, env.TURNSTILE_SECRET_KEY, remoteip, async () => {
    const definition = resolveFormDefinition(formId);
    if (!definition) {
      return { ok: false, error: "form_not_found" } as const;
    }

    const failedFields = validateSubmission(definition, parsed.fields, parsed.fileKeys);
    if (failedFields.length > 0) {
      return { ok: false, error: "validation_failed", fields: failedFields } as const;
    }

    const declaredCheck = checkDeclaredFiles(definition, parsed.fileKeys);
    if (!declaredCheck.ok) {
      return declaredCheck;
    }

    const uploadCheck = checkUploadSize(parsed.files.map((f) => f.size));
    if (!uploadCheck.ok) {
      return uploadCheck;
    }

    const typeCheck = checkAttachments(parsed.files);
    if (!typeCheck.ok) {
      return typeCheck;
    }

    return sendFormEmail(env, definition, parsed);
  });

  if (!result.ok) {
    const status =
      result.error === "turnstile_failed"
        ? 403
        : result.error === "form_not_found"
          ? 404
          : result.error === "upload_too_large"
            ? 413
            : result.error === "unsupported_file"
              ? 415
              : result.error === "send_failed"
                ? 502
                : 400;
    return json(result, status);
  }
  return json(result, 200);
}

async function routeApiRequest(request: Request, env: Env, url: URL): Promise<Response> {
  // The two unauthenticated POST routes are throttled per IP before anything
  // else runs — before the body is read, before Turnstile's outbound call and
  // before any Brevo call (`./rate-limit`).
  const formMatch = FORM_ROUTE.exec(url.pathname);
  if (formMatch) {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const limited = await enforceRateLimit(env.PUBLIC_RATE_LIMIT, "forms", request);
    if (limited) return limited;
    return handleFormSubmission(request, env, formMatch[1]);
  }

  if (url.pathname === NEWSLETTER_PATH) {
    if (request.method !== "POST") return methodNotAllowed(["POST"]);
    const limited = await enforceRateLimit(env.PUBLIC_RATE_LIMIT, "newsletter", request);
    if (limited) return limited;
    const remoteIp = request.headers.get("CF-Connecting-IP") ?? undefined;
    const result = await handleNewsletterSignup(request, env.BREVO_API_KEY, undefined, {
      secret: env.TURNSTILE_SECRET_KEY,
      remoteIp,
    });
    return json(result, newsletterStatus(result));
  }

  return apiNotFound();
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // The self-hosted video first: byte ranges, and none of the /api/* rules below apply to it.
    if (isVideoPath(url.pathname)) return handleVideoRequest(request, env);
    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }
    return answerEvenOnThrow(() => routeApiRequest(request, env, url));
  },

  /** The weekly cron (`wrangler.jsonc`'s `triggers.crons`): keeps the Brevo key in use and warns the Doctor when it stops working. */
  scheduled(controller: ScheduledController, env: Env, ctx: ScheduledContext): void {
    ctx.waitUntil(runWeeklyCron(env, controller.scheduledTime));
  },
};

export default worker;
