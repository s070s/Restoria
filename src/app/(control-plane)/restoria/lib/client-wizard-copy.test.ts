import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClientSiteDialog, ClientSiteSheet, CreatedSummary, FoldedGroup } from "../components/client-dialog";
import { LeftoverList, leftoverPreview } from "../components/leftover-list";
import { EMPTY_ACCOUNTS } from "./client-accounts";
import { EMPTY_CLIENT_FORM } from "./client-form";
import {
  ACCOUNTS_LATER_SENTENCE,
  clientFileNote,
  closeAnswer,
  CLIENT_SHEET_DESCRIPTION,
  CONTACT_FIELDS,
  DOCTOR_MORE_FIELDS,
  FIRST_PUBLISH_LATER_SENTENCE,
  CLIENT_STEPS,
  cloudflareChoiceShown,
  DISCARD_DRAFT_LABEL,
  DRAFT_KEPT_SENTENCE,
  englishFields,
  filledAccountCount,
  filledFieldCount,
  firstProblemStep,
  FOLDER_NAME_HINT,
  LAST_STEP,
  LEGAL_FIELDS,
  nameAutoFocusShown,
  NARROW_SHEET_PX,
  nextStep,
  offeredAccountId,
  previousStep,
  reviewFacts,
  revealAndFocus,
  stepOfField,
  uploadedPhotosSentence,
  wizardFieldOfPresetPath,
} from "./client-wizard-copy";
import { OTHER_SPECIALTY } from "./specialties";
import { withLeftFieldAfterTyping } from "../components/shown-fields";
import { buildDraft, draftStart, writeDraft, type DraftStorage } from "./client-sheet-draft";

/** The boxes step 1 opens on (B2-13): the dialog draws them in its markup, and a test checks the open boxes are exactly these. */
const OPEN_DOCTOR_FIELDS = ["nameEl", "specialtyId", "practiceNameEl"] as const;

/** «Νέος πελάτης…» in four steps (plan 62 Phase 5, D5): which step holds each field, and the steps as drawn. */

test("each field belongs to one step: the doctor and practice first, hours, accounts, the site last", () => {
  assert.deepEqual(CLIENT_STEPS, ["Ιατρός & ιατρείο", "Ωράριο", "Λογαριασμοί (προαιρετικά)", "Έλεγχος"]);
  assert.equal(stepOfField("nameEl"), 1);
  assert.equal(stepOfField("email"), 1);
  assert.equal(stepOfField("vatNumber"), 1);
  assert.equal(stepOfField("photos"), 1);
  assert.equal(stepOfField("hours"), 2);
  assert.equal(stepOfField("accounts"), 3);
  assert.equal(stepOfField("domain"), 3);
  assert.equal(stepOfField("accountId"), 3);
  assert.equal(stepOfField("folder"), 4);
});

test("a refused «Δημιουργία» goes back to the earliest step with a problem", () => {
  assert.equal(firstProblemStep([]), null);
  assert.equal(firstProblemStep(["folder", "hours"]), 2);
  assert.equal(firstProblemStep(["accounts", "specialtyId"]), 1);
  assert.equal(firstProblemStep(["siteName"]), LAST_STEP);
});

test("«Επόμενο» and «Πίσω» stay within the four steps; the summary counts the filled accounts", () => {
  assert.equal(nextStep(1), 2);
  assert.equal(nextStep(4), 4);
  assert.equal(previousStep(1), 1);
  assert.equal(previousStep(3), 2);
  assert.equal(filledAccountCount(EMPTY_ACCOUNTS), 0);
  assert.equal(filledAccountCount({ ...EMPTY_ACCOUNTS, google: { login: "a@b.gr", recovery: "" }, brevo: { login: "", recovery: "κινητό" } }), 2);
});

