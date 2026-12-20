"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode, type RefObject } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { Spinner } from "@/app/admin/ui-kit/spinner";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { ui, uiLanguage } from "@/lib/ui-text";
import { isClientSheetFile } from "../lib/client-file-kind";
import { FOLDER_NAME_HINT } from "../lib/client-wizard-copy";
import { duplicateNameNotice, folderProblem, nameProblem } from "../lib/dashboard-copy";
import {
  arrangeUpload,
  BATCH_CHECK_BUTTON,
  CANNOT_IMPORT,
  DATA_FILE_ACCEPT,
  DEFAULT_FORMAT,
  DESIGN_TICK_HINT,
  DESIGN_TICK_LABEL,
  folderExistsProblem,
  FOLDER_IMPORT_DESCRIPTION,
  FOLDER_IMPORT_DIALOG_TITLE,
  answerIsCurrent,
  startAutoCheck,
  FORMAT_CHOICES,
  FORMAT_LABEL,
  formatLabel,
  formatSize,
  noDataFileSentence,
  PHOTO_ACCEPT,
  problemLine,
  REFUSAL_TEMPLATE_BUTTON,
  refusalHelp,
  refusals,
  severityWord,
  summaryRows,
  templateSavedSentence,
  uploadReady,
  warningsOf,
  type ArrangedUpload,
  type ChosenFiles,
} from "../lib/quickstart-copy";
import { batchCreateLabel } from "../lib/quickstart-batch";
import type { ImportCheck, QuickstartFormat, QuickstartProblem, QuickstartUpload } from "../lib/quickstart-types";
import type { SiteSummary } from "../lib/sites";
import { checkImportRequest, convertRequest, createImportRequest, readUpload, templateRequest, type Downloaded, type QuickstartResult } from "./quickstart-api";
import { BatchTable, useBatchImport } from "./quickstart-batch";
import { useRequestGuard } from "./site-dialogs";
import { useSaidWhenShown, useTypedFolder } from "./typed-folder";

/**
 * The quick-start file's dialogs that start from a file or from nothing (RS-QUICKSTART-FILE, Stream D, plan §6.2):
 * import (a new draft site), convert and the blank template. Each is a native `<dialog>` with a polite status line, a
 * busy state that disables its button, and problems listed under a heading, the first one focused. The pickers are
 * real `<input type="file">` behind visible buttons, opened from a click inside the dialog.
 */

const IMPORT_DIALOG_TITLE = "Εισαγωγή αρχείου γρήγορης έναρξης";
const CONVERT_DIALOG_TITLE = "Μετατροπή αρχείου γρήγορης έναρξης";
/** The window «Κενό αρχείο γρήγορης έναρξης…» opens carries the command's name (UXF2-B12-E review, UXF3-C14-O). */
export const TEMPLATE_DIALOG_TITLE = "Κενό αρχείο γρήγορης έναρξης";
export const TEMPLATE_DIALOG_DESCRIPTION = "Κατεβάζει το κενό αρχείο, με οδηγίες, που συμπληρώνει ο ιατρός.";

const QUICKSTART_STYLES = `
.cp-qs-panel { margin: 0 0 1rem; padding: 0.75rem 0.9rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-qs-panel h3, .cp-qs-step { margin: 0 0 0.4rem; font-size: 1rem; font-weight: 600; }
.cp-qs-row { display: flex; flex-wrap: wrap; align-items: end; gap: 0.5rem 1rem; margin: 0 0 0.5rem; }
.cp-qs-row .admin-dialog-field { margin: 0; }
.cp-qs-status { display: flex; align-items: center; gap: 6px; }
.cp-qs-choice { display: inline-flex; align-items: center; gap: 0.35rem; margin-inline-end: 0.75rem; }
.cp-qs-files { margin: 0.5rem 0; padding: 0; list-style: none; display: grid; gap: 0.25rem; }
.cp-qs-files li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem; overflow-wrap: anywhere; }
.cp-qs-problems { margin: 0.5rem 0; padding: 0; list-style: none; display: grid; gap: 0.35rem; }
.cp-qs-problems li { padding: 0.35rem 0.5rem; border: 1px solid ${P.hairline}; border-radius: 6px; overflow-wrap: anywhere; }
.cp-qs-severity { font-weight: 700; margin-inline-end: 0.35rem; }
.cp-qs-summary { display: grid; gap: 0.3rem; margin: 0 0 0.75rem; }
.cp-qs-summary div { display: grid; grid-template-columns: minmax(6rem, auto) 1fr; gap: 0.75rem; }
.cp-qs-summary .admin-dialog-hint { display: block; }
.cp-qs-summary dt { color: ${P.muted}; }
.cp-qs-summary dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
.cp-qs-table { width: 100%; border-collapse: collapse; margin: 0.25rem 0 0.75rem; font-size: 0.9rem; }
.cp-qs-table th, .cp-qs-table td { padding: 0.3rem 0.4rem; border-bottom: 1px solid ${P.hairline}; text-align: start; vertical-align: top; overflow-wrap: anywhere; }
/* A column's heading («Δημιουργία» over the ticks) is never cut inside its word: the table's block scrolls if it must. */
.cp-qs-table thead th { overflow-wrap: normal; }
.cp-qs-block { min-width: 0; overflow-x: auto; }
@media (max-width: 480px) {
  .cp-qs-row { align-items: stretch; }
  .cp-qs-row > * { flex: 1 1 100%; }
  /* A tick is a finger's target on a phone: 24 px, as the editor's own ticks (admin-styles.ts). */
  .cp-qs-tick { width: 24px; height: 24px; }
}
`;

