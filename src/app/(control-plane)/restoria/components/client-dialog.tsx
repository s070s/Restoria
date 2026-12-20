"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { AUTOFOCUS, ConfirmDialog, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { HoursForm } from "@/app/admin/hours-form";
import { OptionalMark, RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { useAnnouncer } from "@/app/admin/shell/frame-hooks";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { daysOfSchedule, HOURS_SCHEDULES, type HoursDay } from "@/lib/hours-edit";
import { quoted, ui } from "@/lib/ui-text";
import {
  clientFileFromForm,
  clientFormFromPreset,
  clientFormProblems,
  clientFormWarnings,
  EMPTY_CLIENT_FORM,
  isPhotoBytes,
  keptFromFile,
  requiredClientFields,
  PHOTO_SIGNATURE_BYTES,
  photoUploadNames,
  withKeptParts,
  withTypedText,
  type ClientFormField,
  type ClientFormValues,
  type ClientTextField,
} from "../lib/client-form";
import { CLIENT_MEDIA_PREFIX, parseClientPreset, parseClientPresetText, presetPhotosSentence, presetSiteName, readPickedFileText, type PresetProblem } from "../lib/client-preset";
import { derivedFolderName, duplicateNameNotice, folderProblem, nameProblem, WIZARD_ORIGIN } from "../lib/dashboard-copy";
import { OTHER_SPECIALTY, SPECIALTY_CHOICES } from "../lib/specialties";
import type { PresetReport, SiteMeta, SiteSummary } from "../lib/sites";
import { LeftoverList } from "./leftover-list";
import { specialtyLabel } from "./specialty-label";
import { presetFolderName, ProblemList, type PresetCreated } from "./preset-dialog";
import { useSaidWhenShown, useTypedFolder } from "./typed-folder";
import { accountsRequest } from "./publish-api";
import { AccountsFields, accountInputId, DIALOG_ACCOUNT_CLASSES } from "./accounts-fields";
import { ACCOUNT_KINDS, type ClientAccounts } from "../lib/client-accounts";
import {
  buildDraft,
  clearDraft,
  draftMayBeWritten,
  draftStart,
  DRAFT_SAVE_DELAY_MS,
  hasTypedValue,
  readDraft,
  writeDraft,
  type ClientSheetDraft,
  type DraftStorage,
} from "../lib/client-sheet-draft";
import {
  ACCOUNTS_LATER_SENTENCE,
  ACCOUNTS_SENTENCE,
  clientFileNote,
  closeAnswer,
  CONTACT_FIELDS,
  CONTACT_GROUP_LABEL,
  CLIENT_SHEET_DESCRIPTION,
  CLIENT_STEPS,
  cloudflareChoiceShown,
  DOCTOR_MORE_FIELDS,
  DOCTOR_MORE_LABEL,
  ENGLISH_GROUP_LABEL,
  englishFields,
  filledAccountCount,
  filledFieldCount,
  FILE_FOLD_LABEL,
  FILLED_COUNT_SENTENCE,
  FIRST_STEP,
  firstProblemStep,
  HOURS_LATER_SENTENCE,
  HOURS_SET_SENTENCE,
  LAST_STEP,
  LEGAL_FIELDS,
  MISSING_VALUE,
  nameAutoFocusShown,
  nextStep,
  NO_ACCOUNTS_SENTENCE,
  NO_PHOTOS_SENTENCE,
  offeredAccountId,
  ONE_ACCOUNT_SENTENCE,
  ONE_FILLED_SENTENCE,
  PHOTOS_SENTENCE,
  previousStep,
  FIRST_PUBLISH_LATER_SENTENCE,
  reviewFacts,
  revealAndFocus,
  stepOfField,
  stepOfPresetPath,
  STEPS_LABEL,
  SUMMARY_LABELS,
  uploadedPhotosSentence,
  type ClientStep,
  type ClientWizardField,
} from "../lib/client-wizard-copy";
import { isClientJsonName, readClientFileText } from "../lib/client-file-kind";
import { DATA_FILE_ACCEPT, FILE_UNREADABLE } from "../lib/quickstart-copy";
import { QuickstartPanel } from "./quickstart-panel";
import { QuickstartImportDialog } from "./quickstart-dialogs";
import { useShownFields } from "./shown-fields";
import { createSiteRequest, uploadSiteMediaRequest } from "./site-api";
import { SlowRequestNote } from "./slow-request-note";
import { useRequestGuard } from "./site-dialogs";
import { ClientSiteSheetAlerts, ClientSiteSheetDraftOffer, ClientSiteSheetFolderField, ClientSiteSheetFooter, ClientSiteSheetLostPhotos, ClientSiteSheetNameField, ClientSiteSheetSiteGroup, Group } from "./client-dialog-parts";

/**
 * «Νέος πελάτης…» (plan 39 task 2a): the client's details in a short form instead of a hand-edited client file.
 * Grouped (Ιατρός, Ιατρείο, Ωράριο, Νομικά, Παράδοση, Φωτογραφίες), names of one or two words with the rest in the
 * hint, dropdowns where the choices are known. Only the doctor's name and specialty are required.
 *
 * Plan 62 Phase 5: four steps (`client-wizard-copy.ts`) — Ιατρός & ιατρείο · Ωράριο · Λογαριασμοί · Έλεγχος — with
 * the create buttons on the last. Every step stays in the one form (the others hidden), so nothing typed is lost
 * between steps; a refused «Δημιουργία» goes back to the step of the first field with a problem.
 *
 * «Δημιουργία» writes the same client file the import reads (`client-form.ts` → `client-preset.ts`), creates the
 * site through it, keeps the file beside the sites (`client-files.ts`) and uploads the picked photos into the site
 * (the editor's media route). The answer lists what still holds the example, each with «Μετάβαση» to its field.
 *
 * «Επιλογή αρχείου…» (Owner decision 2026-10-07, in place of the dashboard's «Αρχείο πελάτη…»): a client file, checked
 * by the same reader with the same sentences, fills the form to be reviewed; what the form has no field for (services,
 * links, the photos folder, …) is kept and written back into the file at «Δημιουργία» (`keptFromFile`).
 */

const CLIENT_DIALOG_TITLE = "Νέος πελάτης";
export const CLIENT_BUTTON_LABEL = "Νέος πελάτης…";
/** The media library's limit per file (`writeSiteMedia`). */
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const PHOTO_TOO_BIG = "Κάθε φωτογραφία έως 25 MB.";
const LATER = "Αργότερα";
/** The sheet's one file row (UXF-11): every kind of file the Owner may get from the doctor goes through this one button. */
const LOAD_FILE_LABEL = "Επιλογή αρχείου…";
const LOAD_FILE_HINT = "Έχετε αρχείο από τον ιατρό; Φορτώστε το για να συμπληρωθούν τα πεδία.";
const KEPT_NOTE = "Ό,τι δεν έχει πεδίο εδώ (π.χ. υπηρεσίες, σύνδεσμοι, φάκελος φωτογραφιών) κρατιέται από το αρχείο.";
const NO_KEYS_SENTENCE = "Χωρίς κλειδιά Cloudflare· ο λογαριασμός επιλέγεται στην «Πρώτη δημοσίευση…».";

type Accounts = { state: "loading" } | { state: "none" } | { state: "list"; list: readonly { id: string; name: string }[] };

interface PickedFiles {
  portrait: File | null;
  logo: File | null;
  photos: File[];
}

interface Created {
  readonly done: Omit<PresetCreated, "next">;
  readonly report: PresetReport;
  readonly clientFile: string | null | undefined;
  readonly uploaded: number;
  readonly failedUploads: readonly string[];
  /** Why the «Πελάτες» record was not saved (the record's own refusal), or `null` when it was. */
  readonly recordProblem: string | null;
}

/** The entries of `messages` whose field is on show (a field is shown once it was left, or after «Δημιουργία»). */
function onlyShown(messages: Partial<Record<ClientFormField, string>>, isShown: (field: ClientFormField) => boolean): Partial<Record<ClientFormField, string>> {
  const visible: Partial<Record<ClientFormField, string>> = {};
  for (const [field, message] of Object.entries(messages) as [ClientFormField, string][]) {
    if (isShown(field)) visible[field] = message;
  }
  return visible;
}

/** `text` on one line: each line break (with the spaces around it) becomes one space. */
function oneLine(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, " ");
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

/** Upload each picked photo under its site name; answers the names of the files that did not go up. */
async function uploadPhotos(slug: string, uploads: readonly { file: File; name: string }[]): Promise<string[]> {
  const failed: string[] = [];
  for (const { file, name } of uploads) {
    try {
      const result = await uploadSiteMediaRequest(slug, { path: `${CLIENT_MEDIA_PREFIX}${name}`, dataUrl: await readAsDataUrl(file) });
      if (!result.ok) failed.push(file.name);
    } catch {
      failed.push(file.name);
    }
  }
  return failed;
}

/** The picked files with the names they get in the site, portrait and logo first. */
function plannedUploads(files: PickedFiles): { names: ReturnType<typeof photoUploadNames>; uploads: { file: File; name: string }[] } {
  const names = photoUploadNames({ portrait: files.portrait?.name ?? null, logo: files.logo?.name ?? null, photos: files.photos.map((file) => file.name) });
  const uploads: { file: File; name: string }[] = [];
  if (files.portrait && names.portrait) uploads.push({ file: files.portrait, name: names.portrait });
  if (files.logo && names.logo) uploads.push({ file: files.logo, name: names.logo });
  files.photos.forEach((file, index) => uploads.push({ file, name: names.photos[index] }));
  return { names, uploads };
}

function pickedList(files: PickedFiles): File[] {
  return [files.portrait, files.logo, ...files.photos].filter((file): file is File => file !== null);
}

function tooBig(files: PickedFiles): boolean {
  return pickedList(files).some((file) => file.size > MAX_PHOTO_BYTES);
}

/** The names of the picked files whose bytes are not a JPEG, PNG or WebP (whatever their names say). */
async function notPhotos(files: PickedFiles): Promise<string[]> {
  const names: string[] = [];
  for (const file of pickedList(files)) {
    try {
      const head = new Uint8Array(await file.slice(0, PHOTO_SIGNATURE_BYTES).arrayBuffer());
      if (!isPhotoBytes(head)) names.push(file.name);
    } catch {
      names.push(file.name);
    }
  }
  return names;
}

/** The photos' one problem: too big, or not a photo at all; `null` when there is none. */
function photosProblemOf(files: PickedFiles, wrongPhotos: readonly string[]): string | null {
  if (tooBig(files)) return ui(PHOTO_TOO_BIG);
  if (wrongPhotos.length === 0) return null;
  const names = wrongPhotos.map((name) => quoted(name)).join(", ");
  return ui("Δεν είναι φωτογραφία JPG, PNG ή WebP: {names}. Διαλέξτε άλλο αρχείο.", { names });
}

// ---------------------------------------------------------------------------------------------------------
// Fields

interface FieldContext {
  readonly id: string;
  readonly values: ClientFormValues;
  readonly problems: Partial<Record<ClientFormField, string>>;
  readonly warnings: Partial<Record<ClientFormField, string>>;
  /** The fields the form cannot be created without (`requiredClientFields`): marked «*». */
  readonly required: ReadonlySet<ClientFormField>;
  /** The e-mail the form was filled with from the client's record (his contact address, not the practice's), `""` when none. */
  readonly clientEmail: string;
  readonly set: (field: ClientTextField, value: string) => void;
  /** A field lost the focus: its problem and warning are shown from then on. */
  readonly leave: (field: ClientFormField) => void;
}

/** The ids of a field's hint, problem and warning, for `aria-describedby`. */
function describedBy(context: FieldContext, field: ClientFormField, hint: boolean): string | undefined {
  const ids = [hint ? `${context.id}-${field}-hint` : "", context.problems[field] ? `${context.id}-${field}-error` : "", context.warnings[field] ? `${context.id}-${field}-warning` : ""];
  return ids.filter(Boolean).join(" ") || undefined;
}

function FieldNotes({ context, field, hint }: { context: FieldContext; field: ClientFormField; hint?: string }) {
  const problem = context.problems[field];
  const warning = context.warnings[field];
  return (
    <>
      {hint ? (
        <p id={`${context.id}-${field}-hint`} className="admin-dialog-hint">
          {ui(hint)}
        </p>
      ) : null}
      {problem ? (
        <p id={`${context.id}-${field}-error`} className="admin-dialog-error">
          {ui(problem)}
        </p>
      ) : null}
      {warning ? (
        <p id={`${context.id}-${field}-warning`} className="cp-client-warning">
          {ui(warning)}
        </p>
      ) : null}
    </>
  );
}

/** A client field's name without its language ending: `nameEl` and `nameEn` are one size key (field-size.ts). */
const sizeKeyOf = (field: string) => field.replace(/(El|En)$/, "");

function TextField({
  context,
  field,
  label,
  hint,
  type = "text",
  rows,
  autoComplete = "off",
  autoFocus = false,
}: {
  context: FieldContext;
  field: ClientTextField;
  label: string;
  hint?: string;
  type?: "text" | "email" | "tel";
  rows?: number;
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  const inputId = `${context.id}-${field}`;
  const common = {
    id: inputId,
    className: `admin-dialog-input ${fieldSizeClass(sizeKeyOf(field), rows ? "multiline" : (type ?? "text"))}`,
    value: context.values[field],
    "aria-required": context.required.has(field) ? true : undefined,
    "aria-invalid": context.problems[field] ? true : undefined,
    "aria-describedby": describedBy(context, field, Boolean(hint)),
    onBlur: () => context.leave(field),
    ...(autoFocus ? { [AUTOFOCUS]: "" } : {}),
  };
  return (
    <div className="admin-dialog-field">
      <label htmlFor={inputId} className="admin-dialog-label">
        {ui(label)}
        {context.required.has(field) ? <RequiredMark /> : <OptionalMark />}
      </label>
      {rows ? (
        <textarea {...common} rows={rows} onChange={(event) => context.set(field, event.target.value)} />
      ) : (
        <input {...common} type={type} autoComplete={autoComplete} onChange={(event) => context.set(field, event.target.value)} />
      )}
      <FieldNotes context={context} field={field} hint={hint} />
    </div>
  );
}

function SelectField({
  context,
  field,
  label,
  hint,
  children,
}: {
  context: FieldContext;
  field: ClientTextField;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  const inputId = `${context.id}-${field}`;
  return (
    <div className="admin-dialog-field">
      <label htmlFor={inputId} className="admin-dialog-label">
        {ui(label)}
        {context.required.has(field) ? <RequiredMark /> : null}
      </label>
      <select
        id={inputId}
        className={`admin-dialog-input ${fieldSizeClass("", "select")}`}
        value={context.values[field]}
        aria-required={context.required.has(field) ? true : undefined}
        aria-invalid={context.problems[field] ? true : undefined}
        aria-describedby={describedBy(context, field, Boolean(hint))}
        onBlur={() => context.leave(field)}
        onChange={(event) => context.set(field, event.target.value)}
      >
        {children}
      </select>
      <FieldNotes context={context} field={field} hint={hint} />
    </div>
  );
}

function FileField({
  id,
  label,
  hint,
  multiple = false,
  problemId,
  onPick,
}: {
  id: string;
  label: string;
  hint: string;
  multiple?: boolean;
  /** The photos' problem, when this picker holds one of the files it names. */
  problemId?: string;
  onPick: (files: File[]) => void;
}) {
  const pick = (event: ChangeEvent<HTMLInputElement>) => onPick([...(event.target.files ?? [])]);
  return (
    <div className="admin-dialog-field">
      <label htmlFor={id} className="admin-dialog-label">
        {ui(label)}
      </label>
      <input
        id={id}
        type="file"
        accept={PHOTO_TYPES}
        multiple={multiple}
        className="admin-dialog-input"
        aria-invalid={problemId ? true : undefined}
        aria-describedby={problemId ? `${id}-hint ${problemId}` : `${id}-hint`}
        onChange={pick}
      />
      <p id={`${id}-hint`} className="admin-dialog-hint">
        {ui(hint)}
      </p>
    </div>
  );
}

/** «N συμπληρωμένα», with the singular for one. */
function filledText(count: number): string {
  return count === 1 ? ui(ONE_FILLED_SENTENCE) : ui(FILLED_COUNT_SENTENCE, { count });
}

/**
 * A group folded until it is wanted (UX-019), showing «N συμπληρωμένα». It opens itself on a problem (`hasProblem`), so
 * an invalid field is never hidden; a jump from «Έλεγχος» opens it too (the dialog's `jumpTo`).
 */
export function FoldedGroup({ legend, filled, hasProblem, children }: { legend: string; filled: number; hasProblem: boolean; children?: ReactNode }) {
  const [userOpen, setUserOpen] = useState(false);
  return (
    <details className="cp-client-fold" open={userOpen || hasProblem} onToggle={(event) => setUserOpen(event.currentTarget.open)}>
      <summary>
        {ui(legend)} <span className="cp-client-fold-count">{filledText(filled)}</span>
      </summary>
      <div className="cp-client-grid">{children}</div>
    </details>
  );
}

// ---------------------------------------------------------------------------------------------------------
// The answer: what still holds the example, with «Μετάβαση»

function photosSentence(created: Created): string {
  if (created.failedUploads.length > 0) {
    const names = created.failedUploads.map((name) => quoted(name)).join(", ");
    return ui("Δεν ανέβηκαν: {names}· ανεβάστε τα από τον επεξεργαστή («{media}»).", { names, media: ui("Πολυμέσα") });
  }
  if (created.uploaded === 0) return ui(presetPhotosSentence(created.report));
  return ui(uploadedPhotosSentence(created.uploaded), { count: created.uploaded });
}

/** Said when the site was made but its «Πελάτες» record was refused; {reason} is the record's own sentence. */
const RECORD_NOT_SAVED_SENTENCE = "Η καρτέλα του πελάτη στους «Πελάτες» δεν αποθηκεύτηκε: {reason} Φτιάξτε την από «Πελάτες» → «Νέα καρτέλα πελάτη».";

/** The record's refusal ends in a full stop, so the instruction that follows it reads as its own sentence. */
function endedSentence(text: string): string {
  return /[.!?;…]$/.test(text) ? text : `${text}.`;
}

/** `RECORD_NOT_SAVED_SENTENCE` with the record's own refusal: the summary's line, or the dashboard's when the sheet was closed. */
export function recordNotSavedSentence(problem: string): string {
  return ui(RECORD_NOT_SAVED_SENTENCE, { reason: endedSentence(problem) });
}

/** The answer: «Άνοιγμα» is its one action; the first publish comes later from «Τι λείπει» (UXF-02, UXF2-B12-B B1-05). */
export function CreatedSummary({ created, onOpen }: { created: Created; onOpen: () => void }) {
  const photos = photosSentence(created);
  const kept = clientFileNote(created.clientFile);
  return (
    <>
      <p className="admin-dialog-text" role="status" tabIndex={-1} {...{ [AUTOFOCUS]: "" }}>
        {ui("Ο ιστότοπος δημιουργήθηκε.")}
      </p>
      {created.recordProblem ? (
        <p className="admin-dialog-error" role="alert">
          {recordNotSavedSentence(created.recordProblem)}
        </p>
      ) : null}
      <LeftoverList slug={created.done.site.slug} report={created.report} />
      {photos ? <p className="admin-dialog-text">{photos}</p> : null}
      {/* The file's path is for a tooltip only: a full Windows path in the text says nothing the Owner needs (UX-033). */}
      {kept ? (
        <p className="admin-dialog-hint" title={kept.path ?? undefined}>
          {ui(kept.sentence)}
        </p>
      ) : null}
      <p className="admin-dialog-hint">{ui(FIRST_PUBLISH_LATER_SENTENCE)}</p>
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onOpen} title={ui("Άνοιγμα στον επεξεργαστή")}>
          {ui("Άνοιγμα")}
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// The steps

function StepNav({ id, step, onStep }: { id: string; step: ClientStep; onStep: (step: ClientStep) => void }) {
  return (
    <nav className="cp-wizard-steps" aria-label={ui(STEPS_LABEL)}>
      {CLIENT_STEPS.map((label, index) => {
        const number = (index + 1) as ClientStep;
        return (
          <button
            key={label}
            type="button"
            aria-controls={`${id}-step-${number}`}
            aria-current={number === step ? "step" : undefined}
            onClick={() => onStep(number)}
          >
            <span className="cp-wizard-number" aria-hidden="true">
              {number}
            </span>
            {ui(label)}
          </button>
        );
      })}
    </nav>
  );
}

function StepPanel({ id, number, step, children }: { id: string; number: ClientStep; step: ClientStep; children: ReactNode }) {
  return (
    <div id={`${id}-step-${number}`} data-step-panel={number} hidden={number !== step}>
      {children}
    </div>
  );
}

function accountsSummary(accounts: ClientAccounts): string {
  const count = filledAccountCount(accounts);
  if (count === 0) return ui(NO_ACCOUNTS_SENTENCE);
  if (count === 1) return ui(ONE_ACCOUNT_SENTENCE);
  return ui(ACCOUNTS_SENTENCE, { count });
}

function doctorSummary(values: ClientFormValues): string {
  const specialty = SPECIALTY_CHOICES.find((choice) => choice.id === values.specialtyId);
  const specialtyName = specialty ? specialtyLabel(specialty) : values.specialtyOtherEl.trim();
  const parts = [values.nameEl.trim(), specialtyName].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : MISSING_VALUE;
}

/** One line of «Έλεγχος»: a fact, and the step and the control «Αλλαγή» jumps to. */
interface ReviewRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly step: ClientStep;
  readonly targetId: string;
}

function accountChoiceName(accountId: string, accounts: Accounts): string {
  const account = accounts.state === "list" ? accounts.list.find((entry) => entry.id === accountId) : undefined;
  return account ? account.name : accountId;
}

/** Every filled fact, in the order of the steps (the doctor, the practice, the legal details, the photos, the hours, the handover, the logins). */
function reviewRows(id: string, values: ClientFormValues, photoCount: number, accounts: Accounts): ReviewRow[] {
  const factRow = (fact: ReturnType<typeof reviewFacts>[number]): ReviewRow => ({
    key: fact.label,
    label: fact.label,
    value: fact.value,
    step: stepOfField(fact.field),
    targetId: `${id}-${fact.field}`,
  });
  const facts = reviewFacts(values);
  const englishFilled = englishFields(values.specialtyId).filter((field) => values[field].trim() !== "");
  const filledKind = ACCOUNT_KINDS.find((kind) => values.accounts[kind].login.trim() || values.accounts[kind].recovery.trim()) ?? ACCOUNT_KINDS[0];
  const rows: ReviewRow[] = [{ key: "doctor", label: SUMMARY_LABELS.doctor, value: doctorSummary(values), step: 1, targetId: `${id}-nameEl` }];
  rows.push(...facts.filter((fact) => stepOfField(fact.field) === 1).map(factRow));
  if (englishFilled.length > 0) {
    rows.push({ key: "english", label: ENGLISH_GROUP_LABEL, value: filledText(englishFilled.length), step: 1, targetId: `${id}-${englishFilled[0]}` });
  }
  rows.push({
    key: "photos",
    label: SUMMARY_LABELS.photos,
    value: photoCount > 0 ? ui(PHOTOS_SENTENCE, { count: photoCount }) : ui(NO_PHOTOS_SENTENCE),
    step: 1,
    targetId: `${id}-portrait`,
  });
  rows.push({ key: "hours", label: SUMMARY_LABELS.hours, value: ui(values.hours ? HOURS_SET_SENTENCE : HOURS_LATER_SENTENCE), step: 2, targetId: `${id}-hours-first` });
  if (values.accountId) {
    rows.push({ key: "cloudflare", label: "Cloudflare", value: accountChoiceName(values.accountId, accounts), step: 3, targetId: `${id}-accountId` });
  }
  rows.push(...facts.filter((fact) => stepOfField(fact.field) === 3).map(factRow));
  rows.push({ key: "accounts", label: SUMMARY_LABELS.accounts, value: accountsSummary(values.accounts), step: 3, targetId: accountInputId(id, filledKind, "login") });
  return rows;
}

/** «Έλεγχος»: every filled fact in one look, each with «Αλλαγή» to its step and field, before «Δημιουργία». */
function ReviewSummary({ rows, onChange }: { rows: readonly ReviewRow[]; onChange: (step: ClientStep, targetId: string) => void }) {
  return (
    <dl className="cp-client-summary">
      {rows.map((row) => (
        <div key={row.key}>
          <dt>{ui(row.label)}</dt>
          <dd>
            <span>{row.value}</span>
            <button type="button" className="cp-link-button" aria-label={`${ui("Αλλαγή")}: ${ui(row.label)}`} onClick={() => onChange(row.step, row.targetId)}>
              {ui("Αλλαγή")}
            </button>
          </dd>
        </div>
      ))}
    </dl>
  );
}

// ---------------------------------------------------------------------------------------------------------
// The dialog

function useAccounts(open: boolean): Accounts {
  const [accounts, setAccounts] = useState<Accounts>({ state: "loading" });
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    // Without publishing keys the route refuses: the account is then chosen «Αργότερα», at the first publish.
    void accountsRequest().then((result) => {
      if (cancelled) return;
      setAccounts(result.ok && result.value.length > 0 ? { state: "list", list: result.value } : { state: "none" });
    });
    return () => {
      cancelled = true;
    };
  }, [open]);
  return accounts;
}

/** This browser's `localStorage`, `null` where there is none (the server draw) or the browser blocks it. */
function draftStorage(): DraftStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The draft to offer a sheet that opened from `startedFrom`: only in the browser, only a fresh one of the same start. */
function readOfferedDraft(startedFrom: string): ClientSheetDraft | null {
  const storage = draftStorage();
  return storage ? readDraft(storage, new Date(), startedFrom) : null;
}

/** The window's width, `null` where there is no window (the tests' draw). */
function viewportWidth(): number | null {
  return typeof window === "undefined" ? null : window.innerWidth;
}

function DoctorGroup({ context, focusName }: { context: FieldContext; focusName: boolean }) {
  const other = context.values.specialtyId === OTHER_SPECIALTY;
  return (
    <Group legend="Ιατρός">
      {/* «Υποχρεωτικό» is said by the «*» and its hidden word, not again in the hint (UX-020). */}
      <TextField context={context} field="nameEl" label="Όνομα ιατρού" hint="Όπως θα φαίνεται, π.χ. Δρ. Ελένη Ιωαννίδου." autoFocus={focusName} />
      <SelectField context={context} field="specialtyId" label="Ειδικότητα" hint="Γράφει τον τίτλο, τον υπότιτλο του ιατρείου και τα κείμενα για το Google.">
        <option value="">{ui("— Διαλέξτε —")}</option>
        {SPECIALTY_CHOICES.map((specialty) => (
          <option key={specialty.id} value={specialty.id}>
            {specialtyLabel(specialty)}
          </option>
        ))}
        <option value={OTHER_SPECIALTY}>{ui("Άλλη…")}</option>
      </SelectField>
      {other ? <TextField context={context} field="specialtyOtherEl" label="Τίτλος" hint="Η ειδικότητα όπως θα φαίνεται, π.χ. Αγγειοχειρουργός." /> : null}
    </Group>
  );
}

/** The doctor's optional facts, folded (B2-13); the box «Υπηρεσίες» is the one the «Τι λείπει» list asks for later. */
function DoctorMoreGroup({ context }: { context: FieldContext }) {
  return (
    <FoldedGroup legend={DOCTOR_MORE_LABEL} filled={filledFieldCount(context.values, DOCTOR_MORE_FIELDS)} hasProblem={DOCTOR_MORE_FIELDS.some((field) => context.problems[field])}>
      <TextField context={context} field="bioEl" label="Σύντομο βιογραφικό" hint="Δύο-τρεις προτάσεις για τη σελίδα «Ο ιατρός»." rows={3} />
      <TextField context={context} field="registrationNo" label="Αριθμός μητρώου" hint="Του ιατρικού συλλόγου." />
      <TextField context={context} field="associationEl" label="Ιατρικός σύλλογος" hint="Ο σύλλογος του αριθμού μητρώου, π.χ. Ιατρικός Σύλλογος Αθηνών." />
      <TextField
        context={context}
        field="servicesText"
        label="Υπηρεσίες"
        hint="Μία υπηρεσία ανά γραμμή. Αν μείνει κενό, οι υπηρεσίες γράφονται αργότερα στον επεξεργαστή και το «Τι λείπει πριν τη δημοσίευση» τις θυμίζει."
        rows={3}
      />
    </FoldedGroup>
  );
}

/** The practice e-mail's hint; when it still holds the client's contact address it says where it came from (UX-008). */
function emailHint(context: FieldContext): string {
  const fromClient = context.clientEmail !== "" && context.values.email === context.clientEmail;
  return fromClient ? "Από τον πελάτη· ελέγξτε ότι είναι του ιατρείου." : "Του ιατρείου, π.χ. info@iatreio.gr.";
}

function PracticeGroup({ context }: { context: FieldContext }) {
  return (
    <Group legend="Ιατρείο">
      <TextField context={context} field="practiceNameEl" label="Όνομα ιατρείου" hint="Π.χ. Ιατρείο Ιωαννίδου· κενό: το όνομα του ιατρού." />
    </Group>
  );
}

/**
 * The office's address, phones and e-mail, folded (B2-13). No browser autofill here (B7-04): these are the doctor's
 * office details, and a suggestion would write the Owner's own address, phone or postal code into the client's site.
 */
function ContactGroup({ context }: { context: FieldContext }) {
  return (
    <FoldedGroup legend={CONTACT_GROUP_LABEL} filled={filledFieldCount(context.values, CONTACT_FIELDS)} hasProblem={CONTACT_FIELDS.some((field) => context.problems[field])}>
      <TextField context={context} field="street" label="Οδός" hint="Οδός και αριθμός." />
      <TextField context={context} field="zip" label="Ταχυδρομικός κώδικας" />
      <TextField context={context} field="area" label="Περιοχή" hint="Π.χ. Κέντρο." />
      <TextField context={context} field="city" label="Πόλη" hint="Π.χ. Θεσσαλονίκη." />
      <TextField context={context} field="phone" label="Τηλέφωνο" type="tel" />
      <TextField context={context} field="mobile" label="Κινητό" type="tel" hint="Για WhatsApp και Viber." />
      <TextField context={context} field="email" label="Email" type="email" hint={emailHint(context)} />
    </FoldedGroup>
  );
}

/** The «(EN)» twins of the doctor's and the practice's fields: folded, since the Greek ones are what a site cannot do without. */
function EnglishGroup({ context }: { context: FieldContext }) {
  const fields = englishFields(context.values.specialtyId);
  return (
    <FoldedGroup legend={ENGLISH_GROUP_LABEL} filled={filledFieldCount(context.values, fields)} hasProblem={fields.some((field) => context.problems[field])}>
      <TextField context={context} field="nameEn" label="Όνομα ιατρού (EN)" hint="Για την αγγλική έκδοση, π.χ. Dr. Eleni Ioannidou." />
      {context.values.specialtyId === OTHER_SPECIALTY ? <TextField context={context} field="specialtyOtherEn" label="Τίτλος ειδικότητας (EN)" hint="π.χ. Vascular Surgeon." /> : null}
      <TextField context={context} field="bioEn" label="Σύντομο βιογραφικό (EN)" hint="Το ίδιο στα αγγλικά." rows={3} />
      <TextField context={context} field="associationEn" label="Ιατρικός σύλλογος (EN)" hint="π.χ. Athens Medical Association." />
      <TextField context={context} field="practiceNameEn" label="Όνομα ιατρείου (EN)" hint="Π.χ. Ioannidou Medical Office." />
      <TextField context={context} field="areaEn" label="Περιοχή (EN)" hint="Π.χ. Kentro." />
      <TextField context={context} field="cityEn" label="Πόλη (EN)" hint="Π.χ. Thessaloniki." />
    </FoldedGroup>
  );
}

function LegalGroup({ context }: { context: FieldContext }) {
  return (
    <FoldedGroup legend="Νομικά" filled={filledFieldCount(context.values, LEGAL_FIELDS)} hasProblem={LEGAL_FIELDS.some((field) => context.problems[field])}>
      <TextField context={context} field="legalName" label="Επωνυμία" hint="Όπως στην εφορία. Ζητείται πριν ανοίξει ο ιστότοπος στις μηχανές αναζήτησης." />
      <TextField context={context} field="vatNumber" label="ΑΦΜ" hint="9 ψηφία." />
      <TextField context={context} field="doy" label="ΔΟΥ" hint="Π.χ. ΔΟΥ Καλαμαριάς." />
      <TextField context={context} field="gemi" label="ΓΕΜΗ" hint="Αριθμός ΓΕΜΗ, αν υπάρχει." />
      <TextField context={context} field="registeredAddress" label="Έδρα" hint="Η έδρα, όπως στην εφορία. Κενή: δεν εμφανίζεται στο υποσέλιδο." />
    </FoldedGroup>
  );
}

/** The week of «Ωράριο»: the shared picker (a usual schedule, «Δικό μου ωράριο…» or «Αργότερα»). */
function HoursGroup({ context, hours, setHours }: { context: FieldContext; hours: HoursDay[] | null; setHours: (hours: HoursDay[] | null) => void }) {
  return (
    <Group legend="Ωράριο">
      <div className="cp-client-wide admin-dialog-field">
        <p id={`${context.id}-hours-hint`} className="admin-dialog-hint">
          {ui("Διαλέξτε ένα συνηθισμένο ωράριο ή «Δικό μου ωράριο…». Με το «Αργότερα» μένει το ωράριο του παραδείγματος και ρυθμίζεται στον επεξεργαστή.")}
        </p>
        {/* The drop-down takes the focus when «Αλλαγή» of «Έλεγχος» jumps here. */}
        <HoursForm
          value={hours ?? daysOfSchedule(HOURS_SCHEDULES[0])}
          onChange={setHours}
          later={{ chosen: hours === null, choose: () => setHours(null) }}
          selectId={`${context.id}-hours-first`}
          inputClass="admin-dialog-input"
          buttonClass="admin-dialog-button"
          undoHint={false}
        />
        <FieldNotes context={context} field="hours" />
      </div>
    </Group>
  );
}

function accountMissing(accountId: string, accounts: Accounts): boolean {
  if (!accountId || accounts.state === "loading") return false;
  return accounts.state === "none" || !accounts.list.some((account) => account.id === accountId);
}

/** What «Επιλογή αρχείου…» answered: the file's problems, or the name of the file that filled the form. */
type LoadedFile =
  | { state: "none" }
  | { state: "unreadable" }
  | { state: "problems"; problems: readonly PresetProblem[] }
  | { state: "loaded"; fileName: string; keptSomething: boolean };

export function LoadFromFile({ id, loaded, onPick, autoFocus = false }: { id: string; loaded: LoadedFile; onPick: (file: File) => void; autoFocus?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Emptied, so picking the same file again (after fixing it) loads it again.
    event.target.value = "";
    if (file) onPick(file);
  };
  const loadedText = loaded.state === "loaded" ? ui("Η φόρμα συμπληρώθηκε από το «{file}».", { file: loaded.fileName }) : "";
  const keptText = loaded.state === "loaded" && loaded.keptSomething ? ` ${ui(KEPT_NOTE)}` : "";
  return (
    <div className="admin-dialog-field">
      <div>
        <button
          type="button"
          className="admin-dialog-button"
          aria-describedby={`${id}-load-hint`}
          onClick={() => input.current?.click()}
          {...(autoFocus ? { [AUTOFOCUS]: "" } : {})}
        >
          {ui(LOAD_FILE_LABEL)}
        </button>
        <input ref={input} type="file" accept={DATA_FILE_ACCEPT} hidden tabIndex={-1} onChange={pick} />
      </div>
      <p id={`${id}-load-hint`} className="admin-dialog-hint">
        {ui(LOAD_FILE_HINT)}
      </p>
      <ProblemList problems={loaded.state === "problems" ? loaded.problems : []} />
      {/* Not a problem of the file's contents: no «…έχει ένα λάθος…» heading above it. */}
      {loaded.state === "unreadable" ? (
        <p role="alert" className="admin-dialog-error">
          {ui(FILE_UNREADABLE)}
        </p>
      ) : null}
      <p role="status" className="admin-dialog-hint">
        {loadedText}
        {keptText}
      </p>
    </div>
  );
}

/** `heldAccountId`: the account the form opened with or a loaded file named, not the live choice, so picking «Αργότερα» does not remove the select being used. */
function HandoverGroup({ context, accounts, heldAccountId }: { context: FieldContext; accounts: Accounts; heldAccountId: string }) {
  const offeredId = offeredAccountId(context.values.accountId, heldAccountId);
  return (
    <Group legend="Παράδοση">
      {cloudflareChoiceShown(accounts.state, heldAccountId) ? (
        <SelectField
          context={context}
          field="accountId"
          label="Cloudflare"
          hint={accounts.state === "list" ? "Ο λογαριασμός Cloudflare του ιατρού." : NO_KEYS_SENTENCE}
        >
          <option value="">{accounts.state === "loading" ? ui("Φόρτωση…") : ui(LATER)}</option>
          {accounts.state === "list"
            ? accounts.list.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))
            : null}
          {/* An account a loaded file names but the list lacks: shown as its id, so the choice is never hidden. */}
          {accountMissing(offeredId, accounts) ? <option value={offeredId}>{offeredId}</option> : null}
        </SelectField>
      ) : (
        // Without keys «Αργότερα» is the only choice: the sentence alone, no select of one option (UX-034).
        <div className="admin-dialog-field">
          <p className="admin-dialog-hint">
            <strong>{ui("Cloudflare")}:</strong> {ui(NO_KEYS_SENTENCE)}
          </p>
        </div>
      )}
      <TextField context={context} field="domain" label="Τομέας" hint="Ο τομέας που θα αγοράσει, π.χ. iatreio-ioannidou.gr (χωρίς https://)." />
    </Group>
  );
}

