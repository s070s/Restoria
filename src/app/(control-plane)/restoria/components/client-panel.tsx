"use client";

import { Fragment, useEffect, useId, useState, type FormEvent, type MutableRefObject, type ReactNode } from "react";
import { useDialogs } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { ui } from "@/lib/ui-text";
import {
  CLIENT_HINTS,
  CLIENT_LABELS,
  CLIENT_STATUSES,
  CLIENT_FIELD_ORDER,
  cleanClient,
  clientProblems,
  requiredClientRecordFields,
  type ClientField,
  type ClientFields,
  type ClientNextStep,
  type ClientProblem,
} from "../lib/client-rules";
import {
  accountsSummary,
  CLIENT_COMMUNICATION_TITLE,
  CLIENT_DETAILS_TITLE,
  CREATE_SITE_HINT,
  CREATE_SITE_LABEL,
  DELETE_CLIENT_LABEL,
  deleteClientQuestion,
  DELETING_LABEL,
  FROM_SITE_HINT,
  NEW_CLIENT_LABEL,
  NO_SITE,
  NO_SPECIALTY,
  OPEN_SITE_LABEL,
  SAVE_LABEL,
  SAVED_NOTICE,
  SAVING_LABEL,
  siteOptionLabel,
  statusLabel,
} from "../lib/clients-copy";
import { newSiteForClientPath, siteEditorPath } from "../lib/dashboard-copy";
import type { PublishOverview } from "../lib/publish-copy";
import { SPECIALTY_CHOICES } from "../lib/specialties";
import type { DetailPatch } from "../lib/client-selection";
import { createClientRequest, deleteClientRequest, saveClientRequest, type ClientPageData } from "./client-api";
import { accountsProblem, EMPTY_ACCOUNTS, filledAccountCount } from "../lib/client-accounts";
import { AccountsFields, accountInputId, PANEL_ACCOUNT_CLASSES } from "./accounts-fields";
import { ClientCloudflare } from "./client-cloudflare";
import { ClientEmail } from "./client-email";
import { ClientSample } from "./client-sample";
import { ClientTasks } from "./client-tasks";
import { useShownFields } from "./shown-fields";
import { specialtyLabel } from "./specialty-label";

/**
 * One client of «Πελάτες» (plan 39 task 6; ordered by RS-UX-FIX-08, UX-031): first the site action — «Δημιουργία ιστότοπου» (the
 * dashboard's «Νέος πελάτης…», filled from him and linked to him afterwards), or «Άνοιγμα ιστότοπου» once his «Ιστότοπος» is a
 * site of the dashboard — then three groups: «Στοιχεία πελάτη» (his fields, which «Αποθήκευση» checks here and in the route, and
 * his site on «Cloudflare»), «Εργασίες» and «Επικοινωνία» (his «Δείγμα ιστότοπου» and his «Email»). A new client shows the
 * fields only; the rest comes with the first save.
 */

/** A site of the dashboard, with what its publishing buttons need to know. */
export interface SiteChoice {
  readonly slug: string;
  readonly displayName: string;
  readonly revision: number;
  readonly readOnly: boolean;
  readonly broken: string | null;
}

const EMPTY: ClientFields = { name: "", status: "prospect", specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: "", accounts: EMPTY_ACCOUNTS };
const TEXT_FIELDS: readonly { field: "city" | "email" | "phone"; type: "text" | "email" | "tel" }[] = [
  { field: "city", type: "text" },
  { field: "email", type: "email" },
  { field: "phone", type: "tel" },
];

function fieldsOf(detail: ClientPageData | null): ClientFields {
  if (!detail) return EMPTY;
  const { name, status, specialtyId, city, email, phone, notes, siteSlug, accounts } = detail.client;
  return { name, status, specialtyId, city, email, phone, notes, siteSlug, accounts: accounts ?? EMPTY_ACCOUNTS };
}

/**
 * The client's site: open it in the editor when his «Ιστότοπος» is one of the dashboard's, else make it from him.
 * Plain links: a full page load, as every way into the editor and into the dashboard's dialogs is.
 */
