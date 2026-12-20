import { toNestErrors } from "@hookform/resolvers";
import type { FieldValues, Resolver } from "react-hook-form";
import { isAllowedAttachment } from "@/lib/form-attachments";
import type { FormDefinition, FormField, FormFieldType } from "@/lib/schema";

/**
 * The browser half of the forms contract (plan 23 §3): the checks derived
 * from a `FormDefinition`, the default values for it, and the `FormData` a
 * valid submission travels as. The site's contact form renders from
 * `content.forms[]`, not from a hard-coded shape, so validation has to be
 * derived from the definition too.
 *
 * It mirrors `validateSubmission`, `checkUploadSize` and the length caps in
 * `src/worker/forms.ts` rule for rule, and `form-submission-schema.test.ts`
 * drives both with the same submissions and asserts they name the same failing
 * fields — change one side and that test says so. A submission this schema
 * accepts must never be one the Worker refuses:
 *
 * - `required` → present, i.e. not blank once trimmed;
 * - every present value fits `MAX_CHARS[type]`;
 * - `email` → a basic shape, not RFC 5322 (the Worker's own pattern, so an
 *   address is judged the same on both sides);
 * - `dropdown` → one of `options[].id`, never a label;
 * - `checkbox` → boolean; when required it must be `true` (sent as `"true"`);
 * - `date` → `YYYY-MM-DD` in shape only (the Worker checks nothing more);
 * - `file` → at least one file when required, every name within its cap, every file of an allowed type
 *   (`form-attachments.ts`, shared with the Worker's `checkAttachments`);
 * - `text` / `phone` / `message` → presence and length only.
 *
 * Two deliberate differences, both in the visitor's favour: every string
 * except a dropdown's id is trimmed before it is judged (and the trimmed value
 * is what the form sends), so stray spaces around a name never turn into an
 * error; and a `file` field checks every selected file's name against the
 * 255-character cap, where the Worker only ever sees the last one.
 *
 * Every issue's `message` is a `SubmissionErrorCode`, not prose: the form maps
 * codes to translated text (`validation.*`), so this module needs no locale and
 * stays pure. No `@/lib/content` here — the readers-factory rule.
 */

/**
 * The reason a value was refused, carried as the issue `message`.
 * `required`, `emailInvalid` and `consentRequired` are the names of existing
 * `validation.*` messages; `invalid` (a dropdown pick that is no option, a
 * malformed date) and `tooLong` (over the field's character cap) are the two
 * a real visitor can only reach by working around the inputs' own limits;
 * `unsupportedFile` (a file of a type the Worker refuses) is the one they can
 * reach by picking a file, since `accept` is only a hint.
 */
export type SubmissionErrorCode =
  | "required"
  | "emailInvalid"
  | "consentRequired"
  | "invalid"
  | "tooLong"
  | "unsupportedFile";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The most characters a submitted value may have, by field type — the
 * Worker's `MAX_CHARS` (`src/worker/forms.ts`), keyed by the full type union so
 * a type added to the schema fails to compile until it has a cap here too. A
 * `file` field's value is the uploaded file's name. */
const MAX_CHARS: Record<FormFieldType, number> = {
  message: 5000,
  text: 500,
  email: 254,
  phone: 40,
  dropdown: 100,
  date: 10,
  checkbox: 5,
  file: 255,
};

/** The type a multipart body gives a file whose `File.type` is empty. */
const UNKNOWN_FILE_TYPE = "application/octet-stream";

/** The character cap for a field type; the form sets it as `maxLength`. */
export function maxCharsFor(type: FormFieldType): number {
  return MAX_CHARS[type];
}

/** SPEC.md §3.6.3: 10 MB summed across every file field of one submission,
 * never per file — the Worker's `UPLOAD_CAP_BYTES` (`checkUploadSize`). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function isFile(value: unknown): value is File {
  return typeof File !== "undefined" && value instanceof File;
}

/**
 * The files a `file` field holds, whatever put them there: the browser's
 * `FileList`, an array of `File`, one `File`, or nothing (`""`, `null`,
 * `undefined` — the default an empty `<input type="file">` registers with).
 */
export function filesOf(value: unknown): File[] {
  if (isFile(value)) return [value];
  if (value !== null && typeof value === "object" && typeof (value as ArrayLike<unknown>).length === "number") {
    return Array.from(value as ArrayLike<unknown>).filter(isFile);
  }
  return [];
}

