import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ENGLISH } from "@/lib/ui-text/english";
import { MessageFold } from "../components/client-email";
import { buildClientEmail, emailText } from "./client-email";
import { runMailAction } from "./client-mail";
import type { Client } from "./client-rules";
import { createClient } from "./clients";
import * as clientsCopy from "./clients-copy";
import * as mailSendCopy from "./mail-send-copy";

/** UXF2-B12-D: the «Στοιχεία για τον ιστότοπο» email (B2-12) and the one-primary-button wording (B2-24). */

const FIELDS = { status: "prospect" as const, specialtyId: "Urologic", city: "Πάτρα", phone: "", notes: "", siteSlug: "" };
const SENDER = { email: "o@example.gr", name: "Γιώργος" };

function tempEnv(t: TestContext): void {
  const dir = mkdtempSync(join(tmpdir(), "restoria-ask-facts-"));
  const previous = [process.env.RESTORIA_DATA_DIR, process.env.RESTORIA_SECRETS_FILE];
  process.env.RESTORIA_DATA_DIR = join(dir, "data");
  process.env.RESTORIA_SECRETS_FILE = join(dir, "secrets.json");
  t.after(() => {
    const [dataDir, secretsFile] = previous;
    if (dataDir === undefined) delete process.env.RESTORIA_DATA_DIR;
    else process.env.RESTORIA_DATA_DIR = dataDir;
    if (secretsFile === undefined) delete process.env.RESTORIA_SECRETS_FILE;
    else process.env.RESTORIA_SECRETS_FILE = secretsFile;
    rmSync(dir, { recursive: true, force: true });
  });
}

test("askFacts is a third template with its own label", () => {
  assert.deepEqual([...clientsCopy.EMAIL_TEMPLATE_IDS], ["sample", "followUp", "askFacts"]);
  assert.equal(clientsCopy.EMAIL_TEMPLATE_LABELS.askFacts, "Στοιχεία για τον ιστότοπο");
});

