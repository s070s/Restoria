"use client";

import { useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { Banner } from "@/app/admin/ui-kit";
import { quoted, ui } from "@/lib/ui-text";
import {
  executeLabelFor,
  initialAccount,
  provisionDescription,
  provisionFormProblem,
  PUBLISH_MENU_LABELS,
  provisionLabel,
  type FormProblem,
  type SitePublishInfo,
} from "../lib/publish-copy";
import { ACCOUNT_NOT_REACHED_PROBLEM } from "../lib/key-widening";
import type { MissingEditor } from "../lib/missing-copy";
import type { CloudflareAccountChoice } from "../publish/settings-check";
import type { OperationDone, OperationResponse } from "../publish/types";
import type { HandOff } from "./activity-store";
import { accountsRequest, operationRequest } from "./publish-api";
import type { ApiResultWithBody } from "./site-api";
import { type PublishSite, CLOSE, CANCEL, menuTitle, useFocusOnChange, KeyWideningNote, refusalWords, SettingsForMessages, SettingsOpenerContext, type DoneAction } from "./publish-dialog-parts";
import { OperationDialog } from "./publish-operation-dialog";
import { WordsLink } from "./words-dialog";
import { PUBLISH_DIALOG_STYLES } from "./publish-dialog-styles";

// ---------------------------------------------------------------------------------------------------------
// «Πρώτη δημοσίευση…» (and its repair run): the account first

const ACCOUNT_ID_HINT =
  "Γράψτε το Account ID του λογαριασμού: 32 χαρακτήρες (ψηφία και γράμματα a έως f), από τη σελίδα του λογαριασμού στο Cloudflare.";

/**
 * Which account field «Πρώτη δημοσίευση…» shows: the saved account, the list, a field to type the id (the list
 * failed or is empty), or none when publishing is not set up on this PC (no id could work then).
 */
function chooseAccountField(
  savedAccountId: string | null,
  accounts: readonly CloudflareAccountChoice[] | null,
  errorCode: string | null,
  failed: boolean,
): "saved" | "loading" | "list" | "typed" | "unavailable" {
  if (savedAccountId) return "saved";
  if (errorCode === "not_configured") return "unavailable";
  if (failed) return "typed";
  if (accounts === null) return "loading";
  return accounts.length > 0 ? "list" : "typed";
}

/**
 * What «Πρώτη δημοσίευση…» shows while publishing is not set up on this PC: no account could be chosen, so no field,
 * label or legend (nothing to fill in here), only the first thing to do and the button that opens it.
 */
export function NoSettingsNotice() {
  const openSettings = useContext(SettingsOpenerContext);
  return (
    <div className="admin-dialog-field">
      <p className="admin-dialog-text" role="status" tabIndex={-1} {...{ [AUTOFOCUS]: "" }}>
        {ui("Πρώτα ορίστε τις ρυθμίσεις δημοσίευσης.")}
      </p>
      {openSettings ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={openSettings}>
          {ui("Άνοιγμα ρυθμίσεων δημοσίευσης…")}
        </button>
      ) : null}
    </div>
  );
}

/**
 * The accounts to choose from, with the one a client preset named first: when the editor's key does not reach it yet,
 * it is still offered (marked), so the plan's first step says exactly what to do for it.
 */
export function withSuggestedAccount(accounts: readonly CloudflareAccountChoice[], suggested: string | null): CloudflareAccountChoice[] {
  if (!suggested) return [...accounts];
  const known = accounts.find((account) => account.id === suggested);
  const first = known ?? { id: suggested, name: "από το αρχείο πελάτη· το κλειδί δεν τον βλέπει ακόμη" };
  return [first, ...accounts.filter((account) => account.id !== suggested)];
}

/** The request «Πρώτη δημοσίευση…» can send at once (the site's saved account), or `null` for the form. */
export function initialProvisionRequest(info: SitePublishInfo): Record<string, unknown> | null {
  return info.accountId ? { accountId: info.accountId } : null;
}

