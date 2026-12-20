"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { WorkingIcon } from "@/app/admin/ui-kit/spinner";
import { ui } from "@/lib/ui-text";
import {
  BREVO_KEY_CHECKING_LINE,
  BREVO_KEY_DESCRIPTION,
  BREVO_KEY_HINT,
  BREVO_KEY_LABEL,
  BREVO_KEY_SET_LINE,
  SPAM_CHECK_DESCRIPTION,
  SPAM_CHECK_DOMAIN_FIRST_LINE,
  SPAM_CHECK_HINT,
  SPAM_CHECK_NEWSLETTER_FOLD,
  SPAM_CHECK_TITLE,
  TURNSTILE_ONLY_HINT,
  type BrevoErrorPlace,
  type BrevoKeyPending,
  brevoKeyButtonLabels,
  brevoKeyProblem,
  brevoKeySavedLine,
  brevoKeyStatusLine,
  brevoSaveErrorPlace,
  turnstileOnlyErrorPlace,
  turnstileOnlySavedLine,
} from "../lib/brevo-key-copy";
import { PUBLISH_MENU_LABELS } from "../lib/publish-copy";
import { brevoKeyStatusRequest, saveBrevoKeyRequest, saveTurnstileOnlyRequest, type BrevoKeyAnswer } from "./publish-api";
import { SettingsForMessages } from "./publish-dialog-parts";
import { WordsLink } from "./words-dialog";

const CLOSE = "Κλείσιμο";
const LOADING = "Γίνεται έλεγχος…";

/** What was just saved: the Brevo key (with the check) or, with «Μόνο έλεγχος Turnstile», the check alone. */
type Saved = "key" | "turnstile" | null;

/** The refusal's `field` (`details.field`) the dialog acts on: the key box, or the missing domain. */
function refusalField(body: Record<string, unknown> | null): string | null {
  return typeof body?.field === "string" ? body.field : null;
}

/** The dialog's status line: after a save, what to do next; before, what the site has (or «checking» meanwhile). */
function statusText(answer: BrevoKeyAnswer | null, saved: Saved, error: string | null, pending: BrevoKeyPending, spamCheck: boolean): string {
  if (pending === "key") return ui(BREVO_KEY_CHECKING_LINE);
  if (answer === null) return error ? "" : ui(LOADING);
  if (saved === "turnstile") return ui(turnstileOnlySavedLine(answer.publishNeeded));
  if (saved === "key") return ui(brevoKeySavedLine(answer.publishNeeded));
  return ui(brevoKeyStatusLine(answer.set, answer.turnstile, spamCheck));
}

/**
 * «Κλειδί Brevo…» (plan 39 task 3), from a card's ⋯ menu: says whether the site's Worker already has a Brevo key,
 * and a password box with «Αποθήκευση» writes a new one there, after the newsletter's Turnstile check (plan 45,
 * B-09). The status line says when a key has no check yet. Brevo is asked first whether it accepts the key (UXF-25):
 * a key Brevo does not accept is named at the key box (marked invalid, with the focus), and nothing is saved; the typed
 * key stays in the box after any refusal or network failure (so a cut-off paste can be fixed), and leaves it once saved.
 * It is never shown again (`publish/brevo-key.ts` keeps it out of every log). A refusal that says no domain is connected
 * gets «Σύνδεση τομέα…» beside it, with the focus (`onOpenDomain`); any other refusal (Brevo not answering, the
 * Cloudflare set-up) is a line at the bottom, the key box stays valid, and the focus goes to «Αποθήκευση» for a retry.
 * Opened from the editor's Φόρμες tab (UXF2-B4-D): a save that writes a new site key into the document says so
 * (`onDocumentChanged`), so the editor loads the site again once the dialog closes, and a site without a newsletter
 * starts with the focus on «Μόνο έλεγχος Turnstile» (`turnstileFirst`).
 * With `turnstileFirst` the dialog is the spam check (UXF2-B5-C): named and worded for the check, its button first, and
 * the Brevo key in a fold «Έχω και newsletter (κλειδί Brevo)» that opens by itself when a key is already saved or a save
 * is refused. `domainFirst` (no domain connected yet) adds «Πρώτα: «Σύνδεση τομέα…».» with that button as the first line and
 * disables the key box and «Αποθήκευση» in both variants: the refusal is local, so a paste before the domain is wasted (UXF3-Q).
 */
