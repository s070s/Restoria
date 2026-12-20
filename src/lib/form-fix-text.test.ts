import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldFixText, FORM_FIX_TEXT_KEYS } from "@/lib/form-fix-text";
import { FORM_ERROR_TEXT_KEYS, type FormErrorTexts } from "@/lib/submit";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

/** RS-UI-C07: the «what to do» words of the contact form's errors. */

const texts = elMessages.formErrors as FormErrorTexts;
const required = (id: string, type: Parameters<typeof fieldFixText>[0]["type"]) => fieldFixText({ id, type }, "required", "Πόλη", texts);

test("an empty required field says what to write or choose", () => {
  assert.equal(required("name", "text"), "Γράψτε το ονοματεπώνυμό σας");
  assert.equal(required("email", "email"), "Γράψτε το email σας");
  assert.equal(required("phone", "phone"), "Γράψτε το τηλέφωνό σας");
  assert.equal(required("message", "message"), "Γράψτε το μήνυμά σας");
  assert.equal(required("topic", "dropdown"), "Επιλέξτε μία επιλογή: Πόλη");
  assert.equal(required("date", "date"), "Επιλέξτε ημερομηνία");
  assert.equal(required("attachment", "file"), "Επιλέξτε αρχείο");
  assert.equal(required("city", "text"), "Συμπληρώστε το πεδίο «Πόλη»");
});

test("a badly written e-mail and a missing consent have their own words; any other error keeps today's", () => {
  const email = { id: "email", type: "email" } as const;
  assert.equal(fieldFixText(email, "emailInvalid", "Email", texts), "Γράψτε το email σας σωστά, π.χ. onoma@example.gr");
  assert.equal(fieldFixText({ id: "consent", type: "checkbox" }, "consentRequired", "Συναινώ", texts), "Επιλέξτε το πλαίσιο της συγκατάθεσης για να συνεχίσετε");
  for (const code of ["tooLong", "invalid", "unsupportedFile", undefined]) assert.equal(fieldFixText(email, code, "Email", texts), null);
});

test("both catalogues carry every form-page text", () => {
  for (const messages of [elMessages, enMessages]) {
    for (const key of [...FORM_ERROR_TEXT_KEYS, ...FORM_FIX_TEXT_KEYS]) assert.ok((messages.formErrors as Record<string, string>)[key]?.trim(), key);
  }
});
