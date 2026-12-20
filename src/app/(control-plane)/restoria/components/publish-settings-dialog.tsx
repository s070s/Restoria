"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { AUTOFOCUS, Dialog, useDialogs } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { Banner } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import {
  isSettingsField,
  settingsFormFieldProblems,
  settingsProblemsByField,
  settingsStatusLine,
  SETTINGS_FIELDS,
  SETTINGS_LABEL,
  type SettingsField,
  type SettingsFieldProblem,
  requiredSettingsFields,
} from "../lib/publish-copy";
import { KEY_LIMITED_PROBLEM } from "../lib/key-widening";
import { GH_LOGIN } from "../lib/technician-commands";
import type { SecretsStatus } from "../publish/secrets";
import { saveSettingsRequest, settingsRequest } from "./publish-api";
import { ColleaguesSection, type ColleaguesHandle } from "./colleagues-section";
import { KeyPermissionsList } from "./key-permissions-list";
import { CLOSE, menuTitle, KeyWideningNote } from "./publish-dialog-parts";
import { WordsLink } from "./words-dialog";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";
import { useShownFields } from "./shown-fields";
import { TechnicianFold } from "./technician-fold";

// ---------------------------------------------------------------------------------------------------------
// «Ρυθμίσεις δημοσίευσης…»

/** One text field of the settings, with its hint (when it has one) and, when it is wrong, its problem under it. */
function SettingField(props: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  problem: string | null;
  /** A secret (a key): typed, never shown, never offered by the browser's form filling. */
  secret?: boolean;
  /** The form cannot be saved with it empty: marked «*». */
  required?: boolean;
  /** The field the dialog opens with. */
  first?: boolean;
  /** Called when the field loses the focus (its problem is shown from then on). */
  onLeave?: () => void;
}) {
  const hintId = props.hint ? `${props.id}-hint` : null;
  const errorId = props.problem ? `${props.id}-error` : null;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className="admin-dialog-field">
      <label htmlFor={props.id} className="admin-dialog-label">
        {ui(props.label)}
        {props.required ? <RequiredMark /> : null}
      </label>
      <input
        id={props.id}
        type={props.secret ? "password" : "text"}
        aria-required={props.required || undefined}
        className={`admin-dialog-input ${fieldSizeClass(props.secret ? "token" : "name", "text")}`}
        value={props.value}
        autoComplete={props.secret ? "new-password" : "off"}
        spellCheck={false}
        aria-describedby={describedBy}
        aria-invalid={props.problem ? true : undefined}
        onChange={(event) => props.onChange(event.target.value)}
        onBlur={props.onLeave}
        {...(props.first ? { [AUTOFOCUS]: "" } : {})}
      />
      {props.hint ? (
        <p id={`${props.id}-hint`} className="admin-dialog-hint">
          {ui(props.hint)}
        </p>
      ) : null}
      {props.problem ? (
        <p id={`${props.id}-error`} className="admin-dialog-error cp-form-alert" role="alert">
          {ui(props.problem)}
        </p>
      ) : null}
    </div>
  );
}

/** The end of each settings field's element id (`<dialog id>-<end>`): a problem moves the focus to its field. */
const SETTING_FIELD_IDS: Readonly<Record<SettingsField, string>> = {
  cloudflareApiToken: "token",
  githubOrg: "org",
  expectedGithubLogin: "login",
};

function settingFieldId(dialogId: string, field: SettingsField): string {
  return `${dialogId}-${SETTING_FIELD_IDS[field]}`;
}

/** Leaving a field shows its problem only when something was typed; an empty field shows it at «Αποθήκευση». */
export function leaveShowsProblem(value: string): boolean {
  return value.trim() !== "";
}

/** What the technician needs besides the command (UXF-18: the command is `GH_LOGIN`, shown by `TechnicianFold`). */
const TECHNICIAN_LOGIN_NOTE = "Μία φορά, ως αυτός ο λογαριασμός· ο προεπιλεγμένος λογαριασμός του gh δεν έχει σημασία.";

const CLOSE_UNSAVED_TITLE = "Κλείσιμο χωρίς αποθήκευση;";
const CLOSE_UNSAVED_MESSAGE = "Έχετε αλλαγές που δεν αποθηκεύτηκαν. Αν κλείσετε τώρα, θα χαθούν.";

/**
 * The sheet's one «Αποθήκευση» (UXF-07): the settings first, then the colleagues' list, always both, so the list is
 * stored even when the Cloudflare key check refused (that check needs the network, the list does not). `true` only
 * when both were stored. `skipSettings`: only the list changed and the key is saved, so the online key re-check (which
 * can fail offline and would show a red settings sentence for a list that did save) is left out.
 */