test("RS-UI-E09-e: an optional text box of the client sheet says «προαιρετικό» beside its label, a required one keeps the «*», a select has neither word", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  const labelOf = (text: string) => new RegExp(`<label[^>]*>${text}(?:(?!<\\/label>)[^])*<\\/label>`).exec(markup)?.[0] ?? "";
  const bio = labelOf("Σύντομο βιογραφικό");
  assert.ok(bio.includes('<span class="optional-mark"> προαιρετικό</span>') && !bio.includes("required-mark"), bio);
  const phone = labelOf("Τηλέφωνο");
  assert.ok(phone.includes("optional-mark"), phone);
  const doctor = labelOf("Όνομα ιατρού");
  assert.ok(doctor.includes("required-mark") && !doctor.includes("optional-mark"), doctor);
  const specialty = labelOf("Ειδικότητα");
  assert.ok(specialty.length > 0 && !specialty.includes("optional-mark"), "the specialty select has no word: " + specialty);
});

test("the dialog opens on step 1: the four steps named, the others hidden, the create buttons kept for the last", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, /<nav class="cp-wizard-steps" aria-label="Βήματα">/);
  assert.match(markup, /aria-current="step"><span class="cp-wizard-number" aria-hidden="true">1<\/span>Ιατρός &amp; ιατρείο<\/button>/);
  assert.match(markup, /data-step-panel="1">/, "step 1 on show");
  for (const number of [2, 3, 4]) assert.match(markup, new RegExp(`data-step-panel="${number}" hidden=""`), `step ${number} hidden`);
  // UXF-02: the one submit is «Δημιουργία ιστότοπου»; the sheet offers no publish.
  assert.match(markup, /<button type="submit" class="admin-dialog-button admin-dialog-primary" form="[^"]+" hidden=""[^>]*>Δημιουργία ιστότοπου<\/button>/);
  const formId = /<form id="([^"]+)"/.exec(markup)?.[1];
  assert.equal((markup.match(new RegExp(`type="submit"[^>]* form="${formId}"`, "g")) ?? []).length, 1, "the sheet's footer buttons submit the form");
  assert.match(markup, /data-placement="side"/, "a side sheet");
  assert.match(markup, /class="admin-dialog-button admin-dialog-primary">Επόμενο<\/button>/);
  assert.ok(!markup.includes(">Πίσω</button>"), "no «Πίσω» on the first step");
});

test("the folded groups count what is filled: the legal details, and the «(EN)» twins (the «other» specialty's title only while chosen)", () => {
  assert.equal(filledFieldCount(EMPTY_CLIENT_FORM, LEGAL_FIELDS), 0);
  assert.equal(filledFieldCount({ ...EMPTY_CLIENT_FORM, vatNumber: "090000045", doy: "  ", gemi: "123" }, LEGAL_FIELDS), 2, "spaces do not count");
  assert.ok(!englishFields("Urologic").includes("specialtyOtherEn"));
  assert.ok(englishFields(OTHER_SPECIALTY).includes("specialtyOtherEn"));
  assert.equal(filledFieldCount({ ...EMPTY_CLIENT_FORM, nameEn: "Dr. A", cityEn: "Athens", specialtyOtherEn: "Surgeon" }, englishFields("Urologic")), 2);
  assert.equal(filledFieldCount({ ...EMPTY_CLIENT_FORM, nameEn: "Dr. A", cityEn: "Athens", specialtyOtherEn: "Surgeon" }, englishFields(OTHER_SPECIALTY)), 3);
});

