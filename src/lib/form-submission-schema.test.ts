import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_UPLOAD_BYTES,
  buildSubmissionSchema,
  defaultValuesFor,
  filesOf,
  maxCharsFor,
  submissionResolver,
  toFormData,
  totalUploadBytes,
  type SubmissionErrorCode,
} from "@/lib/form-submission-schema";
import { parseContent, type FormDefinition, type FormFieldType } from "@/lib/schema";
import { checkAttachments, checkUploadSize, content as workerContent, parseSubmission, validateSubmission } from "@/worker/forms";

const MB = 1024 * 1024;

/** One field of each `FormFieldType` — the Worker test's own fixture
 * (`src/worker/forms.test.ts`), so a fully valid submission of this definition
 * is exactly "every field type, correctly filled". */
const ALL_FIELD_TYPES_FORM: FormDefinition = {
  id: "contact-request",
  name: { el: "Αίτημα επικοινωνίας", en: "Contact request" },
  submitLabel: null,
  successMessage: null,
  fields: [
    { id: "name", type: "text", label: { el: "Όνομα", en: "Name" }, required: true, placeholder: null, options: [] },
    { id: "email", type: "email", label: { el: "Email", en: "Email" }, required: true, placeholder: null, options: [] },
    { id: "phone", type: "phone", label: { el: "Τηλέφωνο", en: "Phone" }, required: false, placeholder: null, options: [] },
    { id: "message", type: "message", label: { el: "Μήνυμα", en: "Message" }, required: true, placeholder: null, options: [] },
    {
      id: "topic",
      type: "dropdown",
      label: { el: "Θέμα", en: "Topic" },
      required: true,
      placeholder: null,
      options: [
        { id: "general", label: { el: "Γενικό", en: "General" } },
        { id: "appointment", label: { el: "Ραντεβού", en: "Appointment" } },
      ],
    },
    { id: "consent", type: "checkbox", label: { el: "Συναινώ", en: "I agree" }, required: true, placeholder: null, options: [] },
    { id: "date", type: "date", label: { el: "Ημερομηνία", en: "Date" }, required: false, placeholder: null, options: [] },
    { id: "attachment", type: "file", label: { el: "Αρχείο", en: "File" }, required: false, placeholder: null, options: [] },
  ],
};

const schema = buildSubmissionSchema(ALL_FIELD_TYPES_FORM);

/** A fully and validly filled form, as react-hook-form would hold it. */
const VALID: Record<string, unknown> = {
  name: "Maria",
  email: "maria@example.com",
  phone: "+302101234567",
  message: "Hello there",
  topic: "general",
  consent: true,
  date: "2026-09-06",
  attachment: [new File(["x"], "receipt.pdf", { type: "application/pdf" })],
};

/** `VALID` with some fields replaced. */
function values(overrides: Record<string, unknown>): Record<string, unknown> {
  return { ...VALID, ...overrides };
}