export function BrevoKeyDialog({
  site,
  onClose,
  onOpenDomain,
  onDocumentChanged,
  turnstileFirst = false,
  domainFirst = false,
}: {
  site: { slug: string; displayName: string };
  onClose: () => void;
  /** Opens «Σύνδεση τομέα…» for this site; without it no button is offered. */
  onOpenDomain?: () => void;
  /** The editor only: a save put a new site key in the site's document, so the editor's copy is stale (UXF2-B4-D review R1). */
  onDocumentChanged?: () => void;
  /** Opened for a contact form without a newsletter: «Μόνο έλεγχος Turnstile» takes the first focus, not the key box. */
  turnstileFirst?: boolean;
  /** The site has no connected domain: the first line says so and the key box and «Αποθήκευση» wait. */
  domainFirst?: boolean;
}) {
  const id = useId();
  const keyInput = useRef<HTMLInputElement>(null);
  const domainButton = useRef<HTMLButtonElement>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const [answer, setAnswer] = useState<BrevoKeyAnswer | null>(null);
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** The refusal code of `error`, when a request gave one (`not_configured` offers the settings, whatever the words). */
  const [errorCode, setErrorCode] = useState<string | null>(null);
  /** Where `error` is shown and what takes the focus (UXF-25 review): only a refused key marks the key box. */
  const [errorPlace, setErrorPlace] = useState<BrevoErrorPlace>("bottom");
  const [saved, setSaved] = useState<Saved>(null);
  /** The request in flight, so each button shows its own busy label while both stay disabled. */
  const [pending, setPending] = useState<BrevoKeyPending>(null);
  /** The Brevo key's fold (`turnstileFirst` only): closed until the Owner opens it, a key is already saved, or a save is tried. */
  const [keyFoldOpen, setKeyFoldOpen] = useState(false);
  const keyFold = useRef<HTMLDetailsElement>(null);

  /** Opens the key's fold on the element too, so a focus in the same tick reaches the key box or «Αποθήκευση» inside it. */
  const openKeyFold = () => {
    if (keyFold.current) keyFold.current.open = true;
    setKeyFoldOpen(true);
  };

  useEffect(() => {
    void brevoKeyStatusRequest(site.slug).then((result) => {
      if (!result.ok) {
        setError(result.message);
        setErrorCode(result.code);
        return;
      }
      setAnswer(result.value);
      // A key already saved is shown, not left hidden in a closed fold (review F2).
      if (result.value.set) setKeyFoldOpen(true);
    });
  }, [site.slug]);

  // The domain button and «Αποθήκευση» exist before the refusal appears (the button only after this render), so the
  // focus moves once the error is on the page: to the fix for a missing domain, to a retry for a refusal that is not the key's.
  useEffect(() => {
    if (!error) return;
    if (errorPlace === "domain") domainButton.current?.focus();
    if (errorPlace === "save") saveButton.current?.focus();
  }, [error, errorPlace]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending !== null || domainFirst) return;
    setSaved(null);
    const problem = brevoKeyProblem(key);
    if (problem) {
      openKeyFold();
      setErrorPlace("key");
      setError(problem);
      return keyInput.current?.focus();
    }
    setPending("key");
    setError(null);
    setErrorCode(null);
    const result = await saveBrevoKeyRequest(site.slug, key);
    setPending(null);
    if (!result.ok) {
      setErrorCode(result.code);
      const place = brevoSaveErrorPlace(refusalField(result.body));
      // The fold may have been closed while the key was checked: its error and the focus must not land in a closed fold (review F3).
      if (place === "key" || place === "save") openKeyFold();
      setErrorPlace(place);
      setError(result.message);
      // The key stays in the box (a wrong or cut-off one is fixed, a network failure is tried again); only a refused key takes the focus there.
      return place === "key" ? keyInput.current?.focus() : undefined;
    }
    // Saved: the key leaves the page and is never shown again.
    setKey("");
    setAnswer(result.value);
    setSaved("key");
    if (result.value.publishNeeded) onDocumentChanged?.();
  };

  /** «Μόνο έλεγχος Turnstile»: no key is needed; the answer updates the status, the Brevo key state stays as it was. */
  const createTurnstileOnly = async () => {
    if (pending !== null) return;
    setSaved(null);
    setPending("turnstile");
    setError(null);
    setErrorCode(null);
    const result = await saveTurnstileOnlyRequest(site.slug);
    setPending(null);
    if (!result.ok) {
      setErrorCode(result.code);
      setErrorPlace(turnstileOnlyErrorPlace(refusalField(result.body)));
      return setError(result.message);
    }
    setAnswer((previous) => ({ set: previous?.set ?? false, turnstile: result.value.turnstile, publishNeeded: result.value.publishNeeded }));
    setSaved("turnstile");
    if (result.value.publishNeeded) onDocumentChanged?.();
  };

  const status = statusText(answer, saved, error, pending, turnstileFirst);
  const labels = brevoKeyButtonLabels(pending, turnstileFirst);
  const errorId = `${id}-key-error`;
  const errorAtKey = Boolean(error) && errorPlace === "key";
  // One error paragraph in one of three places: at the key box (the key was refused), beside «Σύνδεση τομέα…» (no domain), or at the bottom.
  const errorText = error ? (
    <p id={errorAtKey ? errorId : undefined} className="admin-dialog-error" role="alert">
      {ui(error)}
    </p>
  ) : null;
  const errorAtDomain = Boolean(error) && errorPlace === "domain";
  // Without the key box to start in (it waits for the domain), the plain variant starts on the domain button.
  const domainTakesFocus = domainFirst && !turnstileFirst;
  const domainButtonNode = onOpenDomain ? (
    <button type="button" className="admin-dialog-button" onClick={onOpenDomain} ref={domainButton} {...(domainTakesFocus ? { [AUTOFOCUS]: "" } : {})}>
      {ui(PUBLISH_MENU_LABELS.domain)}
    </button>
  ) : null;
  // The «Πρώτα: «Σύνδεση τομέα…».» line carries the button itself (review F1): a domain refusal is read
  // beside it, and no second «Σύνδεση τομέα…» is drawn below.
  const domainFirstShown = domainFirst;
  const domainFirstBlock = domainFirstShown ? (
    <BrevoKeyDomainFirst domainButtonNode={domainButtonNode} errorNode={errorAtDomain ? errorText : null} />
  ) : null;
  const domainLink = errorAtDomain && !domainFirstShown ? domainButtonNode : null;
  const errorAtBottom = !errorAtKey && !(errorAtDomain && domainFirstShown);
  const title = ui(turnstileFirst ? SPAM_CHECK_TITLE : PUBLISH_MENU_LABELS.brevoKey).replace("…", "");
  const saveButtonNode = <BrevoKeySaveButton pending={pending} domainFirst={domainFirst} labels={labels} buttonRef={saveButton} />;
  const keyField = (
    <BrevoKeyField
      id={id}
      value={key}
      onChange={setKey}
      inputRef={keyInput}
      domainFirst={domainFirst}
      turnstileFirst={turnstileFirst}
      errorAtKey={errorAtKey}
      errorId={errorId}
      errorNode={errorAtKey ? errorText : null}
    />
  );
  const turnstileField = (
    <BrevoKeyTurnstileField id={id} turnstileFirst={turnstileFirst} pending={pending} label={labels.turnstile} onCreate={() => void createTurnstileOnly()} />
  );
  return (
    <Dialog open lightDismiss={false} title={`${title} — ${site.displayName}`} description={turnstileFirst ? SPAM_CHECK_DESCRIPTION : BREVO_KEY_DESCRIPTION} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        {domainFirstBlock}
        <p className="admin-dialog-text" role="status">
          {status}
        </p>
        {turnstileFirst ? (
          <>
            {turnstileField}
            <BrevoKeyNewsletterFold keyFold={keyFold} open={keyFoldOpen} onOpenChange={setKeyFoldOpen}>
              {answer?.set ? <p className="admin-dialog-hint">{ui(BREVO_KEY_SET_LINE)}</p> : null}
              {keyField}
              <div className="admin-dialog-actions">{saveButtonNode}</div>
            </BrevoKeyNewsletterFold>
          </>
        ) : (
          <>
            {keyField}
            {turnstileField}
          </>
        )}
        {errorAtBottom ? errorText : null}
        {domainLink ? <div className="admin-dialog-actions">{domainLink}</div> : null}
        <SettingsForMessages messages={[error]} codes={[errorCode]} alone />
        <WordsLink />
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button" onClick={onClose}>
            {ui(CLOSE)}
          </button>
          {turnstileFirst ? null : saveButtonNode}
        </div>
      </form>
    </Dialog>
  );
}