test("«Έλεγχος» lists every filled fact: the address as one line, the phone, the e-mail, the domain and the legal details; the empty ones are left out", () => {
  assert.deepEqual(reviewFacts(EMPTY_CLIENT_FORM), []);
  const facts = reviewFacts({
    ...EMPTY_CLIENT_FORM,
    street: "Οδός 1",
    zip: "54623",
    city: "Θεσσαλονίκη",
    phone: "2310 123456",
    email: "info@iatreio.gr",
    domain: "iatreio.gr",
    legalName: "Α Β Ο.Ε.",
    vatNumber: "090000045",
    servicesText: "Εξέταση\r\nΈλεγχος",
    bioEl: "x".repeat(200),
  });
  const byLabel = new Map(facts.map((fact) => [fact.label, fact]));
  assert.equal(byLabel.get("Διεύθυνση")?.value, "Οδός 1, 54623, Θεσσαλονίκη");
  assert.equal(byLabel.get("Διεύθυνση")?.field, "street", "«Αλλαγή» goes to the first filled part");
  assert.equal(byLabel.get("Τηλέφωνο")?.value, "2310 123456");
  assert.equal(byLabel.get("Email")?.value, "info@iatreio.gr");
  assert.equal(byLabel.get("Τομέας")?.field, "domain");
  assert.equal(stepOfField(byLabel.get("Τομέας")?.field ?? "nameEl"), 3);
  assert.equal(byLabel.get("Επωνυμία")?.value, "Α Β Ο.Ε.");
  assert.equal(byLabel.get("ΑΦΜ")?.value, "090000045");
  assert.equal(byLabel.get("Υπηρεσίες")?.value, "Εξέταση, Έλεγχος", "one line");
  assert.ok((byLabel.get("Σύντομο βιογραφικό")?.value.length ?? 0) <= 81, "a long text is cut");
  for (const absent of ["Κινητό", "ΔΟΥ", "ΓΕΜΗ", "Έδρα", "Ιατρείο"]) assert.ok(!byLabel.has(absent), `${absent} was not typed`);
});

test("the Cloudflare choice is a select only with keys saved, or when a loaded file already names an account", () => {
  assert.equal(cloudflareChoiceShown("none", ""), false);
  assert.equal(cloudflareChoiceShown("none", "abc"), true);
  assert.equal(cloudflareChoiceShown("list", ""), true);
  assert.equal(cloudflareChoiceShown("loading", ""), true);
  // After «Αργότερα» the held account keeps its own option, so the select still has two.
  assert.equal(offeredAccountId("", "abc"), "abc");
  assert.equal(offeredAccountId("def", "abc"), "def");
  assert.equal(offeredAccountId("", ""), "");
});

// UXF-02: a site made in the sheet can never pass the real pre-publish check (credentials, CV, insurance and the legal
// pages cannot be filled in there), so the sheet only creates the site and says where the first publish comes from.

test("UXF-02: the sheet has one action, «Δημιουργία ιστότοπου», no publish button and the sentence on where the first publish comes from", () => {
  const initialValues = { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Α Β", specialtyId: "Urologic" };
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], initialValues, onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, /<button type="submit" class="admin-dialog-button admin-dialog-primary" form="[^"]+" hidden=""[^>]*>Δημιουργία ιστότοπου<\/button>/);
  assert.ok(!markup.includes("πρώτη δημοσίευση</button>"), "no first-publish button");
  assert.ok(!markup.includes(">Δημιουργία</button>"), "no bare «Δημιουργία» button");
  assert.ok(markup.includes(FIRST_PUBLISH_LATER_SENTENCE), "the first publish comes later, from «Τι λείπει»");
  assert.ok(!markup.includes("στοιχεία επικοινωνίας"), "no promise that the contact details are enough to publish");
  assert.match(CLIENT_SHEET_DESCRIPTION, /Για τη δημιουργία αρκούν όνομα και ειδικότητα/);
  assert.match(CLIENT_SHEET_DESCRIPTION, /όσα δείχνει το «Τι λείπει»/);
});

test("after «Δημιουργία» the client file is told without its path, which goes in the tooltip", () => {
  const note = clientFileNote("C:\\Users\\X\\clients\\dr-a.json");
  assert.equal(note?.sentence, "Το αρχείο πελάτη φυλάχτηκε.");
  assert.equal(note?.path, "C:\\Users\\X\\clients\\dr-a.json");
  assert.ok(!note?.sentence.includes("C:"));
  assert.match(clientFileNote(null)?.sentence ?? "", /δεν φυλάχτηκε/);
  assert.equal(clientFileNote(null)?.path, null);
  assert.equal(clientFileNote(undefined), null);
});

