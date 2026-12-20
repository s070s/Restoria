/**
 * «Νέος πελάτης…» in four short steps (plan 62 Phase 5, option B): Ιατρός & ιατρείο · Ωράριο · Λογαριασμοί · Έλεγχος,
 * «Δημιουργία ιστότοπου» on the last (the first publish comes later, from the site's «Τι λείπει»). Pure, so a node test pins which step holds each field: a refused
 * «Δημιουργία» goes back to the step of the first field with a problem.
 *
 * Imported by client components: types only from server modules (`control-plane-gate.test.ts`).
 */
import { ACCOUNT_KINDS, type ClientAccounts } from "./client-accounts";
import type { ClientFormField, ClientFormValues, ClientTextField } from "./client-form";
import { OTHER_SPECIALTY } from "./specialties";

export const CLIENT_STEPS = ["Ιατρός & ιατρείο", "Ωράριο", "Λογαριασμοί (προαιρετικά)", "Έλεγχος"] as const;
export type ClientStep = 1 | 2 | 3 | 4;
export const FIRST_STEP: ClientStep = 1;
export const LAST_STEP: ClientStep = 4;

export const STEPS_LABEL = "Βήματα";
export const NEXT_LABEL = "Επόμενο";
export const BACK_LABEL = "Πίσω";
export const CLIENT_SHEET_DESCRIPTION = "Τέσσερα σύντομα βήματα. Για τη δημιουργία αρκούν όνομα και ειδικότητα· για τη δημοσίευση χρειάζονται και όσα δείχνει το «Τι λείπει».";

/**
 * UXF-02: the sheet's one action only creates the site. A site made here can never pass the pre-publish check on its
 * own (credentials, CV, insurance and the legal pages cannot be filled in the sheet), so no publish is offered.
 */
export const CREATE_SITE_LABEL = "Δημιουργία ιστότοπου";
export const FIRST_PUBLISH_LATER_SENTENCE = "Η πρώτη δημοσίευση γίνεται μετά, από το «Τι λείπει» του ιστότοπου, όταν συμπληρωθούν όσα ζητά.";

/** The line under the accounts step's fields: nothing there is needed to create the site. */
export const ACCOUNTS_LATER_SENTENCE = "Μπορείτε να τα συμπληρώσετε αργότερα στην καρτέλα του πελάτη.";

/** The sheet is a phone's below this width: the doctor's name is then not focused by itself (it scrolls the quick-start panel away). */
export const NARROW_SHEET_PX = 700;

/** Whether the doctor's name takes the focus when the sheet opens; `null` width (no window, the server draw) counts as a wide screen. */
export function nameAutoFocusShown(viewportWidth: number | null): boolean {
  return viewportWidth === null || viewportWidth >= NARROW_SHEET_PX;
}

/** What the dialog checks besides the form's own fields. */
export type ClientWizardField = ClientFormField | "photos" | "siteName" | "folder";

/** The step that shows `field`: hours on 2, the Cloudflare account, the domain and the logins on 3, the site on 4. */
export function stepOfField(field: ClientWizardField): ClientStep {
  if (field === "hours") return 2;
  if (field === "accountId" || field === "domain" || field === "accounts") return 3;
  if (field === "siteName" || field === "folder") return 4;
  return 1;
}

/** The step to show for a refused preset's path (`PresetProblem.field`): that field's step, `null` when the path belongs to no field (the dialog stays where it is). */
export function stepOfPresetPath(path: string): ClientStep | null {
  const field = wizardFieldOfPresetPath(path);
  return field ? stepOfField(field) : null;
}

/**
 * The wizard field a refused preset's path (`PresetProblem.field`, a dotted JSON path such as `hours.mon`) belongs to, `null`
 * when it belongs to none (the dialog then stays on its step). A group of the doctor's and the practice's facts maps to its
 * first field, all on step 1.
 */
export function wizardFieldOfPresetPath(path: string): ClientWizardField | null {
  const [top] = path.split(".");
  switch (top) {
    case "hours":
    case "domain":
    case "accounts":
      return top;
    case "cloudflare":
      return "accountId";
    case "displayName":
      return "siteName";
    case "slug":
      return "folder";
    case "photos":
    case "photosFolder":
      return "photos";
    case "doctor":
      return "nameEl";
    case "practice":
      return "practiceNameEl";
    case "contact":
      return "phone";
    case "legal":
      return "legalName";
    case "services":
      return "servicesText";
    default:
      return null;
  }
}

/** The first step (in the form's order) holding one of `fields`; `null` when there is none. */
export function firstProblemStep(fields: readonly ClientWizardField[]): ClientStep | null {
  if (fields.length === 0) return null;
  return Math.min(...fields.map(stepOfField)) as ClientStep;
}

/** The step after or before `step`, kept within the four. */
export function nextStep(step: ClientStep): ClientStep {
  return Math.min(LAST_STEP, step + 1) as ClientStep;
}

