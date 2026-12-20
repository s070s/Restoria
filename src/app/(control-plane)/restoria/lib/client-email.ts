// ui-text-keep-file: the email to the prospect is written in Greek for the doctor, whatever language the editor is in
/**
 * The emails of «Πελάτες» (plan 39 task 6): Greek templates with the client's name, his sample's desktop screenshot
 * shown inside the message and its offline HTML file attached, written by the one MIME builder (`mime.ts`). One
 * recipient each time (the client's own address), never a list. Every template ends with a plain way to say no:
 * an email to a doctor who did not ask for it needs that care (Greek law 3471/2006).
 *
 * Pure: the files come in as bytes, so a test builds a whole message.
 */
import { buildMimeMessage, type InlinePart, type MailMessage, type MailPart, type MimeOptions } from "./mime";
import type { Client } from "./client-rules";
import { EMAIL_TEMPLATE_IDS, TEMPLATE_DOWNLOAD_BUTTON, type EmailTemplateId } from "./clients-copy";
import { TEMPLATE_FILE_STEM } from "./quickstart-types";
import { SPECIALTY_CHOICES } from "./specialties";

export { EMAIL_TEMPLATE_IDS, type EmailTemplateId };


/** The sender as the mail settings name him; `name` may be `""`. */
export interface MailSender {
  readonly email: string;
  readonly name: string;
}

/** The files the email carries, when there are any: the sample's picture and page, the blank Word template of «askFacts». */
export interface EmailFiles {
  readonly screenshot: Uint8Array | null;
  readonly html: Uint8Array | null;
  readonly template?: Uint8Array | null;
}

export interface ClientEmail {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly inline: InlinePart[];
  readonly attachments: MailPart[];
}

const SCREENSHOT_CID = "sample-desktop@restoria";
const SAY_NO = "Αν δεν θέλετε να λάβετε άλλο μήνυμα από εμένα, απαντήστε «Όχι» και δεν θα σας ξαναγράψω.";
const GREEK_LETTER = /[Ͱ-Ͽἀ-῿]/;

/** «Παπαδόπουλος» → «Παπαδόπουλε», «Παπαδάκης» → «Παπαδάκη», «Νικολάου» as it is: the common endings only. */
function vocative(surname: string): string {
  const endings: readonly [RegExp, string][] = [
    [/ός$/, "έ"],
    [/ος$/, "ε"],
    [/ης$/, "η"],
    [/ής$/, "ή"],
    [/ας$/, "α"],
    [/άς$/, "ά"],
  ];
  for (const [ending, replacement] of endings) if (ending.test(surname)) return surname.replace(ending, replacement);
  return surname;
}

const NEUTRAL_GREETING = "Καλημέρα σας,";