/** «Λογαριασμοί»: what «Πακέτο παράδοσης» names for each of the Doctor's accounts (never a password). */
function AccountsGroup({ context, accounts, setAccounts }: { context: FieldContext; accounts: ClientAccounts; setAccounts: (accounts: ClientAccounts) => void }) {
  const problem = context.problems.accounts;
  return (
    <Group legend="Λογαριασμοί">
      <p className="admin-dialog-hint cp-client-wide">{ui(ACCOUNTS_LATER_SENTENCE)}</p>
      <AccountsFields
        idPrefix={context.id}
        value={accounts}
        classes={DIALOG_ACCOUNT_CLASSES}
        problem={problem ? ui(problem) : null}
        onLeave={() => context.leave("accounts")}
        onChange={setAccounts}
      />
    </Group>
  );
}

function PhotosGroup({
  id,
  files,
  setFiles,
  problem,
  wrongPhotos,
}: {
  id: string;
  files: PickedFiles;
  setFiles: (files: PickedFiles) => void;
  /** Already in the interface language (`photosProblemOf`). */
  problem: string | null;
  wrongPhotos: readonly string[];
}) {
  const problemId = `${id}-photos-problem`;
  // A too-big file is not named: every picker is marked then; a file that is not a photo marks its own picker.
  const marked = (picked: readonly (File | null)[]) =>
    problem && (wrongPhotos.length === 0 || picked.some((file) => file !== null && wrongPhotos.includes(file.name))) ? problemId : undefined;
  return (
    <FoldedGroup legend="Φωτογραφίες" filled={pickedList(files).length} hasProblem={problem !== null}>
      <FileField
        id={`${id}-portrait`}
        label="Πορτρέτο"
        hint="Μπαίνει στην αρχική και στη σελίδα «Ο ιατρός»."
        problemId={marked([files.portrait])}
        onPick={(picked) => setFiles({ ...files, portrait: picked[0] ?? null })}
      />
      <FileField id={`${id}-logo`} label="Λογότυπο" hint="PNG, JPG ή WebP." problemId={marked([files.logo])} onPick={(picked) => setFiles({ ...files, logo: picked[0] ?? null })} />
      <FileField
        id={`${id}-photos`}
        label="Άλλες"
        hint="Του χώρου κ.λπ.· μπαίνουν στα «Πολυμέσα», έτοιμες να τοποθετηθούν."
        multiple
        problemId={marked(files.photos)}
        onPick={(picked) => setFiles({ ...files, photos: picked })}
      />
      {problem ? (
        <p id={problemId} className="admin-dialog-error">
          {problem}
        </p>
      ) : null}
    </FoldedGroup>
  );
}

