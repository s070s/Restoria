import contentJson from "../../content/content.json";
import { isAllowedAttachment } from "@/lib/form-attachments";
import { parseContent, type Content, type FormDefinition } from "@/lib/schema";
import { readBytesCapped } from "./request-guards";

/** The parsed `content/content.json` this Worker was bundled with. Exported so
 * the Worker's own tests can flip `integrations.formDelivery.enabled` and drive
 * both sides of the delivery gate; nothing in the Worker ever writes to it. */
export const content = parseContent(contentJson);

export interface DeliveryDisabled {
  ok: false;
  error: "delivery_disabled";
}

/**
 * Whether the forms pipeline may run at all — `integrations.formDelivery.
 * enabled` (plan 23; default `false`, so it fails closed). Off until the site's
 * domain is onboarded to Cloudflare Email Service and a Turnstile secret
 * exists, which is why `index.ts` asks this *first*, before it parses the body,
 * verifies Turnstile or looks the form up: while it is off a visitor posting
 * straight to the route learns nothing about the form, and nothing is spent.
 * `doc` defaults to the bundled document; tests inject their own.
 */
export function isDeliveryEnabled(doc: Pick<Content, "integrations"> = content): boolean {
  return doc.integrations.formDelivery.enabled;
}

export interface ParsedSubmission {
  fields: Record<string, string>;
  /** Every uploaded `File`, deliberately a flat list rather than keyed per
   * field — both `checkUploadSize` (a total across the whole submission,
   * never a per-file limit) and email.ts's `buildAttachments` only need
   * "every file", not which field each one came from. */
  files: File[];
}

/** What `parseSubmission` reads: the submission, plus the form key each of `files` came under, in the same order
 * (`checkDeclaredFiles` holds them to the form's own file fields). */
interface ParsedForm extends ParsedSubmission {
  fileKeys: string[];
}

interface ParseFailure {
  ok: false;
  error: "parse_failed";
}

/**
 * Parses a `multipart/form-data` request body (plan 23 §3.1: the route is
 * always multipart, even for a file-less form) via the platform's native
 * `formData()` — Cloudflare Workers implement the standard Fetch API, so no
 * hand-rolled multipart parser is needed. Every value is coerced to a string
 * for `fields` (a `File`'s string value is its name); `files` separately keeps
 * the actual `File` objects, for `checkUploadSize` and email.ts's
 * `buildAttachments`. Reading `.arrayBuffer()` off one of these later costs
 * nothing extra — the whole multipart body is already in memory as a
 * `FormData`.
 *
 * That parser buffers and parses whatever it is given, and this route is open
 * to anyone, so the body is read first through `readBytesCapped`: more than
 * `MAX_FORM_BODY_BYTES` — declared in `Content-Length` (refused before a byte
 * is read) or actually sent (a chunked body is dropped at the cap) — is
 * `upload_too_large` and never parsed. What was read is then handed to
 * `new Response(bytes, { headers }).formData()`, the same native parse.
 *
 * A malformed body is the cheapest possible reject (plan 23 §3.2 step 1):
 * runs before Turnstile is even checked.
 */
export async function parseSubmission(
  request: Request,
): Promise<ParsedForm | ParseFailure | UploadTooLarge> {
  try {
    const bytes = await readBytesCapped(request, MAX_FORM_BODY_BYTES);
    if (bytes === null) return { ok: false, error: "upload_too_large" };
    const form = await new Response(bytes, {
      headers: { "Content-Type": request.headers.get("Content-Type") ?? "" },
    }).formData();
    const fields: Record<string, string> = {};
    const files: File[] = [];
    const fileKeys: string[] = [];
    for (const [key, value] of form.entries()) {
      if (typeof value === "string") {
        fields[key] = value;
      } else {
        fields[key] = value.name;
        files.push(value);
        fileKeys.push(key);
      }
    }
    return { fields, files, fileKeys };
  } catch {
    return { ok: false, error: "parse_failed" };
  }
}

/** SPEC.md §3.6.3: 10 MB, summed across every file field in one submission
 * — never a per-file cap. Same `N * 1024 * 1024` convention as `src/lib/
 * limits.ts`'s `maxFileBytes` (a different, CMS-upload-time limit — this
 * one has no reason to share a constant with it). */
const UPLOAD_CAP_BYTES = 10 * 1024 * 1024;

/** The most files one submission may carry. A file adds nothing to the byte
 * total when it is empty, so the sum alone let 20,000 zero-byte `x.pdf` files
 * through `checkUploadSize` and `checkAttachments` — and `email.ts` attaches
 * every one. Nothing on the site sends more than a document or two. */
export const MAX_UPLOAD_FILES = 5;

/** Largest request body `parseSubmission` reads: the 10 MiB of uploads above
 * plus a MiB for everything else in a real submission — the text fields (a few
 * KB at `MAX_CHARS`' sizes), Turnstile's token and the multipart framing. */
export const MAX_FORM_BODY_BYTES = UPLOAD_CAP_BYTES + 1024 * 1024;

interface UndeclaredFile {
  ok: false;
  error: "undeclared_file";
}

/**
 * Files only where the form asks for one (SEC-003): every file part must come under the id of one of the form's own
 * `type: "file"` fields. Without it a form of text fields only took up to five files under any name and e-mailed
 * them to the owner from the site's own domain. Any other file is `undeclared_file` (400) and nothing is sent.
 */
export function checkDeclaredFiles(definition: FormDefinition, fileKeys: readonly string[]): { ok: true } | UndeclaredFile {
  const fileFieldIds = new Set(definition.fields.filter((field) => field.type === "file").map((field) => field.id));
  const undeclared = fileKeys.some((key) => !fileFieldIds.has(key));
  if (undeclared) return { ok: false, error: "undeclared_file" };
  return { ok: true };
}

