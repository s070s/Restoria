import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildAttachments,
  composeEmail,
  deriveReplyTo,
  renderPlainTextBody,
  sanitizeFilename,
  sendFormEmail,
} from "./email";
import type { FormDefinition } from "@/lib/schema";

const CONTACT_FORM: FormDefinition = {
  id: "contact-request",
  name: { el: "Αίτημα επικοινωνίας", en: "Contact request" },
  submitLabel: null,
  successMessage: null,
  fields: [
    { id: "name", type: "text", label: { el: "Όνομα", en: "Name" }, required: true, placeholder: null, options: [] },
    { id: "email", type: "email", label: { el: "Email", en: "Email" }, required: true, placeholder: null, options: [] },
    {
      id: "topic",
      type: "dropdown",
      label: { el: "Θέμα", en: "Topic" },
      required: true,
      placeholder: null,
      options: [{ id: "general", label: { el: "Γενικό", en: "General" } }],
    },
    { id: "attachment", type: "file", label: { el: "Αρχείο", en: "File" }, required: false, placeholder: null, options: [] },
  ],
};

/** A form with no `email`-type field at all, for the no-replyTo case. */
const NO_EMAIL_FORM: FormDefinition = {
  id: "newsletter-ish",
  name: { el: "Χωρίς email", en: "No email" },
  submitLabel: null,
  successMessage: null,
  fields: [
    { id: "name", type: "text", label: { el: "Όνομα", en: "Name" }, required: true, placeholder: null, options: [] },
  ],
};

test("renderPlainTextBody lists each field's label and value, resolving a dropdown's option label", () => {
  const body = renderPlainTextBody(CONTACT_FORM, {
    name: "Maria",
    email: "maria@example.com",
    topic: "general",
  });
  assert.match(body, /Όνομα: Maria/);
  assert.match(body, /Email: maria@example\.com/);
  assert.match(body, /Θέμα: Γενικό/); // the option's label, not the raw id "general"
});

test("renderPlainTextBody prints a checkbox as «Ναι» or «Όχι», never true or false, and the attachment note in Greek (ENGINE-10)", () => {
  const form: FormDefinition = {
    ...CONTACT_FORM,
    fields: [
      { id: "consent", type: "checkbox", label: { el: "Συναίνεση", en: "Consent" }, required: true, placeholder: null, options: [] },
      { id: "news", type: "checkbox", label: { el: "Ενημερώσεις", en: "Updates" }, required: false, placeholder: null, options: [] },
      CONTACT_FORM.fields[3],
    ],
  };
  const body = renderPlainTextBody(form, { consent: "true", news: "false", attachment: "cv.pdf" });
  assert.match(body, /^Συναίνεση: Ναι$/m);
  assert.match(body, /^Ενημερώσεις: Όχι$/m);
  assert.match(body, /^Αρχείο: cv\.pdf \(δείτε το συνημμένο\)$/m);
  assert.doesNotMatch(body, /true|false|see attachment/);
});

test("composeEmail writes the subject in Greek over the Greek form name (ENGINE-10)", async () => {
  const email = await composeEmail(CONTACT_FORM, { fields: { name: "Maria" }, files: [] });
  assert.equal(email.subject, "Νέο μήνυμα — Αίτημα επικοινωνίας");
});

test("renderPlainTextBody shows a placeholder for a field with no submitted value", () => {
  const body = renderPlainTextBody(CONTACT_FORM, { name: "Maria" });
  assert.match(body, /Email: —/);
});

test("deriveReplyTo matches the email field's value exactly when present", () => {
  const replyTo = deriveReplyTo(CONTACT_FORM, {
    name: "Maria",
    email: "maria@example.com",
    topic: "general",
  });
  assert.equal(replyTo, "maria@example.com");
});

test("deriveReplyTo is undefined when the form has no email-type field at all", () => {
  const replyTo = deriveReplyTo(NO_EMAIL_FORM, { name: "Maria" });
  assert.equal(replyTo, undefined);
});

test("deriveReplyTo is undefined (not empty string) when the email field was left blank", () => {
  const replyTo = deriveReplyTo(CONTACT_FORM, { name: "Maria", email: "", topic: "general" });
  assert.equal(replyTo, undefined);
});