interface ClientSiteDialogProps {
  open: boolean;
  sites: readonly SiteSummary[];
  /** The form as it opens: empty, or filled from a «Πελάτες» record (`clientFormFromRecord`). */
  initialValues?: ClientFormValues;
  onCancel: () => void;
  onCreated: (created: PresetCreated) => void;
  /**
   * The site exists (before the photos go up and before any choice in the answer), with the values typed here: the
   * dashboard makes or links the client's «Πελάτες» record from them (RS-UX-FIX-01). Answers the record's refusal
   * (`null` when it was saved); the sheet says it under «Ο ιστότοπος δημιουργήθηκε.» (UXF3-C14-N).
   */
  onSiteCreated?: (site: SiteMeta, values: ClientFormValues, clientFile: string | null | undefined, notes: string) => Promise<string | null>;
  /** The record was refused but the sheet was closed meanwhile, so no summary says it: the dashboard does (UXF3-C14-N review). */
  onRecordProblemUnshown?: (sentence: string) => void;
  /** «Από αρχείο…» opens the sheet at its file row: that button takes the focus, not the doctor's name (UXF-11). */
  focusFileRow?: boolean;
  /** The sheet closed with what was typed kept as a draft: the dashboard says so (`DRAFT_KEPT_SENTENCE`), since the sheet is gone. */
  onDraftKept?: () => void;
}