/** The stylesheet once per page (React dedupes the `href`). */
export function QuickstartStyles() {
  return (
    <style href="cp-quickstart" precedence="default">
      {QUICKSTART_STYLES}
    </style>
  );
}

// ---- shared parts ----
export type ChosenState = ChosenFiles<File>;
export const NOTHING_CHOSEN: ChosenState = { main: null, folder: [], photos: [] };

export const isNothing = (chosen: ChosenState) => !chosen.main && chosen.folder.length === 0 && chosen.photos.length === 0;

/** What the picks become after the person removes one of the listed files. */
function withoutFile(chosen: ChosenState, file: File): ChosenState {
  return {
    main: chosen.main === file ? null : chosen.main,
    folder: chosen.folder.filter((item) => item !== file),
    photos: chosen.photos.filter((item) => item !== file),
  };
}

/** The status line: always there, so a screen reader hears each change without an interruption. While its action runs, a spinner turns before the words. */
export function StatusLine({ text, busy = false }: { text: string; busy?: boolean }) {
  return (
    <p role="status" aria-live="polite" className="admin-dialog-hint cp-qs-status">
      {busy && text ? <Spinner size={16} /> : null}
      {text}
    </p>
  );
}

/**
 * The problems of a file as a list under a heading, each item with its word («Σφάλμα»/«Προειδοποίηση»), its sentence
 * and where it is. The first item takes the focus when the list appears (`focusFirst`).
 */