test("buildAttachments produces exactly one entry with matching filename/type for one file under 10 MB", async () => {
  const file = new File(["hello world"], "note.txt", { type: "text/plain" });
  const attachments = await buildAttachments([file]);
  assert.equal(attachments.length, 1);
  assert.equal(attachments[0].filename, "note.txt");
  assert.equal(attachments[0].type, "text/plain");
  assert.equal(attachments[0].disposition, "attachment");
  assert.ok(attachments[0].content instanceof ArrayBuffer);
});

test("buildAttachments produces no entries when there are no files", async () => {
  assert.deepEqual(await buildAttachments([]), []);
});

// Built from char codes so no escape sequence in this source can be mangled.
const BACKSLASH = String.fromCharCode(92);
const chars = (...codes: number[]) => String.fromCharCode(...codes);

test("sanitizeFilename: a path and a control character cannot survive, the extension does", () => {
  const out = sanitizeFilename("../../evil\nname.pdf");
  assert.doesNotMatch(out, /[\\/\n]/);
  assert.match(out, /\.pdf$/);
  assert.equal(out, "evilname.pdf");
});

test("sanitizeFilename: keeps only the last segment of a POSIX or Windows path", () => {
  assert.equal(sanitizeFilename("/etc/passwd/menu.pdf"), "menu.pdf");
  assert.equal(sanitizeFilename(["C:", "Users", "maria", "Desktop", "menu.pdf"].join(BACKSLASH)), "menu.pdf");
  assert.equal(sanitizeFilename(["..", "..", "boot.pdf"].join(BACKSLASH)), "boot.pdf");
  assert.equal(sanitizeFilename("dir/"), "attachment", "a bare directory has no file name at all");
});

test("sanitizeFilename: control characters go, other unsafe characters — bidi overrides included — become underscores", () => {
  assert.equal(sanitizeFilename(`a${chars(0, 9, 10, 13, 0x7f, 0x85)}b.pdf`), "ab.pdf");
  // U+202E (right-to-left override) is how "invoice[RLO]fdp.exe" is made to read "invoiceexe.pdf".
  assert.equal(sanitizeFilename(`invoice${chars(0x202e)}fdp.exe`), "invoice_fdp.exe");
  assert.equal(sanitizeFilename('a<b>:"c|d?e*f.png'), "a_b___c_d_e_f.png");
});

test("sanitizeFilename: a non-ASCII (Greek) name arrives as underscores, its extension intact", () => {
  assert.match(sanitizeFilename("μενού εκδήλωσης.pdf"), /^_+ _+\.pdf$/);
});

test("sanitizeFilename: an ordinary name is left alone", () => {
  assert.equal(sanitizeFilename("Menu 2026-09_final v2.pdf"), "Menu 2026-09_final v2.pdf");
  assert.equal(sanitizeFilename("IMG_0042.JPG"), "IMG_0042.JPG");
});

test("sanitizeFilename: no leading dots or spaces (hidden or '..' names), no trailing dots or spaces", () => {
  assert.equal(sanitizeFilename(".htaccess"), "htaccess");
  assert.equal(sanitizeFilename(".."), "attachment");
  assert.equal(sanitizeFilename("  menu.pdf  "), "menu.pdf");
  assert.equal(sanitizeFilename("menu.pdf."), "menu.pdf");
});

test("sanitizeFilename: nothing left means 'attachment'", () => {
  assert.equal(sanitizeFilename(""), "attachment");
  assert.equal(sanitizeFilename(chars(10, 9, 13)), "attachment");
  assert.equal(sanitizeFilename("   "), "attachment");
});

test("sanitizeFilename: a name over 120 characters is cut to 120 with its extension kept", () => {
  const long = sanitizeFilename(`${"a".repeat(300)}.pdf`);
  assert.equal(long.length, 120);
  assert.match(long, /^a+\.pdf$/);

  assert.equal(sanitizeFilename("a".repeat(300)).length, 120, "no extension: plain cut");
  assert.equal(sanitizeFilename(`a.${"b".repeat(300)}`).length, 120, "an absurdly long extension is not kept whole");
  assert.equal(sanitizeFilename(`${"a".repeat(120)}`), "a".repeat(120), "exactly 120 is untouched");
});

test("buildAttachments sends the sanitised name, never the raw one, and leaves type and bytes alone", async () => {
  const file = new File(["%PDF-1.7"], "μενού.pdf", { type: "application/pdf" });
  const [attachment] = await buildAttachments([file]);
  assert.match(attachment.filename, /^_+\.pdf$/);
  assert.equal(attachment.type, "application/pdf");
  assert.equal(new TextDecoder().decode(attachment.content as ArrayBuffer), "%PDF-1.7");
});