test("askFacts draft: asks for the details, keeps the «Όχι» line and attaches one Word template", async (t) => {
  tempEnv(t);
  const client = createClient({ ...FIELDS, name: "Δρ. Ελένη Ιωαννίδου", email: "eleni@example.gr" }).client;
  const download = await runMailAction(client.id, { action: "download", template: "askFacts" }, { now: () => new Date("2026-11-21T10:00:00Z") });
  const eml = download.file?.text ?? "";
  const attachmentNames = [...eml.matchAll(/Content-Disposition: attachment; filename="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(attachmentNames.length, 1);
  assert.match(attachmentNames[0], /\.docx$/);
  assert.match(eml, /Content-Type: application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
  assert.match(download.preview.subject, /Στοιχεία για τον ιστότοπο/);
  assert.match(download.preview.text, /Συμπληρώστε το συνημμένο αρχείο/);
  assert.match(download.preview.text, /απαντήστε «Όχι»/);
});

test("askFacts text for copying and the mailto link tells to attach the template; the draft does not", () => {
  const client = { id: 1, name: "Ελένη Ιωαννίδου", email: "eleni@example.gr", sampleSlug: "", ...FIELDS } as unknown as Client;
  const withTemplate = { screenshot: null, html: null, template: new Uint8Array([1]) };
  const draft = buildClientEmail("askFacts", client, SENDER, withTemplate);
  assert.doesNotMatch(draft.text, /επισυνάψτε το πρότυπο/);
  assert.equal(draft.attachments.length, 1);
  const copied = emailText("askFacts", client, SENDER, withTemplate, { forCopy: true });
  assert.match(copied, /επισυνάψτε το πρότυπο/);
  // The other templates carry no such line.
  assert.doesNotMatch(emailText("sample", client, SENDER, withTemplate, { forCopy: true }), /επισυνάψτε το πρότυπο/);
});

test("askFacts preview: the copied text and the mailto link remind to attach the template and to delete the line; the .eml does not", async (t) => {
  tempEnv(t);
  const client = createClient({ ...FIELDS, name: "Δρ. Ελένη Ιωαννίδου", email: "eleni@example.gr" }).client;
  const deps = { now: () => new Date("2026-11-21T10:00:00Z") };
  const preview = (await runMailAction(client.id, { action: "preview", template: "askFacts" }, deps)).preview;
  assert.match(preview.text, /επισυνάψτε το πρότυπο/);
  assert.match(preview.text, new RegExp(clientsCopy.TEMPLATE_DOWNLOAD_BUTTON.replace(/[().]/g, "\\$&")));
  assert.match(preview.text, /σβήστε αυτή τη γραμμή/);
  assert.match(decodeURIComponent(preview.mailto), /επισυνάψτε το πρότυπο/);
  const download = await runMailAction(client.id, { action: "download", template: "askFacts" }, deps);
  assert.doesNotMatch(download.file?.text ?? "", /σβήστε αυτή τη γραμμή/);
});

test("the email panel: one main button, the rest folded in «Άλλοι τρόποι», «Αποστολή» only with mail settings", () => {
  const panel = readFileSync("src/app/(control-plane)/restoria/components/client-email.tsx", "utf8");
  assert.doesNotMatch(panel, /Webmail/);
  // Changed for UXF3-C14-S: the message fold (`MessageFold`) is a `<details>` above the buttons, so «Άλλοι τρόποι» is the one after them.
  const fold = panel.indexOf("<details>", panel.indexOf("ui(DRAFT_BUTTON)"));
  assert.ok(fold > 0, "no «Άλλοι τρόποι» fold");
  for (const name of ["COPY_BUTTON", "DOWNLOAD_BUTTON", "WEBMAIL_LINK", "TEMPLATE_DOWNLOAD_BUTTON"]) {
    assert.ok(panel.indexOf(`ui(${name})`) > fold, `${name} is not inside «Άλλοι τρόποι»`);
  }
  assert.ok(panel.indexOf("ui(DRAFT_BUTTON)") < fold, "«Άνοιγμα email» is not the main button");
  assert.match(panel, /\{hasMailSettings \? \(\s*<button[^>]*onClick=\{\(\) => void send\(\)\}/);
});

test("no «Webmail» is left in the email wording", () => {
  const texts = [clientsCopy.EMAIL_HINT, clientsCopy.WEBMAIL_LINK, clientsCopy.DOWNLOAD_BUTTON, clientsCopy.COPY_NOTICE_FALLBACK, mailSendCopy.OPEN_FAILED];
  for (const text of texts) assert.doesNotMatch(text, /Webmail/);
  assert.equal(clientsCopy.WEBMAIL_LINK, "Άνοιγμα με το πρόγραμμα περιήγησης");
  assert.equal(clientsCopy.DOWNLOAD_BUTTON, "Αποθήκευση ως αρχείο (.eml)");
  assert.equal(clientsCopy.OTHER_WAYS_LABEL, "Άλλοι τρόποι");
});

test("UXF3-C14-S (C1-19): the drafted message is shown in a «Δείτε το μήνυμα» fold above the buttons, and the send question points to it", () => {
  const markup = renderToStaticMarkup(createElement(MessageFold, { text: "Γεια σας,\nτο κείμενο." }));
  assert.match(markup, /^<details><summary>Δείτε το μήνυμα<\/summary><p [^>]*white-space:pre-wrap[^>]*>Γεια σας,\nτο κείμενο\.<\/p><\/details>$/);
  const source = readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components", "client-email.tsx"), "utf8");
  const fold = source.indexOf("<MessageFold text={preview.body} />");
  assert.ok(fold > 0, "the fold is drawn for a preview");
  assert.ok(fold < source.indexOf('onClick={() => void run("draft")}'), "above the buttons");
  assert.equal(clientsCopy.SEE_MESSAGE_LABEL, "Δείτε το μήνυμα");
  const question = clientsCopy.sendQuestion("eleni@example.gr", "Στοιχεία");
  assert.equal(
    question,
    "Να σταλεί τώρα το μήνυμα «Στοιχεία» στο eleni@example.gr; Το κείμενο φαίνεται στο «Δείτε το μήνυμα». Φεύγει από τον λογαριασμό σας και δεν παίρνεται πίσω.",
  );
});

test("UXF3-C14-S review: «Δείτε το μήνυμα» shows the text that is sent, without the copy's reminder line for the Owner", async (t) => {
  tempEnv(t);
  const client = createClient({ ...FIELDS, name: "Δρ. Ελένη Ιωαννίδου", email: "eleni@example.gr" }).client;
  const preview = (await runMailAction(client.id, { action: "preview", template: "askFacts" }, { now: () => new Date("2026-11-21T10:00:00Z") })).preview;
  assert.match(preview.text, /σβήστε αυτή τη γραμμή/, "the copy text keeps its reminder");
  assert.doesNotMatch(preview.body, /σβήστε αυτή τη γραμμή/);
  assert.match(preview.body, /Συμπληρώστε το συνημμένο αρχείο/);
});

test("UXF3-C14-S (C1-20): the sample's look number is named by the glossary's «Παραλλαγή εμφάνισης»", () => {
  assert.equal(clientsCopy.SAME_LOOK_LABEL, "Ίδια παραλλαγή εμφάνισης");
  assert.equal(clientsCopy.sampleLine(1234, "prospect-a"), "Παραλλαγή εμφάνισης #1234 · Όνομα φακέλου: prospect-a");
  assert.equal(ENGLISH["Ίδια παραλλαγή εμφάνισης"], "Same look variant");
  assert.equal(ENGLISH["Παραλλαγή εμφάνισης #{seed} · "], "Look variant #{seed} · ");
  assert.equal(ENGLISH["Δείτε το μήνυμα"], "See the message");
  assert.equal(
    ENGLISH["Να σταλεί τώρα το μήνυμα «{subject}» στο {recipient}; Το κείμενο φαίνεται στο «Δείτε το μήνυμα». Φεύγει από τον λογαριασμό σας και δεν παίρνεται πίσω."],
    "Send the message “{subject}” to {recipient} now? Its text is under “See the message”. It leaves from your account and cannot be taken back.",
  );
  assert.equal(ENGLISH["Ίδια παραλλαγή"], undefined, "the old entry is removed");
});