export function ProvisionDialog({
  site,
  info,
  repair = false,
  editor,
  testInitial,
  doneAction,
  onHandOff,
  answered,
  onClose,
  onDone,
}: {
  /** Opened from an editor: a refused first publish's «Μετάβαση» open their field there, in place (UXF-12). */
  editor?: MissingEditor;
  /** «Δοκιμαστική δημοσίευση…» opened this: the box starts ticked, whatever the last publish was. */
  testInitial?: boolean;
  /** The confirm button hands the run to the activity tray (plan 62 Phase 5). */
  onHandOff?: (handOff: HandOff) => void;
  /** The tray's «Λεπτομέρειες»: the plan's dialog opens on this answer, without the account form. */
  answered?: ApiResultWithBody<OperationResponse>;
  site: PublishSite;
  info: SitePublishInfo;
  /** «Επισκευή δημοσίευσης…»: the same run on a site already set up (every step checked again). */
  repair?: boolean;
  /** The next thing to open once it ran («Οδηγός παράδοσης…», or the status while the first build runs). */
  doneAction?: (done: OperationDone) => DoneAction | undefined;
  onClose: () => void;
  /** It ran: with its answer, so the card can say «Κατασκευάζεται…» while the first build runs. */
  onDone: (done: OperationDone) => void;
}) {
  const id = useId();
  const [accounts, setAccounts] = useState<CloudflareAccountChoice[] | null>(null);
  // The accounts the key reaches (the list may also offer the client file's account, which it does not reach yet).
  const [reached, setReached] = useState<ReadonlySet<string>>(new Set());
  const [loadError, setLoadError] = useState<{ message: string; code: string | null } | null>(null);
  // A site made from a client preset starts on the account the preset named (plan 36 task 6).
  const suggested = info.suggestedAccountId ?? null;
  const [accountId, setAccountId] = useState(info.accountId ?? suggested ?? "");
  const [problem, setProblem] = useState<FormProblem | null>(null);
  // Plan 39 task 2b: an account already known needs no «Συνέχεια».
  const [request, setRequest] = useState<Record<string, unknown> | null>(() => initialProvisionRequest(info));
  const formBody = useRef<HTMLFormElement>(null);
  // The account field appears once, when the list has arrived (or failed): the field never changes under the
  // operator's cursor, and the new one takes the focus.
  const accountField = chooseAccountField(info.accountId, accounts, loadError?.code ?? null, loadError !== null);
  useFocusOnChange(formBody, accountField);

  useEffect(() => {
    if (info.accountId) return;
    void accountsRequest().then((result) => {
      if (!result.ok) return setLoadError({ message: result.message, code: result.code });
      const reachedIds = new Set(result.value.map((account) => account.id));
      setReached(reachedIds);
      setAccounts(withSuggestedAccount(result.value, suggested));
      setAccountId(initialAccount(suggested, result.value));
      // The client file's account, reached by the key: straight to the plan.
      if (suggested && reachedIds.has(suggested)) setRequest({ accountId: suggested });
    });
  }, [info.accountId, suggested]);

  // A refused field moves the focus to itself, so its sentence (next to it) is read first.
  const fieldIds = { accountId: `${id}-account` } as const;
  useEffect(() => {
    if (problem) document.getElementById(fieldIds[problem.field])?.focus();
    // `fieldIds` follows `id`, which never changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem]);

  const title = `${menuTitle(provisionLabel({ repair, test: testInitial === true }))}: ${quoted(site.displayName)}`;
  // The route refuses an account id the form let through: back to the form, as typed.
  const backToForm = (refusal: { code: string | null; field: string | null; message: string }) => {
    if (refusal.code !== "invalid_request" || refusal.field !== "accountId") return false;
    setProblem({ field: refusal.field, message: refusal.message });
    setRequest(null);
    return true;
  };
  if (request || answered) {
    return (
      <OperationDialog
        title={title}
        description={ui("Ιστότοπος «{name}».", { name: site.displayName })}
        executeLabel={executeLabelFor(repair ? "repair" : "firstPublish")}
        run={(body) => operationRequest(site.slug, "provision", { ...body, ...(request ?? {}) })}
        siteSlug={site.slug}
        editor={editor}
        // Only the first publish pushes content (P6); the repair run never does.
        testOption={repair ? undefined : { initial: testInitial ?? info.test }}
        doctorKeyOption
        onRefused={backToForm}
        doneAction={doneAction}
        onHandOff={onHandOff}
        answered={answered}
        onClose={onClose}
        onDone={onDone}
      />
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = provisionFormProblem(accountId);
    if (found) return setProblem(found);
    setProblem(null);
    setRequest({ accountId: accountId.trim() });
  };
  const errorId = (field: FormProblem["field"]) => (problem?.field === field ? `${id}-${field}-error` : "");
  const fieldError = (field: FormProblem["field"]) =>
    problem?.field === field ? (
      <p id={`${id}-${field}-error`} className="admin-dialog-error cp-form-alert" role="alert">
        {ui(problem.message)}
      </p>
    ) : null;
  // A saved account has no field to correct: its refusal is said under the form.
  const generalProblem = problem && info.accountId !== null ? ui(problem.message) : null;

  const description = provisionDescription({ repair, noSettings: accountField === "unavailable" });
  return (
    <Dialog open lightDismiss={false} title={title} description={description} onClose={onClose} wide>
      <style href="cp-publish-dialogs" precedence="default">
        {PUBLISH_DIALOG_STYLES}
      </style>
      <form ref={formBody} onSubmit={submit} noValidate>
        {info.accountId ? (
          <p className="admin-dialog-text">
            {ui("Λογαριασμός Cloudflare:")} <code>{info.accountId}</code>
          </p>
        ) : accountField === "unavailable" ? (
          <NoSettingsNotice />
        ) : (
          <ProvisionDialogAccountField
            id={id}
            accountField={accountField}
            accounts={accounts}
            accountId={accountId}
            problem={problem}
            loadError={loadError}
            reached={reached}
            fieldError={fieldError("accountId")}
            errorId={errorId("accountId")}
            onAccountChange={setAccountId}
          />
        )}
        <WordsLink />
        {generalProblem ? (
          <Banner title={ui("Δεν έγινε: {title}", { title: menuTitle(provisionLabel({ repair, test: testInitial === true })) })} action={<SettingsForMessages messages={[loadError?.message, problem?.message]} codes={[loadError?.code]} />}>
            {generalProblem}
          </Banner>
        ) : null}
        <ProvisionDialogActions
          unavailable={accountField === "unavailable"}
          generalProblem={generalProblem}
          savedAccount={info.accountId !== null}
          messages={[loadError?.message, problem?.message]}
          codes={[loadError?.code]}
          onClose={onClose}
        />
      </form>
    </Dialog>
  );
}

type ProvisionAccountField = ReturnType<typeof chooseAccountField>;
type ProvisionLoadError = { message: string; code: string | null };

/** The account select (the list arrived) or the field to type the id (the list failed or is empty). */
function ProvisionDialogAccountInput({
  id,
  accountField,
  accounts,
  accountId,
  problem,
  loadError,
  errorId,
  onAccountChange,
}: {
  id: string;
  accountField: ProvisionAccountField;
  accounts: CloudflareAccountChoice[] | null;
  accountId: string;
  problem: FormProblem | null;
  loadError: ProvisionLoadError | null;
  errorId: string;
  onAccountChange: (accountId: string) => unknown;
}) {
  return (
    <>
      {accountField === "list" && accounts ? (
        <select
          id={`${id}-account`}
          className={`admin-dialog-input ${fieldSizeClass("", "select")}`}
          aria-required="true"
          value={accountId}
          aria-invalid={problem?.field === "accountId" || undefined}
          aria-describedby={[errorId, `${id}-account-hint`].filter(Boolean).join(" ")}
          onChange={(event) => onAccountChange(event.target.value)}
          {...{ [AUTOFOCUS]: "" }}
        >
          {accountId === "" ? <option value="">{ui("Διαλέξτε λογαριασμό…")}</option> : null}
          {accounts.map((account) => (
            <option key={account.id} value={account.id}>
              {ui(account.name)} ({account.id})
            </option>
          ))}
        </select>
      ) : null}
      {accountField === "typed" ? (
        <input
          id={`${id}-account`}
          className={`admin-dialog-input ${fieldSizeClass("key", "text")}`}
          aria-required="true"
          value={accountId}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={problem?.field === "accountId" || undefined}
          aria-describedby={[errorId, loadError ? `${id}-account-error` : "", `${id}-account-typed-hint`, `${id}-account-hint`].filter(Boolean).join(" ")}
          onChange={(event) => onAccountChange(event.target.value)}
          {...{ [AUTOFOCUS]: "" }}
        />
      ) : null}
    </>
  );
}

/** The account field: its label, the input, the sentences about it (a failed list, a refused id) and its hints. */
function ProvisionDialogAccountField({
  id,
  accountField,
  accounts,
  accountId,
  problem,
  loadError,
  reached,
  fieldError,
  errorId,
  onAccountChange,
}: {
  id: string;
  accountField: ProvisionAccountField;
  accounts: CloudflareAccountChoice[] | null;
  accountId: string;
  problem: FormProblem | null;
  loadError: ProvisionLoadError | null;
  reached: { has: (accountId: string) => boolean };
  /** The refused field's sentence, or `null`. */
  fieldError: ReactNode;
  errorId: string;
  onAccountChange: (accountId: string) => unknown;
}) {
  return (
    <div className="admin-dialog-field">
      <RequiredLegend />
      <label htmlFor={`${id}-account`} className="admin-dialog-label">
        {ui("Λογαριασμός Cloudflare")}
        <RequiredMark />
      </label>
      {accountField === "loading" ? (
        <p className="admin-dialog-text" role="status" tabIndex={-1} {...{ [AUTOFOCUS]: "" }}>
          {ui("Φόρτωση των λογαριασμών Cloudflare…")}
        </p>
      ) : null}
      <ProvisionDialogAccountInput
        id={id}
        accountField={accountField}
        accounts={accounts}
        accountId={accountId}
        problem={problem}
        loadError={loadError}
        errorId={errorId}
        onAccountChange={onAccountChange}
      />
      {loadError ? (
        <p id={`${id}-account-error`} className="admin-dialog-error cp-form-alert" role="alert">
          {refusalWords(loadError.code, loadError.message)}
        </p>
      ) : null}
      {fieldError}
      {accountField === "list" && accountId !== "" && !reached.has(accountId) ? <KeyWideningNote problem={ACCOUNT_NOT_REACHED_PROBLEM} /> : null}
      {accountField === "typed" ? (
        <p id={`${id}-account-typed-hint`} className="admin-dialog-hint">
          {ui(ACCOUNT_ID_HINT)}
        </p>
      ) : null}
      <p id={`${id}-account-hint`} className="admin-dialog-hint">
        {ui("Κάθε ιστότοπος έχει δικό του λογαριασμό Cloudflare, που τον δημιουργείτε εσείς και προσθέτετε τον επαγγελματικό σας χρήστη ως «Super Administrator» (πλήρης πρόσβαση).")}
      </p>
    </div>
  );
}

/** The form's buttons: close or cancel, the settings opener when a refusal names one, «Συνέχεια» unless there is nothing to fill in. */
function ProvisionDialogActions({
  unavailable,
  generalProblem,
  savedAccount,
  messages,
  codes,
  onClose,
}: {
  unavailable: boolean;
  generalProblem: string | null;
  savedAccount: boolean;
  messages: readonly (string | undefined)[];
  codes: readonly (string | null | undefined)[];
  onClose: () => void;
}) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onClose}>
        {ui(unavailable ? CLOSE : CANCEL)}
      </button>
      {unavailable || generalProblem ? null : <SettingsForMessages messages={messages} codes={codes} />}
      {unavailable ? null : (
        <button type="submit" className="admin-dialog-button admin-dialog-primary" {...(savedAccount ? { [AUTOFOCUS]: "" } : {})}>
          {ui("Συνέχεια")}
        </button>
      )}
    </div>
  );
}
