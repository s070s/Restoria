"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { AUTOFOCUS, Dialog, type ConfirmOptions } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { useAnnouncer } from "@/app/admin/shell/frame-hooks";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { WorkingIcon } from "@/app/admin/ui-kit/spinner";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { ui } from "@/lib/ui-text";
import { randomSeed } from "@/lib/variation";
import {
  createSource,
  DASHBOARD_PATH,
  derivedFolderName,
  duplicateName,
  duplicateNameNotice,
  folderBasename,
  folderProblem,
  LINK_DESCRIPTION,
  MORE_OPTIONS_LABEL,
  nameProblem,
  NEW_SITE_SOURCES,
  siteEditorPath,
  shownFolderProblem,
  siteFormSubmitLabel,
  siteSubtitle,
  NEW_SITE_VERTICAL,
  type NewSiteSource,
} from "../lib/dashboard-copy";
import { NO_CLOUDFLARE_ACCESS_SENTENCE } from "../lib/deploy-settings";
import {
  ATTACH_CONFIRM_LABEL,
  ATTACH_DESCRIPTION,
  ATTACH_LABEL,
  ATTACH_REQUIREMENTS,
  attachedNotice,
  badgeText,
  localBadge,
  namesPublishSettings,
  SETTINGS_LABEL,
  UNPUBLISHED_INFO,
  type SitePublishInfo,
} from "../lib/publish-copy";
import type { CreateSource, SiteMeta, SiteSummary } from "../lib/sites";
import { runMessageAction, type MessageAction, type MessageActionRun } from "../lib/message-action";
import { attachSiteRequest, createSiteRequest, type AttachedSite } from "./site-api";
import { SlowRequestNote } from "./slow-request-note";
import { TechnicianFold } from "./technician-fold";
import { useSaidWhenShown, useTypedFolder } from "./typed-folder";

/**
 * The workspace's site dialogs (plan 34, DESIGN §2.1/§4.3/§4.7), shared by the dashboard (`/restoria`) and the
 * editor's File menu (`sites/[slug]/site-editor.tsx`), all on the editor's native `<dialog>` (`Dialog`):
 *
 * - `NewSiteDialog` — a Greek name, the folder name derived from it live (`derivedFolderName`, editable under
 *   «Αλλαγή»), then where the site starts from: the doctor example, a doctor starter or a blank doctor site, or
 *   a copy of another site (the editor offers doctor sites only, `NEW_SITE_VERTICAL`). `DuplicateSiteDialog` is the same form with the source fixed to one site.
 * - `LinkSiteDialog` — «Άνοιγμα φακέλου μόνο για ανάγνωση»: a repository folder opened read-only;
 *   `AttachSiteDialog` — «Επεξεργασία εδώ…»: such a site made editable and publishable.
 * - `OpenSiteDialog` — the other sites, one link each (a full page load, so the editor's unsaved-changes guard
 *   still speaks).
 * - `MessageDialog` — one sentence and «Κλείσιμο», for a refusal after a dialog has closed.
 *
 * Rename and delete need no form of their own: they are `useDialogs().prompt` / `.typeToConfirm`. Each form
 * checks what it can before sending (`dashboard-copy.ts`, held to the server's rules by its test) and shows the
 * route's own Greek sentence when the server still refuses; the dialog stays open, with what was typed.
 *
 * While a request runs, «Άκυρο» is disabled and Esc waits for the answer (`useRequestGuard`): the server finishes
 * what it started either way, so a dialog closed meanwhile would still open the new site afterwards (audit 37).
 */

/** Said when the editor could not save its last changes before a copy or a deletion (`unsavedDeleteDialog`). */
const UNSAVED_COPY_NOTE = "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, οπότε το διπλότυπο θα έχει την τελευταία αποθηκευμένη μορφή.";
export const UNSAVED_DELETE_NOTE = "Οι τελευταίες αλλαγές δεν αποθηκεύτηκαν, οπότε στον κάδο θα πάει η τελευταία αποθηκευμένη μορφή.";

/**
 * The editor's delete dialog after its save: when the save failed, it says the trash copy lacks the last changes
 * (audit 37, E-7), as the copy dialog does.
 */
export function unsavedDeleteDialog(options: ConfirmOptions, saved: boolean): ConfirmOptions {
  if (saved) return options;
  const message =
    typeof options.message === "string" ? `${ui(options.message)} ${ui(UNSAVED_DELETE_NOTE)}` : <>{options.message} {ui(UNSAVED_DELETE_NOTE)}</>;
  return { ...options, message };
}