function SiteLink({ clientId, siteSlug, sites }: { clientId: number; siteSlug: string; sites: readonly SiteChoice[] }) {
  const hintId = useId();
  const linked = siteSlug !== "" && sites.some((site) => site.slug === siteSlug);
  if (linked) {
    return (
      <p className="cp-dash-actions">
        <a className="cp-button" href={siteEditorPath(siteSlug)}>
          {ui(OPEN_SITE_LABEL)}
        </a>
      </p>
    );
  }
  return (
    <div className="cp-dash-actions">
      <a className="cp-button" href={newSiteForClientPath(clientId)} aria-describedby={hintId}>
        {ui(CREATE_SITE_LABEL)}
      </a>
      <span id={hintId} className="cp-clients-hint">
        {ui(CREATE_SITE_HINT)}
      </span>
    </div>
  );
}

/** A refusal's field (`details.field`), else `null` (said under the form). */
function refusalProblem(body: Record<string, unknown> | null, message: string): ClientProblem | null {
  const field = body?.field;
  return typeof field === "string" && field in CLIENT_LABELS ? { field: field as ClientField, message } : null;
}

/** Whether the form's values differ from what is stored: leaving then asks first (UXF-03). */
function hasUnsavedChanges(values: ClientFields, stored: ClientFields): boolean {
  return JSON.stringify(values) !== JSON.stringify(stored);
}