/** «Ιατρείο», «ΟΥΡΟΛΌΓΟΣ» → «ιατρειο», «ουρολογος»: a word compared without case or accents. */
function plainWord(word: string): string {
  return word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Words that can stand before a name and are not a first name: titles, a practice's words, every specialty's title. */
const NOT_FIRST_NAMES = new Set(
  [
    "Δρ", "Dr", "Κος", "Κα", "Κύριος", "Κυρία", "Καθηγητής", "Καθηγήτρια", "Ιατρός", "Γιατρός", "Ιατρείο", "Οδοντιατρείο",
    "Πολυιατρείο", "Κλινική", "Κέντρο", "Διαγνωστικό", "Εργαστήριο",
    ...SPECIALTY_CHOICES.flatMap((specialty) => `${specialty.el} ${specialty.elFemale ?? ""}`.split(/\s+/)),
  ]
    .filter(Boolean)
    .map(plainWord),
);

/** A Greek given name: a capital, Greek letters only, a usual ending (a man's «-ς», a woman's vowel). */
const GREEK_FIRST_NAME = /^\p{Lu}[\p{L}]*[ςσαάηήωώ]$/u;

function looksLikeFirstName(word: string): boolean {
  const bare = word.replace(/[.,]$/, "");
  return GREEK_LETTER.test(bare) && GREEK_FIRST_NAME.test(bare) && !NOT_FIRST_NAMES.has(plainWord(bare));
}

/**
 * «Αξιότιμη κυρία Ιωαννίδου,» / «Αξιότιμε κύριε Παπαδόπουλε,»: the first word that looks like a Greek first name
 * tells a man («-ς») from a woman, the last word is the surname. A name not in Greek, or one with no first name
 * before a surname («Ιατρείο Νικολάου»), gets «Καλημέρα σας,».
 */
export function greeting(name: string): string {
  if (!GREEK_LETTER.test(name)) return NEUTRAL_GREETING;
  const words = name.trim().split(/\s+/);
  const firstNameAt = words.findIndex(looksLikeFirstName);
  const surname = words[words.length - 1] ?? "";
  if (firstNameAt === -1 || firstNameAt === words.length - 1) return NEUTRAL_GREETING;
  const female = !/[ςσ]$/.test(words[firstNameAt]);
  return female ? `Αξιότιμη κυρία ${surname},` : `Αξιότιμε κύριε ${vocative(surname)},`;
}

function signOff(sender: MailSender): string[] {
  return sender.name ? ["Με εκτίμηση,", sender.name] : ["Με εκτίμηση"];
}

/** The template's paragraphs; the sample's lines name the picture and the file only when they are there. */
function paragraphs(template: EmailTemplateId, client: Client, files: EmailFiles): string[] {
  if (template === "followUp") {
    return [
      "Σας έγραψα πριν από λίγες ημέρες για έναν ιστότοπο για το ιατρείο σας. Αν θέλετε, μπορούμε να μιλήσουμε 10 λεπτά στο τηλέφωνο για ό,τι σας ενδιαφέρει.",
      SAY_NO,
    ];
  }
  if (template === "askFacts") {
    // The greeting line already says hello, so the paragraph starts at the request.
    return [
      "Για να φτιάξουμε τον ιστότοπο του ιατρείου σας χρειαζόμαστε μερικά στοιχεία. Συμπληρώστε το συνημμένο αρχείο και στείλτε το μας πίσω μαζί με τις φωτογραφίες σας (πορτρέτο, λογότυπο, χώρος του ιατρείου). Υποχρεωτικά είναι μόνο το όνομα και η ειδικότητά σας.",
      SAY_NO,
    ];
  }
  const shown = files.screenshot ? " Θα το δείτε στην εικόνα παρακάτω." : "";
  const attached = files.html ? " Το συνημμένο αρχείο ανοίγει όλη την αρχική σελίδα στο πρόγραμμα περιήγησής σας, χωρίς internet." : "";
  // In brackets: a city's own case after «στην» differs from name to name.
  const city = client.city ? ` (${client.city})` : "";
  return [
    `Ετοίμασα ένα δείγμα ιστότοπου για το ιατρείο σας${city}, με το όνομά σας και την ειδικότητά σας.${shown}${attached}`,
    "Τα κείμενα και οι φωτογραφίες είναι ενδεικτικά και αλλάζουν όπως θέλετε. Αν σας ενδιαφέρει, απαντήστε σε αυτό το μήνυμα και θα σας καλέσω.",
    SAY_NO,
  ];
}

/** The subject; the name is in the greeting, where its case is right. */
function emailSubject(template: EmailTemplateId): string {
  if (template === "askFacts") return "Στοιχεία για τον ιστότοπο του ιατρείου σας";
  return template === "followUp" ? "Σχετικά με τον ιστότοπο του ιατρείου σας" : "Δείγμα ιστότοπου για το ιατρείο σας";
}

/** Where the blank Word template of «askFacts» is attached as: the downloaded template's name without its date. */
const TEMPLATE_ATTACHMENT_NAME = `${TEMPLATE_FILE_STEM}.docx`;
const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/**
 * What a copied text or a `mailto:` link starts with for «askFacts»: they carry no file, so the Owner attaches it
 * (from «Λήψη κενού αρχείου (.docx)») and deletes this line, which is for him, not for the doctor.
 */
const ATTACH_TEMPLATE_NOTE = `(Για εσάς, πριν το στείλετε: επισυνάψτε το πρότυπο από τη «${TEMPLATE_DOWNLOAD_BUTTON}» στους «Άλλους τρόπους» και σβήστε αυτή τη γραμμή.)`;

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The email's plain text: what «Αντιγραφή κειμένου» copies and what the `mailto:` link carries. */
export function emailText(template: EmailTemplateId, client: Client, sender: MailSender, files: EmailFiles, options: { forCopy?: boolean } = {}): string {
  const note = options.forCopy && template === "askFacts" ? [ATTACH_TEMPLATE_NOTE, ""] : [];
  return [...note, greeting(client.name), "", ...paragraphs(template, client, files).flatMap((line) => [line, ""]), ...signOff(sender)].join("\n");
}

/** The template for client `client`: subject, plain text, HTML with the screenshot by `cid:`, and the parts. */
export function buildClientEmail(template: EmailTemplateId, client: Client, sender: MailSender, files: EmailFiles): ClientEmail {
  const text = emailText(template, client, sender, files);
  const body = paragraphs(template, client, files).map((line) => `<p>${escapeHtml(line)}</p>`);
  const picture =
    template === "sample" && files.screenshot
      ? `<p><img src="cid:${SCREENSHOT_CID}" alt="Δείγμα ιστότοπου" width="600" style="max-width:100%;height:auto;border:1px solid #ddd"></p>`
      : "";
  const html = [
    '<!DOCTYPE html><html lang="el"><head><meta charset="utf-8"></head><body style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">',
    `<p>${escapeHtml(greeting(client.name))}</p>`,
    body[0] ?? "",
    picture,
    ...body.slice(1),
    `<p>${signOff(sender).map(escapeHtml).join("<br>")}</p>`,
    "</body></html>",
  ].join("\n");
  const sample = template === "sample";
  const inline: InlinePart[] = sample && files.screenshot ? [{ cid: SCREENSHOT_CID, filename: "deigma.png", contentType: "image/png", bytes: files.screenshot }] : [];
  const fileName = `${client.sampleSlug || "deigma"}.html`;
  const attachments: MailPart[] = [];
  if (sample && files.html) attachments.push({ filename: fileName, contentType: "text/html", bytes: files.html });
  if (template === "askFacts" && files.template) attachments.push({ filename: TEMPLATE_ATTACHMENT_NAME, contentType: DOCX_CONTENT_TYPE, bytes: files.template });
  return { subject: emailSubject(template), text, html, inline, attachments };
}

/** The raw message for one recipient (the client); `draft` adds `X-Unsent: 1`, so the mail program opens it to send. */
export function clientEmailMessage(email: ClientEmail, sender: MailSender, client: Client, draft: boolean, options: MimeOptions = {}): string {
  const message: MailMessage = {
    from: { email: sender.email, name: sender.name },
    to: { email: client.email, name: client.name },
    subject: email.subject,
    text: email.text,
    html: email.html,
    inline: email.inline,
    attachments: email.attachments,
    ...(draft ? { headers: { "X-Unsent": "1" } } : {}),
  };
  return buildMimeMessage(message, options);
}

/** The `mailto:` link for webmail: the address, the subject and the plain text (no files: a link cannot carry them). */
export function mailtoLink(client: Client, subject: string, text: string): string {
  return `mailto:${encodeURIComponent(client.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