/** What a dialog with a request needs to close safely (`useRequestGuard`). */
export interface RequestGuard {
  /** A request is running. */
  busy: boolean;
  /** Call before sending. */
  start: () => void;
  /**
   * Call when the answer arrived: `false` means the dialog was asked to close meanwhile, and has now closed.
   * `stayBusy`: the page is leaving for the answer, so the form stays disabled (no second create).
   */
  finish: (stayBusy?: boolean) => boolean;
  /** «Άκυρο» or Esc: closes at once, or — while busy — once the answer arrives. */
  close: () => void;
}

/**
 * Whether a request runs, kept outside React's render (UXF2-E2E-GATE). `close` reads this, not the `busy` state:
 * an Esc that comes after the answer but before the next render (the render still says busy) would otherwise be
 * remembered for an answer that already came, and the dialog would stay open.
 */
export interface RequestRun {
  running: boolean;
  closeRequested: boolean;
}

export function idleRequestRun(): RequestRun {
  return { running: false, closeRequested: false };
}

/** Before sending: a close asked for an earlier request is forgotten. */
export function startRequestRun(run: RequestRun): void {
  run.running = true;
  run.closeRequested = false;
}

/**
 * The answer arrived: `true` when a close was asked for meanwhile (the caller closes the dialog). With `stayBusy`
 * the page is leaving for the answer, so the request counts as running and a later Esc changes nothing.
 */
export function finishRequestRun(run: RequestRun, stayBusy: boolean): boolean {
  const closing = run.closeRequested;
  run.closeRequested = false;
  run.running = stayBusy && !closing;
  return closing;
}

/** «Άκυρο» or Esc: `true` when the dialog closes now; while a request runs the close waits for its answer. */
export function closeRequestRun(run: RequestRun): boolean {
  if (!run.running) return true;
  run.closeRequested = true;
  return false;
}

/**
 * A dialog's close while its request runs (audit 37, E-5/E-6). «Άκυρο» is disabled then, but Esc (or a close the
 * browser forces on a second Esc) cannot be: it is remembered, and when the answer comes the dialog only closes —
 * it neither opens the new site nor shows the refusal. The caller's `onCancel` reloads what it shows.
 */
export function useRequestGuard(onCancel: () => void): RequestGuard {
  const [busy, setBusy] = useState(false);
  const run = useRef<RequestRun>(idleRequestRun());
  const start = () => {
    startRequestRun(run.current);
    setBusy(true);
  };
  const finish = (stayBusy = false) => {
    const closing = finishRequestRun(run.current, stayBusy);
    if (!stayBusy || closing) setBusy(false);
    if (closing) onCancel();
    return !closing;
  };
  const close = () => {
    if (closeRequestRun(run.current)) onCancel();
  };
  return { busy, start, finish, close };
}

type FormMode = "new" | "duplicate" | "link";

interface SiteFormProps {
  mode: FormMode;
  /** The workspace's sites: their folder names are taken, and a new site may copy one of them. */
  sites: readonly SiteSummary[];
  /** `duplicate`: the site that is copied. */
  source?: Pick<SiteSummary, "slug" | "displayName">;
  submitLabel: string;
  /** The dialog's `useRequestGuard`, which also closes it. */
  guard: RequestGuard;
  onCreated: (created: { site: SiteMeta; url: string }) => void;
}

/** The sites a new one may copy: every site that opens. */
function copyableSites(sites: readonly SiteSummary[]): readonly SiteSummary[] {
  return sites.filter((site) => !site.broken);
}

