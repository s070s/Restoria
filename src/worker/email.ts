import type { FormDefinition, Localized } from "@/lib/schema";
import { content, type ParsedSubmission } from "./forms";

/**
 * Compose and send the form-submission notification email (plan 23 §3.4/
 * §4 Task 7) — the last step of the pipeline `index.ts` wires in order:
 * parse -> Turnstile -> resolve -> validate -> upload cap -> (this file).
 *
 * `EmailAddress`/`EmailAttachment`/`EmailMessageBuilder`/`SendEmail` are
 * hand-typed against developers.cloudflare.com/email-service/api/
 * send-emails/workers-api/ (re-verified 2026-09-06, same pass as p23-03).
 * The one genuinely ambiguous point plan 23 §7 flags — whether
 * `attachments[].content` wants a base64 string or binary — is resolved
 * here: the docs' own example code uses `await file.arrayBuffer()`
 * directly (developers.cloudflare.com/email-service/examples/
 * email-sending/email-attachments/), and `content` is typed to accept
 * `ArrayBuffer` alongside a base64 `string`. This file always sends
 * `ArrayBuffer` — never base64 — which needs no extra encoding/decoding
 * step and matches the docs' own recommended path.
 *
 * That same attachments page also notes Cloudflare's own message-size
 * ceiling: 5 MiB to an unverified destination, 25 MiB once the destination
 * address is verified. `checkUploadSize` (forms.ts) enforces SPEC.md
 * §3.6.3's separate 10 MB app-level cap — comfortably inside the *verified*
 * 25 MiB ceiling, but not the unverified 5 MiB one. h23-09's own deploy
 * steps already verify a real destination address before going live, which
 * is what makes this fine — a future site instance skipping that step
 * would see attachments between 5–10 MB accepted here and then silently
 * fail at send.
 */
interface EmailAddress {
  email: string;
  name?: string;
}

interface EmailAttachment {
  content: string | ArrayBuffer | ArrayBufferView;
  filename: string;
  type: string;
  disposition: "attachment" | "inline";
  contentId?: string;
}

export interface EmailMessageBuilder {
  /** Cloudflare's structured `send()` needs it: the binding's
   * `destination_address` only restricts where the binding may send, and
   * must equal `to` exactly. `sendToInbox` always sets it from
   * `FORM_EMAIL_TO` (a deploy-time choice), never from a submission. Stays
   * optional here, since a raw builder without it is still a valid type. */
  to?: string | EmailAddress | (string | EmailAddress)[];
  from: string | EmailAddress;
  subject: string;
  html?: string;
  text?: string;
  cc?: string | EmailAddress | (string | EmailAddress)[];
  bcc?: string | EmailAddress | (string | EmailAddress)[];
  replyTo?: string | EmailAddress;
  attachments?: EmailAttachment[];
  headers?: Record<string, string>;
}

export interface SendEmail {
  send(message: EmailMessageBuilder): Promise<{ messageId: string }>;
}

export interface FormMailEnv {
  FORM_EMAIL: SendEmail;
  FORM_EMAIL_TO?: string;
}

/** The inbox every Worker mail goes to: `vars.FORM_EMAIL_TO`, written with `destination_address` by the publish step. */
export async function sendToInbox(env: FormMailEnv, message: Omit<EmailMessageBuilder, "to">): Promise<void> {
  const inbox = env.FORM_EMAIL_TO?.trim();
  if (!inbox) throw new Error("FORM_EMAIL_TO is not set");
  await env.FORM_EMAIL.send({ ...message, to: inbox });
}

/** Always "el" — this is a notification to the site owner, not the
 * visitor, so it renders in the template's fallback locale regardless of
 * which locale the submitting visitor happened to be on. */
function label(loc: Localized): string {
  return loc.el || loc.en;
}

/** The e-mail's own wording, Greek like the field labels it sits beside (the owner reads it in `el`). */
const SUBJECT_PREFIX = "Νέο μήνυμα";
const CHECKBOX_YES = "Ναι";
const CHECKBOX_NO = "Όχι";
const ATTACHMENT_NOTE = "(δείτε το συνημμένο)";

/**
 * A plain-text body listing each field's label and submitted value, in
 * the form definition's own field order. A `dropdown` shows the matched
 * option's label (not its raw `id`) when one resolves — friendlier for a
 * human reading the notification than an option's own bare id.
 */
export function renderPlainTextBody(
  form: FormDefinition,
  fields: Record<string, string>,
): string {
  return form.fields
    .map((field) => {
      const value = fields[field.id];
      if (!value) return `${label(field.label)}: —`;
      if (field.type === "checkbox") {
        return `${label(field.label)}: ${value === "true" ? CHECKBOX_YES : CHECKBOX_NO}`;
      }
      if (field.type === "dropdown") {
        const option = field.options.find((o) => o.id === value);
        return `${label(field.label)}: ${option ? label(option.label) : value}`;
      }
      if (field.type === "file") {
        return `${label(field.label)}: ${value} ${ATTACHMENT_NOTE}`;
      }
      return `${label(field.label)}: ${value}`;
    })
    .join("\n");
}

