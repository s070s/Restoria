import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkAttachments,
  checkUploadSize,
  content,
  isDeliveryEnabled,
  MAX_FORM_BODY_BYTES,
  MAX_UPLOAD_FILES,
  parseSubmission,
  resolveFormDefinition,
  validateSubmission,
} from "./forms";
import { parseContent, type FormDefinition } from "@/lib/schema";

const MB = 1024 * 1024;

/**
 * `validateSubmission` with what `parseSubmission` would report as file parts: the values under a file field's id
 * (the fixtures here give those as file names). A test that means a plain text under a file field passes its own keys.
 */
function validate(definition: FormDefinition, fields: Record<string, string>, fileKeys?: readonly string[]): string[] {
  const fileFieldIds = definition.fields.filter((field) => field.type === "file").map((field) => field.id);
  return validateSubmission(definition, fields, fileKeys ?? fileFieldIds.filter((id) => id in fields));
}

/** One field of each `FormFieldType` — mirrors schema.test.ts's
 * `ALL_FIELD_TYPES_FORM` fixture, so a fully valid submission of this
 * definition is exactly "every field type, correctly filled". */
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
      options: [{ id: "general", label: { el: "Γενικό", en: "General" } }],
    },
    { id: "consent", type: "checkbox", label: { el: "Συναινώ", en: "I agree" }, required: true, placeholder: null, options: [] },
    { id: "date", type: "date", label: { el: "Ημερομηνία", en: "Date" }, required: false, placeholder: null, options: [] },
    { id: "attachment", type: "file", label: { el: "Αρχείο", en: "File" }, required: false, placeholder: null, options: [] },
  ],
};

test("a missing required field is rejected, named in the result", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    email: "a@b.com",
    message: "hi",
    topic: "general",
    consent: "true",
    // "name" (required) omitted entirely
  });
  assert.deepEqual(failed, ["name"]);
});

test("a dropdown submission using the translated label instead of the option id is rejected", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    name: "Maria",
    email: "a@b.com",
    message: "hi",
    topic: "Γενικό", // the label, not the option's id "general"
    consent: "true",
  });
  assert.deepEqual(failed, ["topic"]);
});

test("a fully valid submission of all 8 field types passes validation", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    name: "Maria",
    email: "maria@example.com",
    phone: "+302101234567",
    message: "Hello there",
    topic: "general",
    consent: "true",
    date: "2026-09-06",
    attachment: "receipt.pdf",
  });
  assert.deepEqual(failed, []);
});

test("required checkbox rejects anything other than the literal string \"true\"", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    name: "Maria",
    email: "a@b.com",
    message: "hi",
    topic: "general",
    consent: "false",
  });
  assert.deepEqual(failed, ["consent"]);
});

test("an invalid email shape is rejected", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    name: "Maria",
    email: "not-an-email",
    message: "hi",
    topic: "general",
    consent: "true",
  });
  assert.deepEqual(failed, ["email"]);
});

test("an optional field left empty is not a failure", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    name: "Maria",
    email: "a@b.com",
    message: "hi",
    topic: "general",
    consent: "true",
    // phone/date/attachment all optional and omitted
  });
  assert.deepEqual(failed, []);
});

test("resolveFormDefinition returns null for an id content.json's forms[] does not declare", () => {
  assert.equal(resolveFormDefinition("does-not-exist"), null);
});

/** Whether the bundled document shows the contact-form section on a page or in a shared block (a site may not). */
const showsContactForm = [...content.pages.flatMap((page) => page.sections), ...Object.values(content.blocks)].some(
  (section) => "type" in section && section.type === "contact-form",
);

const SKIP_WITHOUT_CONTACT_FORM = !showsContactForm && "this document shows no contact-form section";

test("resolveFormDefinition resolves the real contact form the contact-form section submits to", { skip: SKIP_WITHOUT_CONTACT_FORM }, () => {
  const contact = resolveFormDefinition("contact");
  assert.ok(contact, "content.json's forms[] must declare a \"contact\" entry");
  assert.deepEqual(
    contact.fields.map((f) => f.id),
    ["name", "email", "phone", "message", "consent"],
  );
});

/** schema.test.ts's `core` fixture plus the smallest valid practice: the smallest document `parseContent` accepts. */
const MINIMAL_DOCUMENT = {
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
};

test("isDeliveryEnabled is false for a document that does not switch delivery on — it fails closed", () => {
  assert.equal(isDeliveryEnabled(parseContent(MINIMAL_DOCUMENT)), false);
  assert.equal(
    isDeliveryEnabled(parseContent({ ...MINIMAL_DOCUMENT, integrations: { turnstile: { siteKey: "0x4AAA" } } })),
    false,
    "an integrations block that names other keys still leaves delivery off",
  );
  assert.equal(
    isDeliveryEnabled(parseContent({ ...MINIMAL_DOCUMENT, integrations: { formDelivery: { enabled: false } } })),
    false,
  );
});