export function ClientPanel({
  detail,
  sites,
  overview,
  onSaved,
  onChanged = () => {},
  onDeleted = () => {},
  onDirtyChange = () => {},
  saveRef,
}: {
  /** `null`: a new client. */
  detail: ClientPageData | null;
  sites: readonly SiteChoice[];
  overview: PublishOverview;
  onSaved: (detail: ClientPageData) => void;
  /** A part of the panel changed the stored client (a task, a sample, an email); `nextStep`: his row's «next step» when a tasks answer sent it. */
  onChanged?: (clientId: number, patch: DetailPatch, nextStep?: ClientNextStep | null) => void;
  /** «Διαγραφή» removed the client with this id. */
  onDeleted?: (clientId: number) => void;
  /** The form now has (or no longer has) changes that are not saved. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Filled with the panel's «Αποθήκευση» (`true` when it saved), for the screen's «Αποθήκευση αλλαγών του πελάτη;» question. */
  saveRef?: MutableRefObject<(() => Promise<boolean>) | null>;
}) {
  const id = useId();
  const dialogs = useDialogs();
  const [deleting, setDeleting] = useState(false);
  const [values, setValues] = useState<ClientFields>(() => fieldsOf(detail));
  /** The values as stored: the start, then each saved answer. */
  const [stored, setStored] = useState<ClientFields>(() => fieldsOf(detail));
  const dirty = hasUnsavedChanges(values, stored);
  /** A refusal of the route (the form's own rules passed, the server's did not). */
  const [refusal, setRefusal] = useState<ClientProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = useShownFields<ClientField>();
  const [savedNotice, setSavedNotice] = useState(false);
  const [busy, setBusy] = useState(false);
  /** The accounts fold as the Owner left it; a problem opens it besides. */
  const [userOpen, setUserOpen] = useState(false);
  const fieldId = (field: ClientField) => `${id}-${field}`;
  const required = requiredClientRecordFields();
  /** The fields his linked site answers (RS-UX-FIX-01): shown from the site, changed in the editor. */
  const fromSite: readonly ClientField[] = detail?.client.fromSite ?? [];
  const lockedBySite = (name: ClientField) => fromSite.includes(name);

  /** Every problem of the values now, by field; a field shows its own once it was left or «Αποθήκευση» was pressed. */
  const problems = clientProblems(cleanClient(values));
  const problemOf = (name: ClientField): string | null => {
    if (refusal?.field === name) return refusal.message;
    return shown.isShown(name) ? (problems[name] ?? null) : null;
  };

  const accountsWrong = problemOf("accounts");
  const accountsMessage = accountsWrong ? ui(accountsWrong) : null;

  const change = (field: ClientField, value: ClientFields[ClientField]) => {
    setSavedNotice(false);
    if (refusal?.field === field) setRefusal(null);
    setValues((current) => ({ ...current, [field]: value }));
  };

  // The screen asks about unsaved changes before it leaves this client; it reads them from here.
  useEffect(() => {
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  /** The first wrong field takes the focus; for the accounts, the input of the part that is wrong. */
  const focusField = (name: ClientField, cleaned: ClientFields) => {
    const accountProblem = name === "accounts" ? accountsProblem(cleaned.accounts ?? EMPTY_ACCOUNTS) : null;
    const target = accountProblem ? accountInputId(id, accountProblem.kind, accountProblem.part) : fieldId(name);
    document.getElementById(target)?.focus();
  };

  /** Checks and stores the form; `true` when it was saved (a wrong field or a refusal answers `false`). */
  const save = async (): Promise<boolean> => {
    if (busy) return false;
    setSavedNotice(false);
    setError(null);
    const cleaned = cleanClient(values);
    shown.submit();
    const firstWrong = CLIENT_FIELD_ORDER.find((name) => clientProblems(cleaned)[name] !== undefined);
    if (firstWrong) {
      focusField(firstWrong, cleaned);
      return false;
    }
    setRefusal(null);
    setBusy(true);
    const result = detail ? await saveClientRequest(detail.client.id, cleaned) : await createClientRequest(cleaned);
    setBusy(false);
    if (!result.ok) {
      const refused = refusalProblem(result.body, result.message);
      if (refused) setRefusal(refused);
      else setError(result.message);
      return false;
    }
    setValues(fieldsOf(result.value));
    setStored(fieldsOf(result.value));
    shown.reset();
    setSavedNotice(true);
    onSaved(result.value);
    return true;
  };

  useEffect(() => {
    if (!saveRef) return;
    saveRef.current = save;
    return () => {
      saveRef.current = null;
    };
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await save();
  };

  const remove = async () => {
    if (!detail || busy || deleting) return;
    const confirmed = await dialogs.confirm({
      title: ui(DELETE_CLIENT_LABEL),
      message: deleteClientQuestion(detail.client.name),
      confirmLabel: ui(DELETE_CLIENT_LABEL),
      destructive: true,
    });
    if (!confirmed) return;
    setError(null);
    setDeleting(true);
    const result = await deleteClientRequest(detail.client.id);
    setDeleting(false);
    if (!result.ok) return setError(result.message);
    onDeleted(detail.client.id);
  };

  /** A fact the linked site answers: plain text (a term and its value), not a box that looks editable (UXF-03). */
  const lockedFact = (name: ClientField) => {
    const choice = name === "specialtyId" ? SPECIALTY_CHOICES.find((specialty) => specialty.id === values.specialtyId) : undefined;
    const value = choice ? specialtyLabel(choice) : String(values[name] ?? "");
    return <ClientPanelLockedFact fieldId={fieldId(name)} label={CLIENT_LABELS[name]} value={value} />;
  };

  /** The field's label, control, hint and (when refused) its sentence. */
  const field = (name: ClientField, control: ReactNode, wide = false) => {
    if (lockedBySite(name)) return lockedFact(name);
    const wrong = problemOf(name);
    return (
      <div className={wide ? "cp-clients-field cp-clients-wide" : "cp-clients-field"}>
        <label htmlFor={fieldId(name)}>
          {ui(CLIENT_LABELS[name])}
          {required.has(name) ? <RequiredMark /> : null}
        </label>
        {control}
        <span id={`${fieldId(name)}-hint`} className="cp-clients-hint">
          {ui(CLIENT_HINTS[name])}
        </span>
        {wrong ? (
          <p id={`${fieldId(name)}-error`} className="cp-clients-error" role="alert">
            {ui(wrong)}
          </p>
        ) : null}
      </div>
    );
  };
  const described = (name: ClientField) => ({
    id: fieldId(name),
    "aria-describedby": problemOf(name) ? `${fieldId(name)}-hint ${fieldId(name)}-error` : `${fieldId(name)}-hint`,
    "aria-invalid": problemOf(name) !== null || undefined,
    "aria-required": required.has(name) || undefined,
    onBlur: () => shown.leave(name),
  });

  return (
    <div>
      <h2 tabIndex={-1}>{detail ? detail.client.name : ui(NEW_CLIENT_LABEL)}</h2>
      {detail ? <SiteLink clientId={detail.client.id} siteSlug={detail.client.siteSlug} sites={sites} /> : null}
      <h3 id={`${id}-details`}>{ui(CLIENT_DETAILS_TITLE)}</h3>
      <form className="cp-clients-form" aria-labelledby={`${id}-details`} onSubmit={submit} noValidate>
        <div className="cp-clients-wide">
          <RequiredLegend />
        </div>
        <ClientPanelFields field={field} described={described} values={values} sites={sites} change={change} />
        <ClientPanelAccounts
          id={id}
          accounts={values.accounts ?? EMPTY_ACCOUNTS}
          open={userOpen || accountsMessage !== null}
          message={accountsMessage}
          onToggle={setUserOpen}
          onLeave={() => shown.leave("accounts")}
          onChange={(accounts) => change("accounts", accounts)}
        />
        {field("notes", <textarea {...described("notes")} className={`cp-input ${fieldSizeClass("notes", "multiline")}`} value={values.notes} onChange={(event) => change("notes", event.target.value)} />, true)}
        <ClientPanelActions busy={busy} deleting={deleting} savedNotice={savedNotice} canDelete={detail !== null} onDelete={() => void remove()} />
        {error ? (
          <p className="cp-clients-wide cp-notice cp-notice-error" role="alert">
            {ui(error)}
          </p>
        ) : null}
      </form>
      {detail ? <ClientPanelSaved detail={detail} sites={sites} overview={overview} onChanged={onChanged} /> : null}
      {dialogs.element}
    </div>
  );
}

/** What `described` puts on a field's control: its id, its hint and error links, and its required and invalid marks. */
interface DescribedProps {
  id: string;
  "aria-describedby": string;
  "aria-invalid": true | undefined;
  "aria-required": true | undefined;
  onBlur: () => void;
}

type AccountsValue = NonNullable<ClientFields["accounts"]>;

/** A fact the linked site answers: plain text (a term and its value), not a box that looks editable (UXF-03). */
function ClientPanelLockedFact({ fieldId, label, value }: { fieldId: string; label: string; value: string }) {
  return (
    <dl className="cp-clients-field cp-clients-locked">
      <dt>{ui(label)}</dt>
      <dd id={fieldId}>{value || "—"}</dd>
      <dd className="cp-clients-hint">{ui(FROM_SITE_HINT)}</dd>
    </dl>
  );
}

/** The form's name, status, specialty, city, email, phone and site controls, each in its `field` shell. */
function ClientPanelFields({
  field,
  described,
  values,
  sites,
  change,
}: {
  field: (name: ClientField, control: ReactNode, wide?: boolean) => ReactNode;
  described: (name: ClientField) => DescribedProps;
  values: ClientFields;
  sites: readonly SiteChoice[];
  change: (field: ClientField, value: ClientFields[ClientField]) => void;
}) {
  return (
    <>
      {field("name", <input
          {...described("name")}
          className={`cp-input ${fieldSizeClass("name", "text")}`}
          autoComplete="off"
          value={values.name}
          onChange={(event) => change("name", event.target.value)}
        />)}
      {field(
        "status",
        <select {...described("status")} className={`cp-input ${fieldSizeClass("", "select")}`} value={values.status} onChange={(event) => change("status", event.target.value)}>
          {CLIENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {ui(statusLabel(status))}
            </option>
          ))}
        </select>,
      )}
      {field(
        "specialtyId",
        <select {...described("specialtyId")} className={`cp-input ${fieldSizeClass("", "select")}`} value={values.specialtyId} onChange={(event) => change("specialtyId", event.target.value)}>
          <option value="">{ui(NO_SPECIALTY)}</option>
          {SPECIALTY_CHOICES.map((specialty) => (
            <option key={specialty.id} value={specialty.id}>
              {specialtyLabel(specialty)}
            </option>
          ))}
        </select>,
      )}
      {TEXT_FIELDS.map(({ field: name, type }) => (
        <Fragment key={name}>
          {field(
            name,
            <input
              {...described(name)}
              className={`cp-input ${fieldSizeClass(name, type)}`}
              type={type}
              autoComplete="off"
              spellCheck={false}
              value={values[name]}
              onChange={(event) => change(name, event.target.value)}
            />,
          )}
        </Fragment>
      ))}
      {field(
        "siteSlug",
        <select {...described("siteSlug")} className={`cp-input ${fieldSizeClass("", "select")}`} value={values.siteSlug} onChange={(event) => change("siteSlug", event.target.value)}>
          <option value="">{ui(NO_SITE)}</option>
          {sites.map((site) => (
            <option key={site.slug} value={site.slug}>
              {siteOptionLabel(site)}
            </option>
          ))}
          {values.siteSlug && !sites.some((site) => site.slug === values.siteSlug) ? <option value={values.siteSlug}>{values.siteSlug}</option> : null}
        </select>,
      )}
    </>
  );
}

/** The accounts fold. */
function ClientPanelAccounts({
  id,
  accounts,
  open,
  message,
  onToggle,
  onLeave,
  onChange,
}: {
  id: string;
  accounts: AccountsValue;
  open: boolean;
  message: string | null;
  onToggle: (open: boolean) => void;
  onLeave: () => void;
  onChange: (accounts: AccountsValue) => void;
}) {
  return (
    // Closed until wanted; it opens itself on a problem so a wrong account is never hidden (as FoldedGroup does).
    <details className="cp-clients-wide cp-clients-advanced" open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary>{accountsSummary(filledAccountCount(accounts))}</summary>
      <AccountsFields idPrefix={id} value={accounts} classes={PANEL_ACCOUNT_CLASSES} problem={message} onLeave={onLeave} onChange={onChange} />
    </details>
  );
}

/** «Αποθήκευση», what it reported, and «Διαγραφή» (a saved client only). */
function ClientPanelActions({
  busy,
  deleting,
  savedNotice,
  canDelete,
  onDelete,
}: {
  busy: boolean;
  deleting: boolean;
  savedNotice: boolean;
  canDelete: boolean;
  onDelete: () => void;
}) {
  return (
    <div className="cp-clients-wide cp-dash-actions">
      <button type="submit" className="cp-button cp-button-primary" aria-disabled={busy || undefined}>
        {ui(busy ? SAVING_LABEL : SAVE_LABEL)}
      </button>
      {/* Beside «Αποθήκευση», which it reports on; «Διαγραφή» comes last, at the row's end (B1-21). */}
      <p role="status" className="cp-muted">
        {savedNotice ? ui(SAVED_NOTICE) : ""}
      </p>
      {canDelete ? (
        <button type="button" className="cp-button cp-button-danger cp-clients-delete" aria-disabled={busy || deleting || undefined} onClick={onDelete}>
          {ui(deleting ? DELETING_LABEL : DELETE_CLIENT_LABEL)}
        </button>
      ) : null}
    </div>
  );
}

/** What a saved client has besides his fields: his site on «Cloudflare», «Εργασίες» and «Επικοινωνία». */
function ClientPanelSaved({
  detail,
  sites,
  overview,
  onChanged,
}: {
  detail: ClientPageData;
  sites: readonly SiteChoice[];
  overview: PublishOverview;
  onChanged: (clientId: number, patch: DetailPatch, nextStep?: ClientNextStep | null) => void;
}) {
  return (
    <>
      <ClientCloudflare
        key={detail.client.siteSlug}
        slug={detail.client.siteSlug}
        site={sites.find((site) => site.slug === detail.client.siteSlug) ?? null}
        overview={overview}
      />
      <ClientTasks clientId={detail.client.id} tasks={detail.tasks} onTasks={(tasks, nextStep) => onChanged(detail.client.id, { tasks }, nextStep)} />
      <h3>{ui(CLIENT_COMMUNICATION_TITLE)}</h3>
      <ClientSample detail={detail} onChanged={onChanged} />
      <ClientEmail detail={detail} onChanged={onChanged} />
    </>
  );
}