/**
 * `replyTo` only when the submission actually has a value for an
 * `email`-type field — omitted entirely (never an empty string) otherwise,
 * so a reply always either goes straight to the visitor or falls back to
 * the binding's own `from`, never to a blank address.
 */
export function deriveReplyTo(
  form: FormDefinition,
  fields: Record<string, string>,
): string | undefined {
  const emailField = form.fields.find((f) => f.type === "email");
  if (!emailField) return undefined;
  const value = emailField.id in fields ? fields[emailField.id] : undefined;
  return value && value.trim().length > 0 ? value : undefined;
}

/** Longest attachment name sent, extension included. */
const MAX_FILENAME_LENGTH = 120;
/** The longest extension (dot included) kept when a long name is cut short. */
const MAX_KEPT_EXTENSION_LENGTH = 16;

/**
 * A safe name for an outgoing attachment. What the visitor's browser called
 * the file is untrusted text that lands in the owner's mail client and, once
 * they save it, on their disk — so only the last path segment survives (`/`
 * and `\` both count as separators), control characters are dropped, anything
 * outside `[A-Za-z0-9._ -]` becomes `_` (that includes every non-ASCII
 * letter: a Greek name arrives as underscores, its extension intact, and the
 * original still shows in the message body), leading and trailing dots and
 * spaces go (no hidden, `..` or Windows-trimmed names), and a name over 120
 * characters is cut short with its extension kept. Nothing left → `attachment`.
 */
export function sanitizeFilename(name: string): string {
  const cleaned = (name.split(/[\\/]/).pop() ?? "")
    .replace(/[\x00-\x1f\x7f-\x9f]/g, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/^[. ]+|[. ]+$/g, "");
  if (cleaned.length <= MAX_FILENAME_LENGTH) return cleaned || "attachment";

  const dot = cleaned.lastIndexOf(".");
  const extension = dot > 0 && cleaned.length - dot <= MAX_KEPT_EXTENSION_LENGTH ? cleaned.slice(dot) : "";
  const stem = cleaned.slice(0, MAX_FILENAME_LENGTH - extension.length).replace(/[. ]+$/, "");
  return `${stem || "attachment"}${extension}`;
}

/** Maps every uploaded file to an `EmailAttachment`, reading each one's
 * bytes as an `ArrayBuffer` (see this file's docblock for why). The filename
 * is `sanitizeFilename`'d; `forms.ts`'s `checkAttachments` has already
 * limited the types by the time this runs. */
export async function buildAttachments(files: File[]): Promise<EmailAttachment[]> {
  return Promise.all(
    files.map(async (file) => ({
      filename: sanitizeFilename(file.name),
      content: await file.arrayBuffer(),
      type: file.type || "application/octet-stream",
      disposition: "attachment" as const,
    })),
  );
}

/** `no-reply@<the site's own domain>` — `identity.domain` must already be
 * onboarded to Cloudflare Email Service (a provisioning prerequisite, not
 * this Worker's job; see h23-09) before a send can ever succeed. */
export function getFromAddress(): string {
  const domain = content.identity.domain;
  if (!domain) {
    throw new Error(
      "content/content.json has no identity.domain set — cannot derive a from address for form-submission email.",
    );
  }
  return `no-reply@${domain}`;
}

/** Builds the email `env.FORM_EMAIL.send()` (index.ts) is called with. */
export async function composeEmail(
  form: FormDefinition,
  submission: ParsedSubmission,
): Promise<Omit<EmailMessageBuilder, "to">> {
  const replyTo = deriveReplyTo(form, submission.fields);
  const attachments = await buildAttachments(submission.files);

  return {
    from: getFromAddress(),
    subject: `${SUBJECT_PREFIX} — ${label(form.name)}`,
    text: renderPlainTextBody(form, submission.fields),
    ...(replyTo ? { replyTo } : {}),
    ...(attachments.length > 0 ? { attachments } : {}),
  };
}

interface SendFailure {
  ok: false;
  error: "send_failed";
}

/**
 * Composes and sends in one call — what `index.ts`'s handler actually
 * calls. A static site has no database, so a swallowed `send()` failure
 * (quota, transient error) means the submission is gone with zero record
 * (plan 23 §3.5/§4 Task 8: "must never silently drop a lead") — `{ok:true}`
 * is only ever returned after `send()` has genuinely resolved. A throw is
 * both reported back (as `SendFailure`, for `index.ts` to answer 502) and
 * logged with enough to act on via `wrangler tail` — the form id, when, and
 * the error's own message; nothing about the submitter beyond that.
 */
export async function sendFormEmail(
  env: FormMailEnv,
  form: FormDefinition,
  submission: ParsedSubmission,
): Promise<{ ok: true } | SendFailure> {
  try {
    const email = await composeEmail(form, submission);
    await sendToInbox(env, email);
    return { ok: true };
  } catch (err) {
    console.error(
      `form-submission email failed to send: formId=${form.id} at=${new Date().toISOString()} error=${
        err instanceof Error ? err.name : "non-error"
      }`,
    );
    return { ok: false, error: "send_failed" };
  }
}