test("isDeliveryEnabled is true once integrations.formDelivery.enabled is true", () => {
  assert.equal(
    isDeliveryEnabled(parseContent({ ...MINIMAL_DOCUMENT, integrations: { formDelivery: { enabled: true } } })),
    true,
  );
});

test("isDeliveryEnabled() with no argument reads the document bundled into the Worker", () => {
  const before = content.integrations.formDelivery.enabled;
  try {
    content.integrations.formDelivery.enabled = true;
    assert.equal(isDeliveryEnabled(), true);
    content.integrations.formDelivery.enabled = false;
    assert.equal(isDeliveryEnabled(), false);
  } finally {
    content.integrations.formDelivery.enabled = before;
  }
});

test("checkUploadSize rejects files summing to just over the 10 MB cap", () => {
  const result = checkUploadSize([6 * MB, 4.1 * MB]);
  assert.deepEqual(result, { ok: false, error: "upload_too_large" });
});

test("checkUploadSize passes at exactly the 10 MB cap", () => {
  assert.deepEqual(checkUploadSize([10 * MB]), { ok: true });
});

test("checkUploadSize passes just under the cap, summed across multiple files", () => {
  assert.deepEqual(checkUploadSize([5 * MB, 4.9 * MB]), { ok: true });
});

test("checkUploadSize passes with no files at all", () => {
  assert.deepEqual(checkUploadSize([]), { ok: true });
});

test("checkUploadSize is a sum across every file, not a per-file limit — many small files can still exceed it", () => {
  const tenFilesOfOneMbEach = Array(11).fill(1 * MB);
  assert.deepEqual(checkUploadSize(tenFilesOfOneMbEach), { ok: false, error: "upload_too_large" });
});

test("a submission carries at most 5 files, however small: 5 pass, 6 are upload_too_large — 20,000 empty ones included", () => {
  assert.equal(MAX_UPLOAD_FILES, 5);
  assert.deepEqual(checkUploadSize(Array(5).fill(0)), { ok: true });
  assert.deepEqual(checkUploadSize(Array(5).fill(2 * MB)), { ok: true });
  assert.deepEqual(checkUploadSize(Array(6).fill(0)), { ok: false, error: "upload_too_large" });
  // Twenty thousand zero-byte `x.pdf` files sailed through both checks, and
  // `sendFormEmail` would have attached every one of them.
  assert.deepEqual(checkUploadSize(Array(20_000).fill(0)), { ok: false, error: "upload_too_large" });
});

/** ALL_FIELD_TYPES_FORM fully and validly filled — each length test overrides one field. */
const VALID_SUBMISSION: Record<string, string> = {
  name: "Maria",
  email: "maria@example.com",
  phone: "+302101234567",
  message: "Hello there",
  topic: "general",
  consent: "true",
  date: "2026-09-06",
  attachment: "receipt.pdf",
};

/** A valid-shaped address of exactly `length` characters. */
function emailOfLength(length: number): string {
  return `${"a".repeat(length - "@b.co".length)}@b.co`;
}

test("a message of exactly 5000 characters passes; 5001 is rejected and named", () => {
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, message: "x".repeat(5000) }), []);
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, message: "x".repeat(5001) }), ["message"]);
});

test("a multi-megabyte message no longer passes validation (only the 10 MiB file cap used to apply)", () => {
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, message: "x".repeat(9 * MB) }), ["message"]);
});

test("text, email and phone each have their own cap: 500, 254 and 40 characters", () => {
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, name: "n".repeat(500) }), []);
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, name: "n".repeat(501) }), ["name"]);

  assert.equal(emailOfLength(254).length, 254);
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, email: emailOfLength(254) }), []);
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, email: emailOfLength(255) }), ["email"]);

  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, phone: "1".repeat(40) }), []);
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, phone: "1".repeat(41) }), ["phone"]);
});

test("the cap counts the raw value: padding a long value with whitespace does not slip it under", () => {
  const padded = `${"x".repeat(4990)}${" ".repeat(20)}`;
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, message: padded }), ["message"]);
});

test("every failed field is named, a too-long one alongside the others", () => {
  const failed = validate(ALL_FIELD_TYPES_FORM, {
    ...VALID_SUBMISSION,
    name: "n".repeat(501),
    email: "not-an-email",
    message: "x".repeat(5001),
  });
  assert.deepEqual(failed, ["name", "email", "message"]);
});

