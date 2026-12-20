import assert from "node:assert/strict";
import { test } from "node:test";
import { ALLOWED_ATTACHMENTS, ATTACHMENT_ACCEPT, isAllowedAttachment } from "@/lib/form-attachments";
import el from "@/messages/el.json";
import en from "@/messages/en.json";
import { checkAttachments } from "@/worker/forms";

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

test("one allow-list: the browser's isAllowedAttachment and the Worker's checkAttachments answer the same for every name and type (ENGINE-04)", () => {
  const samples: Array<[string, string]> = [
    ["menu.pdf", "application/pdf"],
    ["MENU.PDF", ""],
    ["photo.jpeg", "image/jpeg"],
    ["offer.docx", DOCX_MIME],
    ["photo.heic", "image/heic"],
    ["letter.doc", "application/msword"],
    ["note.txt", "text/plain"],
    ["x.pdf", "text/html"],
    ["x.jpg", "image/png"],
    ["x.pdf.exe", ""],
    ["x.pdf.", ""],
    ["noextension", ""],
    [".pdf", ""],
  ];
  for (const [name, type] of samples) {
    const worker = checkAttachments([new File(["x"], name, { type })]).ok;
    assert.equal(isAllowedAttachment(name, type), worker, `${name} (${type || "no type"})`);
  }
});

test("the file input's accept lists every allowed extension, dotted, and nothing else", () => {
  assert.equal(ATTACHMENT_ACCEPT, ".pdf,.png,.jpg,.jpeg,.webp,.gif,.docx");
  assert.deepEqual(ATTACHMENT_ACCEPT.split(",").map((item) => item.slice(1)), [...ALLOWED_ATTACHMENTS.keys()]);
});

test("the file sentence names every allowed format, in both languages, so a refused .heic or .svg is not called an image (ENGINE-04)", () => {
  const sentences = { el: el.formErrors.unsupportedFile, en: en.formErrors.unsupportedFile };
  for (const [locale, sentence] of Object.entries(sentences)) {
    for (const extension of ALLOWED_ATTACHMENTS.keys()) {
      // jpg and jpeg are one format to a visitor.
      const named = extension === "jpeg" ? "jpg" : extension;
      assert.ok(sentence.toLowerCase().includes(named), `${locale}: «${sentence}» names ${named}`);
    }
    assert.doesNotMatch(sentence, /εικόνα|image/i, `${locale}: no vague «image»`);
  }
  assert.equal(sentences.el, "Επιλέξτε έγγραφο PDF ή Word (.docx) ή φωτογραφία (JPG, PNG, WebP, GIF).");
  assert.equal(sentences.en, "Choose a PDF or Word (.docx) document, or a photo (JPG, PNG, WebP, GIF).");
});
