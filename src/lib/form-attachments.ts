/**
 * The attachment types a form submission may carry — file extension to the one
 * MIME type that extension stands for. One source for both halves of the forms
 * contract: the Worker (`src/worker/forms.ts`, `checkAttachments`) refuses what
 * is not here, and the browser (`form-submission-schema.ts`, the file input's
 * `accept`) says so before anything is sent. Pure, so the browser can import it
 * (`worker/forms.ts` reads `content.json` and cannot be shipped to a page).
 *
 * `email.ts` forwards every uploaded file to the site owner's inbox, so with no
 * allow-list a visitor could push .exe, .html, .js, .svg, .zip or macro-enabled
 * Office files through the client's own domain — a phishing/malware channel.
 * What is left is what someone plausibly sends a practice: a PDF, a photo, a
 * Word document.
 */
export const ALLOWED_ATTACHMENTS: ReadonlyMap<string, string> = new Map<string, string>([
  ["pdf", "application/pdf"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
  ["gif", "image/gif"],
  ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
]);

/** The value of a file input's `accept` attribute: every allowed extension, dotted. */
export const ATTACHMENT_ACCEPT = Array.from(ALLOWED_ATTACHMENTS.keys(), (extension) => `.${extension}`).join(",");

/**
 * Whether a file of this `name` and browser-declared `type` may be attached:
 * its last extension (lowercased) must be allowed and, when a type was
 * declared, it must be the one the extension maps to — so `x.pdf` sent as
 * `text/html`, `x.exe`, `x.pdf.exe`, `x.pdf.` and an extension-less name are
 * all refused. Both are whatever the client claimed; the bytes are not inspected.
 */
export function isAllowedAttachment(name: string, declaredType: string): boolean {
  const dot = name.lastIndexOf(".");
  const mime = dot > 0 ? ALLOWED_ATTACHMENTS.get(name.slice(dot + 1).toLowerCase()) : undefined;
  const declared = declaredType.toLowerCase();
  return mime !== undefined && (declared === "" || declared === mime);
}