function SiteForm({ mode, sites, source, submitLabel, guard, onCreated }: SiteFormProps) {
  const id = useId();
  const { announce } = useAnnouncer();
  const ids = {
    path: `${id}-path`,
    pathError: `${id}-path-error`,
    pathHint: `${id}-path-hint`,
    name: `${id}-name`,
    nameError: `${id}-name-error`,
    folder: `${id}-folder`,
    folderLine: `${id}-folder-line`,
    folderError: `${id}-folder-error`,
    folderHint: `${id}-folder-hint`,
    folderNotice: `${id}-folder-notice`,
    nameNotice: `${id}-name-notice`,
    from: `${id}-from`,
    fromError: `${id}-from-error`,
  };
  const copyable = copyableSites(sites);
  const taken = new Set(sites.map((site) => site.slug));
  const existingNames = sites.map((site) => site.displayName);

  const [path, setPath] = useState("");
  const [name, setName] = useState(mode === "duplicate" && source ? duplicateName(source.displayName, new Set(existingNames)) : "");
  const [nameTouched, setNameTouched] = useState(false);
  const [folderEdited, setFolderEdited] = useState(false);
  const [folderDraft, setFolderDraft] = useState("");
  const typed = useTypedFolder(folderDraft, setFolderDraft);
  const [start, setStart] = useState<NewSiteSource>("starter");
  const [vary, setVary] = useState(false);
  const [from, setFrom] = useState(copyable[0]?.slug ?? "");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = guard.busy;

  // A linked folder is named after itself until the operator types a name of their own.
  const shownName = mode === "link" && !nameTouched ? folderBasename(path) : name;
  const derived = derivedFolderName(shownName, taken);
  // A folder typed by hand is made into one (capitals, spaces, accents), not refused (UXF2-B12-K).
  const folder = folderEdited ? typed.folder : derived;

  const pathError = mode === "link" && submitted && !path.trim() ? ui("Δώστε τη διαδρομή του φακέλου του αποθετηρίου.") : null;
  const nameError = submitted ? nameProblem(shownName) : null;
  const nameNotice = nameError ? null : duplicateNameNotice(shownName, existingNames);
  useSaidWhenShown(nameNotice);
  // While the name is empty only its own error shows (the folder is derived from it), UXF-29.
  const folderError = shownFolderProblem({ name: shownName, folder, folderEdited, taken });
  const folderNotice = folderEdited ? typed.line(folderError !== null) : null;
  const fromError = mode === "new" && start === "duplicate" && submitted && !from ? ui("Διαλέξτε τον ιστότοπο που θα αντιγραφεί.") : null;

  const request = (): CreateSource =>
    mode === "link"
      ? createSource({ source: "link", path })
      : mode === "duplicate" && source
        ? { kind: "duplicate", from: source.slug }
        : createSource({ source: start, vertical: NEW_SITE_VERTICAL, from });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSubmitted(true);
    setError(null);
    const nameMessage = nameProblem(shownName);
    const folderMessage = folderProblem(folder, taken);
    const problems = [
      mode === "link" && !path.trim() ? { id: ids.path, message: ui("Δώστε τη διαδρομή του φακέλου του αποθετηρίου.") } : null,
      nameMessage ? { id: ids.name, message: ui(nameMessage) } : null,
      // Said as its line reads, with the free folder it suggests (AUD-12 re-audit).
      folderMessage ? { id: ids.folder, message: folderError ?? folderMessage } : null,
      mode === "new" && start === "duplicate" && !from ? { id: ids.from, message: ui("Διαλέξτε τον ιστότοπο που θα αντιγραφεί.") } : null,
    ].filter((problem): problem is { id: string; message: string } => problem !== null);
    if (problems.length > 0) {
      // The focus lands before the error is drawn, so the field is read without it; the dialog's region says it once (AUD-12-f-001).
      announce(problems[0].message);
      if (problems[0].id === ids.folder && !folderEdited) {
        // The input appears in place of the folder line and takes the focus itself (`autoFocus`).
        setFolderDraft(folder);
        setFolderEdited(true);
      } else {
        document.getElementById(problems[0].id)?.focus();
      }
      return;
    }
    guard.start();
    // «Τυχαία παραλλαγή»: the new site starts varied by a fresh seed, which the server keeps in its site.json.
    const variation = mode === "new" && vary ? { variationSeed: randomSeed() } : {};
    const result = await createSiteRequest({ slug: folder, displayName: shownName.trim(), source: request(), ...variation });
    if (!guard.finish(result.ok)) return;
    if (result.ok) {
      onCreated(result.value);
      return;
    }
    setError(result.message);
  };

  const describedBy = (...list: (string | false | null)[]) => list.filter(Boolean).join(" ") || undefined;

  return (
    <form onSubmit={submit} noValidate>
      <style href="cp-site-dialogs" precedence="default">
        {SITE_DIALOG_STYLES}
      </style>
      <RequiredLegend />

      {mode === "link" ? (
        <SiteFormPathField
          id={ids.path}
          hintId={ids.pathHint}
          errorId={ids.pathError}
          value={path}
          error={pathError}
          describedBy={describedBy(pathError && ids.pathError, ids.pathHint)}
          onChange={setPath}
        />
      ) : null}

      <SiteFormNameField
        id={ids.name}
        errorId={ids.nameError}
        noticeId={ids.nameNotice}
        value={shownName}
        error={nameError}
        notice={nameNotice}
        describedBy={describedBy(nameError && ids.nameError, nameNotice && ids.nameNotice)}
        focusFirst={mode !== "link"}
        onChange={(value) => {
          setName(value);
          setNameTouched(true);
        }}
      />

      <SiteFormFolderField
        ids={{ folder: ids.folder, line: ids.folderLine, error: ids.folderError, notice: ids.folderNotice, hint: ids.folderHint }}
        edited={folderEdited}
        draft={folderDraft}
        folder={folder}
        error={folderError}
        notice={folderNotice}
        inputDescribedBy={describedBy(folderError && ids.folderError, folderNotice && ids.folderNotice, ids.folderHint)}
        buttonDescribedBy={describedBy(ids.folderLine, folderError && ids.folderError)}
        onDraftChange={setFolderDraft}
        onBlur={() => typed.leave(folderError !== null)}
        onEdit={() => {
          setFolderDraft(folder);
          setFolderEdited(true);
        }}
      />

      {mode === "new" ? (
        <>
          <SiteFormStartChoices name={`${id}-start`} start={start} offerDuplicate={copyable.length > 0} onChange={setStart} />
          {start === "duplicate" ? (
            <SiteFormFromField ids={{ from: ids.from, fromError: ids.fromError }} value={from} sites={copyable} fromError={fromError} describedBy={describedBy} onChange={setFrom} />
          ) : null}
          <SiteFormMoreOptions id={id} vary={vary} onChange={setVary} />
        </>
      ) : null}

      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <SlowRequestNote busy={busy} />

      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-quiet" disabled={busy} onClick={guard.close}>
          {ui("Άκυρο")}
        </button>
        <button type="submit" className="admin-dialog-button admin-dialog-primary" aria-busy={busy || undefined} aria-disabled={busy || undefined}>
          <WorkingIcon working={busy} />
          {ui(siteFormSubmitLabel(submitLabel, busy))}
        </button>
      </div>
    </form>
  );
}