/** The «Πρώτα: «Σύνδεση τομέα…».» line, with the domain button and a domain refusal read beside it. */
function BrevoKeyDomainFirst({ domainButtonNode, errorNode }: { domainButtonNode: ReactNode; errorNode: ReactNode }) {
  return (
    <div className="admin-dialog-field">
      <p className="admin-dialog-text">{ui(SPAM_CHECK_DOMAIN_FIRST_LINE)}</p>
      {domainButtonNode ? <div className="admin-dialog-actions">{domainButtonNode}</div> : null}
      {errorNode}
    </div>
  );
}

/** «Αποθήκευση»: the form's submit button, busy while the key is checked. */
function BrevoKeySaveButton({
  pending,
  domainFirst,
  labels,
  buttonRef,
}: {
  pending: BrevoKeyPending;
  domainFirst: boolean;
  labels: ReturnType<typeof brevoKeyButtonLabels>;
  buttonRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button type="submit" className="admin-dialog-button admin-dialog-primary" aria-disabled={pending !== null || domainFirst || undefined} aria-busy={pending === "key" || undefined} ref={buttonRef}>
      <WorkingIcon working={pending === "key"} />
      {ui(labels.save)}
    </button>
  );
}

/** The Brevo key's password box, its hint, and the error when the key was refused. */
function BrevoKeyField({
  id,
  value,
  onChange,
  inputRef,
  domainFirst,
  turnstileFirst,
  errorAtKey,
  errorId,
  errorNode,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  inputRef: RefObject<HTMLInputElement | null>;
  domainFirst: boolean;
  turnstileFirst: boolean;
  errorAtKey: boolean;
  errorId: string;
  errorNode: ReactNode;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={`${id}-key`} className="admin-dialog-label">
        {ui(BREVO_KEY_LABEL)}
      </label>
      <input
        id={`${id}-key`}
        type="password"
        className={`admin-dialog-input ${fieldSizeClass("key", "text")}`}
        value={value}
        disabled={domainFirst}
        autoComplete="new-password"
        spellCheck={false}
        aria-describedby={errorAtKey ? `${id}-key-hint ${errorId}` : `${id}-key-hint`}
        aria-invalid={errorAtKey ? true : undefined}
        onChange={(event) => onChange(event.target.value)}
        ref={inputRef}
        {...(turnstileFirst || domainFirst ? {} : { [AUTOFOCUS]: "" })}
      />
      <p id={`${id}-key-hint`} className="admin-dialog-hint">
        {ui(BREVO_KEY_HINT)}
      </p>
      {errorNode}
    </div>
  );
}