const subscribeNothing = () => () => {};

/**
 * The sheet is drawn only in the browser, after hydration: it reads the saved draft and the window's width, which the
 * server cannot, so a sheet drawn on the server (`?new=client&from=<id>`) would hydrate into other markup, and a phone
 * would keep the server's autofocus (UXF-01).
 */
export function ClientSiteDialog(props: ClientSiteDialogProps) {
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  if (!hydrated) return null;
  return <ClientSiteSheet {...props} />;
}

/** The sheet itself: `ClientSiteDialog` once hydrated (the tests draw it directly). */
export function ClientSiteSheet({ open, sites, initialValues = EMPTY_CLIENT_FORM, onCancel, onCreated, onSiteCreated, onRecordProblemUnshown, focusFileRow = false, onDraftKept }: ClientSiteDialogProps) {
  const id = useId();
  const taken = new Set(sites.map((site) => site.slug));
  const [values, setValues] = useState<ClientFormValues>(initialValues);
  /** The Cloudflare account the form opened with or a loaded file named: while it is set, the choice box stays even without keys. */
  const [heldAccountId, setHeldAccountId] = useState(initialValues.accountId);
  /** A loaded file's parts the form cannot show (`keptFromFile`), added back to the file at «Δημιουργία». */
  const [kept, setKept] = useState<Record<string, unknown>>({});
  const [loaded, setLoaded] = useState<LoadedFile>({ state: "none" });
  /** A quick-start file picked at the file row: the import dialog opens on it. */
  const [importFile, setImportFile] = useState<File | null>(null);
  /** The loaded legacy intake file's own note: kept in the new client's record «Σημειώσεις», as the old import page kept it. */
  const [recordNotes, setRecordNotes] = useState("");
  const [files, setFiles] = useState<PickedFiles>({ portrait: null, logo: null, photos: [] });
  /** Picked files that are not photos (read from their first bytes after each pick). */
  const [wrongPhotos, setWrongPhotos] = useState<readonly string[]>([]);
  const [siteName, setSiteName] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  /** Which problems are on show: a field's once it was left, every field's after «Δημιουργία» was pressed. */
  // A form opened from a record with a city and no street shows the missing street at once, on step 1, not after «Δημιουργία».
  const streetMissingAtStart = initialValues.city.trim() !== "" && initialValues.street.trim() === "";
  // A field is «left» only after it was typed in: the name the sheet focuses by itself must not turn red on a blur (UXF-01).
  const shown = useShownFields<ClientFormField | "siteName" | "folder">(streetMissingAtStart ? ["street"] : [], { onlyAfterTyping: true });
  /** Counts the refused «Δημιουργία» presses: each one moves the focus to the first field with a problem. */
  const [refusals, setRefusals] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const accounts = useAccounts(open);
  const [step, setStep] = useState<ClientStep>(FIRST_STEP);
  /** The id of the control «Αλλαγή» of «Έλεγχος» asked the focus for; `jumps` counts the asks, so the effect runs once its step is on show. */
  const jumpTarget = useRef<string | null>(null);
  const [jumps, setJumps] = useState(0);
  /** The form's id: the sheet's buttons sit in its footer, outside the form, and name it (`form`). */
  const formId = `${id}-client-form`;

  const { announce } = useAnnouncer();
  const nextButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  /** The footer button that takes the focus once the new step is drawn; null when the pressed control stays. */
  const focusAfterStep = useRef<"next" | "create" | null>(null);

  /** A step change by «Επόμενο», «Πίσω», the step bar or Enter: the step's name is said (a reader hears nothing else change). */
  const goToStep = (next: ClientStep) => {
    setStep(next);
    announce(ui(CLIENT_STEPS[next - 1]));
  };

  /** «Επόμενο» and Enter: the last step has no «Επόμενο», so «Δημιουργία ιστότοπου» takes the focus. */
  const goForward = () => {
    const next = nextStep(step);
    if (next === LAST_STEP) focusAfterStep.current = "create";
    goToStep(next);
  };

  /** «Πίσω»: the first step has no «Πίσω», so «Επόμενο» takes the focus. */
  const goBack = () => {
    const previous = previousStep(step);
    if (previous === FIRST_STEP) focusAfterStep.current = "next";
    goToStep(previous);
  };

  // The pressed button is removed on those steps, and the focus fell to the page (AUD-12-f-003): it moves after the draw.
  useEffect(() => {
    const target = focusAfterStep.current;
    focusAfterStep.current = null;
    if (target === "create") createButton.current?.focus();
    if (target === "next") nextButton.current?.focus();
  }, [step]);

  const jumpTo = (nextStepNumber: ClientStep, targetId: string) => {
    jumpTarget.current = targetId;
    setStep(nextStepNumber);
    setJumps((count) => count + 1);
  };

  // After a refused «Δημιουργία», the first field with a problem (in the form's order) takes the focus: on the step
  // the refusal went back to, the only one on show.
  useEffect(() => {
    if (refusals === 0) return;
    // A group the Owner closed is opened first: its own state cannot reopen it while the problem keeps its prop true.
    revealAndFocus(form.current?.querySelector<HTMLElement>('[data-step-panel]:not([hidden]) [aria-invalid="true"]'));
  }, [refusals]);

  // A new step starts at the top of the form itself, not of the sheet: the quick-start panel above the form would
  // otherwise take the step's place. The first draw is not a step change: the sheet opens on the panel.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    form.current?.scrollIntoView({ block: "start" });
  }, [step]);

  // «Αλλαγή» of «Έλεγχος»: once its step is on show, the folded group around the field opens and the field takes the focus.
  useEffect(() => {
    if (!jumpTarget.current) return;
    revealAndFocus(document.getElementById(jumpTarget.current));
    jumpTarget.current = null;
  }, [jumps]);

  // Each pick is read at once, so a file that is not a photo is named before «Δημιουργία».
  useEffect(() => {
    let cancelled = false;
    void notPhotos(files).then((names) => {
      if (!cancelled) setWrongPhotos(names);
    });
    return () => {
      cancelled = true;
    };
  }, [files]);
  const guard = useRequestGuard(onCancel);

  // ---- The draft (UXF-01): what was typed is kept in this browser and offered again when the sheet opens.
  const startedFrom = draftStart(initialValues);
  const [offeredDraft, setOfferedDraft] = useState<ClientSheetDraft | null>(() => readOfferedDraft(startedFrom));
  /** The photo names a restored draft held: the files themselves cannot be kept, so the sheet asks for them again. */
  const [lostPhotoNames, setLostPhotoNames] = useState<readonly string[]>([]);
  const [confirmClose, setConfirmClose] = useState(false);
  /** Set once the site exists: no draft is written after that, even by a save that was already waiting. */
  const draftFinished = useRef(false);
  /** A site was made through the file fold's import (one file or a folder): the sheet's work is done, as after «Δημιουργία». */
  const [madeByImport, setMadeByImport] = useState(false);
  const typedSomething = hasTypedValue(values, initialValues, { loadedFile: loaded.state === "loaded", pickedPhotos: pickedList(files).length });
  const snapshotDraft = useCallback(
    (): ClientSheetDraft =>
      buildDraft({
        now: new Date(),
        startedFrom,
        step,
        values,
        siteName,
        folder,
        kept,
        loadedFileName: loaded.state === "loaded" ? loaded.fileName : null,
        photoNames: pickedList(files).map((file) => file.name),
      }),
    [startedFrom, step, values, siteName, folder, kept, loaded, files],
  );

  // The offer stays on screen, and holds the focus, until it is answered: typing does not answer it, and nothing is
  // written over the offered draft before then (the questions promise the work is kept).
  const draftOffer = offeredDraft;
  const mayWriteDraft = draftMayBeWritten({ typedSomething, created: Boolean(created) || madeByImport, offered: draftOffer !== null });

  /** Writes the draft now; `false` when it was not kept (nothing to keep, an offer unanswered, or the browser refuses storage). */
  const saveDraftNow = (): boolean => {
    const storage = draftStorage();
    if (!storage || !mayWriteDraft || draftFinished.current) return false;
    return writeDraft(storage, snapshotDraft());
  };

  useEffect(() => {
    if (!mayWriteDraft) return;
    const timer = setTimeout(() => {
      const storage = draftStorage();
      if (storage && !draftFinished.current) writeDraft(storage, snapshotDraft());
    }, DRAFT_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [mayWriteDraft, snapshotDraft]);

  /** The answered offer button disappears with its focus: the name field on wide screens, the sheet itself on phones. */
  const focusAfterOffer = () => {
    requestAnimationFrame(() => {
      const target = nameAutoFocusShown(viewportWidth()) ? document.getElementById(`${id}-nameEl`) : form.current;
      target?.focus();
    });
  };

  const continueFromDraft = () => {
    if (!draftOffer) return;
    setValues(draftOffer.values);
    setHeldAccountId(draftOffer.values.accountId);
    setKept(draftOffer.kept);
    setSiteName(draftOffer.siteName);
    setFolder(draftOffer.folder);
    setStep(draftOffer.step);
    setLoaded(draftOffer.loadedFileName ? { state: "loaded", fileName: draftOffer.loadedFileName, keptSomething: Object.keys(draftOffer.kept).length > 0 } : { state: "none" });
    setLostPhotoNames(draftOffer.photoNames);
    shown.reset();
    setOfferedDraft(null);
    focusAfterOffer();
  };

  /**
   * A site made through the file door of the import dialog: this sheet's draft is done, as after «Δημιουργία», and no save brings it back (UXF2-B12-C, B2-27).
   * After a folder of files the sheet stays open: closing it then neither keeps a draft nor asks.
   */
  const clearDraftAfterImport = () => {
    draftFinished.current = true;
    setMadeByImport(true);
    const storage = draftStorage();
    if (storage) clearDraft(storage, startedFrom);
  };

  const startEmpty = () => {
    const storage = draftStorage();
    if (storage) clearDraft(storage, startedFrom);
    setOfferedDraft(null);
    focusAfterOffer();
  };

  /**
   * Esc, the X and «Άκυρο»: with anything typed the draft is written now (not after its 500 ms wait) and the sheet closes,
   * saying it was kept (B2-19); only when nothing could be kept (the browser refuses storage, an unanswered offer) it asks
   * first, so a slip of a key never loses the work.
   */
  const requestClose = () => {
    const answer = closeAnswer(typedSomething && !created && !madeByImport && !guard.busy, saveDraftNow);
    if (answer === "ask") {
      setConfirmClose(true);
      return;
    }
    guard.close();
    if (answer === "kept") onDraftKept?.();
  };

  /** «Κλείσιμο» of the question, or a close the browser forced (the sheet is already shut): the draft is written now, then the sheet closes. */
  const closeKeepingDraft = () => {
    const kept = saveDraftNow();
    setConfirmClose(false);
    guard.close();
    if (kept) onDraftKept?.();
  };

  // The site's name and folder follow the practice's or the doctor's name until either is changed by hand; the name
  // is one line (a pasted or loaded name may hold line breaks, which the server refuses).
  const name = oneLine(siteName ?? (values.practiceNameEl.trim() || values.nameEl.trim()));
  // A folder typed by hand is made into one, not refused (UXF2-B12-K): «Bad Name!» is checked and sent as `bad-name`.
  const folderDraft = folder ?? derivedFolderName(name, taken);
  const typedFolder = useTypedFolder(folderDraft, setFolder);
  const folderName = typedFolder.folder;
  const folderRefused = folderProblem(folderName, taken) !== null;
  const folderNotice = typedFolder.line(folderRefused);
  const site = { displayName: name, slug: folderName };
  const allProblems = clientFormProblems(values, site);
  const problems = onlyShown(allProblems, shown.isShown);
  const warnings = onlyShown(clientFormWarnings(values), shown.isShown);
  const nameError = shown.isShown("siteName") ? nameProblem(name) : null;
  const nameNotice = nameError ? null : duplicateNameNotice(name, sites.map((listed) => listed.displayName));
  useSaidWhenShown(nameNotice);
  const folderError = shown.isShown("folder") ? folderProblem(folderName, taken) : null;
  const photosProblem = photosProblemOf(files, wrongPhotos);
  const onLastStep = step === LAST_STEP;
  const context: FieldContext = {
    id,
    values,
    problems,
    warnings,
    required: requiredClientFields(values.specialtyId),
    clientEmail: initialValues.email,
    set: (field, value) => {
      shown.type(field);
      setValues((current) => withTypedText(current, field, value));
    },
    leave: shown.leave,
  };

  /** «Επιλογή αρχείου…»: a valid client file replaces the form's values (and the site's name and folder). */
  const loadFile = async (picked: File) => {
    // Every format but .json is a quick-start file: the import dialog reads it (Word, Excel, CSV, a .zip, …).
    if (!isClientJsonName(picked.name)) {
      setImportFile(picked);
      return;
    }
    const pickedText = await readPickedFileText(picked);
    if (pickedText === null) {
      setLoaded({ state: "unreadable" });
      return;
    }
    const reading = readClientFileText(pickedText);
    if (reading.kind === "quickstart") {
      setImportFile(picked);
      return;
    }
    // The legacy intake JSON is read as the client file it maps to.
    const text = reading.text;
    const result = parseClientPresetText(text);
    if (!result.ok) {
      setLoaded({ state: "problems", problems: result.problems });
      return;
    }
    const next = clientFormFromPreset(result.preset);
    const nextKept = keptFromFile(JSON.parse(text));
    const nextName = presetSiteName(result.preset);
    setValues(next);
    setHeldAccountId(next.accountId);
    setKept(nextKept);
    setRecordNotes(reading.kind === "intake" ? reading.notes : "");
    setSiteName(nextName || null);
    setFolder(nextName ? presetFolderName(result.preset, nextName, taken) : null);
    shown.reset();
    setError(null);
    setLoaded({ state: "loaded", fileName: picked.name, keptSomething: Object.keys(nextKept).length > 0 });
  };

  /** The fields with a problem now, for the step a refused «Δημιουργία» goes back to (`firstProblemStep`). */
  const problemFields = (wrongNow: readonly string[]): ClientWizardField[] => {
    const fields: ClientWizardField[] = Object.keys(clientFormProblems(values, site)) as ClientFormField[];
    if (photosProblemOf(files, wrongNow)) fields.push("photos");
    if (nameProblem(name)) fields.push("siteName");
    if (folderProblem(folderName, taken)) fields.push("folder");
    return fields;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (guard.busy) return;
    // Enter in a field of an earlier step moves on, as «Επόμενο» does: only the last step creates the site.
    if (step !== LAST_STEP) {
      goForward();
      return;
    }
    shown.submit();
    setError(null);
    // Read again here: «Δημιουργία» may come before the check of the last pick has answered.
    const wrongNow = await notPhotos(files);
    setWrongPhotos(wrongNow);
    const refusedStep = firstProblemStep(problemFields(wrongNow));
    if (refusedStep !== null) {
      setStep(refusedStep);
      setRefusals((count) => count + 1);
      return;
    }
    // A second press while the photos were read: only the first one creates the site.
    if (guard.busy) return;
    const { names, uploads } = plannedUploads(files);
    const file = withKeptParts(clientFileFromForm({ ...values, portrait: names.portrait ?? "", logo: names.logo ?? "" }, site), kept);
    const preset = parseClientPreset(file);
    // The form's own checks passed, so this only happens when they and the reader disagree: say it, never return silently.
    if (!preset.ok) {
      const [first] = preset.problems;
      const refusedStep = stepOfPresetPath(first.field);
      if (refusedStep !== null) setStep(refusedStep);
      setError(first.message);
      return;
    }
    guard.start();
    const result = await createSiteRequest({ slug: folderName, displayName: name.trim(), source: { kind: "preset", preset: file, origin: WIZARD_ORIGIN }, saveClientFile: true });
    if (!result.ok) {
      if (guard.finish()) setError(result.message);
      return;
    }
    // The site exists: its draft is done, and a save still waiting must not bring it back.
    draftFinished.current = true;
    const storage = draftStorage();
    if (storage) clearDraft(storage, startedFrom);
    // Told even when the dialog was closed meanwhile: the site is on disk either way.
    const recordRefusal = onSiteCreated?.(result.value.site, values, result.value.clientFile, recordNotes);
    // The photos go up even when the dialog was closed meanwhile: the site already names the portrait and the logo.
    const failedUploads = await uploadPhotos(result.value.site.slug, uploads);
    const recordProblem = (await recordRefusal) ?? null;
    if (!guard.finish()) {
      // Closed meanwhile: no summary is drawn, so the refusal is said on the dashboard instead.
      if (recordProblem) onRecordProblemUnshown?.(recordNotSavedSentence(recordProblem));
      return;
    }
    const report = result.value.preset ?? { unfilled: [], leftovers: [], photosCopied: 0, photosSkipped: 0, photosFolderFound: null };
    const done = { site: result.value.site, url: result.value.url, preset: preset.preset };
    setCreated({
      done,
      report,
      clientFile: result.value.clientFile,
      uploaded: uploads.length - failedUploads.length,
      failedUploads,
      recordProblem,
    });
  };

  const footer = (
    <ClientSiteSheetFooter
      guard={guard}
      step={step}
      onLastStep={onLastStep}
      formId={formId}
      createButton={createButton}
      nextButton={nextButton}
      requestClose={requestClose}
      goBack={goBack}
      goForward={goForward}
    />
  );

  return (
    <>
      <Dialog
        open={open}
        lightDismiss
        title={CLIENT_DIALOG_TITLE}
        description={created ? undefined : CLIENT_SHEET_DESCRIPTION}
        onClose={requestClose}
        onForcedClose={closeKeepingDraft}
        wide
        placement="side"
        footer={created ? undefined : footer}
      >
        <style href="cp-client-dialog" precedence="default">
          {CLIENT_DIALOG_STYLES}
        </style>
        {created ? (
          <CreatedSummary created={created} onOpen={() => onCreated({ ...created.done, next: "open" })} />
        ) : (
          <>
            {draftOffer ? <ClientSiteSheetDraftOffer draftOffer={draftOffer} onContinue={continueFromDraft} onStartEmpty={startEmpty} /> : null}
            {/* Beside the file row, on the first step only: the panel holds the blank template and the other formats. */}
            {step === FIRST_STEP ? (
              <details className="cp-file-details">
                <summary aria-describedby={`${id}-load-hint`}>{ui(FILE_FOLD_LABEL)}</summary>
                <QuickstartPanel />
              </details>
            ) : null}
            {importFile ? <QuickstartImportDialog open sites={sites} initialFile={importFile} onClose={() => setImportFile(null)} onCreated={clearDraftAfterImport} /> : null}
            <form ref={form} id={formId} tabIndex={-1} onSubmit={submit} noValidate>
              {lostPhotoNames.length > 0 && pickedList(files).length === 0 ? <ClientSiteSheetLostPhotos names={lostPhotoNames} /> : null}
              <StepNav id={id} step={step} onStep={goToStep} />
              <StepPanel id={id} number={1} step={step}>
                <RequiredLegend />
                <LoadFromFile id={id} loaded={loaded} onPick={(picked) => void loadFile(picked)} autoFocus={focusFileRow && !draftOffer} />
                <DoctorGroup context={context} focusName={nameAutoFocusShown(viewportWidth()) && !draftOffer && !focusFileRow} />
                <DoctorMoreGroup context={context} />
                <PracticeGroup context={context} />
                <ContactGroup context={context} />
                <EnglishGroup context={context} />
                <LegalGroup context={context} />
                <PhotosGroup id={id} files={files} setFiles={setFiles} problem={photosProblem} wrongPhotos={wrongPhotos} />
              </StepPanel>
              <StepPanel id={id} number={2} step={step}>
                <HoursGroup context={context} hours={values.hours} setHours={(hours) => setValues((current) => ({ ...current, hours }))} />
              </StepPanel>
              <StepPanel id={id} number={3} step={step}>
                <HandoverGroup context={context} accounts={accounts} heldAccountId={heldAccountId} />
                <AccountsGroup
                  context={context}
                  accounts={values.accounts}
                  setAccounts={(next) => {
                    shown.type("accounts");
                    setValues((current) => ({ ...current, accounts: next }));
                  }}
                />
              </StepPanel>
              <StepPanel id={id} number={4} step={step}>
                <ReviewSummary rows={reviewRows(id, values, pickedList(files).length, accounts)} onChange={jumpTo} />
                <ClientSiteSheetSiteGroup>
                  <ClientSiteSheetNameField
                    id={id}
                    name={name}
                    error={nameError}
                    notice={nameNotice}
                    onBlur={() => shown.leave("siteName")}
                    onChange={(event) => {
                      shown.type("siteName");
                      setSiteName(oneLine(event.target.value));
                    }}
                  />
                  <ClientSiteSheetFolderField
                    id={id}
                    value={folderDraft}
                    error={folderError}
                    notice={folderNotice}
                    onBlur={() => {
                      shown.leave("folder");
                      typedFolder.leave(folderRefused);
                    }}
                    onChange={(event) => {
                      shown.type("folder");
                      // Kept as typed (a space too): `typedFolder` makes the folder name of it, and leaving the field writes it back.
                      setFolder(event.target.value);
                      // A folder typed by hand: the site's name stops following the doctor's name too.
                      if (siteName === null) setSiteName(name);
                    }}
                  />
                </ClientSiteSheetSiteGroup>
              </StepPanel>
              <ClientSiteSheetAlerts
                showProblems={shown.submitted && (Object.keys(allProblems).length > 0 || Boolean(nameError) || Boolean(folderError) || Boolean(photosProblem))}
                error={error}
              />
              {/* No reload offer: the photos go up from this page after the site is made. */}
              <SlowRequestNote busy={guard.busy} offerReload={false} />
            </form>
          </>
        )}
      </Dialog>
      {/* Asked only when no draft could be kept. «Συνέχεια επεξεργασίας» is the default focus (the «destructive» look gives it): a stray Enter keeps the work on screen. */}
      <ConfirmDialog
        open={confirmClose}
        title="Κλείσιμο χωρίς αποθήκευση;"
        message="Όσα γράψατε θα χαθούν."
        confirmLabel="Κλείσιμο"
        cancelLabel="Συνέχεια επεξεργασίας"
        destructive
        onConfirm={closeKeepingDraft}
        onCancel={() => setConfirmClose(false)}
      />
    </>
  );
}

const CLIENT_DIALOG_STYLES = `
.cp-client-group { min-width: 0; margin: 0 0 1rem; padding: 0.75rem 0.9rem 0.25rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-client-group legend { padding: 0 0.3rem; font-weight: 600; }
.cp-client-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0 1rem; }
.cp-client-warning { margin: 0.25rem 0 0; font-size: 0.85rem; color: ${P.ink}; }
.cp-client-warning::before { content: "⚠ "; }
.cp-client-wide { grid-column: 1 / -1; }
.cp-file-details { margin: 0 0 1rem; }
.cp-file-details summary { min-height: 44px; padding-block: 0.6rem; cursor: pointer; font-weight: 600; }
.cp-draft-offer { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0 0 1rem; }
.cp-wizard-steps { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0 1rem; }
.cp-wizard-steps button { display: inline-flex; align-items: center; gap: 0.5rem; padding: 0.3rem 0.75rem 0.3rem 0.35rem; border: 1px solid ${P.control}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; font: inherit; cursor: pointer; }
.cp-wizard-steps button[aria-current="step"] { border-color: ${P.accent}; font-weight: 600; }
.cp-wizard-number { display: grid; place-items: center; width: 1.5rem; height: 1.5rem; border-radius: 50%; background: ${P.hairline}; font-size: 0.8rem; font-weight: 700; }
.cp-wizard-steps button[aria-current="step"] .cp-wizard-number { background: ${P.accent}; color: ${P.onAccent}; }
.cp-client-summary { display: grid; gap: 0.4rem; margin: 0 0 1rem; padding: 0.75rem 0.9rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-client-summary div { display: grid; grid-template-columns: minmax(7rem, auto) 1fr; gap: 0.75rem; }
.cp-client-summary dt { color: ${P.muted}; }
.cp-client-summary dd { margin: 0; display: flex; justify-content: space-between; gap: 0.75rem; font-weight: 600; overflow-wrap: anywhere; }
.cp-client-summary dd .cp-link-button { flex: none; font-weight: 400; }
.cp-client-fold { min-width: 0; margin: 0 0 1rem; padding: 0.6rem 0.9rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-client-fold[open] { padding-bottom: 0.25rem; }
.cp-client-fold summary { cursor: pointer; font-weight: 600; }
.cp-client-fold[open] summary { margin-bottom: 0.75rem; }
.cp-client-fold-count { margin-inline-start: 0.4rem; font-weight: 400; color: ${P.muted}; }
.cp-link-button { font: inherit; padding: 0; border: 0; background: none; color: ${P.accentInk}; text-decoration: underline; cursor: pointer; }
`;