export async function saveSettingsSheet(
  steps: { saveSettings: () => Promise<boolean>; saveColleagues: () => Promise<boolean> },
  options: { skipSettings?: boolean } = {},
): Promise<boolean> {
  const settingsStored = options.skipSettings ? true : await steps.saveSettings();
  const colleaguesStored = await steps.saveColleagues();
  return settingsStored && colleaguesStored;
}

/**
 * Something typed in the settings fields that no «Αποθήκευση» has stored. Before the settings loaded (`status` null,
 * e.g. the load failed) any typed value counts.
 */
export function hasUnsavedSettingsInput(
  status: { githubOrg: string | null; expectedGithubLogin: string | null } | null,
  values: { token: string; githubOrg: string; githubLogin: string },
): boolean {
  if (values.token.trim() !== "") return true;
  const storedOrg = status?.githubOrg ?? "";
  const storedLogin = status?.expectedGithubLogin ?? "";
  return values.githubOrg.trim() !== storedOrg || values.githubLogin.trim() !== storedLogin;
}

/**
 * A field's value once the stored settings arrive: the stored one, unless the operator already typed in the field while
 * they loaded (the fields start empty; that typing is kept, so it is neither lost nor closed without the unsaved-input
 * question).
 */
export function valueAfterLoad(current: string, stored: string | null): string {
  if (current !== "") return current;
  return stored ?? "";
}

/** Said in the bottom bar above «Αποθήκευση», which points to it: a title shows only on a mouse hover (UXF2-B7-C). */
const SAVE_CHECKS_HINT = "Η αποθήκευση ελέγχει και ότι τα κλειδιά δουλεύουν.";

/** A stored key's hint: the key is never shown, an empty field keeps it. */
const STORED_KEY_HINT =
  "Υπάρχει αποθηκευμένο κλειδί, που δεν εμφανίζεται ποτέ. Αφήστε το πεδίο κενό για να το κρατήσετε ή επικολλήστε νέο για να το αντικαταστήσετε.";