test("composeEmail: an email-field submission produces a replyTo, and its one attachment round-trips", async () => {
  const file = new File(["hello world"], "note.txt", { type: "text/plain" });
  const email = await composeEmail(CONTACT_FORM, {
    fields: { name: "Maria", email: "maria@example.com", topic: "general", attachment: "note.txt" },
    files: [file],
  });
  assert.equal(email.replyTo, "maria@example.com");
  assert.equal(email.attachments?.length, 1);
  assert.equal(email.attachments?.[0].filename, "note.txt");
  assert.equal("to" in email, false, "composeEmail leaves `to` to sendToInbox (AUD-05-a-002)");
});

test("composeEmail: a submission with no email field and no files carries neither replyTo nor attachments", async () => {
  const email = await composeEmail(NO_EMAIL_FORM, { fields: { name: "Maria" }, files: [] });
  assert.equal("replyTo" in email, false);
  assert.equal("attachments" in email, false);
});

test("sendFormEmail: a send() failure never reports {ok:true} — it's {ok:false,error:send_failed}, and gets logged", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    const failingEnv = {
      FORM_EMAIL_TO: "inbox@example.com",
      FORM_EMAIL: {
        send: async () => {
          throw new Error("quota exceeded");
        },
      },
    };
    const result = await sendFormEmail(failingEnv, NO_EMAIL_FORM, { fields: { name: "Maria" }, files: [] });
    assert.deepEqual(result, { ok: false, error: "send_failed" });
    assert.equal(logged.length, 1, "the failure must be logged exactly once");
    const [message] = logged[0] as [string];
    assert.match(message, /formId=newsletter-ish/);
    assert.match(message, /error=Error/);
    assert.doesNotMatch(message, /quota exceeded/, "the error's message never reaches the log (AUD-15-d-003)");
  } finally {
    console.error = originalError;
  }
});

test("sendFormEmail: a successful send() reports {ok:true} and logs nothing", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    let sent: unknown;
    const workingEnv = {
      FORM_EMAIL_TO: " inbox@example.com ",
      FORM_EMAIL: {
        send: async (message: unknown) => {
          sent = message;
          return { messageId: "abc123" };
        },
      },
    };
    const result = await sendFormEmail(workingEnv, NO_EMAIL_FORM, { fields: { name: "Maria" }, files: [] });
    assert.deepEqual(result, { ok: true });
    assert.ok(sent, "send() must actually be called");
    assert.equal((sent as { to?: string }).to, "inbox@example.com", "to is FORM_EMAIL_TO, trimmed (AUD-05-a-002)");
    assert.equal(logged.length, 0);
  } finally {
    console.error = originalError;
  }
});

test("sendFormEmail: no FORM_EMAIL_TO is send_failed, logged, and send() is never called (AUD-05-a-002)", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    let calls = 0;
    const env = {
      FORM_EMAIL: {
        send: async () => {
          calls += 1;
          return { messageId: "abc123" };
        },
      },
    };
    const result = await sendFormEmail(env, NO_EMAIL_FORM, { fields: { name: "Maria" }, files: [] });
    assert.deepEqual(result, { ok: false, error: "send_failed" });
    assert.equal(calls, 0);
    assert.equal(logged.length, 1);
  } finally {
    console.error = originalError;
  }
});

test("sendFormEmail: a compose failure is send_failed and logged, not a throw (AUD-05-d-003)", async () => {
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => logged.push(args);
  try {
    let calls = 0;
    const env = {
      FORM_EMAIL_TO: "inbox@example.com",
      FORM_EMAIL: {
        send: async () => {
          calls += 1;
          return { messageId: "abc123" };
        },
      },
    };
    // A file whose bytes cannot be read makes buildAttachments, so composeEmail, throw.
    const unreadable = { name: "a.txt", type: "text/plain", arrayBuffer: () => Promise.reject(new Error("boom")) } as File;
    const result = await sendFormEmail(env, NO_EMAIL_FORM, { fields: { name: "Maria" }, files: [unreadable] });
    assert.deepEqual(result, { ok: false, error: "send_failed" });
    assert.equal(calls, 0);
    assert.equal(logged.length, 1);
    assert.match(logged[0][0] as string, /formId=newsletter-ish/);
  } finally {
    console.error = originalError;
  }
});
