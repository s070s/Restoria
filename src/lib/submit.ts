import { NEWSLETTER_ERRORS, type NewsletterError } from "@/lib/newsletter";

/** The newsletter route's answer: `error` only for a refusal the form explains (`NEWSLETTER_ERRORS`). */
interface NewsletterSubmitResult {
  ok: boolean;
  error?: NewsletterError;
}

/**
 * `editorSurface` (`useEditorSurface()`, plan 34 DESIGN §3.5): true inside the editor's preview, which is
 * same-origin with the editor's write routes and must never post anything. The preview already stops every
 * submit before a form sees it; this is the second layer — under the flag both calls answer `{ ok: false }`
 * without a request.
 */
interface SubmitOptions {
  editorSurface?: boolean;
}

/**
 * POST the newsletter signup to `src/worker/index.ts`'s `POST /api/newsletter`
 * (ported from `functions/api/newsletter.ts`, plan 23 §9) — a Brevo double
 * opt-in call, a different job from the generic forms pipeline below, so it
 * keeps its own plain-JSON route rather than `submitToWorker`'s multipart
 * one. A network failure degrades to `{ ok: false }` rather than throwing. An `error` the
 * route names in `NEWSLETTER_ERRORS` (503 `newsletter_unavailable`, 502 `newsletter_failed`,
 * 429 `rate_limited`, 403 `turnstile_failed`/`forbidden_origin`) is kept, so the form can say
 * «try later» or «wait a few minutes» instead of «check your address»; any other answer is a
 * plain `{ ok: false }`.
 */
export async function submitNewsletter(body: unknown, options: SubmitOptions = {}): Promise<NewsletterSubmitResult> {
  if (options.editorSurface) return { ok: false };
  try {
    const res = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const answer = (await res.json().catch(() => null)) as NewsletterSubmitResult | null;
    if (res.ok && answer?.ok === true) return { ok: true };
    const error = answer?.error;
    return error && NEWSLETTER_ERRORS.includes(error) ? { ok: false, error } : { ok: false };
  } catch {
    return { ok: false };
  }
}

interface FormSubmitResult {
  ok: boolean;
  error?:
    | "delivery_disabled"
    | "parse_failed"
    | "turnstile_failed"
    | "forbidden_origin"
    | "unsupported_content_type"
    | "form_not_found"
    | "validation_failed"
    | "upload_too_large"
    | "unsupported_file"
    | "undeclared_file"
    | "send_failed"
    | "rate_limited";
  fields?: string[];
}

/**
 * The refusal texts a form page carries beyond the `forms` namespace (RS-AUDIT-COMPONENTS ENGINE-04, `formErrors`
 * messages). They are not in `CLIENT_NAMESPACES`: the server translates them (`useFormErrorTexts`) and hands them to
 * `DefinitionForm` as a prop, so only a page that draws a form carries them and every other page stays byte for byte.
 */
export const FORM_ERROR_TEXT_KEYS = [
  "unsupportedFile",
  "turnstileFailed",
  "rateLimited",
  "validationFailed",
  // UXF-09: the other words only a page with a form needs (not refusals, but kept out of the browser catalogue the same way).
  "turnstileSlow",
  "sending",
  "requiredMarker",
  "contactPhone",
  "contactEmail",
  // AUD-16-b-003: the purpose line of a form without a required consent box.
  "purposeNotice",
] as const;
type FormErrorTextKey = (typeof FORM_ERROR_TEXT_KEYS)[number];
/**
 * RS-UI-C07: the error summary's heading and each field's «what to do» words (`form-fix-text.ts`, which lists them too).
 * A type only here, so the form's first scripts carry no list of them.
 */
export type FormFixTextKey = import("@/lib/form-fix-text").FormFixTextKey;
export type FormErrorTexts = Readonly<Record<FormErrorTextKey | FormFixTextKey, string>>;

/** A message key for a refused submission: a `formErrors` text (`FormErrorTextKey`) or a `forms` message. */
export type FormErrorMessageKey = FormErrorTextKey | "deliveryDisabled" | "uploadTooLarge" | "error";

/** Whether the message is one of the server-translated `formErrors` texts rather than a `forms` message. */
export function isFormErrorTextKey(key: FormErrorMessageKey): key is FormErrorTextKey {
  return (FORM_ERROR_TEXT_KEYS as readonly string[]).includes(key);
}

/**
 * The message the contact form shows for a refused submission, as `newsletterErrorMessageKey` does for the
 * newsletter: what to change for a refused file type (415), a field the Worker refused (400, which the form also marks),
 * a failed human check (403) and the rate limit (429); the general sentence for everything else.
 */
export function formErrorMessageKey(error: FormSubmitResult["error"]): FormErrorMessageKey {
  if (error === "delivery_disabled") return "deliveryDisabled";
  if (error === "upload_too_large") return "uploadTooLarge";
  if (error === "unsupported_file") return "unsupportedFile";
  if (error === "turnstile_failed") return "turnstileFailed";
  if (error === "rate_limited") return "rateLimited";
  if (error === "validation_failed") return "validationFailed";
  return "error";
}

/** A refusal that leaves the visitor with no way to send (the Worker failed, or sending is not on yet): the notice then adds the office's phone and e-mail (AUD-05-b-004). */
export function noticeShowsContact(messageKey: FormErrorMessageKey): boolean {
  return messageKey === "error" || messageKey === "deliveryDisabled";
}

/**
 * POST a multipart submission to the Worker's generic forms pipeline
 * (`POST /api/forms/:formId`, `src/worker/index.ts`) — Turnstile verify,
 * field validation against `content.json`'s matching `forms[]` entry,
 * upload cap, then a notification email to the site owner. Until
 * `integrations.formDelivery.enabled` is true the route answers 503
 * `delivery_disabled` before doing any of that (a page's form renders inert
 * in that state and never calls this at all). Always
 * multipart (plan 23 §3.1), even for a file-less form, to match
 * `src/worker/forms.ts`'s `parseSubmission()` contract; `fetch` sets the
 * multipart boundary itself from the `FormData` body, so no explicit
 * `Content-Type` header here. A network failure degrades to `{ ok: false }`,
 * same soft-fail contract as `submitForm` above.
 */
export async function submitToWorker(
  formId: string,
  formData: FormData,
  options: SubmitOptions = {},
): Promise<FormSubmitResult> {
  if (options.editorSurface) return { ok: false };
  try {
    const res = await fetch(`/api/forms/${formId}`, { method: "POST", body: formData });
    return (await res.json()) as FormSubmitResult;
  } catch {
    return { ok: false };
  }
}