/** «Διαδρομή φακέλου»: the repository folder a linked site opens. */
function SiteFormPathField({
  id,
  hintId,
  errorId,
  value,
  error,
  describedBy,
  onChange,
}: {
  id: string;
  hintId: string;
  errorId: string;
  value: string;
  error: string | null;
  describedBy: string | undefined;
  onChange: (value: string) => unknown;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={id} className="admin-dialog-label">
        {ui("Διαδρομή φακέλου")}
        <RequiredMark />
      </label>
      <input
        id={id}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("path", "text")}`}
        value={value}
        autoComplete="off"
        spellCheck={false}
        placeholder="C:\…\dr-deigmatias"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        {...{ [AUTOFOCUS]: "" }}
      />
      <p id={hintId} className="admin-dialog-hint">
        {ui("Ο φάκελος του αποθετηρίου που θα ανοίξει.")}
      </p>
      {error ? (
        <p id={errorId} className="admin-dialog-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** «Όνομα στη λίστα»: the name the site has in the list. */
function SiteFormNameField({
  id,
  errorId,
  noticeId,
  value,
  error,
  notice,
  describedBy,
  focusFirst,
  onChange,
}: {
  id: string;
  errorId: string;
  noticeId: string;
  value: string;
  error: string | null;
  notice: string | null;
  describedBy: string | undefined;
  /** The field takes the dialog's first focus (every form but the link one). */
  focusFirst: boolean;
  onChange: (value: string) => unknown;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={id} className="admin-dialog-label">
        {ui("Όνομα στη λίστα")}
        <RequiredMark />
      </label>
      <input
        id={id}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
        value={value}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        {...(focusFirst ? { [AUTOFOCUS]: "" } : {})}
      />
      {error ? (
        <p id={errorId} className="admin-dialog-error">
          {ui(error)}
        </p>
      ) : null}
      {notice ? (
        <p id={noticeId} className="admin-dialog-hint">
          {notice}
        </p>
      ) : null}
    </div>
  );
}

interface SiteFormFolderFieldProps {
  ids: { folder: string; line: string; error: string; notice: string; hint: string };
  /** The folder name is typed by hand (the input), not derived (the line with «Αλλαγή»). */
  edited: boolean;
  draft: string;
  folder: string;
  error: string | null;
  notice: string | null;
  inputDescribedBy: string | undefined;
  buttonDescribedBy: string | undefined;
  onDraftChange: (value: string) => unknown;
  onBlur: () => unknown;
  onEdit: () => unknown;
}

/** «Όνομα φακέλου»: the derived folder name with «Αλλαγή», or the input it opens. */
function SiteFormFolderField({ ids, edited, draft, folder, error, notice, inputDescribedBy, buttonDescribedBy, onDraftChange, onBlur, onEdit }: SiteFormFolderFieldProps) {
  return (
    <div className="admin-dialog-field">
      {edited ? (
        <>
          <label htmlFor={ids.folder} className="admin-dialog-label">
            {ui("Όνομα φακέλου")}
            <RequiredMark />
          </label>
          <input
            id={ids.folder}
            aria-required="true"
            className={`admin-dialog-input ${fieldSizeClass("slug", "text")}`}
            value={draft}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            // Shown on request («Αλλαγή») or on a refused submit: either way the next key belongs here.
            autoFocus
            aria-invalid={error ? true : undefined}
            aria-describedby={inputDescribedBy}
            onChange={(event) => onDraftChange(event.target.value)}
            // On leaving the field the typed text becomes the folder name that will be used.
            onBlur={onBlur}
          />
        </>
      ) : (
        <p className="cp-folder-line">
          <span id={ids.line}>
            {ui("Όνομα φακέλου:")} <code>{folder || "—"}</code>
          </span>
          <button type="button" className="cp-link-button" aria-describedby={buttonDescribedBy} onClick={onEdit}>
            {ui("Αλλαγή")}
          </button>
        </p>
      )}
      {error ? (
        <p id={ids.error} className="admin-dialog-error">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p id={ids.notice} className="admin-dialog-hint">
          {notice}
        </p>
      ) : null}
      <p id={ids.hint} className="admin-dialog-hint">
        {ui("Το όνομα φακέλου δεν μπορεί να αλλάξει αργότερα.")}
      </p>
    </div>
  );
}

/** «Αφετηρία»: where a new site starts from. */
function SiteFormStartChoices({ name, start, offerDuplicate, onChange }: { name: string; start: NewSiteSource; offerDuplicate: boolean; onChange: (value: NewSiteSource) => unknown }) {
  return (
    <fieldset className="cp-choices">
      <legend>{ui("Αφετηρία")}</legend>
      {NEW_SITE_SOURCES.filter((option) => option.value !== "duplicate" || offerDuplicate).map((option) => (
        <label key={option.value} className="cp-choice">
          <input type="radio" name={name} value={option.value} checked={start === option.value} onChange={() => onChange(option.value)} />
          <span>{ui(option.label)}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** «Ιστότοπος προέλευσης»: the site a new one copies. */
function SiteFormFromField({
  ids,
  value,
  sites,
  fromError,
  describedBy,
  onChange,
}: {
  ids: { from: string; fromError: string };
  value: string;
  sites: readonly SiteSummary[];
  fromError: string | null;
  describedBy: (...list: (string | false | null)[]) => string | undefined;
  onChange: (value: string) => unknown;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={ids.from} className="admin-dialog-label">
        {ui("Ιστότοπος προέλευσης")}
        <RequiredMark />
      </label>
      <select
        id={ids.from}
        aria-required="true"
        className={`admin-dialog-input ${fieldSizeClass("", "select")}`}
        value={value}
        aria-invalid={fromError ? true : undefined}
        aria-describedby={describedBy(fromError && ids.fromError)}
        onChange={(event) => onChange(event.target.value)}
      >
        {sites.map((site) => (
          <option key={site.slug} value={site.slug}>
            {site.displayName} ({site.slug})
          </option>
        ))}
      </select>
      {fromError ? (
        <p id={ids.fromError} className="admin-dialog-error">
          {ui(fromError)}
        </p>
      ) : null}
    </div>
  );
}

/** «Περισσότερες επιλογές»: the closed fold with «Τυχαία παραλλαγή». */
function SiteFormMoreOptions({ id, vary, onChange }: { id: string; vary: boolean; onChange: (checked: boolean) => unknown }) {
  return (
    /* A rare choice (UXF-29): closed, so it is no part of every new site's form. */
    <details className="cp-more-options">
      <summary>{ui(MORE_OPTIONS_LABEL)}</summary>
      <div className="admin-dialog-field">
        <label className="cp-choice">
          <input type="checkbox" checked={vary} aria-describedby={`${id}-vary`} onChange={(event) => onChange(event.target.checked)} />
          <span>{ui("Τυχαία παραλλαγή")}</span>
        </label>
        <p id={`${id}-vary`} className="admin-dialog-hint">
          {ui("Ο νέος ιστότοπος ξεκινά με τυχαία χρώματα, γραμματοσειρές και διατάξεις ενοτήτων· τα κείμενα και οι φωτογραφίες μένουν ίδια.")}
        </p>
      </div>
    </details>
  );
}

interface CreateDialogProps {
  open: boolean;
  sites: readonly SiteSummary[];
  onCancel: () => void;
  onCreated: (created: { site: SiteMeta; url: string }) => void;
}

/** «Νέος ιστότοπος»: name, folder name, and where it starts from (DESIGN §4.7). */
export function NewSiteDialog({ open, sites, onCancel, onCreated }: CreateDialogProps) {
  const guard = useRequestGuard(onCancel);
  return (
    <Dialog
      open={open}
      lightDismiss
      title="Νέος ιστότοπος"
      description="Ο νέος ιστότοπος αποθηκεύεται σε δικό του φάκελο σε αυτόν τον υπολογιστή."
      onClose={guard.close}
    >
      <SiteForm mode="new" sites={sites} submitLabel="Δημιουργία" guard={guard} onCreated={onCreated} />
    </Dialog>
  );
}

/**
 * A copy of one site as a new, writable site: «Διπλότυπο του «…»» on a dashboard card and in the editor; «Αποθήκευση ως νέος ιστότοπος» gives its own `title`. `unsaved`: the editor could not save its last changes, so the copy is made
 * without them — said before the copy is made, not after.
 */
export function DuplicateSiteDialog({
  source,
  title = ui("Διπλότυπο του «{name}»", { name: source.displayName }),
  unsaved = false,
  ...props
}: CreateDialogProps & { source: Pick<SiteSummary, "slug" | "displayName">; title?: string; unsaved?: boolean }) {
  const guard = useRequestGuard(props.onCancel);
  const copied = ui("Ο νέος ιστότοπος παίρνει όλο το περιεχόμενο και τις εικόνες του «{name}» και επεξεργάζεται χωριστά· το ιστορικό εκδόσεων δεν αντιγράφεται.", { name: source.displayName });
  const description = unsaved ? `${copied} ${ui(UNSAVED_COPY_NOTE)}` : copied;
  return (
    <Dialog open={props.open} lightDismiss title={title} description={description} onClose={guard.close}>
      <SiteForm mode="duplicate" source={source} sites={props.sites} submitLabel="Δημιουργία διπλότυπου" guard={guard} onCreated={props.onCreated} />
    </Dialog>
  );
}

/** «Σύνδεση φακέλου» (once «Προβολή φακέλου»): an existing repository, linked and never written (DESIGN §4.7). */
export function LinkSiteDialog({ open, sites, onCancel, onCreated }: CreateDialogProps) {
  const guard = useRequestGuard(onCancel);
  return (
    <Dialog open={open} lightDismiss title="Σύνδεση φακέλου" description={LINK_DESCRIPTION} onClose={guard.close}>
      <SiteForm mode="link" sites={sites} submitLabel="Άνοιγμα" guard={guard} onCreated={onCreated} />
    </Dialog>
  );
}

/** « · {state}» after a site's folder in «Άνοιγμα…», the badge of its dashboard row; nothing for a site that has none. */
function stateAfterFolder(site: SiteSummary, infoBySlug: Readonly<Record<string, SitePublishInfo>>, now: number): string {
  const badge = localBadge(site, infoBySlug[site.slug] ?? UNPUBLISHED_INFO);
  // The dashboard's own guess, not a status check: an «Online» says so, in the row's words with the time (UXF-24).
  return badge ? ` · ${badgeText(badge, false, infoBySlug[site.slug] ?? UNPUBLISHED_INFO, now)}` : "";
}

/**
 * «Άνοιγμα…» of the editor's File menu: every other site of the workspace, as links to their editors. Plain
 * `<a>`s on purpose, not `Link`: a full page load, so the editor's `beforeunload` guard speaks when its last
 * save failed, and the next editor starts from a clean slate. `infoBySlug` (the publishing overview's sites) lets each
 * site show its state after its folder, as the dashboard's rows do; without it (the overview could not be read) no state shows.
 */
export function OpenSiteDialog({
  open,
  sites,
  currentSlug,
  infoBySlug,
  now,
  onCancel,
}: {
  open: boolean;
  sites: readonly SiteSummary[];
  currentSlug: string;
  infoBySlug?: Readonly<Record<string, SitePublishInfo>>;
  /** The clock the states count from; the dialog opens after a click, so it reads its own when none is given. */
  now?: number;
  onCancel: () => void;
}) {
  const [openedAt] = useState(() => Date.now());
  const clock = now ?? openedAt;
  const others = sites.filter((site) => site.slug !== currentSlug);
  const nameOf = (slug: string) => sites.find((site) => site.slug === slug)?.displayName ?? null;
  const firstOpenable = others.findIndex((site) => !site.broken);
  return (
    <Dialog
      open={open}
      lightDismiss
      title="Άνοιγμα ιστότοπου"
      description={others.length > 0 ? "Διαλέξτε τον ιστότοπο που θα ανοίξει στον επεξεργαστή." : "Δεν υπάρχει άλλος ιστότοπος στον χώρο εργασίας."}
      onClose={onCancel}
    >
      <style href="cp-site-dialogs" precedence="default">
        {SITE_DIALOG_STYLES}
      </style>
      {others.length > 0 ? (
        <ul className="cp-open-list">
          {others.map((site, index) => (
            <li key={site.slug}>
              {site.broken ? (
                <span className="cp-open-name">{site.displayName}</span>
              ) : (
                <a href={siteEditorPath(site.slug)} className="cp-open-name" {...(index === firstOpenable ? { [AUTOFOCUS]: "" } : {})}>
                  {site.displayName}
                </a>
              )}
              <span className="cp-open-meta">
                {siteSubtitle(site, nameOf)}
                {site.readOnly ? ui(" · Μόνο για ανάγνωση") : ""}
              </span>
              {/* The folder name tells apart sites that share a name; the state says which one is live (UXF-28). */}
              <span className="cp-open-meta">
                {ui("Όνομα φακέλου:")} <code>{site.slug}</code>
                {infoBySlug ? stateAfterFolder(site, infoBySlug, clock) : ""}
              </span>
              {site.broken ? <span className="cp-open-meta">{ui(site.broken)}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      <div className="admin-dialog-actions">
        <a href={DASHBOARD_PATH} className="admin-dialog-button cp-button-link">
          {ui("Οι ιστότοποί μου")}
        </a>
        <button type="button" className="admin-dialog-button" onClick={onCancel} {...(firstOpenable < 0 ? { [AUTOFOCUS]: "" } : {})}>
          {ui("Κλείσιμο")}
        </button>
      </div>
    </Dialog>
  );
}

/** What the done dialog's two ways out do: only the «Επεξεργασία» button opens the site; Esc and close do not. */
export function attachedDialogActions(
  done: AttachedSite,
  onAttached: (attached: AttachedSite) => void,
  onDoneClose: () => void,
): { open: () => void; close: () => void } {
  return { open: () => onAttached(done), close: onDoneClose };
}

/**
 * «Επεξεργασία εδώ…» (plan 36): what attaching a linked read-only site means, then — confirmed —
 * the request (`site-attach.ts` on the server). The dialog stays open with the route's own Greek sentence when it is
 * refused; once done it says so (and, when the settings' key cannot reach the site's Cloudflare account, which
 * operations stay off) and offers to open the site, now editable.
 */
export function AttachSiteDialog({
  open,
  site,
  onCancel,
  onAttached,
  onDoneClose,
  onOpenSettings,
}: {
  open: boolean;
  site: Pick<SiteSummary, "slug" | "displayName">;
  onCancel: () => void;
  /** «Επεξεργασία» on the done dialog: open the site, now editable. */
  onAttached: (attached: AttachedSite) => void;
  /** Esc or close on the done dialog: stay where the owner is (the dashboard reloads its list, the editor itself, now editable). */
  onDoneClose: () => void;
  /** The requirements name «Ρυθμίσεις δημοσίευσης…»: this button opens them over the dialog, which shows again after (UX-022). */
  onOpenSettings?: () => void;
}) {
  const guard = useRequestGuard(onCancel);
  const busy = guard.busy;
  const [error, setError] = useState<string | null>(null);
  const [technician, setTechnician] = useState<string | null>(null);
  const [done, setDone] = useState<AttachedSite | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    guard.start();
    setError(null);
    const result = await attachSiteRequest(site.slug);
    if (!guard.finish()) return;
    if (result.ok) setDone(result.value);
    else {
      setError(result.message);
      setTechnician(result.technician ?? null);
    }
  };

  if (done) {
    const actions = attachedDialogActions(done, onAttached, onDoneClose);
    return (
      <Dialog open={open} lightDismiss={false} title={ui(ATTACH_LABEL).replace("…", "")} description={attachedNotice(done, ui(NO_CLOUDFLARE_ACCESS_SENTENCE))} onClose={actions.close}>
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={actions.open} {...{ [AUTOFOCUS]: "" }}>
            {ui("Επεξεργασία")}
          </button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog open={open} lightDismiss={false} title={`${ui(ATTACH_LABEL).replace("…", "")}: ${site.displayName}`} description={ATTACH_DESCRIPTION} onClose={guard.close}>
      <style href="cp-site-dialogs" precedence="default">
        {SITE_DIALOG_STYLES}
      </style>
      <form onSubmit={submit} noValidate>
        <p className="admin-dialog-hint">{ui(ATTACH_REQUIREMENTS)}</p>
        <AttachSiteDialogRefusal error={error} technician={technician} />
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button admin-dialog-quiet" disabled={busy} onClick={guard.close}>
            {ui("Άκυρο")}
          </button>
          {onOpenSettings ? (
            <button type="button" className="admin-dialog-button" disabled={busy} onClick={onOpenSettings}>
              {ui(SETTINGS_LABEL)}
            </button>
          ) : null}
          <button type="submit" className="admin-dialog-button admin-dialog-primary" aria-busy={busy || undefined} aria-disabled={busy || undefined} {...{ [AUTOFOCUS]: "" }}>
            <WorkingIcon working={busy} />
            {ui(ATTACH_CONFIRM_LABEL)}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** The route's own sentence when attaching is refused, with the technician's command that may follow it. */
function AttachSiteDialogRefusal({ error, technician }: { error: string | null; technician: string | null }) {
  return (
    <>
      {error ? (
        <p className="admin-dialog-error cp-form-alert" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <TechnicianFold command={error ? technician : null} />
    </>
  );
}

/** One sentence and «Κλείσιμο»: a refusal that arrives after the dialog that asked has closed. */
export function MessageDialog({
  open,
  title,
  message,
  onClose,
  onOpenSettings,
  action,
}: {
  open: boolean;
  title: string;
  message: string;
  onClose: () => void;
  /** The sentence names «Ρυθμίσεις δημοσίευσης…»: this button opens them over the dialog, which shows again after (UX-022). */
  onOpenSettings?: () => void;
  /** One more button beside «Κλείσιμο» (the backup status's «Αντίγραφο ασφαλείας τώρα»): busy while it runs, its result in a live line. */
  action?: MessageAction;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");
  const run = useRef<MessageActionRun>({ running: false });
  const closeButton = useRef<HTMLButtonElement>(null);
  const press = () => {
    if (!action) return;
    void runMessageAction(action, run.current, { setBusy, announce: setResult, focusClose: () => closeButton.current?.focus() });
  };
  return (
    <Dialog open={open} lightDismiss title={title} description={message} onClose={onClose}>
      {action ? (
        <p className="admin-dialog-text" role="status">
          {result}
        </p>
      ) : null}
      <div className="admin-dialog-actions">
        <button type="button" ref={closeButton} className="admin-dialog-button admin-dialog-primary" onClick={onClose} {...{ [AUTOFOCUS]: "" }}>
          {ui("Κλείσιμο")}
        </button>
        {action ? (
          <button type="button" className="admin-dialog-button" aria-disabled={busy || undefined} onClick={press}>
            {ui(busy ? action.busyLabel : action.label)}
          </button>
        ) : null}
        {onOpenSettings && namesPublishSettings([message]) ? (
          <button type="button" className="admin-dialog-button" onClick={onOpenSettings}>
            {ui(SETTINGS_LABEL)}
          </button>
        ) : null}
      </div>
    </Dialog>
  );
}

const SITE_DIALOG_STYLES = `
.cp-choices { min-width: 0; margin: 0 0 0.9rem; padding: 0; border: 0; }
.cp-choices legend { padding: 0; margin: 0 0 0.3rem; font-weight: 600; font-size: 0.875rem; }
.cp-choice { display: flex; align-items: flex-start; gap: 0.5rem; min-height: 32px; padding: 0.2rem 0; cursor: pointer; }
.cp-choice input { flex: none; width: 18px; height: 18px; margin: 0.15rem 0 0; accent-color: ${P.ink}; }
.cp-folder-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.25rem 0.5rem; margin: 0; font-size: 0.9rem; }
.cp-folder-line code { padding: 0.1rem 0.35rem; border-radius: 4px; background: ${P.surfaceAlt}; font-family: ui-monospace, SFMono-Regular, Consolas, monospace; overflow-wrap: anywhere; }
.cp-link-button { font: inherit; font-size: 0.875rem; min-height: 32px; padding: 0.2rem 0.75rem; border: 1px solid ${P.control}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.cp-form-alert { margin: 0 0 0.75rem; }
.cp-more-options { margin: 0 0 0.9rem; }
.cp-more-options summary { min-height: 32px; display: flex; align-items: center; gap: 0.4rem; list-style: none; font-size: 0.875rem; font-weight: 600; cursor: pointer; }
.cp-more-options summary::-webkit-details-marker { display: none; }
.cp-more-options summary::before { content: ""; flex: none; width: 0.45rem; height: 0.45rem; margin: 0 0.15rem; border-right: 2px solid ${P.muted}; border-bottom: 2px solid ${P.muted}; transform: rotate(-45deg); transition: transform 120ms ease; }
.cp-more-options[open] summary::before { transform: rotate(45deg); }
@media (prefers-reduced-motion: reduce) { .cp-more-options summary::before { transition: none; } }
.cp-open-list { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.5rem; }
.cp-open-list li { display: flex; flex-direction: column; gap: 0.15rem; padding: 0.5rem 0.6rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-open-name { font-weight: 600; color: ${P.ink}; overflow-wrap: anywhere; }
a.cp-open-name { color: ${P.accentInk}; }
.cp-open-meta { font-size: 0.85rem; color: ${P.muted}; overflow-wrap: anywhere; }
a.cp-button-link { display: inline-flex; align-items: center; justify-content: center; text-decoration: none; box-sizing: border-box; }
.admin-dialog-button[aria-disabled="true"], .admin-dialog-button:disabled { opacity: 0.55; cursor: progress; }
@media (pointer: coarse) {
  .cp-choice, .cp-link-button, .cp-more-options summary { min-height: 44px; }
}
`;
