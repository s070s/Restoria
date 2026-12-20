"use client";

import { fieldSizeClass } from "@/app/admin/field-size";
import { ui } from "@/lib/ui-text";
import {
  ACCOUNT_KINDS,
  ACCOUNT_NAMES,
  ACCOUNT_PART_HINTS,
  ACCOUNT_PART_LABELS,
  ACCOUNT_PARTS,
  ACCOUNT_PURPOSES,
  type AccountKind,
  type AccountPart,
  type ClientAccounts,
} from "../lib/client-accounts";

/**
 * «Λογαριασμοί» (plan 62 Phase 3): per account of the client's site (Cloudflare, Google, Brevo, the registrar) the
 * login and where his 2FA and recovery codes are kept — never a password. Shared by «Νέος πελάτης…» and the
 * «Πελάτες» panel, each with its own class names.
 */

/** The class names of the form the fields sit in. */
interface AccountsFieldClasses {
  readonly field: string;
  readonly label: string;
  readonly input: string;
  readonly hint: string;
  readonly error: string;
}

export const DIALOG_ACCOUNT_CLASSES: AccountsFieldClasses = {
  field: "admin-dialog-field",
  label: "admin-dialog-label",
  input: "admin-dialog-input",
  hint: "admin-dialog-hint",
  error: "admin-dialog-error",
};

export const PANEL_ACCOUNT_CLASSES: AccountsFieldClasses = {
  field: "cp-clients-field",
  label: "",
  input: "cp-input",
  hint: "cp-clients-hint",
  error: "cp-clients-error",
};

/** The id of one input, so a problem can move the focus to it. */
export function accountInputId(idPrefix: string, kind: AccountKind, part: AccountPart): string {
  return `${idPrefix}-accounts-${kind}-${part}`;
}

export function AccountsFields({
  idPrefix,
  value,
  classes,
  problem,
  onChange,
  onLeave,
}: {
  idPrefix: string;
  value: ClientAccounts;
  classes: AccountsFieldClasses;
  /** The accounts' one problem (already in the interface language), shown under the group. */
  problem: string | null;
  onChange: (next: ClientAccounts) => void;
  onLeave?: () => void;
}) {
  const hintId = `${idPrefix}-accounts-hint`;
  const errorId = `${idPrefix}-accounts-error`;
  const change = (kind: AccountKind, part: AccountPart, text: string) => onChange({ ...value, [kind]: { ...value[kind], [part]: text } });
  const describedBy = (part: AccountPart) => [`${idPrefix}-accounts-${part}-hint`, problem ? errorId : ""].filter(Boolean).join(" ");
  return (
    <div className="cp-accounts">
      <style href="cp-accounts-fields" precedence="default">
        {ACCOUNTS_STYLES}
      </style>
      <p id={hintId} className={classes.hint}>
        {ui("Για το «Πακέτο παράδοσης». Ποτέ κωδικοί: το πακέτο δεν γράφει ποτέ κωδικό· τον ξέρει μόνο ο ιατρός.")}
      </p>
      {ACCOUNT_PARTS.map((part) => (
        <p key={part} id={`${idPrefix}-accounts-${part}-hint`} className={classes.hint}>
          <strong>{ui(ACCOUNT_PART_LABELS[part])}:</strong> {ui(ACCOUNT_PART_HINTS[part])}
        </p>
      ))}
      {ACCOUNT_KINDS.map((kind) => (
        <fieldset key={kind} className="cp-accounts-row">
          <legend>
            {ui(ACCOUNT_NAMES[kind])} <span className="cp-accounts-purpose">({ui(ACCOUNT_PURPOSES[kind])})</span>
          </legend>
          {ACCOUNT_PARTS.map((part) => {
            const inputId = accountInputId(idPrefix, kind, part);
            return (
              <div key={part} className={classes.field}>
                <label htmlFor={inputId} className={classes.label || undefined}>
                  {ui(ACCOUNT_PART_LABELS[part])}
                </label>
                <input
                  id={inputId}
                  // The visible label repeats in every account: the input's own name carries its account (UX-030).
                  aria-label={`${ui(ACCOUNT_NAMES[kind])}: ${ui(ACCOUNT_PART_LABELS[part])}`}
                  className={`${classes.input} ${fieldSizeClass("login", "text")}`}
                  // Never a password field: nothing typed here is secret, and the browser must not offer to save it.
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={value[kind][part]}
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={describedBy(part)}
                  onBlur={onLeave}
                  onChange={(event) => change(kind, part, event.target.value)}
                />
              </div>
            );
          })}
        </fieldset>
      ))}
      {problem ? (
        <p id={errorId} className={classes.error}>
          {problem}
        </p>
      ) : null}
    </div>
  );
}

const ACCOUNTS_STYLES = `
.cp-accounts { grid-column: 1 / -1; min-width: 0; }
.cp-accounts-row { min-width: 0; margin: 0 0 0.5rem; padding: 0.4rem 0.6rem 0.2rem; border: 0; border-top: 1px solid currentColor; display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0 1rem; }
.cp-accounts-row legend { padding: 0 0.3rem 0 0; font-weight: 600; }
.cp-accounts-purpose { font-weight: 400; }
`;