/** The ids of the fields the schema refuses `input` on (empty when it passes). */
function failedFields(input: Record<string, unknown>): string[] {
  const result = schema.safeParse(input);
  if (result.success) return [];
  return [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
}

/** A valid-shaped address of exactly `length` characters. */
function emailOfLength(length: number): string {
  return `${"a".repeat(length - "@b.co".length)}@b.co`;
}

test("a fully valid submission of every field type passes", () => {
  const result = schema.safeParse(VALID);
  assert.equal(result.success, true);
  assert.deepEqual(failedFields(VALID), []);
});

test("a missing required field fails, with that field in the issue's path and the code 'required'", () => {
  const { name: _omitted, ...withoutName } = VALID;
  const result = schema.safeParse(withoutName);
  assert.equal(result.success, false);
  if (!result.success) {
    assert.equal(result.error.issues.length, 1);
    assert.deepEqual(result.error.issues[0].path, ["name"]);
    assert.equal(result.error.issues[0].message, "required");
  }
  // An empty string is just as absent as a missing key.
  assert.deepEqual(failedFields(values({ name: "" })), ["name"]);
});

test("a dropdown label instead of the option id fails; an id passes; a required dropdown left empty is 'required'", () => {
  assert.deepEqual(failedFields(values({ topic: "Γενικό" })), ["topic"]);
  assert.deepEqual(failedFields(values({ topic: "General" })), ["topic"]);
  assert.deepEqual(failedFields(values({ topic: "appointment" })), []);

  const result = schema.safeParse(values({ topic: "Γενικό" }));
  assert.equal(!result.success && result.error.issues[0].message, "invalid");
  const empty = schema.safeParse(values({ topic: "" }));
  assert.equal(!empty.success && empty.error.issues[0].message, "required");
});

test("a required checkbox that is not ticked fails with 'consentRequired'; an optional one may be either", () => {
  assert.deepEqual(failedFields(values({ consent: false })), ["consent"]);
  const result = schema.safeParse(values({ consent: false }));
  assert.equal(!result.success && result.error.issues[0].message, "consentRequired");
  // Something that is not a boolean at all is no consent either.
  assert.deepEqual(failedFields(values({ consent: "true" })), ["consent"]);
  assert.deepEqual(failedFields(values({ consent: undefined })), ["consent"]);

  const optionalCheckbox: FormDefinition = {
    ...ALL_FIELD_TYPES_FORM,
    fields: [
      { id: "newsletter", type: "checkbox", label: { el: "Νέα", en: "News" }, required: false, placeholder: null, options: [] },
    ],
  };
  const optional = buildSubmissionSchema(optionalCheckbox);
  assert.equal(optional.safeParse({ newsletter: false }).success, true);
  assert.equal(optional.safeParse({ newsletter: true }).success, true);
  assert.equal(optional.safeParse({}).success, true, "a missing optional checkbox is fine");
});

test("a date must be YYYY-MM-DD in shape; an optional date may be empty", () => {
  assert.deepEqual(failedFields(values({ date: "2026/09/14" })), ["date"]);
  assert.deepEqual(failedFields(values({ date: "2026-9-14" })), ["date"]);
  assert.deepEqual(failedFields(values({ date: "14-09-2026" })), ["date"]);
  assert.deepEqual(failedFields(values({ date: "2026-09-14" })), []);
  assert.deepEqual(failedFields(values({ date: "" })), []);
  const result = schema.safeParse(values({ date: "2026/09/14" }));
  assert.equal(!result.success && result.error.issues[0].message, "invalid");
});

test("an optional phone left empty passes, and so does one that is missing altogether", () => {
  assert.deepEqual(failedFields(values({ phone: "" })), []);
  const { phone: _omitted, ...withoutPhone } = VALID;
  assert.deepEqual(failedFields(withoutPhone), []);
  // Unknown keys are dropped, not an error.
  const parsed = schema.parse(values({ somethingElse: "x" }));
  assert.equal("somethingElse" in parsed, false);
});

test("an optional field of any type may be empty or missing altogether; a required one missing is 'required', not a raw zod sentence", () => {
  const types: FormFieldType[] = ["text", "email", "phone", "message", "dropdown", "checkbox", "date", "file"];
  const field = (type: FormFieldType, required: boolean) => ({
    id: type,
    type,
    label: { el: type, en: type },
    required,
    placeholder: null,
    options: type === "dropdown" ? [{ id: "a", label: { el: "Α", en: "A" } }] : [],
  });
  const optionalOnly = buildSubmissionSchema({ ...ALL_FIELD_TYPES_FORM, fields: types.map((type) => field(type, false)) });
  assert.equal(optionalOnly.safeParse({}).success, true, "every key missing");
  assert.equal(optionalOnly.safeParse(defaultValuesFor({ ...ALL_FIELD_TYPES_FORM, fields: types.map((type) => field(type, false)) })).success, true, "every default");

  const requiredOnly = buildSubmissionSchema({ ...ALL_FIELD_TYPES_FORM, fields: types.map((type) => field(type, true)) });
  const result = requiredOnly.safeParse({});
  assert.equal(result.success, false);
  if (!result.success) {
    assert.deepEqual(
      result.error.issues.map((issue) => String(issue.path[0])).sort(),
      [...types].sort(),
      "every required key is named",
    );
    for (const issue of result.error.issues) {
      assert.match(issue.message, /^(required|consentRequired)$/, `${String(issue.path[0])}: ${issue.message}`);
    }
  }
});

test("defaultValuesFor gives '' for every type except a checkbox, which starts unticked", () => {
  const defaults = defaultValuesFor(ALL_FIELD_TYPES_FORM);
  assert.deepEqual(defaults, {
    name: "",
    email: "",
    phone: "",
    message: "",
    topic: "",
    consent: false,
    date: "",
    attachment: "",
  });
  // ...and the empty form is what the schema refuses field by field, so nothing is pre-approved.
  assert.deepEqual(failedFields(defaults), ["name", "email", "message", "topic", "consent"]);
  assert.deepEqual(defaultValuesFor({ ...ALL_FIELD_TYPES_FORM, fields: [] }), {});
});

test("an email is judged by the Worker's own shape: what it accepts passes, what it refuses fails", () => {
  for (const good of ["maria@example.com", "a@b.co", "a@b.c", "first.last+tag@sub.example.gr", "μαρία@παράδειγμα.gr"]) {
    assert.deepEqual(failedFields(values({ email: good })), [], good);
  }
  for (const bad of ["not-an-email", "a@b", "a b@c.d", "a@@b.co", "@b.co", "a@.co", ""]) {
    assert.deepEqual(failedFields(values({ email: bad })), ["email"], JSON.stringify(bad));
  }
  const result = schema.safeParse(values({ email: "not-an-email" }));
  assert.equal(!result.success && result.error.issues[0].message, "emailInvalid");
  const empty = schema.safeParse(values({ email: "" }));
  assert.equal(!empty.success && empty.error.issues[0].message, "required");

  // An optional email may be empty but is still checked when given.
  const optionalEmail = buildSubmissionSchema({
    ...ALL_FIELD_TYPES_FORM,
    fields: [{ id: "cc", type: "email", label: { el: "Cc", en: "Cc" }, required: false, placeholder: null, options: [] }],
  });
  assert.equal(optionalEmail.safeParse({ cc: "" }).success, true);
  assert.equal(optionalEmail.safeParse({}).success, true);
  assert.equal(optionalEmail.safeParse({ cc: "nope" }).success, false);
});

test("every field type has its Worker character cap: exactly at it passes, one over fails with 'tooLong'", () => {
  const caps: Array<[string, FormFieldType, (length: number) => string]> = [
    ["name", "text", (n) => "n".repeat(n)],
    ["message", "message", (n) => "m".repeat(n)],
    ["email", "email", emailOfLength],
    ["phone", "phone", (n) => "1".repeat(n)],
  ];
  for (const [id, type, make] of caps) {
    const cap = maxCharsFor(type);
    assert.deepEqual(failedFields(values({ [id]: make(cap) })), [], `${id} at ${cap}`);
    assert.deepEqual(failedFields(values({ [id]: make(cap + 1) })), [id], `${id} at ${cap + 1}`);
    const result = schema.safeParse(values({ [id]: make(cap + 1) }));
    assert.equal(!result.success && result.error.issues[0].message, "tooLong", id);
  }
  assert.deepEqual(
    [maxCharsFor("message"), maxCharsFor("text"), maxCharsFor("email"), maxCharsFor("phone")],
    [5000, 500, 254, 40],
  );
  assert.equal(maxCharsFor("dropdown"), 100);
  assert.equal(maxCharsFor("date"), 10);
  assert.equal(maxCharsFor("checkbox"), 5);
  assert.equal(maxCharsFor("file"), 255);
});

test("surrounding spaces are trimmed away before a value is judged, and the parsed value is the trimmed one", () => {
  const parsed = schema.parse(values({ name: "  Maria  ", email: " maria@example.com ", message: "\n Hi \n", date: " 2026-09-06 " }));
  assert.equal(parsed.name, "Maria");
  assert.equal(parsed.email, "maria@example.com");
  assert.equal(parsed.message, "Hi");
  assert.equal(parsed.date, "2026-09-06");

  // Spaces alone are no answer to a required field...
  assert.deepEqual(failedFields(values({ name: "   ", message: "\t\n" })), ["name", "message"]);
  // ...and padding does not push a value that fits over its cap.
  assert.deepEqual(failedFields(values({ message: `${" ".repeat(20)}${"x".repeat(4990)}${" ".repeat(20)}` })), []);
  // The value the form then sends passes the Worker as well.
  assert.deepEqual(validateSubmission(ALL_FIELD_TYPES_FORM, { name: parsed.name, email: parsed.email, message: parsed.message, topic: "general", consent: "true" }, []), []);
});

test("a file field: required needs at least one file, every shape the browser or a test may hand over is understood", () => {
  const pdf = new File(["x"], "menu.pdf", { type: "application/pdf" });
  assert.equal(filesOf(pdf).length, 1, "a single File");
  assert.equal(filesOf([pdf, pdf]).length, 2, "an array of Files");
  assert.equal(filesOf({ length: 1, 0: pdf, item: () => pdf }).length, 1, "an array-like of Files, which is what a FileList is");
  assert.equal(filesOf({ length: 1, 0: "menu.pdf" }).length, 0, "an array-like of anything but Files is ignored");
  assert.equal(filesOf("menu.pdf").length, 0, "a string is not a list of files, whatever its length");
  assert.equal(filesOf("").length, 0, "the empty default");
  assert.equal(filesOf(null).length, 0);
  assert.equal(filesOf(undefined).length, 0);
  assert.equal(filesOf([]).length, 0, "an empty FileList");

  const required = buildSubmissionSchema({
    ...ALL_FIELD_TYPES_FORM,
    fields: [{ id: "cv", type: "file", label: { el: "Βιογραφικό", en: "CV" }, required: true, placeholder: null, options: [] }],
  });
  for (const none of ["", [], null, undefined]) {
    const result = required.safeParse({ cv: none });
    assert.equal(result.success, false, JSON.stringify(none));
    assert.equal(!result.success && result.error.issues[0].message, "required");
  }
  assert.equal(required.safeParse({ cv: [pdf] }).success, true);
  assert.equal(required.safeParse({ cv: pdf }).success, true);
  // An optional file may be absent (the ALL_FIELD_TYPES_FORM attachment).
  assert.deepEqual(failedFields(values({ attachment: "" })), []);
  assert.deepEqual(failedFields(values({ attachment: [] })), []);

  // A name over the 255-character cap is refused, exactly at it is not.
  assert.deepEqual(failedFields(values({ attachment: [new File(["x"], `${"a".repeat(251)}.pdf`, { type: "application/pdf" })] })), []);
  assert.deepEqual(failedFields(values({ attachment: [new File(["x"], `${"a".repeat(252)}.pdf`)] })), ["attachment"]);
});

test("every refusal carries one of the documented codes, whatever was wrong — never a raw zod sentence", () => {
  const codes: SubmissionErrorCode[] = ["required", "emailInvalid", "consentRequired", "invalid", "tooLong", "unsupportedFile"];
  const wrong: Array<Record<string, unknown>> = [
    {},
    { name: null, email: 7, phone: {}, message: [], topic: false, consent: "yes", date: 20260906, attachment: 1 },
    { name: "x".repeat(501), email: "nope", phone: "1".repeat(41), message: "", topic: "zzz", consent: false, date: "soon", attachment: [new File(["x"], `${"a".repeat(256)}.pdf`)] },
  ];
  for (const input of wrong) {
    const result = schema.safeParse(input);
    assert.equal(result.success, false);
    if (!result.success) {
      for (const issue of result.error.issues) {
        assert.ok(codes.includes(issue.message as SubmissionErrorCode), `${String(issue.path[0])}: ${issue.message}`);
      }
    }
  }
});

test("the schema and the Worker refuse the same fields for the same submissions", async () => {
  const cases: Array<[string, Record<string, unknown>]> = [
    ["everything valid", VALID],
    ["nothing filled in", defaultValuesFor(ALL_FIELD_TYPES_FORM)],
    ["name missing", values({ name: "" })],
    ["email missing", values({ email: "" })],
    ["message missing", values({ message: "" })],
    ["topic missing", values({ topic: "" })],
    ["consent not given", values({ consent: false })],
    ["email without a dot", values({ email: "a@b" })],
    ["email with a space", values({ email: "a b@c.d" })],
    ["email two @", values({ email: "a@@b.co" })],
    ["email with non-ASCII letters", values({ email: "μαρία@παράδειγμα.gr" })],
    ["a one-letter TLD", values({ email: "a@b.c" })],
    ["topic given as a label", values({ topic: "Γενικό" })],
    ["topic that is no option", values({ topic: "urgent" })],
    ["date with slashes", values({ date: "2026/09/14" })],
    ["date with short month", values({ date: "2026-9-14" })],
    ["date in shape but impossible", values({ date: "2026-02-31" })],
    ["date empty", values({ date: "" })],
    ["name at its cap", values({ name: "n".repeat(500) })],
    ["name over its cap", values({ name: "n".repeat(501) })],
    ["email at its cap", values({ email: emailOfLength(254) })],
    ["email over its cap", values({ email: emailOfLength(255) })],
    ["phone at its cap", values({ phone: "1".repeat(40) })],
    ["phone over its cap", values({ phone: "1".repeat(41) })],
    ["message at its cap", values({ message: "m".repeat(5000) })],
    ["message over its cap", values({ message: "m".repeat(5001) })],
    ["several at once", values({ name: "n".repeat(501), email: "nope", consent: false, topic: "" })],
    ["file name at its cap", values({ attachment: [new File(["x"], `${"a".repeat(251)}.pdf`, { type: "application/pdf" })] })],
    ["file name over its cap", values({ attachment: [new File(["x"], `${"a".repeat(252)}.pdf`, { type: "application/pdf" })] })],
    ["no file", values({ attachment: [] })],
    // ENGINE-04: a type the Worker answers 415 for is refused by the browser schema too.
    ["a .heic photo", values({ attachment: [new File(["x"], "photo.heic", { type: "image/heic" })] })],
    ["a .doc document", values({ attachment: [new File(["x"], "letter.doc", { type: "application/msword" })] })],
    ["a .txt note", values({ attachment: [new File(["x"], "note.txt", { type: "text/plain" })] })],
    ["a .docx document", values({ attachment: [new File(["x"], "letter.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })] })],
    ["a .PNG the browser knows no type for (sent as octet-stream)", values({ attachment: [new File(["x"], "SCAN.PNG")] })],
    ["a pdf declared as html", values({ attachment: [new File(["x"], "report.pdf", { type: "text/html" })] })],
    ["a double extension", values({ attachment: [new File(["x"], "report.pdf.exe")] })],
    ["no extension", values({ attachment: [new File(["x"], "report")] })],
    ["one good file and one refused", values({ attachment: [new File(["x"], "a.pdf"), new File(["x"], "b.exe")] })],
  ];

  for (const [label, input] of cases) {
    // What the browser would send for the values as typed, before any trimming...
    const request = new Request("https://example.test/api/forms/contact-request", {
      method: "POST",
      body: toFormData(ALL_FIELD_TYPES_FORM, input, "a-token"),
    });
    const parsed = await parseSubmission(request);
    assert.ok(!("error" in parsed), label);
    if ("error" in parsed) continue;

    // ...is refused by the Worker on exactly the fields the schema names: its field checks, and its attachment
    // check (the 415 that follows them) for the one file field.
    const workerFailed = validateSubmission(ALL_FIELD_TYPES_FORM, parsed.fields, parsed.fileKeys);
    if (!checkAttachments(parsed.files).ok && !workerFailed.includes("attachment")) workerFailed.push("attachment");
    assert.deepEqual(failedFields(input).sort(), workerFailed.sort(), label);
  }
});

test("a refused file type carries the code 'unsupportedFile', so the form can say what to change (ENGINE-04)", () => {
  for (const name of ["photo.heic", "letter.doc", "note.txt"]) {
    const result = schema.safeParse(values({ attachment: [new File(["x"], name)] }));
    assert.equal(result.success, false, name);
    assert.deepEqual(!result.success && result.error.issues.map((issue) => [issue.path[0], issue.message]), [["attachment", "unsupportedFile"]], name);
  }
});

test("what the form sends for a valid submission is a multipart body the Worker's parser and validator accept", async () => {
  const parsedValues = schema.parse(VALID);
  const formData = toFormData(ALL_FIELD_TYPES_FORM, parsedValues, "a-token");

  // The wire format: every field under its own id, the checkbox as the string "true",
  // the file as a real part under its field id, and the widget's own field name for the token.
  assert.equal(formData.get("name"), "Maria");
  assert.equal(formData.get("consent"), "true");
  assert.equal(formData.get("topic"), "general");
  const file = formData.get("attachment");
  assert.ok(file instanceof File);
  assert.equal((file as File).name, "receipt.pdf");
  assert.equal(formData.get("cf-turnstile-response"), "a-token");

  const parsed = await parseSubmission(new Request("https://example.test/api/forms/contact-request", { method: "POST", body: formData }));
  assert.ok(!("error" in parsed));
  if (!("error" in parsed)) {
    assert.deepEqual(validateSubmission(ALL_FIELD_TYPES_FORM, parsed.fields, parsed.fileKeys), []);
    assert.equal(parsed.fields["cf-turnstile-response"], "a-token");
    assert.equal(parsed.files.length, 1);
  }
});

test("toFormData: an unticked checkbox is \"false\", a missing string is \"\", and a file field never gets a string part of its own", () => {
  const formData = toFormData(ALL_FIELD_TYPES_FORM, defaultValuesFor(ALL_FIELD_TYPES_FORM), "");
  assert.equal(formData.get("consent"), "false");
  assert.equal(formData.get("name"), "");
  assert.equal(formData.get("attachment"), null, "an empty file field sends nothing under its id");
  assert.equal(formData.get("cf-turnstile-response"), "", "the token part is always present, even before the widget answers");

  const two = toFormData(
    { ...ALL_FIELD_TYPES_FORM, fields: [{ id: "docs", type: "file", label: { el: "Αρχεία", en: "Files" }, required: false, placeholder: null, options: [] }] },
    { docs: [new File(["a"], "a.pdf"), new File(["b"], "b.pdf")] },
    "t",
  );
  assert.deepEqual(two.getAll("docs").map((part) => (part as File).name), ["a.pdf", "b.pdf"]);
});

test("the upload cap is the Worker's: 10 MiB summed across every file field, never per file", () => {
  assert.equal(MAX_UPLOAD_BYTES, 10 * MB);
  assert.deepEqual(checkUploadSize([MAX_UPLOAD_BYTES]), { ok: true });
  assert.deepEqual(checkUploadSize([MAX_UPLOAD_BYTES + 1]), { ok: false, error: "upload_too_large" });

  const twoFileFields: FormDefinition = {
    ...ALL_FIELD_TYPES_FORM,
    fields: [
      { id: "a", type: "file", label: { el: "Α", en: "A" }, required: false, placeholder: null, options: [] },
      { id: "b", type: "file", label: { el: "Β", en: "B" }, required: false, placeholder: null, options: [] },
    ],
  };
  const fileOfSize = (size: number) => new File([new Uint8Array(size)], "x.pdf");
  assert.equal(totalUploadBytes(twoFileFields, { a: [fileOfSize(6 * MB)], b: [fileOfSize(4 * MB)] }), 10 * MB);
  assert.equal(totalUploadBytes(twoFileFields, { a: [fileOfSize(6 * MB)], b: [fileOfSize(4 * MB + 1)] }), 10 * MB + 1);
  assert.equal(totalUploadBytes(twoFileFields, { a: "", b: undefined }), 0);
  // Only file fields count: a File smuggled into a text field is not an upload.
  assert.equal(totalUploadBytes(ALL_FIELD_TYPES_FORM, { name: fileOfSize(MB) }), 0);
});

test("a schema builds for every form the bundled document declares, and its defaults cover exactly their fields", () => {
  for (const form of workerContent.forms) {
    const built = buildSubmissionSchema(form);
    assert.deepEqual(Object.keys(defaultValuesFor(form)).sort(), form.fields.map((f) => f.id).sort(), form.id);
    // The empty form fails only on required fields, never on an optional one.
    const failed = failedFieldsOf(built, defaultValuesFor(form));
    assert.deepEqual(
      failed.sort(),
      form.fields.filter((f) => f.required).map((f) => f.id).sort(),
      form.id,
    );
  }
});

/** As `failedFields`, for an arbitrary schema. */
function failedFieldsOf(built: ReturnType<typeof buildSubmissionSchema>, input: Record<string, unknown>): string[] {
  const result = built.safeParse(input);
  return result.success ? [] : [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
}

test("a definition with no fields gives an empty schema that accepts anything, and an id such as __proto__ never reaches the prototype", () => {
  const empty = buildSubmissionSchema({ ...ALL_FIELD_TYPES_FORM, fields: [] });
  assert.equal(empty.safeParse({}).success, true);

  const odd = buildSubmissionSchema({
    ...ALL_FIELD_TYPES_FORM,
    fields: [{ id: "__proto__", type: "text", label: { el: "Χ", en: "X" }, required: true, placeholder: null, options: [] }],
  });
  // The schema never reads or copies a "__proto__" key (zod 4.5+'s own prototype-pollution guard, kept when the
  // schema stopped being zod), so such a field is skipped: the parsed result keeps the plain prototype, and a
  // missing value is not reported.
  const parsed = odd.safeParse(JSON.parse('{"__proto__": "value"}'));
  assert.equal(parsed.success, true);
  assert.equal(Object.getPrototypeOf(parsed.data), Object.prototype);
  assert.equal(odd.safeParse({}).success, true);
});

test("a parsed document's own definitions round-trip through the schema (definition parsed by parseContent, not hand-built)", () => {
  const document = parseContent({
    schemaVersion: 2,
    vertical: "doctor",
    identity: { name: { el: "Δοκιμή", en: "Test" } },
    theme: {},
    contact: {
      phone: "+302100000000",
      address: { street: "Οδός 1", zip: "16345", area: "Ηλιούπολη", city: "Αθήνα", full: "Οδός 1 Ηλιούπολη 16345" },
    },
    presence: { google: "https://www.google.com/maps/place/x" },
    pages: [{ slug: "home", sections: [{ type: "doctor-hero" }] }],
    practice: { doctorName: { el: "Ιατρός", en: "Doctor" }, specialty: { el: "Καρδιολόγος", en: "Cardiologist" } },
    forms: [
      {
        id: "contact",
        name: { el: "Επικοινωνία", en: "Contact" },
        fields: [
          { id: "name", type: "text", label: { el: "Όνομα", en: "Name" }, required: true },
          { id: "consent", type: "checkbox", label: { el: "Συναινώ", en: "I agree" }, required: true },
        ],
      },
    ],
  });
  const form = document.forms[0];
  const built = buildSubmissionSchema(form);
  assert.equal(built.safeParse({ name: "Maria", consent: true }).success, true);
  assert.deepEqual(failedFieldsOf(built, defaultValuesFor(form)), ["name", "consent"]);
});

test("submissionResolver hands react-hook-form the trimmed values, or the first code of each failing field with its input as ref", async () => {
  const resolver = submissionResolver(schema);
  const input = {} as HTMLInputElement;
  const options = { fields: { name: { ref: input } }, names: undefined, shouldUseNativeValidation: false } as unknown as Parameters<typeof resolver>[2];

  const ok = await resolver(values({ name: "  Maria  " }), undefined, options);
  assert.deepEqual(ok.errors, {});
  assert.equal((ok.values as Record<string, unknown>).name, "Maria");

  const refused = await resolver(values({ name: "", email: "nope" }), undefined, options);
  assert.deepEqual(refused.values, {});
  const errors = refused.errors as Record<string, { message: string; ref?: unknown }>;
  assert.deepEqual(Object.keys(errors).sort(), ["email", "name"]);
  assert.equal(errors.name.message, "required");
  assert.equal(errors.name.ref, input, "the field's input travels with its error, so the first invalid field takes focus");
  assert.equal(errors.email.message, "emailInvalid");
});
