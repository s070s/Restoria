/**
 * Pure helpers for the Brevo double opt-in call (plan 18 §3 task 4) —
 * originally split out of `functions/api/newsletter.ts` (since deleted,
 * plan 23 §9) so they'd be unit-testable independent of a Cloudflare
 * runtime; `src/worker/newsletter.ts`'s `handleNewsletterSignup` is the
 * current thin wrapper around these: parse input, call these, make the one
 * `fetch`.
 */
import { EMAIL_PATTERN } from "@/lib/value-formats";

/**
 * Why the Worker's `POST /api/newsletter` could not take a signup that was itself fine: Brevo is not set up on
 * the site (503) or Brevo refused it (502); or why it was refused: the human check failed or another site's page sent
 * it (403); or the per-IP limit answered first (429 `rate_limited`, `src/worker/rate-limit.ts`). Shared by the Worker
 * and the browser form (`src/lib/submit.ts`).
 */
export const NEWSLETTER_ERRORS = [
  "newsletter_unavailable",
  "newsletter_failed",
  "turnstile_failed",
  "forbidden_origin",
  "rate_limited",
] as const;
export type NewsletterError = (typeof NEWSLETTER_ERRORS)[number];

/** A `footer` message key for a failed signup. */
type NewsletterErrorMessageKey =
  | "newsletterUnavailable"
  | "newsletterFailed"
  | "newsletterRateLimited"
  | "newsletterTurnstileFailed"
  | "newsletterError";

/**
 * The `footer` message the form shows for a failed signup: «try later» for the site's own problems, «wait a few
 * minutes» after too many tries (429), «the check did not pass» for Turnstile (403), else the general one.
 */
export function newsletterErrorMessageKey(error: NewsletterError | undefined): NewsletterErrorMessageKey {
  if (error === "newsletter_unavailable") return "newsletterUnavailable";
  if (error === "newsletter_failed") return "newsletterFailed";
  if (error === "rate_limited") return "newsletterRateLimited";
  if (error === "turnstile_failed") return "newsletterTurnstileFailed";
  return "newsletterError";
}

/**
 * Whether `value` (already trimmed) is an e-mail address the newsletter route will take. The pattern is the shared
 * one (`value-formats.ts`, zod 4's own `z.email()` pattern), so the browser form accepts exactly the addresses the
 * Worker's `newsletterSchema` accepts without shipping zod (≈64 KB gzipped) to every page that shows the form
 * (todo p30-02). `newsletter.test.ts` checks the two agree.
 */
export function isValidEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value);
}

/** What the form decides on submit, before anything is sent: the trimmed address to send, or the `footer` text that says it is not an address. */
type NewsletterEmailCheck = { ok: true; email: string } | { ok: false; messageKey: "newsletterEmailInvalid" };

export function checkNewsletterEmail(raw: string): NewsletterEmailCheck {
  const email = raw.trim();
  if (!isValidEmail(email)) return { ok: false, messageKey: "newsletterEmailInvalid" };
  return { ok: true, email };
}

interface BrevoConfig {
  listId: string | number | null;
  doiTemplateId: number | null;
}

/**
 * Whether enough is configured to attempt Brevo's DOI call at all —
 * `listId`, `doiTemplateId` and the site's own `domain` must all be set,
 * or the Worker answers 503 `newsletter_unavailable` and the form says the
 * signup is not available right now (plan 39 task 3; it used to thank the
 * visitor and drop the address).
 */
export function hasBrevoDoiConfig(brevo: BrevoConfig, domain: string | null): boolean {
  return Boolean(brevo.listId && brevo.doiTemplateId && domain);
}

/**
 * The POST body for `/v3/contacts/doubleOptinConfirmation` — confirmed
 * against Brevo's current API docs (2026-09-06): `email`,
 * `includeListIds`, `redirectionUrl` and `templateId` are all required.
 * `redirectionUrl` is where the visitor lands after confirming: the page
 * `returnPath` names on the site's own domain (`integrations.brevo.
 * returnPage`, resolved by the Worker), else the site's root.
 */
export function buildDoiRequestBody({
  email,
  listId,
  templateId,
  domain,
  returnPath = "/",
}: {
  email: string;
  listId: string | number;
  templateId: number;
  domain: string;
  /** A site path starting with `/`, e.g. `/el/services`. */
  returnPath?: string;
}) {
  return {
    email,
    // Brevo wants int64 list ids; a list id kept as digits text («12») is converted. Not listIdNumber: that module pulls the
    // editor's ui() texts into the Worker. hasBrevoDoiConfig only checks that a list is set, so a hand-edited «12a» gives
    // NaN (sent as null); Brevo refuses that and the text alike.
    includeListIds: [Number(listId)],
    redirectionUrl: `https://${domain}${returnPath}`,
    templateId,
  };
}

export interface BrevoErrorBody {
  code?: string;
  message?: string;
}

/**
 * Brevo's stable error code for "this contact already exists" (confirmed
 * against Brevo's current API docs' error-code table, not assumed) — not
 * a real failure. Anything else should be logged, not silently swallowed
 * the way a blunt "400 = fine" check would.
 */
export function isDuplicateContactError(body: BrevoErrorBody | null): boolean {
  return body?.code === "duplicate_parameter";
}
