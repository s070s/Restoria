"use client";

import { useEffect, useId, useState } from "react";
import { fieldSizeClass } from "@/app/admin/field-size";
import { NewTabNote } from "./new-tab-note";
import { ui } from "@/lib/ui-text";
import { cardLink, DEEP_LINKS } from "../lib/deep-links";
import type { WorkflowStepDefinition, WorkflowStepRun } from "../lib/workflow-model";
import { checkPaste, filledCopyValues, humanCardControls, LINK_MISSING_SENTENCE, linkParamsFor, PASTE_PROBLEM_SENTENCES } from "../lib/workflow-run-model";
import { checkLinkRequest, submitStepRequest, type LinkCheckAnswer, type WorkflowRunOutcome } from "./workflows-api";

/**
 * The card of a human step of an account workflow (RS-AUTO-01-f): what the Owner does on the service's own page, the
 * page to open, the values to copy and, when the page gives a result, the paste box. The rules (which buttons show, the
 * paste check) are `lib/workflow-run-model.ts`; this file only draws and calls the routes.
 *
 * - «Άνοιγμα σελίδας» first asks the link check; a page that is gone gets a warning and can still be opened; the page
 *   opens in a new tab from a plain link (`rel="noopener noreferrer"`), which says so.
 * - A secret paste box is `type="password"`, not offered to the browser's form filling. Its text stays until a submit
 *   succeeds (the step is done); then the box is cleared and shows «Αποθηκεύτηκε». The text is never kept anywhere else.
 * - `onSecretChange(true)` tells the dialog a secret is in the box, so closing asks twice.
 */

const COPY_FAILED_SENTENCE = "Η αντιγραφή δεν έγινε αυτόματα. Επιλέξτε την τιμή και αντιγράψτε τη με Ctrl+C.";

interface HumanStepCardProps {
  readonly workflowId: string;
  readonly accountKey: string;
  readonly step: WorkflowStepDefinition;
  readonly stepRun: WorkflowStepRun;
  /** The run's non-secret values: they fill the page's address. */
  readonly inputs: Readonly<Record<string, string>>;
  readonly onSecretChange: (filled: boolean) => void;
  /** The server answered a submit; the run view reads its state again. */
  readonly onSubmitted: (outcome: WorkflowRunOutcome) => void;
}

/** One «Αντιγραφή» button with the value beside it (selectable, in case the clipboard is refused). */
function CopyRow({ label, value }: { label: string; value: string }) {
  const [message, setMessage] = useState<string | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(ui("Αντιγράφηκε."));
    } catch {
      setMessage(ui(COPY_FAILED_SENTENCE));
    }
  }
  return (
    <li className="cp-workflow-copy">
      <span>{ui(label)}</span> <code>{value}</code>{" "}
      <button type="button" className="admin-dialog-button" aria-label={ui("Αντιγραφή: {label}", { label: ui(label) })} onClick={() => void copy()}>
        {ui("Αντιγραφή")}
      </button>
      {message ? (
        <span role="status" className="cp-workflow-note">
          {" "}
          {message}
        </span>
      ) : null}
    </li>
  );
}

/** The Greek title of a deep link (a choice button names its page with it). */
function linkTitle(linkId: string): string {
  return (DEEP_LINKS as Readonly<Record<string, { title: string }>>)[linkId]?.title ?? linkId;
}

/**
 * «Άνοιγμα σελίδας» (or the page's own title, for one of several pages): asks the link check, then offers the page as a
 * link (with a warning when it may have moved).
 */