test("step 1: «Ιατρός» and «Ιατρείο» stay open, the others are closed groups; «Έλεγχος» shows the typed facts with «Αλλαγή»; the hints do not say «Υποχρεωτικό» again", () => {
  const initialValues = { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Α Β", phone: "2310 123456", email: "info@iatreio.gr", street: "Οδός 1", city: "Αθήνα", vatNumber: "090000045", doy: "ΔΟΥ Α", nameEn: "Dr. A B" };
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], initialValues, onCancel: () => {}, onCreated: () => {} }));
  assert.ok(markup.includes("<legend>Ιατρός</legend>") && markup.includes("<legend>Ιατρείο</legend>"), "the two open groups are fieldsets");
  assert.equal(
    (markup.match(/<details/g) ?? []).length,
    6,
    "the quick-start panel's fold (UXF-11), «Περισσότερα για τον ιατρό» and «Στοιχεία επικοινωνίας» (UXF2-B12-B), «Νομικά», «Φωτογραφίες» and the «(EN)» twins",
  );
  assert.ok(!/<details[^>]* open/.test(markup), "none of them is open");
  assert.match(markup, /Νομικά[^]*?2 συμπληρωμένα/);
  assert.match(markup, /Αγγλική έκδοση \(EN\)[^]*?1 συμπληρωμένο/);
  for (const fact of ["2310 123456", "info@iatreio.gr", "Οδός 1, Αθήνα", "090000045"]) assert.ok(markup.includes(`<span>${fact}</span>`), fact);
  assert.ok(markup.includes('aria-label="Αλλαγή: Τηλέφωνο"'), "each fact has its own «Αλλαγή»");
  const hints = [...markup.matchAll(/<p id="[^"]+-hint" class="admin-dialog-hint">([^<]*)</g)].map((hint) => hint[1]);
  assert.ok(hints.length > 0);
  for (const hint of hints) assert.ok(!hint.includes("Υποχρεωτικό"), hint);
});

test("a folded group holding a problem opens itself; without one it stays closed", () => {
  const draw = (hasProblem: boolean) => renderToStaticMarkup(createElement(FoldedGroup, { legend: "Νομικά", filled: 1, hasProblem }, createElement("p", null, "πεδίο")));
  assert.match(draw(true), /<details class="cp-client-fold" open="">/);
  assert.match(draw(false), /<details class="cp-client-fold">/);
  assert.ok(draw(false).includes("1 συμπληρωμένο"), "the singular for one");
});

test("a refused «Δημιουργία» or a jump opens the folded group around the field before it takes the focus", () => {
  const fold = { open: false };
  let focused = false;
  revealAndFocus({ closest: () => fold, focus: () => (focused = true) });
  assert.ok(fold.open && focused, "a closed group is reopened, then the field is focused");
  let loose = false;
  revealAndFocus({ closest: () => null, focus: () => (loose = true) });
  assert.ok(loose, "a field outside any group is just focused");
  assert.doesNotThrow(() => revealAndFocus(null));
});

test("«Έλεγχος» lists the form's order: biography, registry number, association, services; the Cloudflare account before the domain", () => {
  const labels = reviewFacts({ ...EMPTY_CLIENT_FORM, servicesText: "Α", associationEl: "Σ", registrationNo: "1", bioEl: "β" }).map((fact) => fact.label);
  assert.deepEqual(labels, ["Σύντομο βιογραφικό", "Αριθμός μητρώου", "Ιατρικός σύλλογος", "Υπηρεσίες"]);
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], initialValues: { ...EMPTY_CLIENT_FORM, accountId: "acc-1", domain: "x.gr" }, onCancel: () => {}, onCreated: () => {} }));
  assert.ok(markup.indexOf("<dt>Cloudflare</dt>") > 0 && markup.indexOf("<dt>Cloudflare</dt>") < markup.indexOf("<dt>Τομέας</dt>"));
});

test("every account input is named with its account", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  const names = [...markup.matchAll(/<input id="[^"]+-accounts-[a-z]+-(?:login|recovery)"[^>]*aria-label="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(names, [
    "Cloudflare: Στοιχεία εισόδου",
    "Cloudflare: Ανάκτηση",
    "Google: Στοιχεία εισόδου",
    "Google: Ανάκτηση",
    "Brevo: Στοιχεία εισόδου",
    "Brevo: Ανάκτηση",
    "Καταχωρητής: Στοιχεία εισόδου",
    "Καταχωρητής: Ανάκτηση",
  ]);
  assert.equal(new Set(names).size, names.length, "no two inputs share a name");
});

