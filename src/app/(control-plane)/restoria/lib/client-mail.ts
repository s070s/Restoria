/**
 * The two ways an email leaves «Πελάτες» (plan 39 task 6), both from the one MIME builder:
 * - «Άνοιγμα email»: the message saved as an `.eml` draft (`X-Unsent: 1`) in the client's folder and opened
 *   in the Owner's mail program, which shows it ready to send, files and picture included. When the program does
 *   not open, the screen says so and the log keeps it as failed.
 * - «Αποθήκευση ως αρχείο (.eml)»: the same draft, handed to the browser as a download (`download`), for any mail program.
 * - «Αποστολή»: the same message sent by Restoria through the Owner's mailbox (`mail-send.ts`).
 * Plus what «Αντιγραφή κειμένου» and the `mailto:` link need. One recipient, the client's own address; every draft
 * and send is logged on the client.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readMailPassword } from "../publish/secrets";
import { buildClientEmail, clientEmailMessage, EMAIL_TEMPLATE_IDS, emailText, mailtoLink, type EmailFiles, type EmailTemplateId, type MailSender } from "./client-email";
import type { Client } from "./client-rules";
import { logClientEmail, readClient } from "./clients";
import { isRecord } from "./is-record";
import { sendRawMail, type MailerLoader } from "./mail-send";
import { mailProblemSentence, type MailProblem } from "./mail-send-copy";
import { readMailSettings } from "./mail-settings";
import { openWithDefaultProgram, type CommandStarter } from "./open-file";
import { clientSampleDir } from "./prospect-sample";
import { templateFile } from "./quickstart-server";
import { SiteError } from "./site-error";
import { ui } from "@/lib/ui-text";

export type MailAction = "preview" | "draft" | "download" | "send";

interface MailRequest {
  readonly action: MailAction;
  readonly template: EmailTemplateId;
}

/** What «Αντιγραφή κειμένου» and the `mailto:` link show (`text`), and what «Δείτε το μήνυμα» shows (`body`). */
export interface MailPreview {
  readonly recipient: string;
  readonly subject: string;
  readonly text: string;
  /** The text «Αποστολή» and «Άνοιγμα email» send: without the copy's reminder line for the Owner (UXF3-C14-S review). */
  readonly body: string;
  readonly mailto: string;
}

/** What an action answers: the text, what to say, whether it was sent or failed (and why), and a download. */
export interface MailResult {
  readonly preview: MailPreview;
  readonly message: string | null;
  readonly sent: boolean;
  readonly failed: boolean;
  readonly problem: MailProblem | null;
  /** `download` only: the `.eml` file's name and text. */
  readonly file: { readonly name: string; readonly text: string } | null;
}

interface MailDeps {
  readonly open?: CommandStarter;
  readonly loader?: MailerLoader;
  readonly now?: () => Date;
}

const NOT_A_REQUEST = "Το αίτημα email δεν στάλθηκε σωστά· φορτώστε ξανά τη σελίδα.";
const NO_ADDRESS = "Ο πελάτης δεν έχει email: γράψτε το στα στοιχεία του και πατήστε «Αποθήκευση».";
const DRAFT_OPENED = "Το μήνυμα άνοιξε στο πρόγραμμα email σας· ελέγξτε το και πατήστε εκεί «Αποστολή».";
/** Without the settings the draft still has a sender for the mail program to replace. */
const PLACEHOLDER_SENDER = "me@example.invalid";

export function parseMailRequest(body: unknown): MailRequest {
  const raw = isRecord(body) ? body : {};
  const action = raw.action;
  const template = raw.template;
  if (action !== "preview" && action !== "draft" && action !== "download" && action !== "send") throw new SiteError("invalid_request", 400, NOT_A_REQUEST);
  if (!(EMAIL_TEMPLATE_IDS as readonly unknown[]).includes(template)) throw new SiteError("invalid_request", 400, NOT_A_REQUEST);
  return { action, template: template as EmailTemplateId };
}