test("the cap also covers types with no format rule of their own: an optional checkbox and a file name", () => {
  const optionalCheckbox: FormDefinition = {
    ...ALL_FIELD_TYPES_FORM,
    fields: [
      { id: "newsletter", type: "checkbox", label: { el: "Νέα", en: "News" }, required: false, placeholder: null, options: [] },
    ],
  };
  // Nothing but its length ever constrained an optional checkbox's value.
  assert.deepEqual(validate(optionalCheckbox, { newsletter: "false" }), []);
  assert.deepEqual(validate(optionalCheckbox, { newsletter: "x".repeat(6) }), ["newsletter"]);
  assert.deepEqual(validate(optionalCheckbox, { newsletter: "x".repeat(1024 * 1024) }), ["newsletter"]);

  // The uploaded file's name is all a `file` field's value is.
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, attachment: `${"a".repeat(251)}.pdf` }), []);
  assert.deepEqual(validate(ALL_FIELD_TYPES_FORM, { ...VALID_SUBMISSION, attachment: `${"a".repeat(252)}.pdf` }), ["attachment"]);
});

test("a plain string under a file field's id is no file: it fails the field, required or not (ENGINE-09)", () => {
  const cvForm: FormDefinition = {
    ...ALL_FIELD_TYPES_FORM,
    fields: [
      { id: "cv", type: "file", label: { el: "Βιογραφικό", en: "CV" }, required: true, placeholder: null, options: [] },
      { id: "extra", type: "file", label: { el: "Άλλο", en: "Other" }, required: false, placeholder: null, options: [] },
    ],
  };
  // parseSubmission records a file part's name in `fields` too, so only `fileKeys` tells a file from text.
  assert.deepEqual(validate(cvForm, { cv: "hello" }, []), ["cv"], "required, text only");
  assert.deepEqual(validate(cvForm, { cv: "cv.pdf", extra: "hello" }, ["cv"]), ["extra"], "optional, text only");
  assert.deepEqual(validate(cvForm, { cv: "cv.pdf" }, ["cv"]), [], "a real file part passes");
  assert.deepEqual(validate(cvForm, {}, []), ["cv"], "required and absent");
});

/** A `File` with the given name and browser-declared type ("" = none). */
function upload(name: string, type = ""): File {
  return new File(["x"], name, { type });
}

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

test("checkAttachments accepts every allow-listed type, with its own MIME type or none declared", () => {
  const accepted: Array<[string, string]> = [
    ["menu.pdf", "application/pdf"],
    ["photo.png", "image/png"],
    ["photo.jpg", "image/jpeg"],
    ["photo.jpeg", "image/jpeg"],
    ["photo.webp", "image/webp"],
    ["photo.gif", "image/gif"],
    ["offer.docx", DOCX_MIME],
    ["MENU.PDF", "application/pdf"], // extension matching is case-insensitive
    ["photo.jpg", ""], // some browsers/OSes declare no type at all
    ["menu.pdf", ""],
  ];
  for (const [name, type] of accepted) {
    assert.deepEqual(checkAttachments([upload(name, type)]), { ok: true }, `${name} (${type || "no type"})`);
  }
});

test("checkAttachments rejects executables, HTML, scripts, SVG, archives, macro-enabled Office files and other types", () => {
  for (const name of ["x.exe", "x.html", "x.htm", "x.js", "x.svg", "x.zip", "x.docm", "x.xlsm", "x.bat", "x.scr", "x.jar", "x.php", "x.txt", "x.doc"]) {
    assert.deepEqual(checkAttachments([upload(name)]), { ok: false, error: "unsupported_file" }, name);
  }
});

test("checkAttachments rejects an allowed extension whose declared type says otherwise", () => {
  assert.deepEqual(checkAttachments([upload("x.pdf", "text/html")]), { ok: false, error: "unsupported_file" });
  assert.deepEqual(checkAttachments([upload("x.jpg", "image/png")]), { ok: false, error: "unsupported_file" });
  assert.deepEqual(checkAttachments([upload("x.png", "application/octet-stream")]), { ok: false, error: "unsupported_file" });
});

test("checkAttachments judges the last extension only: double extensions, trailing dots or spaces and bare names are refused", () => {
  for (const name of ["invoice.pdf.exe", "x.pdf.", "x.pdf ", "pdf", ".pdf", "x", ""]) {
    assert.deepEqual(checkAttachments([upload(name)]), { ok: false, error: "unsupported_file" }, JSON.stringify(name));
  }
});

test("checkAttachments refuses the whole submission when any one file is not allowed; no files at all is fine", () => {
  assert.deepEqual(checkAttachments([upload("a.pdf", "application/pdf"), upload("b.exe")]), { ok: false, error: "unsupported_file" });
  assert.deepEqual(checkAttachments([upload("a.pdf", "application/pdf"), upload("b.png", "image/png")]), { ok: true });
  assert.deepEqual(checkAttachments([]), { ok: true });
});