test("CP-SITES-11: a refused preset's path maps to its wizard field, and a path that maps to none keeps the step", () => {
  assert.equal(wizardFieldOfPresetPath("hours.mon"), "hours");
  assert.equal(wizardFieldOfPresetPath("hours"), "hours");
  assert.equal(wizardFieldOfPresetPath("domain"), "domain");
  assert.equal(wizardFieldOfPresetPath("cloudflare.accountId"), "accountId");
  assert.equal(wizardFieldOfPresetPath("accounts.google.login"), "accounts");
  assert.equal(wizardFieldOfPresetPath("slug"), "folder");
  assert.equal(wizardFieldOfPresetPath("displayName"), "siteName");
  assert.equal(wizardFieldOfPresetPath("photos.portrait"), "photos");
  assert.equal(firstProblemStep([wizardFieldOfPresetPath("hours.mon")!]), 2);
  assert.equal(wizardFieldOfPresetPath("(αρχείο)"), null);
  assert.equal(wizardFieldOfPresetPath("presetVersion"), null);
});

// ---- UXF2-B12-B: the new-client sheet (second audit B12-B) ----

const SHEET_PROPS = { open: true, sites: [], onCancel: () => {}, onCreated: () => {} } as const;
const drawPlainSheet = () => renderToStaticMarkup(createElement(ClientSiteSheet, SHEET_PROPS));
const readSource = (...parts: string[]) => readFileSync(join(process.cwd(), "src", "app", "(control-plane)", "restoria", ...parts), "utf8");