function readIfThere(path: string): Uint8Array | null {
  return existsSync(path) ? new Uint8Array(readFileSync(path)) : null;
}

/**
 * The blank Word file the doctor fills in: the same file as «Κενό αρχείο γρήγορης έναρξης…» and the e-mail's
 * «Λήψη κενού αρχείου (.docx)», in Greek, without the design group.
 */
async function blankWordTemplate(): Promise<Uint8Array> {
  const file = await templateFile({ format: "docx", labels: "el", design: false });
  return file.bytes;
}

async function emailFiles(clientId: number, request: MailRequest): Promise<EmailFiles> {
  const dir = clientSampleDir(clientId);
  // A preview carries no files, so the template is not built for it.
  const needsTemplate = request.template === "askFacts" && request.action !== "preview";
  return {
    screenshot: readIfThere(join(dir, "desktop.png")),
    html: readIfThere(join(dir, "sample.html")),
    template: needsTemplate ? await blankWordTemplate() : null,
  };
}

function senderOf(): MailSender {
  const settings = readMailSettings();
  return { email: settings?.user ?? PLACEHOLDER_SENDER, name: settings?.senderName ?? "" };
}

function requireAddress(client: Client): void {
  if (!client.email) throw new SiteError("invalid_request", 400, NO_ADDRESS, { field: "email" });
}

/** `email-20261006-142501.eml`: a new file each time, so an open draft is never overwritten. */
function draftName(now: Date): string {
  return `email-${now.toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15)}.eml`;
}

/** The answer of an action that did not fail. */
function done(preview: MailPreview, message: string | null, extra: Partial<MailResult> = {}): MailResult {
  return { preview, message, sent: false, failed: false, problem: null, file: null, ...extra };
}

/** The answer of an action that failed for `problem`. */
function failed(preview: MailPreview, problem: MailProblem): MailResult {
  return { preview, message: mailProblemSentence(problem), sent: false, failed: true, problem, file: null };
}

/** Run one email action for client `clientId`; a draft, a download and a send are logged on him. */
export async function runMailAction(clientId: number, request: MailRequest, deps: MailDeps = {}): Promise<MailResult> {
  const client = readClient(clientId);
  requireAddress(client);
  const sender = senderOf();
  const files = await emailFiles(clientId, request);
  const email = buildClientEmail(request.template, client, sender, files);
  // The copied text and the `mailto:` link carry no file: for the template email they say to attach it.
  const copyText = emailText(request.template, client, sender, files, { forCopy: true });
  const preview = { recipient: client.email, subject: email.subject, text: copyText, body: email.text, mailto: mailtoLink(client, email.subject, copyText) };
  if (request.action === "preview") return done(preview, null);
  const log = (way: "draft" | "send", problem: MailProblem | null) =>
    logClientEmail(clientId, { way, recipient: client.email, subject: email.subject, ok: problem === null, detail: problem ?? "" });
  const now = (deps.now ?? (() => new Date()))();

  if (request.action === "download") {
    log("draft", null);
    return done(preview, null, { file: { name: draftName(now), text: clientEmailMessage(email, sender, client, true, { date: now }) } });
  }

  if (request.action === "draft") {
    const dir = clientSampleDir(clientId);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, draftName(now));
    writeFileSync(file, clientEmailMessage(email, sender, client, true, { date: now }));
    const opened = await openWithDefaultProgram(file, deps.open);
    if (!opened.ok) {
      console.error("[restoria/clients] the mail program did not open the draft:", opened.reason);
      log("draft", "open_failed");
      return failed(preview, "open_failed");
    }
    log("draft", null);
    return done(preview, DRAFT_OPENED);
  }

  const raw = clientEmailMessage(email, sender, client, false);
  const result = await sendRawMail(readMailSettings(), await readMailPassword(), { from: sender.email, to: client.email }, raw, deps.loader);
  if (!result.ok) {
    log("send", result.problem);
    return failed(preview, result.problem);
  }
  log("send", null);
  return done(preview, ui("Το μήνυμα στάλθηκε."), { sent: true });
}