/** Bytes across every `file` field of `values` — what `MAX_UPLOAD_BYTES` caps. */
export function totalUploadBytes(definition: FormDefinition, values: Record<string, unknown>): number {
  return definition.fields
    .filter((field) => field.type === "file")
    .flatMap((field) => filesOf(values[field.id]))
    .reduce((total, file) => total + file.size, 0);
}

/** The per-type rule beyond presence and length, or `null` when there is none. */
function typeRule(field: FormField): ((value: string) => SubmissionErrorCode | null) | null {
  switch (field.type) {
    case "email":
      return (value) => (EMAIL_PATTERN.test(value) ? null : "emailInvalid");
    case "dropdown": {
      const ids = new Set(field.options.map((option) => option.id));
      return (value) => (ids.has(value) ? null : "invalid");
    }
    case "date":
      return (value) => (DATE_PATTERN.test(value) ? null : "invalid");
    default:
      return null;
  }
}

/** `text`, `email`, `phone`, `message`, `dropdown` and `date`: one string, judged
 * in the Worker's own order — blank, then length, then the type's rule. */
function stringField(field: FormField): FieldCheck {
  const cap = MAX_CHARS[field.type];
  const rule = typeRule(field);
  // Anything that is not a string (a missing value included) is "required" on a required field.
  const wrongTypeCode: SubmissionErrorCode = field.required ? "required" : "invalid";
  return (value) => {
    if (value === undefined && !field.required) return { value };
    if (typeof value !== "string") return { code: wrongTypeCode };
    // A dropdown's value is compared with an option id exactly, so it is the one
    // string that is never trimmed.
    const kept = field.type === "dropdown" ? value : value.trim();
    if (value.trim().length === 0) return field.required ? { code: "required" } : { value: kept };
    if (kept.length > cap) return { code: "tooLong" };
    const code = rule?.(kept) ?? null;
    return code ? { code } : { value: kept };
  };
}

/** A required checkbox must be ticked (`"true"` on the wire); an optional one may be either. */
function checkboxField(field: FormField): FieldCheck {
  if (!field.required) {
    return (value) => (value === undefined || typeof value === "boolean" ? { value } : { code: "invalid" });
  }
  return (value) => (value === true ? { value } : { code: "consentRequired" });
}

/** A `file` field holds a `FileList` (or whatever `filesOf` accepts); required
 * means at least one file, and every name must fit its 255-character cap. */
function fileField(field: FormField): FieldCheck {
  return (value) => {
    // An optional file field may be missing altogether, like any optional field.
    if (value === undefined && !field.required) return { value };
    const files = filesOf(value);
    if (files.length === 0) return field.required ? { code: "required" } : { value };
    if (files.some((file) => file.name.length > MAX_CHARS.file)) return { code: "tooLong" };
    // The Worker's `checkAttachments`, from the same allow-list. A file the browser knows no type for travels as
    // `application/octet-stream`, which is what the Worker then sees and refuses.
    if (files.some((file) => !isAllowedAttachment(file.name, file.type || UNKNOWN_FILE_TYPE))) {
      return { code: "unsupportedFile" };
    }
    return { value };
  };
}

function fieldCheck(field: FormField): FieldCheck {
  switch (field.type) {
    case "checkbox":
      return checkboxField(field);
    case "file":
      return fileField(field);
    default:
      return stringField(field);
  }
}

/** What one field's check says about a value: the value to keep (trimmed, for a string), or why it was refused. */
type FieldVerdict = { value: unknown } | { code: SubmissionErrorCode };
type FieldCheck = (value: unknown) => FieldVerdict;

/** One refused field: `path[0]` is the field's id, `message` the reason. */
interface SubmissionIssue {
  path: [string];
  message: SubmissionErrorCode;
}

type SubmissionParseResult =
  | { success: true; data: Record<string, unknown> }
  | { success: false; error: { issues: SubmissionIssue[] } };

/** The checks of one form, from `buildSubmissionSchema`. */
interface SubmissionSchema {
  /** Judges `input` field by field, in the definition's order: at most one issue per field. Unknown keys are dropped. */
  safeParse(input: unknown): SubmissionParseResult;
  /** `safeParse`, returning the kept values and throwing when a field is refused. */
  parse(input: unknown): Record<string, unknown>;
}

/**
 * The checks for one form, keyed by field id. Hand it to react-hook-form's
 * `submissionResolver`; an issue's `path[0]` is the failing field's id and its
 * `message` a `SubmissionErrorCode`. Unknown keys are dropped, and an optional
 * field may be `""` or missing altogether, as the Worker allows.
 *
 * Plain functions, not a zod schema: the contact page ships this file to the browser, and classic zod with its
 * `@hookform/resolvers/zod` bridge was ~150 KB of JavaScript no other page needs (even `zod/mini` keeps ~60 KB of
 * zod's core). The rules themselves (`MAX_CHARS`, the patterns, `typeRule`, the attachment allow-list) are still
 * written once, here, and `form-submission-schema.test.ts` holds them to the Worker's.
 */