export function previousStep(step: ClientStep): ClientStep {
  return Math.max(FIRST_STEP, step - 1) as ClientStep;
}

/** How many of the Doctor's accounts have a login or a recovery note. */
export function filledAccountCount(accounts: ClientAccounts): number {
  return ACCOUNT_KINDS.filter((kind) => accounts[kind].login.trim() || accounts[kind].recovery.trim()).length;
}

// ---------------------------------------------------------------------------------------------------------
// Folded groups (UX-019): «Νομικά», «Φωτογραφίες» and the «(EN)» twins, each with «N συμπληρωμένα»

/** The legal group's fields, in the form's order. */
export const LEGAL_FIELDS = ["legalName", "vatNumber", "doy", "gemi", "registeredAddress"] as const satisfies readonly ClientTextField[];

/**
 * UXF2-B12-B (B2-13): step 1 opens on three boxes only (the doctor's name, the specialty, the office's name); the rest
 * of the doctor and the contact details are folded groups that open themselves on a problem.
 */
export const DOCTOR_MORE_LABEL = "Περισσότερα για τον ιατρό";
export const DOCTOR_MORE_FIELDS = ["bioEl", "registrationNo", "associationEl", "servicesText"] as const satisfies readonly ClientTextField[];
export const CONTACT_GROUP_LABEL = "Στοιχεία επικοινωνίας";
export const CONTACT_FIELDS = ["street", "zip", "area", "city", "phone", "mobile", "email"] as const satisfies readonly ClientTextField[];

/** The «(EN)» twins of the Greek fields; the English title of the «other» specialty counts only while that specialty is chosen. */
export function englishFields(specialtyId: string): readonly ClientTextField[] {
  const fields: ClientTextField[] = ["nameEn"];
  if (specialtyId === OTHER_SPECIALTY) fields.push("specialtyOtherEn");
  fields.push("bioEn", "associationEn", "practiceNameEn", "areaEn", "cityEn");
  return fields;
}

/** How many of `fields` hold something besides spaces. */
export function filledFieldCount(values: ClientFormValues, fields: readonly ClientTextField[]): number {
  return fields.filter((field) => values[field].trim() !== "").length;
}

export const FILLED_COUNT_SENTENCE = "{count} συμπληρωμένα";
export const ONE_FILLED_SENTENCE = "1 συμπληρωμένο";

export const ENGLISH_GROUP_LABEL = "Αγγλική έκδοση (EN)";

/** UXF2-B12-B (B1-04): the fold under the file row names what it holds, not «Λεπτομέρειες»; its panel has the blank file and the conversion, the file row above it the one door for a filled-in file (UXF3-C14-O). */
export const FILE_FOLD_LABEL = "Κενό αρχείο γρήγορης έναρξης και μετατροπή";

/** UXF2-B12-B (B2-29): the folder box's hint, one text for every dialog that asks for a folder name. */
export const FOLDER_NAME_HINT = "Το όνομα του φακέλου στον υπολογιστή (λατινικά, χωρίς κενά)· δεν φαίνεται στους επισκέπτες.";

/** UXF2-B12-B (B2-19): closing a typed sheet whose draft was kept asks nothing and says so afterwards. */
export const DRAFT_KEPT_SENTENCE = "Κρατήθηκε ως πρόχειρο.";
export const DISCARD_DRAFT_LABEL = "Διαγραφή πρόχειρου και νέα φόρμα";

/** What closing the sheet does: just close, close with the draft kept (said afterwards), or ask first (nothing could be kept). */
type CloseAnswer = "close" | "kept" | "ask";

/** `mustKeep`: something was typed and the site is not made yet; `saveDraft` writes the draft now and answers whether it was kept. */
export function closeAnswer(mustKeep: boolean, saveDraft: () => boolean): CloseAnswer {
  if (!mustKeep) return "close";
  return saveDraft() ? "kept" : "ask";
}

/** UXF2-B12-B (B2-20): the photos «Δημιουργία» uploaded, with the singular for one (the key is the Greek text `ui` translates). */
const ONE_PHOTO_UPLOADED_SENTENCE = "Ανέβηκε 1 φωτογραφία στα «Πολυμέσα» του ιστότοπου.";
const PHOTOS_UPLOADED_SENTENCE = "Ανέβηκαν {count} φωτογραφίες στα «Πολυμέσα» του ιστότοπου.";
export function uploadedPhotosSentence(count: number): string {
  return count === 1 ? ONE_PHOTO_UPLOADED_SENTENCE : PHOTOS_UPLOADED_SENTENCE;
}

/** The Cloudflare choice is a select only when it has something to choose from (keys saved), or already holds a choice (a loaded file's). */
export function cloudflareChoiceShown(accountsState: "loading" | "none" | "list", accountId: string): boolean {
  return accountsState !== "none" || accountId !== "";
}

