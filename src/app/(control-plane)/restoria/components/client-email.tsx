"use client";

import { useEffect, useId, useState } from "react";
import { useDialogs } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { ui } from "@/lib/ui-text";
import type { MailAction, MailPreview } from "../lib/client-mail";
import type { DetailPatch } from "../lib/client-selection";
import {
  COPIED_NOTICE,
  COPY_NOTICE_FALLBACK,
  EMAIL_TEMPLATE_IDS,
  EMAIL_TEMPLATE_LABELS,
  COPY_BUTTON,
  DOWNLOAD_BUTTON,
  DOWNLOADED_NOTICE,
  DRAFT_BUTTON,
  EMAIL_HINT,
  EMAIL_LOG_EMPTY,
  EMAIL_LOG_EMPTY_TITLE,
  EMAIL_LOG_TITLE,
  EMAIL_TITLE,
  emailLogLine,
  NEEDS_EMAIL,
  OTHER_WAYS_LABEL,
  SEE_MESSAGE_LABEL,
  SEND_BUTTON,
  SENDING_LABEL,
  sendQuestion,
  TEMPLATE_DOWNLOAD_BUTTON,
  TEMPLATE_HINT,
  TEMPLATE_LABEL,
  WEBMAIL_LINK,
  type EmailTemplateId,
} from "../lib/clients-copy";
import { mailerMissingSentence, mailProblemSentence, SETTINGS_MISSING } from "../lib/mail-send-copy";
import { templateSavedAsSentence } from "../lib/quickstart-copy";
import type { ExportQuery } from "../lib/quickstart-types";
import { mailRequest, mailSettingsRequest, type ClientPageData, type MailAnswer } from "./client-api";
import { templateRequest } from "./quickstart-api";
import { saveFile } from "./save-file";

/** An email draft the mail program opens. */
const EMAIL_FILE_TYPE = "message/rfc822";
/** The Word template of «Στοιχεία για τον ιστότοπο», as `client-mail.ts` attaches it: Greek labels, no design group. */
const DOCTOR_TEMPLATE: ExportQuery = { format: "docx", labels: "el", design: false };

/** What a failed action says, in the editor's language of the moment. */
function failureSentence(answer: MailAnswer): string {
  return answer.problem ? mailProblemSentence(answer.problem) : ui(answer.message ?? "");
}

/**
 * The drafted message's text (`preview.body`, not the copy text with its reminder line), folded above the buttons, so the
 * Owner reads what «Αποστολή» (or the mail program) will send before it leaves (UXF3-C14-S, C1-19). Line breaks are kept.
 */
export function MessageFold({ text }: { text: string }) {
  return (
    <details>
      <summary>{ui(SEE_MESSAGE_LABEL)}</summary>
      <p className="cp-muted" style={{ whiteSpace: "pre-wrap" }}>
        {text}
      </p>
    </details>
  );
}

/**
 * «Email» of one client (plan 39 task 6): a template, then the one main button «Άνοιγμα email» (the `.eml` draft in
 * the mail program). «Άλλοι τρόποι» fold away the rest: «Αντιγραφή κειμένου», «Αποθήκευση ως αρχείο (.eml)» (the same
 * draft as a download), the `mailto:` link for a mailbox in the browser and, for «Στοιχεία για τον ιστότοπο», «Λήψη
 * κενού αρχείου (.docx)» (the Word file to attach by hand). «Αποστολή» (settings checked, then asked)
 * through the Owner's mailbox shows once the mail settings exist. Below, every draft and send so far.
 */