export function ProblemsList({ problems, heading, focusFirst = false }: { problems: readonly QuickstartProblem[]; heading: string; focusFirst?: boolean }) {
  const first = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focusFirst && problems.length > 0) first.current?.focus();
  }, [focusFirst, problems]);
  if (problems.length === 0) return null;
  return (
    <section>
      <h3 className="cp-qs-step">{ui(heading)}</h3>
      <ul role="list" className="cp-qs-problems">
        {problems.map((problem, index) => (
          <li key={`${problem.code}-${problem.key ?? ""}-${index}`} ref={index === 0 ? first : undefined} tabIndex={-1}>
            <span className="cp-qs-severity">{severityWord(problem)}</span>
            {problemLine(problem)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Under a refusal list that only says required items are missing: the file is probably not the quick-start template, so
 * the line says so and «Κενό αρχείο γρήγορης έναρξης…» opens the template dialog (UXF2-B12-C, B2-15). Nothing when the refusals are of another kind.
 */
export function RefusalHelp({ problems }: { problems: readonly QuickstartProblem[] }) {
  const [templateOpen, setTemplateOpen] = useState(false);
  const help = refusalHelp(problems);
  if (!help) return null;
  return (
    <>
      <p className="admin-dialog-hint">{help}</p>
      <button type="button" className="admin-dialog-button" onClick={() => setTemplateOpen(true)}>
        {ui(REFUSAL_TEMPLATE_BUTTON)}
      </button>
      {templateOpen ? <QuickstartTemplateDialog open onClose={() => setTemplateOpen(false)} /> : null}
    </>
  );
}

/**
 * «Μορφή» of the panel, the template, the convert and the export (the labels always follow the editor's language), and
 * for the empty template the «Επιλογές εμφάνισης» tick, unticked at first: pass `design` and `onDesign` to show it.
 */
export function FormatFields({
  id,
  format,
  onFormat,
  design,
  onDesign,
  disabled = false,
}: {
  id: string;
  format: QuickstartFormat;
  onFormat: (format: QuickstartFormat) => void;
  design?: boolean;
  onDesign?: (on: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="cp-qs-row">
      <div className="admin-dialog-field">
        <label htmlFor={`${id}-format`} className="admin-dialog-label">
          {ui(FORMAT_LABEL)}
        </label>
        <select id={`${id}-format`} className={`admin-dialog-input ${fieldSizeClass("", "select")}`} value={format} disabled={disabled} onChange={(event) => onFormat(event.target.value as QuickstartFormat)}>
          {FORMAT_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {formatLabel(choice)}
            </option>
          ))}
        </select>
      </div>
      {onDesign ? (
        <div>
          <label className="cp-qs-choice">
            <input
              type="checkbox"
              className="cp-qs-tick"
              checked={design === true}
              disabled={disabled}
              aria-describedby={`${id}-design-hint`}
              onChange={(event) => onDesign(event.target.checked)}
            />
            <span>{ui(DESIGN_TICK_LABEL)}</span>
          </label>
          <p id={`${id}-design-hint`} className="admin-dialog-hint">
            {ui(DESIGN_TICK_HINT)}
          </p>
        </div>
      ) : null}
    </div>
  );
}

const FOLDER_ATTRIBUTES = { webkitdirectory: "", directory: "" } as Record<string, string>;

/**
 * The three pickers (the data file or a .zip, a folder, extra photos) and the list of what was picked, with a
 * «Αφαίρεση» button per file and the size problems (`arrangeUpload`) under it.
 */
export function PickedFilesField({
  id,
  chosen,
  arranged,
  onChange,
  disabled,
}: {
  id: string;
  chosen: ChosenState;
  arranged: ArrangedUpload<File>;
  onChange: (next: ChosenState) => void;
  disabled: boolean;
}) {
  const mainInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const photosInput = useRef<HTMLInputElement>(null);
  // Emptied after each pick, so picking the same file again (after fixing it) works.
  const picked = (event: ChangeEvent<HTMLInputElement>): File[] => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    return files;
  };
  const listed = [arranged.file, ...arranged.batch.map((entry) => entry.file), arranged.zip, ...arranged.photos].filter((item): item is File => item !== null);
  const pickProblems = !arranged.file && arranged.batch.length === 0 && !isNothing(chosen) ? [noDataFileSentence(), ...arranged.problems] : arranged.problems;
  return (
    <div className="admin-dialog-field">
      <div className="cp-qs-row">
        <button type="button" className="admin-dialog-button" disabled={disabled} {...{ [AUTOFOCUS]: "" }} onClick={() => mainInput.current?.click()}>
          {ui("Επιλογή αρχείου…")}
        </button>
        <button type="button" className="admin-dialog-button" disabled={disabled} onClick={() => folderInput.current?.click()}>
          {ui("Επιλογή φακέλου…")}
        </button>
        <button type="button" className="admin-dialog-button" disabled={disabled} onClick={() => photosInput.current?.click()}>
          {ui("Προσθήκη φωτογραφιών…")}
        </button>
      </div>
      <input ref={mainInput} id={`${id}-file`} type="file" accept={DATA_FILE_ACCEPT} hidden tabIndex={-1} data-quickstart="file" disabled={disabled} onChange={(event) => onChange({ ...chosen, main: picked(event)[0] ?? chosen.main })} />
      <input ref={folderInput} id={`${id}-folder`} type="file" multiple hidden tabIndex={-1} data-quickstart="folder" {...FOLDER_ATTRIBUTES} disabled={disabled} onChange={(event) => onChange({ ...chosen, folder: picked(event) })} />
      <input ref={photosInput} id={`${id}-photos`} type="file" multiple accept={PHOTO_ACCEPT} hidden tabIndex={-1} data-quickstart="photos" disabled={disabled} onChange={(event) => onChange({ ...chosen, photos: [...chosen.photos, ...picked(event)] })} />
      {listed.length > 0 ? (
        <ul role="list" className="cp-qs-files" aria-label={ui("Επιλεγμένα αρχεία")}>
          {listed.map((file) => (
            <li key={`${file.name}-${file.size}`}>
              <span>
                {file.name} ({formatSize(file.size)})
              </span>
              <button type="button" className="admin-dialog-button" disabled={disabled} aria-label={ui("Αφαίρεση του {name}", { name: file.name })} onClick={() => onChange(withoutFile(chosen, file))}>
                {ui("Αφαίρεση")}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {arranged.notes.map((sentence) => (
        <p key={sentence} className="admin-dialog-hint">
          {sentence}
        </p>
      ))}
      {/* One alert holds every pick problem, so a screen reader hears them together and once. */}
      {pickProblems.length > 0 ? (
        <div role="alert">
          {pickProblems.map((sentence) => (
            <p key={sentence} className="admin-dialog-error">
              {sentence}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The picks of a dialog: the chosen files, what they arrange into, and whether they can be sent. `allowBatch`: a folder
 * of several data files is a batch of imports (the import dialog), not one file and a note; `minBatchFiles` lowers the
 * several (the folder import: a folder of one file is a batch of one too).
 */
export function useChosenFiles(allowBatch = false, initial: ChosenState = NOTHING_CHOSEN, minBatchFiles?: number) {
  const [chosen, setChosen] = useState<ChosenState>(initial);
  const arranged = arrangeUpload<File>(chosen, { allowBatch, minBatchFiles });
  return { chosen, setChosen, arranged, ready: uploadReady(arranged) };
}

/** The upload of the arranged picks, read from the disk; `null` when there is no data file. Never rejects (`readUpload`). */
export function uploadOf(arranged: ArrangedUpload<File>): Promise<QuickstartResult<QuickstartUpload>> | null {
  return arranged.file ? readUpload({ file: arranged.file, zip: arranged.zip, photos: arranged.photos }) : null;
}

// ---- import ----
type ImportPhase =
  | { kind: "pick" }
  | { kind: "checking" }
  | { kind: "refused"; problems: readonly QuickstartProblem[] }
  | { kind: "ready"; check: ImportCheck }
  | { kind: "creating"; check: ImportCheck }
  | { kind: "error"; message: string; check: ImportCheck | null };

const phaseStatus = (phase: ImportPhase): string => {
  if (phase.kind === "checking") return ui("Γίνεται έλεγχος του αρχείου…");
  if (phase.kind === "creating") return ui("Ο ιστότοπος δημιουργείται…");
  if (phase.kind === "ready") return ui("Το αρχείο ελέγχθηκε.");
  return "";
};

/**
 * «Εισαγωγή αρχείου γρήγορης έναρξης…» (and the sheet's «Επιλογή αρχείου…»): pick the file (it is checked at once, nothing is written), then the summary and «Δημιουργία
 * ιστότοπου», which opens the new site's editor.
 */
export function QuickstartImportDialog({
  open,
  sites,
  onClose,
  initialFile,
  initialFolder,
  onClientFile,
  onCreated,
}: {
  open: boolean;
  sites: readonly Pick<SiteSummary, "slug" | "displayName">[];
  onClose: () => void;
  /** A file already picked at the sheet's file row (UXF-11): the dialog opens on it and checks it at once. */
  initialFile?: File;
  /** A folder already picked by «Εισαγωγή φακέλου…»: the dialog opens on it as a batch (even of one file) and checks it at once. */
  initialFolder?: readonly File[];
  /** Inside the client sheet: a client file or the legacy intake JSON picked here goes to the sheet and the dialog closes (UXF-11, one file door). */
  onClientFile?: (file: File) => void;
  /** The site is made, just before the editor opens: the client sheet clears its draft here (UXF2-B12-C, B2-27). */
  onCreated?: (editorUrl: string) => void;
}) {
  const id = useId();
  const guard = useRequestGuard(onClose);
  const { chosen, setChosen, arranged, ready } = useChosenFiles(
    true,
    initialFolder ? { ...NOTHING_CHOSEN, folder: [...initialFolder] } : initialFile ? { ...NOTHING_CHOSEN, main: initialFile } : NOTHING_CHOSEN,
    initialFolder ? 1 : undefined,
  );
  const [phase, setPhase] = useState<ImportPhase>({ kind: "pick" });
  const [folder, setFolder] = useState("");
  // A folder typed by hand is made into one, not refused (UXF2-B12-K).
  const typedFolder = useTypedFolder(folder, setFolder);
  const [listName, setListName] = useState("");
  const [folderError, setFolderError] = useState<string | null>(null);
  const upload = useRef<QuickstartUpload | null>(null);
  /** The latest pick: a check's answer for an older one is dropped. */
  const latestPick = useRef<ChosenState>(chosen);
  const taken = new Set(sites.map((site) => site.slug));
  // A folder with several data files is a batch: one site per file, with its own check and create steps (RS-QS-FOLDER-17).
  const batch = useBatchImport(guard, taken, onCreated, new Set(sites.map((site) => site.displayName)));
  const isBatch = arranged.batch.length > 0;
  const busy = phase.kind === "checking" || phase.kind === "creating" || batch.busy;

  const accept = (next: ChosenState) => {
    latestPick.current = next;
    setChosen(next);
    setPhase({ kind: "pick" });
    batch.reset();
    upload.current = null;
  };

  const pick = (next: ChosenState) => {
    const onlyFile = next.folder.length === 0 && next.photos.length === 0 ? next.main : null;
    if (!onClientFile || !onlyFile) return accept(next);
    // One file door (UXF-11): a client file or the legacy intake JSON belongs to the sheet's form, not to this check.
    void isClientSheetFile(onlyFile).then((forSheet) => {
      if (!forSheet) return accept(next);
      onClientFile(onlyFile);
      batch.close();
    });
  };

  const check = async () => {
    if (isBatch) return batch.check(arranged.batch);
    const built = uploadOf(arranged);
    if (!built || busy) return;
    const askedFor = chosen;
    guard.start();
    setPhase({ kind: "checking" });
    // A file that cannot be read is an answer like any other: the guard always finishes and the dialog says so.
    const read = await built;
    const result: QuickstartResult<ImportCheck> = read.ok ? await checkImportRequest(read.value) : read;
    if (!guard.finish()) return;
    // The Owner picked again while this ran: the newer pick has its own check, this answer is for files that are gone.
    if (!answerIsCurrent(askedFor, latestPick.current)) return;
    // Stored only for the current pick, so an older check never leaves its upload behind.
    upload.current = read.ok ? read.value : null;
    if (!result.ok) {
      setPhase(result.problems.length > 0 ? { kind: "refused", problems: result.problems } : { kind: "error", message: result.message, check: null });
      return;
    }
    if (!result.value.ok) return setPhase({ kind: "refused", problems: result.value.problems });
    setFolder(result.value.proposed.folder);
    setListName(result.value.proposed.listName);
    setFolderError(null);
    setPhase({ kind: "ready", check: result.value });
  };

  const nameError = phase.kind === "ready" || phase.kind === "error" ? nameProblem(listName) : null;
  const ownFolderError = phase.kind === "ready" || phase.kind === "error" ? folderProblem(typedFolder.folder, taken) : null;
  const checkOf = phase.kind === "ready" || phase.kind === "creating" ? phase.check : phase.kind === "error" ? phase.check : null;
  const showCheckButton = (isBatch && !batch.checked) || (phase.kind === "error" && checkOf === null);
  // The check saw the folder on disk although the list does not show it: said like a taken name.
  const existsError = checkOf && phase.kind !== "creating" ? folderExistsProblem(checkOf.proposed, typedFolder.folder) : null;
  const shownFolderError = folderError ?? ownFolderError ?? existsError;
  const folderNotice = typedFolder.line(shownFolderError !== null);
  const nameNotice = nameError ? null : duplicateNameNotice(listName, sites.map((site) => site.displayName));
  useSaidWhenShown(nameNotice);

  // The checked file's form starts at «Όνομα στη λίστα»: a new check moves the focus there, a retry of the same one does not.
  // A folder the server found taken sends the focus to «Όνομα φακέλου», where its error is shown.
  const nameInput = useRef<HTMLInputElement>(null);
  const folderField = useRef<HTMLInputElement>(null);
  const focusedCheck = useRef<ImportCheck | null>(null);
  const readyCheck = phase.kind === "ready" ? phase.check : null;
  useEffect(() => {
    if (!readyCheck) return;
    if (folderError) {
      folderField.current?.focus();
      return;
    }
    if (focusedCheck.current === readyCheck) return;
    focusedCheck.current = readyCheck;
    nameInput.current?.focus();
  }, [readyCheck, folderError]);

  // A picked single file is checked by itself, once per pick (UXF-02); a failed check is retried with the button.
  const lastCheckedPick = useRef<ChosenState | null>(null);
  useEffect(() => {
    startAutoCheck({ ready, isBatch, busy, chosen }, lastCheckedPick, () => void check());
  });
  // The folder of «Εισαγωγή φακέλου…» is checked at once, once per dialog: the table is what the Owner came for.
  const folderChecked = useRef(false);
  useEffect(() => {
    if (!initialFolder || folderChecked.current || !isBatch || busy) return;
    folderChecked.current = true;
    void check();
  });

  const create = async (event: FormEvent) => {
    event.preventDefault();
    if (isBatch) return batch.create();
    if (phase.kind !== "ready" || !upload.current || nameError || shownFolderError) return;
    const current = phase.check;
    guard.start();
    setPhase({ kind: "creating", check: current });
    const result = await createImportRequest(upload.current, { folder: typedFolder.folder, listName: listName.trim() });
    // The site is on disk now, whether or not the dialog was closed meanwhile: the owner is told at once, only the opening of the editor waits.
    if (result.ok) onCreated?.(result.value.editorUrl);
    if (!guard.finish(result.ok)) return;
    if (result.ok) {
      window.location.assign(result.value.editorUrl);
      return;
    }
    if (result.code === "site_exists") {
      setFolderError(result.message);
      return setPhase({ kind: "ready", check: current });
    }
    if (result.problems.length > 0) return setPhase({ kind: "refused", problems: result.problems });
    setPhase({ kind: "error", message: result.message, check: current });
  };

  return (
    <Dialog
      open={open}
      lightDismiss={false}
      title={initialFolder ? FOLDER_IMPORT_DIALOG_TITLE : IMPORT_DIALOG_TITLE}
      description={initialFolder ? FOLDER_IMPORT_DESCRIPTION : "Επιλέξτε το αρχείο που συμπλήρωσε ο πελάτης. Αν έχει και φωτογραφίες, επιλέξτε το .zip ή τον φάκελο, ή προσθέστε τις φωτογραφίες."}
      onClose={batch.close}
      wide
    >
      <QuickstartStyles />
      <form onSubmit={(event) => void create(event)} noValidate aria-busy={busy}>
        <h3 className="cp-qs-step">{ui("Επιλέξτε το αρχείο")}</h3>
        <PickedFilesField id={id} chosen={chosen} arranged={arranged} onChange={pick} disabled={busy} />
        <StatusLine text={isBatch ? batch.status : phaseStatus(phase)} busy={busy} />
        {isBatch ? <BatchTable phase={batch.phase} unticked={batch.unticked} onToggle={batch.toggle} /> : null}
        {phase.kind === "refused" ? <QuickstartImportDialogRefusal problems={phase.problems} /> : null}
        {checkOf?.summary ? (
          <>
            <QuickstartImportDialogSummary summary={checkOf.summary} problems={checkOf.problems} />
            <RequiredLegend />
            <QuickstartImportDialogNameField id={id} inputRef={nameInput} value={listName} busy={busy} error={nameError} notice={nameNotice} onChange={setListName} />
            <QuickstartImportDialogFolderField
              id={id}
              inputRef={folderField}
              value={folder}
              busy={busy}
              error={shownFolderError}
              notice={folderNotice}
              onBlur={() => typedFolder.leave(shownFolderError !== null)}
              onChange={(event) => {
                // Kept as typed (a space too): `typedFolder` makes the folder name of it, and leaving the field writes it back.
                setFolder(event.target.value);
                setFolderError(null);
              }}
            />
          </>
        ) : null}
        {phase.kind === "error" ? (
          <p className="admin-dialog-error cp-form-alert" role="alert">
            {ui(phase.message)}
          </p>
        ) : null}
        <QuickstartImportDialogActions
          finished={batch.finished}
          batchBusy={batch.busy}
          busy={busy}
          onCancel={batch.close}
          showCheckButton={showCheckButton}
          isBatch={isBatch}
          checkDisabled={busy || !ready}
          onCheck={() => void check()}
          // After a failed create the checked form comes back; a check that could not run has «Έλεγχος αρχείου» above as its only retry.
          retry={phase.kind === "error" && checkOf ? (
            <button type="button" className="admin-dialog-button" onClick={() => setPhase({ kind: "ready", check: checkOf })}>
              {ui("Δοκιμάστε ξανά")}
            </button>
          ) : null}
          showCreate={Boolean(checkOf?.summary)}
          createDisabled={busy || phase.kind === "error" || Boolean(nameError || shownFolderError)}
          creatableCount={isBatch ? batch.creatableCount : 0}
        />
      </form>
    </Dialog>
  );
}

/** The parts of the import dialog (`QuickstartImportDialog`): the parent keeps the state and hands values and callbacks down. */

/** The file was refused: the sentence, what to correct and the help. */
function QuickstartImportDialogRefusal({ problems }: { problems: readonly QuickstartProblem[] }) {
  return (
    <>
      <p className="admin-dialog-error" role="alert">
        {ui(CANNOT_IMPORT)}
      </p>
      <ProblemsList problems={problems} heading="Τι πρέπει να διορθωθεί" focusFirst />
      <RefusalHelp problems={problems} />
    </>
  );
}

/** What the check found: the summary rows and the warnings. */
function QuickstartImportDialogSummary({ summary, problems }: { summary: NonNullable<ImportCheck["summary"]>; problems: readonly QuickstartProblem[] }) {
  return (
    <>
      <h3 className="cp-qs-step">{ui("Τι βρέθηκε")}</h3>
      <dl className="cp-qs-summary">
        {summaryRows(summary).map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              {row.hint ? <span className="admin-dialog-hint">{row.hint}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      {warningsOf(problems).length > 0 ? (
        // Open when a photo is missing: the Owner must see which one before creating the site (B2-06).
        <details open={warningsOf(problems).some((problem) => problem.code === "photo_missing")}>
          <summary>{ui("Προειδοποιήσεις ({count})", { count: warningsOf(problems).length })}</summary>
          <ProblemsList problems={warningsOf(problems)} heading="Προειδοποιήσεις" />
        </details>
      ) : null}
    </>
  );
}

/** «Όνομα στη λίστα»: the name the site gets in the list. */
function QuickstartImportDialogNameField({
  id,
  inputRef,
  value,
  busy,
  error,
  notice,
  onChange,
}: {
  id: string;
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  busy: boolean;
  error: string | null;
  notice: string | null;
  onChange: (value: string) => unknown;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-name`} className="admin-dialog-label">
        {ui("Όνομα στη λίστα")}
        <RequiredMark />
      </label>
      <input
        ref={inputRef}
        id={`${id}-name`}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
        value={value}
        autoComplete="off"
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-name-error` : notice ? `${id}-name-notice` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? (
        <p id={`${id}-name-error`} className="admin-dialog-error">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p id={`${id}-name-notice`} className="admin-dialog-hint">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

/** «Όνομα φακέλου»: the folder the site is made in, with its hint, error and soft notice. */
function QuickstartImportDialogFolderField({
  id,
  inputRef,
  value,
  busy,
  error,
  notice,
  onBlur,
  onChange,
}: {
  id: string;
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  busy: boolean;
  error: string | null;
  notice: string | null;
  onBlur: () => unknown;
  onChange: (event: ChangeEvent<HTMLInputElement>) => unknown;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-slug`} className="admin-dialog-label">
        {ui("Όνομα φακέλου")}
        <RequiredMark />
      </label>
      <input
        id={`${id}-slug`}
        ref={inputRef}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("slug", "text")}`}
        value={value}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        disabled={busy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-slug-hint ${id}-slug-error` : notice ? `${id}-slug-hint ${id}-slug-notice` : `${id}-slug-hint`}
        onBlur={onBlur}
        onChange={onChange}
      />
      <p id={`${id}-slug-hint`} className="admin-dialog-hint">
        {ui(FOLDER_NAME_HINT)}
      </p>
      {error ? (
        <p id={`${id}-slug-error`} className="admin-dialog-error">
          {ui(error)}
        </p>
      ) : null}
      {notice ? (
        <p id={`${id}-slug-notice`} className="admin-dialog-hint">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

/** The button row: cancel or close, the check, the retry after a failed create and the create buttons. */
function QuickstartImportDialogActions({
  finished,
  batchBusy,
  busy,
  onCancel,
  showCheckButton,
  isBatch,
  checkDisabled,
  onCheck,
  retry,
  showCreate,
  createDisabled,
  creatableCount,
}: {
  finished: boolean;
  batchBusy: boolean;
  busy: boolean;
  onCancel: () => unknown;
  showCheckButton: boolean;
  isBatch: boolean;
  checkDisabled: boolean;
  onCheck: () => unknown;
  retry: ReactNode;
  showCreate: boolean;
  createDisabled: boolean;
  creatableCount: number;
}) {
  return (
    <div className="admin-dialog-actions">
      {/* A batch run can be stopped (`batch.close`); a single import's request cannot, so its «Άκυρο» waits. */}
      <button type="button" className={finished ? "admin-dialog-button" : "admin-dialog-button admin-dialog-quiet"} disabled={busy && !batchBusy} onClick={onCancel}>
        {ui(finished ? "Κλείσιμο" : "Άκυρο")}
      </button>
      {/* A single file is checked as soon as it is picked: this button only returns to retry a check that failed, or checks a folder of files. */}
      {showCheckButton ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={checkDisabled} onClick={onCheck}>
          {ui(isBatch ? BATCH_CHECK_BUTTON : "Έλεγχος αρχείου")}
        </button>
      ) : null}
      {retry}
      {showCreate ? (
        <button type="submit" className="admin-dialog-button admin-dialog-primary" disabled={createDisabled}>
          {ui("Δημιουργία ιστότοπου")}
        </button>
      ) : null}
      {isBatch && creatableCount > 0 ? (
        <button type="submit" className="admin-dialog-button admin-dialog-primary" disabled={busy}>
          {batchCreateLabel(creatableCount)}
        </button>
      ) : null}
    </div>
  );
}

// ---- convert ----
type ConvertPhase =
  | { kind: "pick" }
  | { kind: "working" }
  | { kind: "done"; warnings: readonly QuickstartProblem[] }
  | { kind: "failed"; message: string; problems: readonly QuickstartProblem[] };

/** «Μετατροπή…»: the picked file in another format and/or label language; the result is downloaded. */
export function QuickstartConvertDialog({ open, initialFormat = DEFAULT_FORMAT, onClose }: { open: boolean; initialFormat?: QuickstartFormat; onClose: () => void }) {
  const id = useId();
  const guard = useRequestGuard(onClose);
  const { chosen, setChosen, arranged, ready } = useChosenFiles();
  const [format, setFormat] = useState<QuickstartFormat>(initialFormat);
  const [phase, setPhase] = useState<ConvertPhase>({ kind: "pick" });
  const busy = phase.kind === "working";

  const convert = async () => {
    const built = uploadOf(arranged);
    if (!built || busy) return;
    guard.start();
    setPhase({ kind: "working" });
    const read = await built;
    // Labels follow the editor's language as it is now.
    const result: QuickstartResult<Downloaded> = read.ok ? await convertRequest({ upload: read.value, format, labels: uiLanguage() }) : read;
    if (!guard.finish()) return;
    if (result.ok) return setPhase({ kind: "done", warnings: result.value.warnings });
    setPhase({ kind: "failed", message: result.message, problems: result.problems });
  };

  const statusText = busy ? ui("Γίνεται μετατροπή…") : phase.kind === "done" ? ui("Το αρχείο μετατράπηκε και κατέβηκε.") : "";
  return (
    <Dialog
      open={open}
      lightDismiss={false}
      title={CONVERT_DIALOG_TITLE}
      description="Επιλέξτε ένα αρχείο γρήγορης έναρξης και τη μορφή που θέλετε. Οι τιμές μένουν ίδιες· αλλάζει μόνο η μορφή ή η γλώσσα των ετικετών."
      onClose={guard.close}
      wide
    >
      <QuickstartStyles />
      <div aria-busy={busy}>
        <h3 className="cp-qs-step">{ui("Επιλέξτε το αρχείο")}</h3>
        <PickedFilesField
          id={id}
          chosen={chosen}
          arranged={arranged}
          onChange={(next) => {
            setChosen(next);
            setPhase({ kind: "pick" });
          }}
          disabled={busy}
        />
        <FormatFields id={id} format={format} onFormat={setFormat} disabled={busy} />
        <StatusLine text={statusText} busy={busy} />
        {phase.kind === "failed" ? (
          <>
            <p className="admin-dialog-error" role="alert">
              {phase.message}
            </p>
            <ProblemsList problems={phase.problems} heading="Τι πρέπει να διορθωθεί" focusFirst />
          </>
        ) : null}
        {phase.kind === "done" ? <ProblemsList problems={phase.warnings} heading="Προειδοποιήσεις" /> : null}
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button" disabled={busy} onClick={guard.close}>
            {ui("Κλείσιμο")}
          </button>
          <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={busy || !ready} onClick={() => void convert()}>
            {ui("Μετατροπή")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// ---- template ----
/** The small dialog Ctrl K opens: «Μορφή», the «Επιλογές εμφάνισης» tick, «Λήψη». */
export function QuickstartTemplateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const id = useId();
  const guard = useRequestGuard(onClose);
  const [format, setFormat] = useState<QuickstartFormat>(DEFAULT_FORMAT);
  const [design, setDesign] = useState(false);
  const [state, setState] = useState<{ kind: "idle" | "working" } | { kind: "done"; fileName: string } | { kind: "failed"; message: string }>({ kind: "idle" });
  const busy = state.kind === "working";

  const download = async () => {
    if (busy) return;
    guard.start();
    setState({ kind: "working" });
    const result = await templateRequest({ format, labels: uiLanguage(), design });
    if (!guard.finish()) return;
    setState(result.ok ? { kind: "done", fileName: result.value.fileName } : { kind: "failed", message: result.message });
  };

  const statusText = busy ? ui("Φτιάχνεται το κενό αρχείο…") : state.kind === "done" ? templateSavedSentence(state.fileName) : "";
  return (
    <Dialog open={open} lightDismiss={false} title={TEMPLATE_DIALOG_TITLE} description={TEMPLATE_DIALOG_DESCRIPTION} onClose={guard.close}>
      <QuickstartStyles />
      <div aria-busy={busy}>
        <FormatFields id={id} format={format} onFormat={setFormat} design={design} onDesign={setDesign} disabled={busy} />
        <StatusLine text={statusText} busy={busy} />
        {state.kind === "failed" ? (
          <p className="admin-dialog-error" role="alert">
            {state.message}
          </p>
        ) : null}
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button" disabled={busy} onClick={guard.close}>
            {ui("Κλείσιμο")}
          </button>
          <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={busy} {...{ [AUTOFOCUS]: "" }} onClick={() => void download()}>
            {ui("Λήψη")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
