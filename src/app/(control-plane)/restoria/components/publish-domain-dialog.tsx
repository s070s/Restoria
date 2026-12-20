"use client";

import { useId, useState, type FormEvent } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { ui } from "@/lib/ui-text";
import {
  DOMAIN_DESCRIPTION,
  DOMAIN_FIELD_HINT,
  DOMAIN_FIELD_LABEL,
  DOMAIN_FIELD_OPTIONAL_HINT,
  domainFormProblem,
  executeLabelFor,
  GOOGLE_FIELD_HINT,
  GOOGLE_FIELD_LABEL,
  OTHER_DOMAIN_LABEL,
  PUBLISH_MENU_LABELS,
  type RefusalCommand,
} from "../lib/publish-copy";
import { GOOGLE_CODE_INVALID, normalizeGoogleVerification } from "../lib/google-verification";
import type { OperationDone } from "../publish/types";
import { operationRequest } from "./publish-api";
import { type PublishSite, CANCEL, menuTitle, type DoneAction } from "./publish-dialog-parts";
import { WordsLink } from "./words-dialog";
import { OperationDialog } from "./publish-operation-dialog";

// ---------------------------------------------------------------------------------------------------------
// «Σύνδεση τομέα…»

/** The form's two fields, as the route names them in a refusal (`details.field`). */
type DomainField = "domain" | "googleVerification";
type FieldProblems = Partial<Record<DomainField, string>>;

/** One text field of the form, with its hint and, once it is wrong, its problem under it. */
export function DomainFormField(props: {
  id: string;
  /** The domain field opens the keyboard for addresses; the Google code is not one (B5-32). */
  kind: "domain" | "google";
  label: string;
  hint: string;
  value: string;
  problem: string | undefined;
  onChange: (value: string) => void;
  /** The form is refused with it empty (`formProblems`): marked «*». */
  required?: boolean;
  first?: boolean;
}) {
  const hintId = `${props.id}-hint`;
  const errorId = `${props.id}-error`;
  return (
    <div className="admin-dialog-field">
      <label htmlFor={props.id} className="admin-dialog-label">
        {ui(props.label)}
        {props.required ? <RequiredMark /> : null}
      </label>
      <input
        id={props.id}
        aria-required={props.required || undefined}
        className={`admin-dialog-input ${fieldSizeClass(props.kind === "domain" ? "domain" : "token", "text")}`}
        value={props.value}
        autoComplete="off"
        spellCheck={false}
        {...(props.kind === "domain" ? { inputMode: "url" } : {})}
        aria-invalid={props.problem ? true : undefined}
        aria-describedby={props.problem ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => props.onChange(event.target.value)}
        {...(props.first ? { [AUTOFOCUS]: "" } : {})}
      />
      <p id={hintId} className="admin-dialog-hint">
        {ui(props.hint)}
      </p>
      {props.problem ? (
        <p id={errorId} className="admin-dialog-error cp-form-alert" role="alert">
          {ui(props.problem)}
        </p>
      ) : null}
    </div>
  );
}

/** What the form refuses before sending (the route checks both again); empty when both are right. */
function formProblems(domain: string, google: string, domainRequired: boolean): FieldProblems {
  const problems: FieldProblems = {};
  const domainProblem = domain.trim() === "" && !domainRequired ? null : domainFormProblem(domain);
  if (domainProblem) problems.domain = domainProblem;
  if (google.trim() !== "" && !normalizeGoogleVerification(google)) problems.googleVerification = GOOGLE_CODE_INVALID;
  return problems;
}

/** The legend and the two fields of the form. */
function DomainDialogFields({
  id,
  domainRequired,
  typedDomain,
  typedGoogle,
  problems,
  onEditDomain,
  onEditGoogle,
}: {
  id: string;
  domainRequired: boolean;
  typedDomain: string;
  typedGoogle: string;
  problems: FieldProblems;
  onEditDomain: (value: string) => void;
  onEditGoogle: (value: string) => void;
}) {
  return (
    <>
      {domainRequired ? <RequiredLegend /> : null}
      <DomainFormField
        id={`${id}-domain`}
        kind="domain"
        label={DOMAIN_FIELD_LABEL}
        hint={domainRequired ? DOMAIN_FIELD_HINT : DOMAIN_FIELD_OPTIONAL_HINT}
        value={typedDomain}
        problem={problems.domain}
        onChange={onEditDomain}
        required={domainRequired}
        first
      />
      <DomainFormField
        id={`${id}-google`}
        kind="google"
        label={GOOGLE_FIELD_LABEL}
        hint={GOOGLE_FIELD_HINT}
        value={typedGoogle}
        problem={problems.googleVerification}
        onChange={onEditGoogle}
      />
    </>
  );
}