function PageLink({ linkId, inputs, label = "Άνοιγμα σελίδας" }: { linkId: string; inputs: Readonly<Record<string, string>>; label?: string }) {
  const [answer, setAnswer] = useState<LinkCheckAnswer | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  // A placeholder the run has not read yet (an account id): the page cannot be built, so the button waits.
  const ready = cardLink({ linkId }, inputs) !== null;
  async function check() {
    setChecking(true);
    setProblem(null);
    const result = await checkLinkRequest(linkId, linkParamsFor(linkId, inputs));
    setChecking(false);
    if (result.ok) setAnswer(result.value);
    else setProblem(result.message);
  }
  return (
    <div className="cp-workflow-row">
      <button type="button" className="admin-dialog-button" aria-disabled={checking || !ready || undefined} onClick={() => (checking || !ready ? undefined : void check())}>
        {ui(label)}
      </button>
      {ready ? null : (
        <p role="status" className="cp-workflow-note">
          {ui("Η σελίδα θα ανοίξει όταν η ροή διαβάσει τα στοιχεία της.")}
        </p>
      )}
      {answer ? (
        <a className="admin-dialog-button admin-dialog-primary" href={answer.url} target="_blank" rel="noopener noreferrer">
          {ui("Μετάβαση στη σελίδα")}
          <NewTabNote />
        </a>
      ) : null}
      {answer?.state === "missing" ? (
        <p role="status" className="cp-workflow-note">
          {ui(LINK_MISSING_SENTENCE)}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="admin-dialog-error">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function HumanStepCard({ workflowId, accountKey, step, stepRun, inputs, onSecretChange, onSubmitted }: HumanStepCardProps) {
  const card = step.human;
  const inputId = useId();
  const [pasted, setPasted] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [sending, setSending] = useState(false);
  const secret = card?.paste?.secret === true;

  // The dialog asks twice before closing only while a secret is in the box; leaving the card (or the dialog) clears it.
  useEffect(() => {
    onSecretChange(secret && pasted !== "");
  }, [secret, pasted, onSecretChange]);
  useEffect(() => () => onSecretChange(false), [onSecretChange]);

  if (!card) return null;
  const controls = humanCardControls(card, stepRun.state);
  const copies = controls.copyCount > 0 ? filledCopyValues(card.copyValues, inputs) : [];
  const multiline = card.paste?.multiline === true && !secret;

  async function submit() {
    if (!card) return;
    setProblem(null);
    setSaved(false);
    let value: string | undefined;
    if (card.paste) {
      const checked = checkPaste(card.paste, pasted);
      if (!checked.ok) return setProblem(ui(PASTE_PROBLEM_SENTENCES[checked.problem]));
      value = checked.value;
    }
    setSending(true);
    const result = await submitStepRequest(workflowId, accountKey, step.id, value);
    setSending(false);
    if (!result.ok) return setProblem(result.message);
    const mine = result.value.steps.find((candidate) => candidate.id === step.id);
    if (mine?.state === "done") {
      // Only now is the pasted text let go: a refused or unconfirmed submit keeps it for another try.
      setPasted("");
      setSaved(card.paste !== undefined);
    } else if (mine?.detail) {
      setProblem(mine.detail);
    }
    onSubmitted(result.value);
  }

  return (
    <section className="cp-workflow-card" aria-label={ui(step.title)}>
      <h3>{ui(step.title)}</h3>
      <p>{ui(card.instructions)}</p>
      {controls.openPage && card.linkId ? <PageLink linkId={card.linkId} inputs={{ ...inputs, ...card.linkParams }} /> : null}
      {controls.choicePages.map((linkId) => (
        <PageLink key={linkId} linkId={linkId} inputs={{ ...inputs, ...card.linkParams }} label={linkTitle(linkId)} />
      ))}
      {copies.length > 0 ? (
        <ul className="cp-workflow-copies">
          {copies.map((copy) => (
            <CopyRow key={copy.label} label={copy.label} value={copy.value} />
          ))}
        </ul>
      ) : null}
      {controls.pasteBox && card.paste ? (
        <div className="admin-dialog-field">
          <label htmlFor={inputId} className="admin-dialog-label">
            {ui(card.paste.label)}
          </label>
          {multiline ? (
            <textarea
              id={inputId}
              className={`admin-dialog-input ${fieldSizeClass("", "multiline")}`}
              rows={6}
              spellCheck={false}
              value={pasted}
              onChange={(event) => {
                setPasted(event.target.value);
                setSaved(false);
              }}
            />
          ) : (
            <input
              id={inputId}
              type={secret ? "password" : "text"}
              className={`admin-dialog-input ${fieldSizeClass(secret ? "token" : "name", "text")}`}
              autoComplete={secret ? "new-password" : "off"}
              spellCheck={false}
              value={pasted}
              onChange={(event) => {
                setPasted(event.target.value);
                setSaved(false);
              }}
            />
          )}
        </div>
      ) : null}
      {/* Once the step is done the box is gone with the waiting state; the note stays on the card. */}
      {saved ? (
        <p role="status" className="cp-workflow-note">
          {ui("Αποθηκεύτηκε")}
        </p>
      ) : null}
      {stepRun.detail && !problem ? <p className="cp-workflow-note">{ui(stepRun.detail)}</p> : null}
      {problem ? (
        <p role="alert" className="admin-dialog-error">
          {problem}
        </p>
      ) : null}
      {controls.submit ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" aria-disabled={sending || undefined} onClick={() => (sending ? undefined : void submit())}>
          {ui("Έλεγχος")}
        </button>
      ) : null}
    </section>
  );
}