/** A `POST /api/forms/contact`, as `submitToWorker` sends one (a `FormData` body sets its own multipart type). */
function formPost(body: BodyInit | null, headers: Record<string, string> = {}, extra: RequestInit = {}): Request {
  return new Request("https://example.test/api/forms/contact", { method: "POST", headers, body, ...extra });
}

test("parseSubmission reads an ordinary multipart body: every value a string, every uploaded File kept", async () => {
  const form = new FormData();
  form.set("name", "Maria");
  form.set("message", "Hello");
  form.set("attachment", new File(["%PDF-1.7"], "menu.pdf", { type: "application/pdf" }));
  const parsed = await parseSubmission(formPost(form));
  assert.ok(!("error" in parsed), "expected a parsed submission");
  assert.deepEqual(parsed.fields, { name: "Maria", message: "Hello", attachment: "menu.pdf" });
  assert.equal(parsed.files.length, 1);
  assert.equal(parsed.files[0].name, "menu.pdf");
  assert.equal(parsed.files[0].type, "application/pdf");
  assert.equal(await parsed.files[0].text(), "%PDF-1.7");
});

test("parseSubmission still takes a body that is not multipart as the platform's formData() does: urlencoded is read, anything else is parse_failed", async () => {
  const urlencoded = await parseSubmission(formPost("a=1&b=2", { "Content-Type": "application/x-www-form-urlencoded" }));
  assert.ok(!("error" in urlencoded));
  assert.deepEqual(urlencoded.fields, { a: "1", b: "2" });

  const failed = { ok: false, error: "parse_failed" };
  assert.deepEqual(await parseSubmission(formPost("not a multipart body", { "Content-Type": "text/plain" })), failed);
  assert.deepEqual(await parseSubmission(formPost("{}", { "Content-Type": "application/json" })), failed);
  assert.deepEqual(await parseSubmission(formPost(null)), failed);
});

test("the form body cap is the 10 MiB upload cap plus 1 MiB for the text fields and the multipart framing", () => {
  assert.equal(MAX_FORM_BODY_BYTES, 11 * MB);
});

test("parseSubmission still parses a submission carrying the full 10 MiB of uploads and the longest fields", async () => {
  const form = new FormData();
  form.set("name", "n".repeat(500));
  form.set("message", "x".repeat(5000));
  form.set("cf-turnstile-response", "t".repeat(2048));
  form.set("attachment", new File([new Uint8Array(10 * MB)], "menu.pdf", { type: "application/pdf" }));
  const parsed = await parseSubmission(formPost(form));
  assert.ok(!("error" in parsed), "the body cap must leave room for a legitimate maximal submission");
  assert.equal(parsed.files[0].size, 10 * MB);
  assert.deepEqual(checkUploadSize(parsed.files.map((f) => f.size)), { ok: true });
});

test("parseSubmission refuses a Content-Length over the body cap as upload_too_large, without reading the body", async () => {
  const request = formPost(new FormData(), { "Content-Length": String(MAX_FORM_BODY_BYTES + 1) });
  assert.deepEqual(await parseSubmission(request), { ok: false, error: "upload_too_large" });
  assert.equal(request.bodyUsed, false);

  // The header is judged with `>`: a declared length exactly at the cap is read.
  const atCap = await parseSubmission(formPost(new FormData(), { "Content-Length": String(MAX_FORM_BODY_BYTES) }));
  assert.ok(!("error" in atCap));
});

test("parseSubmission does not trust the Content-Length: a false one, or none at all, gets no more than the cap through", async () => {
  // A body one byte over the cap, declared as 100 bytes…
  const overCap = formPost(new Uint8Array(MAX_FORM_BODY_BYTES + 1), {
    "Content-Type": "multipart/form-data; boundary=x",
    "Content-Length": "100",
  });
  assert.deepEqual(await parseSubmission(overCap), { ok: false, error: "upload_too_large" });

  // …and a chunked upload, which has no length to lie about: it is cut off
  // once the cap is passed, not read to the end.
  let pulled = 0;
  const chunks = 400; // 25 MiB, were it all read
  const chunk = new Uint8Array(64 * 1024).fill(0x61);
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      pulled += 1;
      controller.enqueue(chunk);
      if (pulled >= chunks) controller.close();
    },
  });
  const chunked = formPost(stream, { "Content-Type": "multipart/form-data; boundary=x" }, { duplex: "half" } as RequestInit);
  assert.deepEqual(await parseSubmission(chunked), { ok: false, error: "upload_too_large" });
  assert.ok(pulled < 200, `read ${pulled} of ${chunks} 64 KiB chunks — it should stop right after the 11 MiB cap`);
});