export function SettingsDialog({ onClose, returnLabel, onSaved }: { onClose: () => void; returnLabel?: string | null; onSaved?: (status: SecretsStatus) => void }) {
  const id = useId();
  const [status, setStatus] = useState<SecretsStatus | null>(null);
  const [token, setToken] = useState("");
  const [githubOrg, setGithubOrg] = useState("");
  const [githubLogin, setGithubLogin] = useState("");
  /** The route's refusal of a field (the form's own rules passed, the server's did not). */
  const [fieldProblem, setFieldProblem] = useState<SettingsFieldProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = useShownFields<SettingsField>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newKeyRefused, setNewKeyRefused] = useState(false);
  const fieldId = (field: SettingsField) => settingFieldId(id, field);
  const colleagues = useRef<ColleaguesHandle>(null);
  const dialogs = useDialogs();

  // A refused field takes the focus, so its sentence (under it) is read first.
  useEffect(() => {
    if (fieldProblem) document.getElementById(settingFieldId(id, fieldProblem.field))?.focus();
  }, [fieldProblem, id]);

  /** Every problem of the values now, by field; a field shows its own once it was left or «Αποθήκευση» was pressed. */
  const problems = settingsProblemsByField(
    settingsFormFieldProblems({ token, githubOrg, githubLogin }, status?.configured ?? false, newKeyRefused),
  );
  const problemOf = (field: SettingsField): string | null => {
    if (fieldProblem?.field === field) return fieldProblem.message;
    return shown.isShown(field) ? (problems.get(field) ?? null) : null;
  };
  const valueOf = (field: SettingsField): string =>
    field === "cloudflareApiToken" ? token : field === "githubOrg" ? githubOrg : githubLogin;
  // An empty field shows its problem only at «Αποθήκευση»: its sentence would move «Συνεργάτες» under the pointer
  const leave = (field: SettingsField) => () => {
    if (leaveShowsProblem(valueOf(field))) shown.leave(field);
  };
  const required = requiredSettingsFields(status?.configured ?? false);

  /** A field's `onChange`: its red sentence (and the form's) goes as soon as the operator changes it. */
  const edit = (field: SettingsField, set: (value: string) => void) => (value: string) => {
    set(value);
    // A change after a save is not checked yet: «Ο έλεγχος πέτυχε.» goes, in the footer and the status line (UXF3-S review).
    setSaved(false);
    setError(null);
    if (fieldProblem?.field === field) setFieldProblem(null);
  };

  useEffect(() => {
    void settingsRequest().then((result) => {
      if (!result.ok) return setError(result.message);
      setStatus(result.value);
      const stored = result.value;
      setGithubOrg((current) => valueAfterLoad(current, stored.githubOrg));
      setGithubLogin((current) => valueAfterLoad(current, stored.expectedGithubLogin));
    });
  }, []);

  /** The settings' own part of the save: `true` when stored. */
  const saveSettings = async (): Promise<boolean> => {
    const typedKey = token.trim() !== "";
    const result = await saveSettingsRequest({ cloudflareApiToken: token, githubOrg, expectedGithubLogin: githubLogin });
    // The key leaves the page as soon as it was sent, whatever the answer; a refused one must be pasted again
    // (an empty field would quietly check and keep the old key).
    setToken("");
    setNewKeyRefused(!result.ok && typedKey);
    if (!result.ok) {
      // The route names the field it refused (`details.field`): its sentence goes under that field.
      const refused = result.body?.field;
      if (isSettingsField(refused)) setFieldProblem({ field: refused, message: result.message });
      else setError(result.message);
      return false;
    }
    setStatus(result.value);
    setSaved(true);
    onSaved?.(result.value);
    return true;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setSaved(false);
    setError(null);
    shown.submit();
    setFieldProblem(null);
    // The first wrong field (in the form's order) takes the focus; every wrong field shows its sentence now.
    const firstWrong = SETTINGS_FIELDS.find((field) => problems.has(field));
    if (firstWrong) return document.getElementById(fieldId(firstWrong))?.focus();
    if (colleagues.current && !colleagues.current.check()) return;
    setBusy(true);
    // Only the list changed and the key is saved: no online key re-check. A plain «Αποθήκευση» with no change at all
    // still re-checks (the key-permissions edit link relies on that).
    const onlyColleaguesChanged =
      status?.configured === true && !hasUnsavedSettingsInput(status, { token, githubOrg, githubLogin }) && colleagues.current?.hasChanges() === true;
    await saveSettingsSheet(
      { saveSettings, saveColleagues: () => colleagues.current?.save() ?? Promise.resolve(true) },
      { skipSettings: onlyColleaguesChanged },
    );
    setBusy(false);
  };

  /** Something typed or changed in the sheet that no «Αποθήκευση» has stored yet. */
  const hasUnsavedInput = (): boolean =>
    hasUnsavedSettingsInput(status, { token, githubOrg, githubLogin }) || colleagues.current?.hasChanges() === true;
  // «Κλείσιμο», Esc and the sheet's ✕ never drop typed input without asking; while a save runs they do nothing
  // (closing then would unmount the list before it is sent).
  const requestClose = async () => {
    if (busy) return;
    if (!hasUnsavedInput()) return onClose();
    const confirmed = await dialogs.confirm({ title: CLOSE_UNSAVED_TITLE, message: CLOSE_UNSAVED_MESSAGE, confirmLabel: CLOSE, destructive: true });
    if (confirmed) onClose();
  };

  return (
    <Dialog
      open
      lightDismiss={false}
      title={menuTitle(SETTINGS_LABEL)}
      description="Το κλειδί Cloudflare και ο λογαριασμός GitHub με τα οποία δημοσιεύει αυτός ο υπολογιστής. Αποθηκεύονται μόνο εδώ, εκτός κάθε αποθετηρίου."
      onClose={requestClose}
      placement="side"
      footer={
        // The sheet's one «Αποθήκευση» (settings and colleagues, one form: `form`), beside «Κλείσιμο»; its hint sits above
        // them in the pinned footer, so it is seen without scrolling the long sheet (UXF2-B7-C review).
        <SettingsDialogFooter id={id} saved={saved} busy={busy} closeLabel={ui(returnLabel ?? CLOSE)} onClose={requestClose} />
      }
    >
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <form id={`${id}-form`} onSubmit={submit} noValidate>
        <RequiredLegend />
        <SettingsDialogStatus status={status} saved={saved} />
        <SettingsDialogFields
          fieldId={fieldId}
          keySaved={status?.configured === true}
          values={{ token, githubOrg, githubLogin }}
          setters={{ setToken, setGithubOrg, setGithubLogin }}
          edit={edit}
          problemOf={problemOf}
          leave={leave}
          required={required}
        />
        {error ? <Banner title={ui("Δεν έγινε: {title}", { title: ui("Αποθήκευση") })}>{ui(error)}</Banner> : null}
        {/* «Συνεργάτες» sit in the same form: the one «Αποθήκευση» stores them after the settings (saveSettingsSheet). */}
        <ColleaguesSection handle={colleagues} />
        <WordsLink />
      </form>
      {dialogs.element}
    </Dialog>
  );
}