interface UploadTooLarge {
  ok: false;
  error: "upload_too_large";
}

/**
 * The upload cap (plan 23 §3.3/§4 Task 6): at most `MAX_UPLOAD_FILES` files,
 * whose sizes sum to at most 10 MiB — defense in depth against a client that
 * skips or lies about its own client-side check (that half is plan 15/26's
 * editor, not this plan's). Must run after field validation passes and before
 * any email is composed/sent (p23-07) — never reordered ahead of the cheaper
 * checks that precede it in `index.ts`. Either limit is `upload_too_large`
 * (413), as is a body too large to parse (`parseSubmission`).
 *
 * Which *types* of file may be attached is `checkAttachments`' job, right
 * after this one.
 */
export function checkUploadSize(fileSizes: number[]): { ok: true } | UploadTooLarge {
  const total = fileSizes.reduce((sum, size) => sum + size, 0);
  if (fileSizes.length > MAX_UPLOAD_FILES || total > UPLOAD_CAP_BYTES) {
    return { ok: false, error: "upload_too_large" };
  }
  return { ok: true };
}

interface UnsupportedFile {
  ok: false;
  error: "unsupported_file";
}

/**
 * Every uploaded file must pass `isAllowedAttachment` (`@/lib/form-attachments`, the allow-list the browser form
 * shares): an allowed last extension and, when the browser declared a type, the one that extension maps to. Runs
 * right after `checkUploadSize` in `index.ts` (415).
 */
export function checkAttachments(files: File[]): { ok: true } | UnsupportedFile {
  const refused = files.some((file) => !isAllowedAttachment(file.name, file.type));
  if (refused) return { ok: false, error: "unsupported_file" };
  return { ok: true };
}

/** `content.json`'s `forms[]` entry for `formId`, or `null` if none declares it. */
export function resolveFormDefinition(formId: string): FormDefinition | null {
  return content.forms.find((f) => f.id === formId) ?? null;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The most characters (UTF-16 code units, i.e. `String.length`) a submitted
 * value may have, by field type. Without it a `message` of several MB passed
 * validation — the 10 MiB upload cap counts files only — and landed in the
 * owner's inbox. Sized for real input: a long message, a name or address,
 * RFC 5321's 254-character mailbox, an international phone number. A `file`
 * field's value is the uploaded file's *name* (all `parseSubmission` records
 * for it), and 255 is the usual filesystem limit.
 */
const MAX_CHARS: Record<string, number> = {
  message: 5000,
  text: 500,
  email: 254,
  phone: 40,
  dropdown: 100,
  date: 10,
  checkbox: 5,
  file: 255,
};
/** For a field type this table doesn't know yet (a type added to the schema). */
const DEFAULT_MAX_CHARS = 500;

/**
 * Validates each submitted field against its `FormField` definition (plan
 * 23 §3.2 step 4). Returns the ids of every field that failed — empty when
 * the submission is entirely valid.
 *
 * - `required`: must be present and non-empty (checked first, for every
 *   type, before any type-specific rule).
 * - `email`: basic shape, not a full RFC 5322 check.
 * - `dropdown`: the submitted value must match one of `options[].id` —
 *   never the localized `label`, which changes whenever a translator edits
 *   copy and would silently break every existing submission's validity.
 * - `checkbox`: when required, the value must be the literal string
 *   `"true"` (an unchecked checkbox is either absent, caught by the
 *   `required` check, or submitted as some other falsy-looking string,
 *   which this still rejects).
 * - `date`: `YYYY-MM-DD` only.
 * - `file`: presence and name length only here — the size cap is
 *   `checkUploadSize` (p23-06) and the type allow-list `checkAttachments`.
 *   A value under a file field's id counts only when it came as a file part
 *   (`fileKeys`, what `parseSubmission` read): a plain string there would
 *   otherwise satisfy `required` and the e-mail would say «see attachment»
 *   with nothing attached, so it fails the field.
 * - `text`/`phone`/`message`: presence and length only; no format beyond that.
 * - every present value, whatever its type: at most `MAX_CHARS[type]`
 *   characters (message 5000, text 500, email 254, phone 40 …), checked
 *   before the type's own rule so an oversized value is never pattern-matched.
 */
export function validateSubmission(
  definition: FormDefinition,
  fields: Record<string, string>,
  fileKeys: readonly string[],
): string[] {
  const failed: string[] = [];

  for (const field of definition.fields) {
    const value = fields[field.id];
    const present = value !== undefined && value.trim().length > 0;

    if (field.type === "file" && present && !fileKeys.includes(field.id)) {
      failed.push(field.id);
      continue;
    }

    if (field.required && !present) {
      failed.push(field.id);
      continue;
    }
    if (!present) continue; // optional and absent — nothing more to check

    if (value.length > (MAX_CHARS[field.type] ?? DEFAULT_MAX_CHARS)) {
      failed.push(field.id);
      continue;
    }

    switch (field.type) {
      case "email":
        if (!EMAIL_PATTERN.test(value)) failed.push(field.id);
        break;
      case "dropdown":
        if (!field.options.some((o) => o.id === value)) failed.push(field.id);
        break;
      case "checkbox":
        if (field.required && value !== "true") failed.push(field.id);
        break;
      case "date":
        if (!DATE_PATTERN.test(value)) failed.push(field.id);
        break;
      case "file":
      case "text":
      case "phone":
      case "message":
        break;
    }
  }

  return failed;
}