/** The account offered as its own option: the live choice, else the held one, so «Αργότερα» never leaves a select of one option. */
export function offeredAccountId(liveAccountId: string, heldAccountId: string): string {
  return liveAccountId || heldAccountId;
}

/** «Δημιουργία»'s answer about the client file: the sentence, and the path for a tooltip (never in the text). */
const CLIENT_FILE_KEPT_SENTENCE = "Το αρχείο πελάτη φυλάχτηκε.";
const CLIENT_FILE_NOT_KEPT_SENTENCE = "Το αρχείο πελάτη δεν φυλάχτηκε (ο ιστότοπος δημιουργήθηκε κανονικά).";
export function clientFileNote(clientFile: string | null | undefined): { sentence: string; path: string | null } | null {
  if (clientFile === null) return { sentence: CLIENT_FILE_NOT_KEPT_SENTENCE, path: null };
  if (!clientFile) return null;
  return { sentence: CLIENT_FILE_KEPT_SENTENCE, path: clientFile };
}

/** Opens the folded group around `element` (the group's own state cannot reopen one the Owner closed), then gives it the focus. */
export function revealAndFocus(element: { closest: (selector: string) => { open: boolean } | null; focus: () => void } | null | undefined): void {
  if (!element) return;
  const fold = element.closest("details");
  if (fold) fold.open = true;
  element.focus();
}

// ---------------------------------------------------------------------------------------------------------
// «Έλεγχος» lists every filled fact (UX-019)

/** One filled fact of the review; `field` is the first of its fields that holds a value, where «Αλλαγή» jumps to. */
interface ReviewFact {
  readonly label: string;
  readonly value: string;
  readonly field: ClientTextField;
}

/** The facts the review shows besides the doctor, hours, accounts and photos rows, in the form's order. */
const REVIEW_FACTS: readonly { label: string; fields: readonly ClientTextField[] }[] = [
  { label: "Σύντομο βιογραφικό", fields: ["bioEl"] },
  { label: "Αριθμός μητρώου", fields: ["registrationNo"] },
  { label: "Ιατρικός σύλλογος", fields: ["associationEl"] },
  { label: "Υπηρεσίες", fields: ["servicesText"] },
  { label: "Ιατρείο", fields: ["practiceNameEl"] },
  { label: "Διεύθυνση", fields: ["street", "zip", "area", "city"] },
  { label: "Τηλέφωνο", fields: ["phone"] },
  { label: "Κινητό", fields: ["mobile"] },
  { label: "Email", fields: ["email"] },
  { label: "Επωνυμία", fields: ["legalName"] },
  { label: "ΑΦΜ", fields: ["vatNumber"] },
  { label: "ΔΟΥ", fields: ["doy"] },
  { label: "ΓΕΜΗ", fields: ["gemi"] },
  { label: "Έδρα", fields: ["registeredAddress"] },
  { label: "Τομέας", fields: ["domain"] },
];

/** A long text (the biography) is cut here in the review: «Αλλαγή» opens the whole. */
const MAX_FACT_LENGTH = 80;

function oneLineFact(text: string): string {
  const line = text.trim().replace(/\s*[\r\n]+\s*/g, ", ");
  return line.length > MAX_FACT_LENGTH ? `${line.slice(0, MAX_FACT_LENGTH).trimEnd()}…` : line;
}

/** The filled facts of the text fields (the address as one line); a fact with nothing typed is left out. */
export function reviewFacts(values: ClientFormValues): ReviewFact[] {
  const facts: ReviewFact[] = [];
  for (const { label, fields } of REVIEW_FACTS) {
    const filled = fields.filter((field) => values[field].trim() !== "");
    if (filled.length === 0) continue;
    facts.push({ label, value: oneLineFact(filled.map((field) => values[field].trim()).join(", ")), field: filled[0] });
  }
  return facts;
}

/** «Έλεγχος»: the labels of its summary. */
export const SUMMARY_LABELS = {
  doctor: "Ιατρός",
  hours: "Ωράριο",
  accounts: "Λογαριασμοί",
  photos: "Φωτογραφίες",
} as const;
export const HOURS_SET_SENTENCE = "Ορίστηκε ανά ημέρα";
export const HOURS_LATER_SENTENCE = "Αργότερα, στον επεξεργαστή";
export const NO_ACCOUNTS_SENTENCE = "Καμία καταχώριση";
export const ACCOUNTS_SENTENCE = "{count} καταχωρίσεις, χωρίς κωδικούς";
export const ONE_ACCOUNT_SENTENCE = "1 καταχώριση, χωρίς κωδικούς";
export const NO_PHOTOS_SENTENCE = "Καμία· ανεβαίνουν και αργότερα";
export const PHOTOS_SENTENCE = "{count} αρχεία";
export const MISSING_VALUE = "—";