/** The pinned footer: the hint above «Κλείσιμο» and «Αποθήκευση» (which submits the sheet's one form). */
function SettingsDialogFooter({ id, saved, busy, closeLabel, onClose }: { id: string; saved: boolean; busy: boolean; closeLabel: string; onClose: () => unknown }) {
  return (
    <>
      <p className="admin-dialog-hint cp-footer-hint" id={`${id}-save-hint`}>
        {ui(saved ? "Ο έλεγχος πέτυχε." : SAVE_CHECKS_HINT)}
      </p>
      <button type="button" className="admin-dialog-button" onClick={onClose}>
        {closeLabel}
      </button>
      <button
        type="submit"
        form={`${id}-form`}
        className="admin-dialog-button admin-dialog-primary"
        aria-disabled={busy || undefined}
        aria-describedby={`${id}-save-hint`}
      >
        {busy ? ui("Γίνεται έλεγχος…") : ui("Αποθήκευση")}
      </button>
    </>
  );
}

/** What is known about the saved settings: the status line, the key's limits and the permissions the key needs. */
function SettingsDialogStatus({ status, saved }: { status: SecretsStatus | null; saved: boolean }) {
  return (
    <>
      <p className="cp-publish-notice" role="status">
        {status ? ui(settingsStatusLine(status)) : ui("Φόρτωση…")}
        {saved ? ` ${ui("Ο έλεγχος πέτυχε.")}` : ""}
      </p>
      {status?.allAccounts === false ? <KeyWideningNote problem={KEY_LIMITED_PROBLEM} /> : null}
      {status ? <KeyPermissionsList groups={status.keyPermissionGroups} keySaved={status.configured} /> : null}
    </>
  );
}

/** The three text fields (Cloudflare key, GitHub organisation, GitHub account) and the technician's command. */
function SettingsDialogFields({
  fieldId,
  keySaved,
  values,
  setters,
  edit,
  problemOf,
  leave,
  required,
}: {
  fieldId: (field: SettingsField) => string;
  /** A key is stored: the key field says so and an empty field keeps it. */
  keySaved: boolean;
  values: { token: string; githubOrg: string; githubLogin: string };
  setters: { setToken: (value: string) => unknown; setGithubOrg: (value: string) => unknown; setGithubLogin: (value: string) => unknown };
  edit: (field: SettingsField, set: (value: string) => void) => (value: string) => void;
  problemOf: (field: SettingsField) => string | null;
  leave: (field: SettingsField) => () => void;
  required: ReadonlySet<SettingsField>;
}) {
  return (
    <>
      <SettingField
        id={fieldId("cloudflareApiToken")}
        label="Κλειδί Cloudflare"
        hint={keySaved ? STORED_KEY_HINT : ui("Δημιουργήστε το στο Cloudflare με τα δικαιώματα της λίστας και επικολλήστε το εδώ.")}
        value={values.token}
        onChange={edit("cloudflareApiToken", setters.setToken)}
        problem={problemOf("cloudflareApiToken")} onLeave={leave("cloudflareApiToken")}
        required={required.has("cloudflareApiToken")}
        secret
        first
      />
      <SettingField id={fieldId("githubOrg")} label="Οργανισμός GitHub" hint="Το όνομα του οργανισμού στο github.com όπου μπαίνουν τα αντίγραφα των ιστότοπων (το δίνει ο τεχνικός σας)." value={values.githubOrg} onChange={edit("githubOrg", setters.setGithubOrg)} problem={problemOf("githubOrg")} onLeave={leave("githubOrg")} required={required.has("githubOrg")} />
      <SettingField
        id={fieldId("expectedGithubLogin")}
        label="Λογαριασμός GitHub"
        hint="Ο λογαριασμός GitHub με τον οποίο δημοσιεύει ο επεξεργαστής."
        value={values.githubLogin}
        onChange={edit("expectedGithubLogin", setters.setGithubLogin)}
        problem={problemOf("expectedGithubLogin")} onLeave={leave("expectedGithubLogin")}
        required={required.has("expectedGithubLogin")}
      />
      <TechnicianFold command={GH_LOGIN} note={TECHNICIAN_LOGIN_NOTE} />
    </>
  );
}