/** The link to the words dialog, then «Άκυρο» and «Συνέχεια» under the form. */
function DomainDialogFooter({ openedFromPlan, backToPlan, onClose }: { openedFromPlan: boolean; backToPlan: () => void; onClose: () => void }) {
  return (
    <>
      <WordsLink />
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={openedFromPlan ? backToPlan : onClose}>
          {ui(CANCEL)}
        </button>
        <button type="submit" className="admin-dialog-button admin-dialog-primary">
          {ui("Συνέχεια")}
        </button>
      </div>
    </>
  );
}

/**
 * «Σύνδεση τομέα…» (plan 39 task 2b): the plan for the site's own domain (attached, in its document or in the client
 * file) at once; the form asks for the domain only when the site names none, and «Άλλος τομέας ή κωδικός Google…» opens it for
 * another domain or the optional Google verification code (plan 62). No red sentence shows before anything is typed,
 * and a field's sentence goes as soon as it is changed.
 */
export function DomainDialog({
  site,
  doneAction,
  onClose,
  onDone,
  onCommand,
}: {
  site: PublishSite;
  doneAction?: (done: OperationDone) => DoneAction | undefined;
  onClose: () => void;
  onDone: (done: OperationDone) => void;
  /** The command a refusal of the run names (hidden site, another action under way), opened by the flows. */
  onCommand?: (command: RefusalCommand) => void;
}) {
  const id = useId();
  const [typedDomain, setTypedDomain] = useState("");
  const [typedGoogle, setTypedGoogle] = useState("");
  const [sent, setSent] = useState<{ domain?: string; googleVerification?: string }>({});
  const [asking, setAsking] = useState(false);
  /** The form was opened from the plan (not by a refusal): «Άκυρο» goes back to the plan then. */
  const [openedFromPlan, setOpenedFromPlan] = useState(false);
  /** The site names no domain of its own: the field must be filled. */
  const [domainRequired, setDomainRequired] = useState(false);
  const [problems, setProblems] = useState<FieldProblems>({});
  const [attempt, setAttempt] = useState(0);
  const title = menuTitle(PUBLISH_MENU_LABELS.domain);

  const openForm = (required: boolean, refused: FieldProblems, fromPlan = false) => {
    setOpenedFromPlan(fromPlan);
    setDomainRequired(required);
    setProblems(refused);
    setAsking(true);
  };
  const edit = (field: DomainField, set: (value: string) => void) => (value: string) => {
    set(value);
    if (problems[field]) setProblems({ ...problems, [field]: undefined });
  };
  const backToPlan = () => setAsking(false);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = formProblems(typedDomain, typedGoogle, domainRequired);
    setProblems(found);
    if (found.domain || found.googleVerification) return;
    const domain = typedDomain.trim();
    const google = typedGoogle.trim();
    setSent({ ...(domain ? { domain } : {}), ...(google ? { googleVerification: google } : {}) });
    setAsking(false);
    setAttempt((count) => count + 1);
  };

  // The route refused a field: back to the form. With nothing typed yet (the site names no domain) the form opens
  // without a red sentence, since there is nothing wrong to point at.
  const backToForm = (refusal: { field: string | null; message: string }) => {
    if (refusal.field === "googleVerification") {
      openForm(domainRequired, { googleVerification: refusal.message });
      return true;
    }
    if (refusal.field !== "domain") return false;
    const nothingTyped = sent.domain === undefined;
    openForm(true, nothingTyped ? {} : { domain: refusal.message });
    return true;
  };
  if (!asking) {
    return (
      <OperationDialog
        key={attempt}
        title={title}
        description={DOMAIN_DESCRIPTION}
        executeLabel={executeLabelFor("domain")}
        run={(body) => operationRequest(site.slug, "domain", { ...body, ...sent })}
        onRefused={backToForm}
        planAction={{ label: OTHER_DOMAIN_LABEL, onSelect: () => openForm(false, {}, true) }}
        doneAction={doneAction}
        onCommand={onCommand}
        onClose={onClose}
        onDone={onDone}
      />
    );
  }
  return (
    <Dialog open lightDismiss={false} title={title} description={DOMAIN_DESCRIPTION} onClose={onClose} wide>
      <form onSubmit={submit} noValidate>
        <DomainDialogFields
          id={id}
          domainRequired={domainRequired}
          typedDomain={typedDomain}
          typedGoogle={typedGoogle}
          problems={problems}
          onEditDomain={edit("domain", setTypedDomain)}
          onEditGoogle={edit("googleVerification", setTypedGoogle)}
        />
        <DomainDialogFooter openedFromPlan={openedFromPlan} backToPlan={backToPlan} onClose={onClose} />
      </form>
    </Dialog>
  );
}