/** «Μόνο έλεγχος Turnstile»: its hint and button. */
function BrevoKeyTurnstileField({
  id,
  turnstileFirst,
  pending,
  label,
  onCreate,
}: {
  id: string;
  turnstileFirst: boolean;
  pending: BrevoKeyPending;
  label: string;
  onCreate: () => void;
}) {
  return (
    <div className="admin-dialog-field">
      <p id={`${id}-turnstile-hint`} className="admin-dialog-hint">
        {ui(turnstileFirst ? SPAM_CHECK_HINT : TURNSTILE_ONLY_HINT)}
      </p>
      <button type="button" className="admin-dialog-button" aria-describedby={`${id}-turnstile-hint`} aria-disabled={pending !== null || undefined} onClick={onCreate} {...(turnstileFirst ? { [AUTOFOCUS]: "" } : {})}>
        {ui(label)}
      </button>
    </div>
  );
}

/** «Έχω και newsletter (κλειδί Brevo)»: the fold holding the key box and «Αποθήκευση» in the spam-check variant. */
function BrevoKeyNewsletterFold({
  keyFold,
  open,
  onOpenChange,
  children,
}: {
  keyFold: RefObject<HTMLDetailsElement | null>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  return (
    <details ref={keyFold} className="admin-dialog-field admin-details" open={open} onToggle={(event) => onOpenChange(event.currentTarget.open)}>
      <summary>{ui(SPAM_CHECK_NEWSLETTER_FOLD)}</summary>
      {children}
    </details>
  );
}