test("B2-13: step 1 opens on the doctor's name, the specialty and the office's name; the rest is in two folded groups", () => {
  const markup = drawPlainSheet();
  const step1 = /data-step-panel="1">([\s\S]*?)data-step-panel="2"/.exec(markup)?.[1] ?? "";
  const outsideFolds = step1.replace(/<details[\s\S]*?<\/details>/g, "");
  const openBoxes = [...outsideFolds.matchAll(/<(?:input|select|textarea)\b[^>]*\bid="[^"]*-(\w+)"/g)].map((box) => box[1]);
  assert.deepEqual(openBoxes, [...OPEN_DOCTOR_FIELDS]);
  const doctorFold = /<details[^>]*><summary>Περισσότερα για τον ιατρό[\s\S]*?<\/details>/.exec(step1)?.[0] ?? "";
  const contactFold = /<details[^>]*><summary>Στοιχεία επικοινωνίας[\s\S]*?<\/details>/.exec(step1)?.[0] ?? "";
  // Exactly the lists' boxes: they drive «N συμπληρωμένα» and the opening on a problem, so a box outside its list would hide a problem.
  const boxIds = (fold: string) => [...fold.matchAll(/<(?:input|select|textarea)\b[^>]*\bid="[^"]*-(\w+)"/g)].map((box) => box[1]);
  assert.deepEqual(boxIds(doctorFold), [...DOCTOR_MORE_FIELDS]);
  assert.deepEqual(boxIds(contactFold), [...CONTACT_FIELDS]);
  assert.doesNotMatch(markup, /<details[^>]* open/, "both are closed while nothing is wrong");
});

test("B2-13: a folded group opens itself on a problem, so a refused box is never hidden", () => {
  const withMissingStreet = renderToStaticMarkup(createElement(ClientSiteSheet, { ...SHEET_PROPS, initialValues: { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Α Β", city: "Αθήνα" } }));
  assert.match(withMissingStreet, /<details[^>]* open=""[^>]*><summary>Στοιχεία επικοινωνίας/, "the street is missing: the contact group is open");
  assert.doesNotMatch(withMissingStreet, /<details[^>]* open=""[^>]*><summary>Περισσότερα για τον ιατρό/);
});

test("UXF3-C14-O (C1-09): the drawn sheet has one file button, «Επιλογή αρχείου…», and the fold's panel no longer has «Εισαγωγή αρχείου…»", () => {
  const markup = drawPlainSheet();
  assert.equal((markup.match(/>Επιλογή αρχείου…<\/button>/g) ?? []).length, 1);
  assert.doesNotMatch(markup, /Εισαγωγή αρχείου…/);
});

test("B1-04: the fold under the file row names what it holds", () => {
  const markup = drawPlainSheet();
  assert.match(markup, /<summary[^>]*>Κενό αρχείο γρήγορης έναρξης και μετατροπή<\/summary>/); // UXF3-C14-O (C1-09, C1-10)
  assert.doesNotMatch(markup, /<summary[^>]*>Λεπτομέρειες<\/summary>/);
});

const CREATED = {
  done: { site: { slug: "dr-a", displayName: "Δρ. Α" }, url: "/restoria/sites/dr-a", preset: {} },
  report: { unfilled: [], leftovers: [{ where: "Ο ιατρός → Κείμενο", path: "pages.1.sections.0.props.body.el" }], photosCopied: 0, photosSkipped: 0, photosFolderFound: null },
  clientFile: undefined,
  uploaded: 0,
  failedUploads: [],
};

test("B1-05: the created summary offers exactly one action, «Άνοιγμα», and says where the first publish is", () => {
  const markup = renderToStaticMarkup(createElement(CreatedSummary, { created: CREATED as never, onOpen: () => {} }));
  const buttons = [...markup.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((button) => button[1]);
  assert.deepEqual(buttons, ["Άνοιγμα"]);
  assert.doesNotMatch(markup, /Πρώτη δημοσίευση…/);
  assert.ok(markup.includes(FIRST_PUBLISH_LATER_SENTENCE));
  assert.match(FIRST_PUBLISH_LATER_SENTENCE, /«Τι λείπει»/);
});

test("B1-05: the created sheet hands only «open» to the dashboard", () => {
  const dialog = readSource("components", "client-dialog.tsx");
  assert.doesNotMatch(dialog, /next: "publish"|onNext\(/);
  assert.match(dialog, /onOpen=\{\(\) => onCreated\(\{ \.\.\.created\.done, next: "open" \}\)\}/);
  // The dashboard only opens what the sheet made: no first-publish branch is left behind (review R1).
  const dashboard = readSource("components", "sites-dashboard.tsx") + readSource("components", "sites-dashboard-parts.tsx");
  assert.match(dashboard, /<ClientSiteDialog[\s\S]*?onCreated=\{created\}/);
  assert.doesNotMatch(dashboard, /presetCreated/);
});

test("B1-06: the answer leads with the count and shows five rows; «Όλα (n)» opens the rest in place, with no scroll box", () => {
  const rows = Array.from({ length: 7 }, (_, index) => ({ where: `Πεδίο ${index + 1}`, path: `pages.${index}.title` }));
  const report = { unfilled: [], leftovers: rows, photosCopied: 0, photosSkipped: 0, photosFolderFound: null };
  const preview = leftoverPreview(report, 5);
  assert.equal(preview.count, 7);
  assert.equal(preview.shown.length, 5);
  assert.equal(preview.rest.length, 2);
  const markup = renderToStaticMarkup(createElement(LeftoverList, { slug: "dr-a", report }));
  assert.match(markup, /Μένουν 7 στοιχεία του παραδείγματος να αντικατασταθούν\./);
  assert.match(markup, /<details class="cp-leftovers-more"><summary>Όλα \(7\)<\/summary>/);
  assert.equal((markup.match(/<li/g) ?? []).length, 7, "every row is there, 5 shown and 2 in the fold");
  assert.doesNotMatch(markup, /max-height|overflow: auto/);
  const few = renderToStaticMarkup(createElement(LeftoverList, { slug: "dr-a", report: { ...report, leftovers: rows.slice(0, 1) } }));
  assert.match(few, /Μένει 1 στοιχείο του παραδείγματος να αντικατασταθεί\./);
  assert.doesNotMatch(few, /<details/);
  const none = renderToStaticMarkup(createElement(LeftoverList, { slug: "dr-a", report: { ...report, leftovers: [] } }));
  assert.match(none, /Όλα τα στοιχεία ήρθαν από τα στοιχεία του πελάτη\./);
});

test("B2-19: a typed sheet whose draft was kept closes without asking; only an unkept one asks", () => {
  let writes = 0;
  assert.equal(closeAnswer(false, () => (writes += 1) > 0), "close", "nothing typed: just close");
  assert.equal(writes, 0, "nothing is written for an untouched sheet");
  assert.equal(closeAnswer(true, () => true), "kept");
  assert.equal(closeAnswer(true, () => false), "ask", "no storage, or an unanswered offer: the work would be lost");
  assert.equal(DRAFT_KEPT_SENTENCE, "Κρατήθηκε ως πρόχειρο.");
  const dashboard = readSource("components", "sites-dashboard.tsx") + readSource("components", "sites-dashboard-parts.tsx");
  assert.match(dashboard, /onDraftKept=\{\(\) => setNotice\(\{ text: ui\(DRAFT_KEPT_SENTENCE\) \}\)\}/, "the dashboard says it after the sheet is gone");
  // The sheet's own close goes through `closeAnswer`, asks only on "ask", and tells the dashboard on "kept" (review R5).
  const requestClose = /const requestClose = \(\) => \{([\s\S]*?)\n  \};/.exec(readSource("components", "client-dialog.tsx"))?.[1] ?? "";
  // A site made through the file fold's import counts as made too (UXF2-B12-C review).
  assert.match(requestClose, /closeAnswer\(typedSomething && !created && !madeByImport && !guard\.busy, saveDraftNow\)/);
  assert.match(requestClose, /if \(answer === "ask"\) \{\s*setConfirmClose\(true\);\s*return;/);
  assert.match(requestClose, /if \(answer === "kept"\) onDraftKept\?\.\(\);/);
  assert.doesNotMatch(readSource("components", "client-dialog.tsx"), /κρατούνται ως πρόχειρο/, "the question no longer promises a draft it is asked without");
});

test("B2-19: the draft offer's second button says what it does", () => {
  const offer = withBrowserWindow(1400, drawSheet);
  assert.ok(offer.includes(`>${DISCARD_DRAFT_LABEL}</button>`));
  assert.equal(DISCARD_DRAFT_LABEL, "Διαγραφή πρόχειρου και νέα φόρμα");
  assert.doesNotMatch(offer, />Νέο κενό</);
});

test("B2-20: the photo sentence has a singular and no folder word", () => {
  assert.equal(uploadedPhotosSentence(1), "Ανέβηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου.");
  assert.equal(uploadedPhotosSentence(3), "Ανέβηκαν {count} φωτογραφίες στα «Πολυμέσα» του ιστότοπου.");
  const sentence = (uploaded: number) => renderToStaticMarkup(createElement(CreatedSummary, { created: { ...CREATED, uploaded } as never, onOpen: () => {} }));
  assert.ok(sentence(1).includes("Ανέβηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου."));
  assert.ok(sentence(3).includes("Ανέβηκαν 3 φωτογραφίες στα «Πολυμέσα» του ιστότοπου."));
  assert.doesNotMatch(sentence(3), /φάκελος client/);
});

test("B2-29: the folder box's hint is one text without «αποθετηρίου»", () => {
  assert.doesNotMatch(FOLDER_NAME_HINT, /αποθετηρίου/);
  assert.ok(drawPlainSheet().includes(`>${FOLDER_NAME_HINT}</p>`));
  assert.doesNotMatch(readSource("components", "client-dialog.tsx"), /αποθετηρίου/);
});

// UXF-01: a field is «left» only after the person typed in it; the sheet's names and the optional accounts step.

test("a blur without typing does not mark a field as left; after typing it does", () => {
  const none = new Set<string>();
  const nothingTyped = new Set<string>();
  assert.equal(withLeftFieldAfterTyping(none, nothingTyped, "nameEl"), none, "the auto-focused name loses the focus unfilled: nothing turns red");
  const typed = new Set(["nameEl"]);
  assert.ok(withLeftFieldAfterTyping(none, typed, "nameEl").has("nameEl"));
  assert.ok(!withLeftFieldAfterTyping(none, typed, "phone").has("phone"), "only the field that was typed in");
  const left = withLeftFieldAfterTyping(none, typed, "nameEl");
  assert.equal(withLeftFieldAfterTyping(left, typed, "nameEl"), left, "no new render for a field already left");
});

test("the name takes the focus at 700 px and wider, not on a phone (it would scroll the quick-start panel away)", () => {
  assert.equal(nameAutoFocusShown(NARROW_SHEET_PX), true);
  assert.equal(nameAutoFocusShown(NARROW_SHEET_PX - 1), false);
  assert.equal(nameAutoFocusShown(null), true, "no window (the server draw): as on a wide screen");
});

// UXF-01 review 1: the sheet that opens on arrival (`?new=client&from=<id>`) is drawn only after hydration (the server draws nothing); with a saved draft of that record it must hydrate without an error, and the offer shows afterwards.

const RECORD_VALUES = { ...EMPTY_CLIENT_FORM, nameEl: "Δρ. Από Πελάτη", phone: "2310 111111" };

/** A `window` as the browser has it for the first client render: a saved draft of the record's start, and a width. */
function withBrowserWindow<Result>(innerWidth: number, run: () => Result): Result {
  const items = new Map<string, string>();
  const storage: DraftStorage = { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value), removeItem: (key) => void items.delete(key) };
  const draft = buildDraft({ now: new Date(), startedFrom: draftStart(RECORD_VALUES), step: 1, values: { ...RECORD_VALUES, city: "Αθήνα" }, siteName: null, folder: null, kept: {}, loadedFileName: null, photoNames: [] });
  writeDraft(storage, draft);
  const globals = globalThis as unknown as { window?: unknown };
  globals.window = { localStorage: storage, innerWidth };
  try {
    return run();
  } finally {
    delete globals.window;
  }
}

const drawDialog = () => renderToStaticMarkup(createElement(ClientSiteDialog, { open: true, sites: [], initialValues: RECORD_VALUES, onCancel: () => {}, onCreated: () => {} }));
const drawSheet = () => renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], initialValues: RECORD_VALUES, onCancel: () => {}, onCreated: () => {} }));

test("hydration: the first client render of the sheet is the server's, with a saved draft and on a phone (no mismatch, no autofocus)", () => {
  const server = drawDialog();
  for (const width of [600, 1400]) {
    const firstClientRender = withBrowserWindow(width, drawDialog);
    assert.equal(firstClientRender, server, `${width} px: the same markup as the server drew`);
  }
  assert.equal(server, "", "the server draws no sheet: it would read the draft and the width, which only the browser has");
});

test("after hydration the sheet offers the draft and puts the focus on the offer, not on the name; on a phone nothing takes the focus", () => {
  const wide = withBrowserWindow(1400, drawSheet);
  assert.match(wide, /class="cp-draft-offer"/);
  assert.equal((wide.match(/data-autofocus/g) ?? []).length, 1, "one focus target");
  assert.match(wide, /data-autofocus=""[^>]*>Συνέχεια από το πρόχειρο της/, "the offer's «Συνέχεια» button");
  const phone = withBrowserWindow(600, drawSheet);
  assert.match(phone, /data-autofocus=""[^>]*>Συνέχεια από το πρόχειρο της/, "a button, no keyboard opens");
  const noDraft = drawSheet();
  assert.equal((noDraft.match(/data-autofocus/g) ?? []).length, 1, "no window and no draft: the name, as on a wide screen");
  assert.doesNotMatch(noDraft, /class="cp-draft-offer"/);
});

test("the sheet names its two «Όνομα» boxes and the postal code in full, and says the accounts are optional", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, />Όνομα ιατρού<span/, "the doctor's name box");
  assert.match(markup, />Όνομα ιατρείου(<span class="optional-mark"> προαιρετικό<\/span>)?<\/label>/, "the office's name box");
  assert.match(markup, />Ταχυδρομικός κώδικας(<span class="optional-mark"> προαιρετικό<\/span>)?<\/label>/);
  assert.ok(!markup.includes(">ΤΚ<"), "no abbreviation");
  assert.ok(markup.includes(ACCOUNTS_LATER_SENTENCE), "the accounts step says they can be filled in later");
  assert.match(markup, /Λογαριασμοί \(προαιρετικά\)<\/button>/);
});