export function ClientEmail({ detail, onChanged }: { detail: ClientPageData; onChanged: (clientId: number, patch: DetailPatch) => void }) {
  const id = useId();
  const dialogs = useDialogs();
  const [template, setTemplate] = useState<EmailTemplateId>("sample");
  const [preview, setPreview] = useState<MailPreview | null>(null);
  const [busy, setBusy] = useState<MailAction | null>(null);
  const [status, setStatus] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  // «Αποστολή» is shown only when the Owner has saved mail settings; until they are known it stays hidden.
  const [hasMailSettings, setHasMailSettings] = useState(false);
  const { client, emails } = detail;
  const hasAddress = client.email !== "";

  useEffect(() => {
    let current = true;
    void mailSettingsRequest().then((result) => {
      if (current && result.ok) setHasMailSettings(result.value.settings !== null);
    });
    return () => {
      current = false;
    };
  }, []);

  // The text for «Αντιγραφή κειμένου» and the browser link, read again for each template (and after a save of the client).
  useEffect(() => {
    if (!hasAddress) return;
    let current = true;
    void mailRequest(client.id, "preview", template).then((result) => {
      if (current && result.ok) setPreview(result.value.preview);
    });
    return () => {
      current = false;
    };
  }, [client.id, client.email, client.name, hasAddress, template]);

  async function run(action: "draft" | "download" | "send") {
    if (busy) return;
    setProblem(null);
    setStatus(action === "send" ? ui(SENDING_LABEL) : "");
    setBusy(action);
    const result = await mailRequest(client.id, action, template);
    setBusy(null);
    if (!result.ok) {
      setStatus("");
      return setProblem(result.message);
    }
    const answer = result.value;
    setPreview(answer.preview);
    onChanged(client.id, { emails: answer.emails });
    if (answer.failed) {
      setStatus("");
      return setProblem(failureSentence(answer));
    }
    if (answer.file) {
      saveFile(answer.file, EMAIL_FILE_TYPE);
      return setStatus(ui(DOWNLOADED_NOTICE));
    }
    setStatus(ui(answer.message ?? ""));
  }

  /** Why «Αποστολή» cannot work now (no email package, no settings or password), or `null`. */
  async function sendBlocker(): Promise<string | null> {
    const settings = await mailSettingsRequest();
    if (!settings.ok) return settings.message;
    if (!settings.value.mailerInstalled) return mailerMissingSentence();
    if (!settings.value.settings || !settings.value.passwordSet) return ui(SETTINGS_MISSING);
    return null;
  }

  async function send() {
    if (!preview || busy) return;
    setProblem(null);
    setStatus("");
    // Checked before the question: a send that cannot leave is said at once, not after «δεν παίρνεται πίσω».
    const blocker = await sendBlocker();
    if (blocker) return setProblem(blocker);
    const confirmed = await dialogs.confirm({ title: ui(SEND_BUTTON), message: sendQuestion(preview.recipient, preview.subject), confirmLabel: ui(SEND_BUTTON) });
    if (confirmed) await run("send");
  }

  /** «Λήψη κενού αρχείου (.docx)»: the same blank Word file the `.eml` attaches, for a text copied or sent by link. */
  async function downloadTemplate() {
    if (busy) return;
    setProblem(null);
    setStatus(ui("Φτιάχνεται το κενό αρχείο…"));
    setBusy("download");
    const result = await templateRequest(DOCTOR_TEMPLATE);
    setBusy(null);
    if (!result.ok) {
      setStatus("");
      return setProblem(result.message);
    }
    // Named, as in the quick-start panel (UXF2-B12-C review): the Owner looks for it in the downloads to attach it.
    setStatus(templateSavedAsSentence(result.value.fileName));
  }

  async function copy() {
    if (!preview) return;
    setProblem(null);
    try {
      await navigator.clipboard.writeText(`${preview.subject}\n\n${preview.text}`);
      setStatus(ui(COPIED_NOTICE));
    } catch {
      setProblem(ui(COPY_NOTICE_FALLBACK));
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h4 id={`${id}-heading`}>{ui(EMAIL_TITLE)}</h4>
      <p className="cp-clients-hint">{ui(EMAIL_HINT)}</p>
      {!hasAddress ? (
        <p className="cp-muted">{ui(NEEDS_EMAIL)}</p>
      ) : (
        <>
          <ClientEmailTemplate id={id} template={template} onChange={setTemplate} />
          <p className="cp-muted">
            {ui("Προς:")} {client.email}
          </p>
          {preview ? <MessageFold text={preview.body} /> : null}
          <ClientEmailActions busy={busy} preview={preview} hasMailSettings={hasMailSettings} run={run} send={send} />
          <ClientEmailOtherWays
            busy={busy}
            preview={preview}
            template={template}
            run={run}
            copy={copy}
            downloadTemplate={downloadTemplate}
          />
        </>
      )}
      <ClientEmailStatus status={status} problem={problem} />
      <ClientEmailLog emails={emails} />
      {dialogs.element}
    </section>
  );
}

/** «Πρότυπο»: the label, the template choice and its hint. */
function ClientEmailTemplate({ id, template, onChange }: { id: string; template: EmailTemplateId; onChange: (template: EmailTemplateId) => void }) {
  return (
    <div className="cp-clients-field">
      <label htmlFor={`${id}-template`}>{ui(TEMPLATE_LABEL)}</label>
      <select
        id={`${id}-template`}
        className={`cp-input ${fieldSizeClass("", "select")}`}
        value={template}
        aria-describedby={`${id}-template-hint`}
        onChange={(event) => onChange(event.target.value as EmailTemplateId)}
      >
        {EMAIL_TEMPLATE_IDS.map((option) => (
          <option key={option} value={option}>
            {ui(EMAIL_TEMPLATE_LABELS[option])}
          </option>
        ))}
      </select>
      <span id={`${id}-template-hint`} className="cp-clients-hint">
        {ui(TEMPLATE_HINT)}
      </span>
    </div>
  );
}

/** The main buttons: «Άνοιγμα email» and, once the mail settings exist, «Αποστολή». */
function ClientEmailActions({
  busy,
  preview,
  hasMailSettings,
  run,
  send,
}: {
  busy: MailAction | null;
  preview: MailPreview | null;
  hasMailSettings: boolean;
  run: (action: "draft" | "download" | "send") => unknown;
  send: () => unknown;
}) {
  return (
    <div className="cp-dash-actions">
      <button type="button" className="cp-button cp-button-primary" aria-disabled={busy !== null || undefined} onClick={() => void run("draft")}>
        {ui(DRAFT_BUTTON)}
      </button>
      {hasMailSettings ? (
        <button type="button" className="cp-button" aria-disabled={busy !== null || !preview || undefined} onClick={() => void send()}>
          {ui(busy === "send" ? SENDING_LABEL : SEND_BUTTON)}
        </button>
      ) : null}
    </div>
  );
}

/** «Άλλοι τρόποι»: the folded buttons (copy, download, the browser's mail link, the blank Word file). */
function ClientEmailOtherWays({
  busy,
  preview,
  template,
  run,
  copy,
  downloadTemplate,
}: {
  busy: MailAction | null;
  preview: MailPreview | null;
  template: EmailTemplateId;
  run: (action: "draft" | "download" | "send") => unknown;
  copy: () => unknown;
  downloadTemplate: () => unknown;
}) {
  return (
    <details>
      <summary>{ui(OTHER_WAYS_LABEL)}</summary>
      <div className="cp-dash-actions">
        <button type="button" className="cp-button" aria-disabled={!preview || undefined} onClick={() => void copy()}>
          {ui(COPY_BUTTON)}
        </button>
        <button type="button" className="cp-button" aria-disabled={busy !== null || undefined} onClick={() => void run("download")}>
          {ui(DOWNLOAD_BUTTON)}
        </button>
        {preview ? (
          // The browser's mail link: Gmail or Outlook on the web when the Owner chose one for mail links.
          <a className="cp-button" href={preview.mailto}>
            {ui(WEBMAIL_LINK)}
          </a>
        ) : null}
        {template === "askFacts" ? (
          <button type="button" className="cp-button" aria-disabled={busy !== null || undefined} onClick={() => void downloadTemplate()}>
            {ui(TEMPLATE_DOWNLOAD_BUTTON)}
          </button>
        ) : null}
      </div>
    </details>
  );
}

/** What the last action said: its status line and, when it failed, the problem. */
function ClientEmailStatus({ status, problem }: { status: string; problem: string | null }) {
  return (
    <>
      <p role="status" className="cp-muted">
        {status}
      </p>
      {problem ? (
        <p className="cp-clients-error" role="alert">
          {ui(problem)}
        </p>
      ) : null}
    </>
  );
}

/** Every draft and send so far. */
function ClientEmailLog({ emails }: { emails: ClientPageData["emails"] }) {
  return (
    <>
      <h4>{ui(EMAIL_LOG_TITLE)}</h4>
      {emails.length === 0 ? (
        <EmptyState title={EMAIL_LOG_EMPTY_TITLE} text={EMAIL_LOG_EMPTY} />
      ) : (
        <ul className="cp-clients-log">
          {emails.map((entry) => (
            <li key={entry.id} className={entry.ok ? undefined : "cp-clients-error"}>
              {emailLogLine(entry)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
