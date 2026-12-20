import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, before, test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setUiLanguage } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";
import { ProblemsList, QuickstartImportDialog, QuickstartStyles, QuickstartTemplateDialog } from "../components/quickstart-dialogs";
import { QuickstartUpdateDialog } from "../components/quickstart-site-dialogs";
import { templateRequest } from "../components/quickstart-api";
import {
  CHOOSE_FILE_FIRST,
  DESIGN_TICK_HINT,
  PHOTOS_MISSING_HINT,
  REFUSAL_TEMPLATE_BUTTON,
  REFUSAL_TEMPLATE_HINT,
  refusalHelp,
  startAutoCheck,
  summaryRows,
  TEMPLATE_SAVED_AS,
  TEMPLATE_SEND_HINT,
  templateSavedAsSentence,
  templateSavedSentence,
} from "./quickstart-copy";
import { buildClientEmail } from "./client-email";
import type { Client } from "./client-rules";
import { downloadName } from "./quickstart-download";
import { fullFixture } from "./quickstart-fixtures";
import { mergePhotos } from "./quickstart-read";
import { templateFile } from "./quickstart-server";
import { TEMPLATE_FILE_STEM, type QuickstartProblem } from "./quickstart-types";

/**
 * UXF2-B12-C: the quick-start import, update and template dialogs (B2-14/B1-25, B2-06, B1-30, B2-15, B2-21, B2-27,
 * B2-29, B2-05, B2-31).
 */

before(() => setUiLanguage("el"));
afterEach(() => setUiLanguage("el"));

const noop = () => undefined;
const draw = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);
const readSource = (...parts: string[]) => readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", ...parts), "utf8");
const SITE = { slug: "dr-a", displayName: "Δρ. Α", broken: null, readOnly: false };
const required = (message: string): QuickstartProblem => ({ code: "required_missing", severity: "refusal", message });
const other: QuickstartProblem = { code: "too_long", severity: "refusal", message: "Πολύ μεγάλο." };
const summaryOf = (photosMissing: number) => ({ doctorName: "x", specialty: "y", locales: ["el" as const], counts: {}, photosFound: 1, photosMissing, design: {} });

test("B2-14: the update dialog has no dead «Έλεγχος αρχείου» button; before a file it says to choose one, in one footer row", () => {
  const markup = draw(createElement(QuickstartUpdateDialog, { open: true, sites: [SITE], site: SITE, onClose: noop }));
  assert.doesNotMatch(markup, /Έλεγχος αρχείου/);
  assert.ok(markup.includes(CHOOSE_FILE_FIRST), "the reason is said");
  assert.equal((markup.match(/class="admin-dialog-actions"/g) ?? []).length, 1, "one footer row");
  assert.ok(markup.includes("Άκυρο"));
});