export function buildSubmissionSchema(definition: FormDefinition): SubmissionSchema {
  // An id such as "__proto__" is skipped, as zod 4 skips it: it would reach the prototype of the kept values.
  const checks = definition.fields
    .filter((field) => field.id !== "__proto__")
    .map((field) => ({ id: field.id, check: fieldCheck(field) }));

  function safeParse(input: unknown): SubmissionParseResult {
    const record = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
    const data: Record<string, unknown> = {};
    const issues: SubmissionIssue[] = [];
    for (const { id, check } of checks) {
      // Own properties only: a field called `toString` is judged on what the form holds, not on the prototype.
      const value = Object.hasOwn(record, id) ? record[id] : undefined;
      const verdict = check(value);
      if ("code" in verdict) issues.push({ path: [id], message: verdict.code });
      else if (Object.hasOwn(record, id)) data[id] = verdict.value;
    }
    return issues.length === 0 ? { success: true, data } : { success: false, error: { issues } };
  }

  function parse(input: unknown): Record<string, unknown> {
    const result = safeParse(input);
    if (!result.success) {
      throw new Error(`The form's values were refused: ${result.error.issues.map((issue) => `${issue.path[0]} (${issue.message})`).join(", ")}`);
    }
    return result.data;
  }

  return { safeParse, parse };
}

/**
 * react-hook-form's `resolver` for a schema from `buildSubmissionSchema`: what `zodResolver` did, for this schema
 * only. A valid form hands back the parsed (trimmed) values; an invalid one hands back the first issue of each
 * field as `{ type, message }`, with the field's input as `ref` (`toNestErrors`, the part of `@hookform/resolvers`
 * that has no zod in it) so the first invalid field still takes focus.
 */
export function submissionResolver(schema: SubmissionSchema): Resolver<FieldValues> {
  return (values, _context, options) => {
    const result = schema.safeParse(values);
    if (result.success) return { values: result.data, errors: {} };

    // At most one issue per field, so each one is that field's first.
    const firstIssues: Record<string, { type: string; message: string }> = Object.create(null);
    for (const issue of result.error.issues) {
      firstIssues[issue.path[0]] = { type: issue.message, message: issue.message };
    }
    return { values: {}, errors: toNestErrors(firstIssues, options) };
  };
}

/** The values a fresh form starts with: `""` for everything but a checkbox,
 * which starts unticked (a `file` field's `""` is what an empty file input holds). */
export function defaultValuesFor(definition: FormDefinition): Record<string, string | boolean> {
  return Object.fromEntries(
    definition.fields.map((field) => [field.id, field.type === "checkbox" ? false : ""]),
  );
}

/**
 * Which fields got any input since the form was last sent (UXF-09 review). A field left after typing is checked, a field
 * merely tabbed through is not; react-hook-form's own `dirtyFields` forgets a field once its value is empty again, which
 * would skip the «required» error of a field that was typed in and erased.
 */
export function createTypedKeys(): { markTyped(key: string): void; wasTyped(key: string): boolean; reset(): void } {
  const typed = new Set<string>();
  return {
    markTyped: (key) => void typed.add(key),
    wasTyped: (key) => typed.has(key),
    reset: () => typed.clear(),
  };
}

/**
 * The multipart body `POST /api/forms/:formId` expects (plan 23 §3.1), from a
 * form's values: every field under its own id, strings as they are, a checkbox
 * as `"true"` / `"false"`, each selected file appended under its field's id (and
 * no string part for a `file` field — the Worker reads a file field's value from
 * the file part itself), and the Turnstile widget's token as
 * `cf-turnstile-response`.
 */
export function toFormData(
  definition: FormDefinition,
  values: Record<string, unknown>,
  turnstileToken: string,
): FormData {
  const formData = new FormData();
  for (const field of definition.fields) {
    const value = values[field.id];
    if (field.type === "file") {
      for (const file of filesOf(value)) formData.append(field.id, file);
    } else if (field.type === "checkbox") {
      formData.set(field.id, String(value === true));
    } else {
      formData.set(field.id, typeof value === "string" ? value : "");
    }
  }
  formData.set("cf-turnstile-response", turnstileToken);
  return formData;
}