test("B2-14: the update dialog checks a picked file by itself, with the import dialog's own startAutoCheck, and keeps the button only to retry", () => {
  const source = readSource("components", "quickstart-site-dialogs.tsx");
  assert.match(source, /startAutoCheck\(/);
  assert.match(source, /phase\.kind === "refused" && phase\.problems\.length === 0/, "the button is the retry of a check that could not run");
});

test("B1-25: the import dialog's retry button sits in the footer row, not in a row of its own", () => {
  const source = readSource("components", "quickstart-dialogs.tsx");
  assert.equal((source.match(/className="admin-dialog-actions"/g) ?? []).length, 3, "one footer per dialog: import, convert, template");
});

test("B2-06: missing photos give the row a hint, no hint when none are missing, and the warnings fold opens", () => {
  const withMissing = summaryRows(summaryOf(2)).find((row) => row.label === "Φωτογραφίες");
  assert.equal(withMissing?.hint, PHOTOS_MISSING_HINT);
  assert.match(PHOTOS_MISSING_HINT, /Προσθήκη φωτογραφιών…/);
  assert.equal(summaryRows(summaryOf(0)).find((row) => row.label === "Φωτογραφίες")?.hint, undefined);
  assert.match(readSource("components", "quickstart-dialogs.tsx"), /<details open=\{/);
});

test("B2-06: the missing-photo warning says what to do, in both languages", async () => {
  for (const [language, expected] of [
    ["el", "Η φωτογραφία gone.jpg δεν βρέθηκε· προσθέστε την με «Προσθήκη φωτογραφιών…»."],
    ["en", "The photo gone.jpg was not found; add it with “Add photos…”."],
  ] as const) {
    const document = { header: fullFixture().document.header, values: new Map([["doctor.portrait", "gone.jpg"]]) };
    const problems: Parameters<typeof mergePhotos>[4] = [];
    await mergePhotos(document, [], new Map(), language, problems, { purpose: "create", check: async () => ({ ok: true }) as never });
    assert.equal(problems[0].message, expected, language);
  }
});

test("B1-30: a summary hint is a block under its value", () => {
  const styles = draw(createElement(QuickstartStyles));
  assert.match(styles, /\.cp-qs-summary \.admin-dialog-hint \{ display: block; \}/);
});

test("B2-15: refusalHelp answers only when every refusal is a missing required item, and the button opens the template dialog", () => {
  assert.equal(refusalHelp([required("a"), required("b")]), REFUSAL_TEMPLATE_HINT);
  assert.equal(refusalHelp([required("a"), other]), null);
  assert.equal(refusalHelp([]), null);
  assert.equal(refusalHelp([required("a"), { ...other, severity: "warning" }]), REFUSAL_TEMPLATE_HINT, "warnings do not count");
  assert.equal(REFUSAL_TEMPLATE_BUTTON, "Κενό αρχείο γρήγορης έναρξης…"); // UXF3-C14-O (C1-10): the command's own name
  assert.match(readSource("components", "quickstart-dialogs.tsx"), /<RefusalHelp /);
  assert.match(readSource("components", "quickstart-site-dialogs.tsx"), /<RefusalHelp /);
});

test("B2-21: no problem is a tab stop", () => {
  const markup = draw(createElement(ProblemsList, { problems: [required("a"), required("b")], heading: "Τι πρέπει να διορθωθεί" }));
  assert.doesNotMatch(markup, /tabindex="0"/i);
  assert.equal((markup.match(/tabindex="-1"/gi) ?? []).length, 2);
});

test("B2-27: the import dialog tells its owner when the site is made, and the sheet clears its draft then", () => {
  assert.match(readSource("components", "quickstart-dialogs.tsx"), /onCreated\?\.\(result\.value\.editorUrl\)/);
  const sheet = readSource("components", "client-dialog.tsx");
  // Changed for UXF3-C14-O (C1-09): the panel has no import dialog any more, so only the file row's dialog tells the sheet.
  assert.equal((sheet.match(/onCreated=\{clearDraftAfterImport\}/g) ?? []).length, 1, "the file row's dialog");
  assert.doesNotMatch(readSource("components", "quickstart-panel.tsx"), /onCreated/);
});

test("B2-29: the two dialogs never say «αποθετηρίου», and the import dialog shows the one folder hint", () => {
  for (const file of ["quickstart-dialogs.tsx", "quickstart-site-dialogs.tsx", "client-dialog.tsx"]) assert.doesNotMatch(readSource("components", file), /αποθετηρίου/, file);
  assert.match(readSource("components", "quickstart-dialogs.tsx"), /FOLDER_NAME_HINT/);
});

test("B2-05: the «Επιλογές εμφάνισης» tick has a hint, in both languages, under the template dialog's tick", () => {
  const markup = draw(createElement(QuickstartTemplateDialog, { open: true, onClose: noop }));
  assert.ok(markup.includes(DESIGN_TICK_HINT));
  assert.ok(ENGLISH[DESIGN_TICK_HINT] && ENGLISH[DESIGN_TICK_HINT] !== DESIGN_TICK_HINT);
});

test("B2-31: the template is named by what it is, and the status says where it went and what to do", async () => {
  assert.equal(downloadName("stoixeia-iatreiou", "x.docx", new Date("2026-11-21T10:00:00Z")), "stoixeia-iatreiou-2026-11-21.docx");
  const blank = await templateFile({ format: "docx", labels: "el", design: false });
  assert.match(blank.fileName, /^stoixeia-iatreiou-\d{4}-\d{2}-\d{2}\.docx$/);
  assert.equal(
    templateSavedSentence("stoixeia-iatreiou-2026-11-21.docx"),
    "Το κενό αρχείο αποθηκεύτηκε στις λήψεις ως «stoixeia-iatreiou-2026-11-21.docx». Στείλτε το στον ιατρό (στους «Πελάτες»: «Email» → «Στοιχεία για τον ιστότοπο»).",
  );
  await setUiLanguage("en");
  assert.equal(
    templateSavedSentence("t.docx"),
    "The blank file was saved to Downloads as “t.docx”. Send it to the doctor (under “Clients”: “Email” → “Details for the website”).",
  );
  assert.ok(typeof templateRequest === "function");
});

test("B2-31: every status of the template download names the file (panel, dialog and the client e-mail)", () => {
  for (const file of [["components", "quickstart-panel.tsx"], ["components", "quickstart-dialogs.tsx"]]) {
    assert.doesNotMatch(readSource(...file), /ui\("Το πρότυπο κατέβηκε\."\)/, file.join("/"));
  }
});

// ---- UXF2-B12-C review ----

test("review B2-14: one pick starts one check; a redraw, a busy dialog or no site start none; a site change (reset) checks the same file again", () => {
  const pick = { main: "a.docx" };
  const lastChecked: { current: typeof pick | null } = { current: null };
  let checks = 0;
  const run = (state: { ready: boolean; busy: boolean; chosen: typeof pick }) => startAutoCheck({ ...state, isBatch: false }, lastChecked, () => (checks += 1));
  // The update dialog's gate: `ready && Boolean(target.slug)`; no site yet is not ready.
  assert.equal(run({ ready: false, busy: false, chosen: pick }), false);
  assert.equal(run({ ready: true, busy: false, chosen: pick }), true);
  assert.equal(run({ ready: true, busy: true, chosen: pick }), false, "the redraw while checking");
  assert.equal(run({ ready: true, busy: false, chosen: pick }), false, "the redraw after the answer");
  assert.equal(checks, 1);
  lastChecked.current = null; // `chooseSite`
  assert.equal(run({ ready: true, busy: false, chosen: pick }), true);
  assert.equal(checks, 2);
  const source = readSource("components", "quickstart-site-dialogs.tsx");
  assert.match(source, /lastCheckedPick\.current = null;/, "a site change resets the remembered pick");
  assert.match(source, /if \(phase\.kind === "review"\) return ui\("Το αρχείο ελέγχθηκε\."\);/, "the end of a check started by the pick is said");
  assert.match(source, /if \(reviewDiff\) reviewStart\.current\?\.focus\(\);/, "the review takes the focus the disabled picker lost");
  assert.ok(ENGLISH["Το αρχείο ελέγχθηκε."]);
});

test("review B1-25: a check that could not run has one retry button; «Δοκιμάστε ξανά» only returns to a checked form", () => {
  const source = readSource("components", "quickstart-dialogs.tsx");
  assert.match(source, /\{phase\.kind === "error" && checkOf \? \(/);
  assert.doesNotMatch(source, /\{ kind: "pick" \}\)\}>\s*\{ui\("Δοκιμάστε ξανά"\)\}/, "no «Δοκιμάστε ξανά» back to an unchecked pick");
});

test("review B2-27: a folder of files from the sheet ends its draft too, and the sheet then closes without keeping or asking", () => {
  const batch = readSource("components", "quickstart-batch.tsx");
  assert.match(batch, /outcomes\.push\(outcome\);\s*if \(outcome\.ok\) onCreated\?\.\(outcome\.editorUrl\);\s*if \(!guard\.finish\(true\)\) return null;/, "told per site, before the guard; a cancelled run returns null");
  assert.match(batch, /const outcomes = await createTickedSites\([^)]*\);\s*if \(!outcomes\) return;\s*guard\.finish\(\);/, "a cancelled run stops before the list is shown");
  const dialogs = readSource("components", "quickstart-dialogs.tsx");
  assert.match(dialogs, /useBatchImport\(guard, taken, onCreated, new Set\(sites\.map\(\(site\) => site\.displayName\)\)\)/);
  assert.match(dialogs, /if \(result\.ok\) onCreated\?\.\(result\.value\.editorUrl\);\s*if \(!guard\.finish\(result\.ok\)\) return;/, "a single import tells before the guard");
  const sheet = readSource("components", "client-dialog.tsx");
  assert.match(sheet, /created: Boolean\(created\) \|\| madeByImport/);
  assert.match(sheet, /typedSomething && !created && !madeByImport && !guard\.busy/);
});

test("review B2-31: the client e-mail's template download names its file, and the attachment keeps the template's stem", () => {
  assert.equal(templateSavedAsSentence("stoixeia-iatreiou-2026-11-21.docx"), "Το κενό αρχείο αποθηκεύτηκε στις λήψεις ως «stoixeia-iatreiou-2026-11-21.docx».");
  assert.ok(templateSavedSentence("x.docx").startsWith(templateSavedAsSentence("x.docx")));
  const email = readSource("components", "client-email.tsx");
  assert.match(email, /setStatus\(templateSavedAsSentence\(result\.value\.fileName\)\)/);
  assert.doesNotMatch(email, /Το πρότυπο κατέβηκε/);
  const client = { id: 1, name: "Ελένη", email: "e@example.gr", sampleSlug: "", status: "prospect", specialtyId: "Urologic", city: "", phone: "", notes: "", siteSlug: "" } as unknown as Client;
  const draft = buildClientEmail("askFacts", client, { email: "o@example.gr", name: "Γ" }, { screenshot: null, html: null, template: new Uint8Array([1]) });
  assert.equal(draft.attachments[0]?.filename, `${TEMPLATE_FILE_STEM}.docx`);
});

test("every new text has its English entry", () => {
  for (const text of [CHOOSE_FILE_FIRST, PHOTOS_MISSING_HINT, REFUSAL_TEMPLATE_HINT, REFUSAL_TEMPLATE_BUTTON, DESIGN_TICK_HINT, TEMPLATE_SAVED_AS, TEMPLATE_SEND_HINT]) {
    assert.ok(ENGLISH[text] && ENGLISH[text] !== text, `no English for «${text}»`);
  }
});
