"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/app/admin/dialogs";
import { EmptyState } from "@/app/admin/ui-kit/empty-state";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ui } from "@/lib/ui-text";
import type { DoctorLinksSite } from "../lib/doctor-links-sheet";
import type { WorkflowDefinition } from "../lib/workflow-model";
import { CLOSE_GUARD_SENTENCES, closeGuardStep, type CloseGuardState } from "../lib/workflow-run-model";
import {
  accountChoices,
  accountKeyFor,
  accountLabelParts,
  clientAccountKey,
  doctorVisitSteps,
  groupWorkflows,
  listState,
  STATE_WORDS,
  type DoctorVisitStep,
  type WorkflowListEntry,
} from "../lib/workflows-list";
import { printDoctorLinksSheet } from "./doctor-links-sheet-print";
import { PRINT_FAILED_SENTENCE } from "./print-html";
import { WorkflowRun } from "./workflow-run";
import { fetchWorkflows } from "./workflows-api";

/**
 * «Λογαριασμοί και κλειδιά…» on the dashboard (RS-AUTO-01-e): the account workflows grouped by scope — Επιχείρηση,
 * Πελάτης, Ιστότοπος — each with its one-line description, its state word and «Άνοιγμα», which opens the run view
 * (`workflow-run.tsx`) for one account inside this dialog. The list is `GET /restoria/api/workflows`; the grouping and
 * the words are `lib/workflows-list.ts`. Closing, or going back to the list, while a secret is in a paste box asks twice,
 * in the dialog (`closeGuardStep`).
 */

export const WORKFLOWS_LABEL = "Λογαριασμοί και κλειδιά…";
const WORKFLOWS_EMPTY_TITLE = "Δεν υπάρχουν ακόμη ροές";
const WORKFLOWS_EMPTY_TEXT = "Δεν υπάρχουν ακόμη ροές εργασιών για λογαριασμούς και κλειδιά.";

const WORKFLOWS_STYLES = `
.cp-workflows-group { margin: 0 0 1rem; }
.cp-workflows-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.cp-workflows-list > li { display: flex; flex-direction: column; gap: 0.3rem; padding: 0.5rem 0.6rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-workflows-name { font-weight: 600; overflow-wrap: anywhere; }
.cp-workflows-meta, .cp-workflow-note { font-size: 0.85rem; color: ${P.muted}; overflow-wrap: anywhere; }
.cp-workflows-row, .cp-workflow-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.cp-workflow-steps { margin: 0 0 0.75rem; padding-inline-start: 1.1rem; }
.cp-workflow-card { margin: 0 0 0.75rem; padding: 0.5rem 0.6rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-workflow-copies { list-style: none; margin: 0 0 0.5rem; padding: 0; display: grid; gap: 0.3rem; }
`;

/** What the dialog is showing: the list, or one workflow for one account. */
type Opened = { readonly definition: WorkflowDefinition; readonly accountKey: string };

/** The row's account choice: business has its one; the others pick (or, for a client, type its number). */
function OpenControls({ entry, siteSlugs, onOpen }: { entry: WorkflowListEntry; siteSlugs: readonly string[]; onOpen: (accountKey: string) => void }) {
  const choices = accountChoices(entry, siteSlugs);
  const [picked, setPicked] = useState("");
  const [typedClient, setTypedClient] = useState("");
  const isClient = entry.definition.scope === "client";
  const accountKey = (isClient ? clientAccountKey(typedClient.trim()) : null) ?? (picked || (choices.length === 1 ? choices[0].accountKey : ""));
  const title = ui(entry.definition.title);
  return (
    <div className="cp-workflows-row">
      {choices.length > 1 ? (
        <select aria-label={ui("Λογαριασμός: {name}", { name: title })} className={`admin-dialog-input ${fieldSizeClass("", "select")}`} value={picked} onChange={(event) => setPicked(event.target.value)}>
          <option value="">{ui("Διαλέξτε…")}</option>
          {choices.map((choice) => (
            <option key={choice.accountKey} value={choice.accountKey}>
              {ui(choice.label, { name: choice.name })}
            </option>
          ))}
        </select>
      ) : null}
      {isClient ? (
        <input
          type="text"
          aria-label={ui("Αριθμός πελάτη: {name}", { name: title })}
          placeholder={ui("Αριθμός πελάτη")}
          className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
          autoComplete="off"
          value={typedClient}
          onChange={(event) => setTypedClient(event.target.value)}
        />
      ) : null}
      <button
        type="button"
        className="admin-dialog-button"
        aria-label={ui("Άνοιγμα: {name}", { name: title })}
        aria-disabled={accountKey === "" || undefined}
        onClick={() => (accountKey === "" ? undefined : onOpen(accountKey))}
      >
        {ui("Άνοιγμα")}
      </button>
    </div>
  );
}

function WorkflowRow({ entry, siteSlugs, onOpen }: { entry: WorkflowListEntry; siteSlugs: readonly string[]; onOpen: (accountKey: string) => void }) {
  return (
    <li>
      <span className="cp-workflows-name">{ui(entry.definition.title)}</span>
      <span className="cp-workflows-meta">{ui(entry.definition.description)}</span>
      <span className="cp-workflows-meta" role="status">
        {ui(STATE_WORDS[listState(entry.runs)])}
      </span>
      <OpenControls entry={entry} siteSlugs={siteSlugs} onOpen={onOpen} />
    </li>
  );
}

/**
 * Doctor-visit mode (RS-AUTO-05-d): every step the Doctor does at the screen, not finished yet, in one list for one
 * sitting; «Άνοιγμα» opens that workflow for that account. Folded, so the list above stays first.
 */
function DoctorVisit({ steps, onOpen }: { steps: readonly DoctorVisitStep[]; onOpen: (step: DoctorVisitStep) => void }) {
  if (steps.length === 0) return null;
  return (
    <details className="cp-workflows-group">
      <summary>{ui("Επίσκεψη γιατρού: {count} βήματα με τον γιατρό στην οθόνη", { count: steps.length })}</summary>
      <p className="cp-workflows-meta">{ui("Ό,τι χρειάζεται τον γιατρό, με τη σειρά, για να γίνει σε μία συνάντηση. Ό,τι ολοκληρώθηκε δεν εμφανίζεται.")}</p>
      <ul className="cp-workflows-list">
        {steps.map((step) => {
          const account = accountLabelParts(step.accountKey);
          return (
            <li key={`${step.accountKey} ${step.definition.id} ${step.stepId}`}>
              <span className="cp-workflows-name">
                {ui(step.definition.title)} — {ui(step.stepTitle)}
              </span>
              {account.name !== "" ? <span className="cp-workflows-meta">{ui(account.label, { name: account.name })}</span> : null}
              <button type="button" className="admin-dialog-button" onClick={() => onOpen(step)}>
                {ui("Άνοιγμα")}
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** A site the Doctor's link sheet can be printed for. */
export interface SheetSite extends DoctorLinksSite {
  readonly slug: string;
}

/**
 * The Doctor's link sheet (RS-AUTO-05-e): the Owner picks a site and prints one Greek page of the Doctor's own links
 * (or saves it as a PDF from the print dialog). A print that did not open says so.
 */
function DoctorSheet({ sites }: { sites: readonly SheetSite[] }) {
  const [picked, setPicked] = useState(sites[0]?.slug ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  if (sites.length === 0) return null;
  const site = sites.find((candidate) => candidate.slug === picked) ?? sites[0];
  const print = async () => {
    setProblem(null);
    const printed = await printDoctorLinksSheet(site);
    if (!printed.ok) setProblem(ui(PRINT_FAILED_SENTENCE));
  };
  return (
    <section className="cp-workflows-group" aria-label={ui("Φύλλο συνδέσμων του γιατρού")}>
      <h3>{ui("Φύλλο συνδέσμων του γιατρού")}</h3>
      <p className="cp-workflows-meta">{ui("Μία σελίδα με τις σελίδες που χρησιμοποιεί ο γιατρός και τι κάνει η καθεμία, για να την εκτυπώσετε ή να τη δώσετε ως PDF.")}</p>
      <div className="cp-workflow-row">
        <select aria-label={ui("Ιστότοπος")} className={`admin-dialog-input ${fieldSizeClass("", "select")}`} value={site.slug} onChange={(event) => setPicked(event.target.value)}>
          {sites.map((candidate) => (
            <option key={candidate.slug} value={candidate.slug}>
              {candidate.displayName}
            </option>
          ))}
        </select>
        <button type="button" className="admin-dialog-button" onClick={() => void print()}>
          {ui("Εκτύπωση")}
        </button>
      </div>
      {problem ? (
        <p role="alert" className="admin-dialog-error">
          {problem}
        </p>
      ) : null}
    </section>
  );
}

/** The two asks before a secret in a paste box is let go, with their buttons. */
function CloseGuardAsk({ state, onYes, onNo }: { state: Exclude<CloseGuardState, "idle">; onYes: () => void; onNo: () => void }) {
  return (
    <div role="alert" className="admin-dialog-error">
      <p>{ui(CLOSE_GUARD_SENTENCES[state])}</p>
      <div className="cp-workflows-row">
        <button type="button" className="admin-dialog-button admin-dialog-danger" onClick={onYes}>
          {ui("Κλείσιμο")}
        </button>
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onNo}>
          {ui("Επιστροφή")}
        </button>
      </div>
    </div>
  );
}

/** Opens straight at one workflow's run view (the handover guide's «Άνοιγμα ροής»): its id and the account keys of the guide's site and client. */
export interface InitialWorkflow {
  readonly workflowId: string;
  readonly accountKeys: readonly string[];
}

export function WorkflowsDialog({
  onClose,
  siteSlugs,
  initial,
  sheetSites = [],
}: {
  onClose: () => void;
  siteSlugs: readonly string[];
  initial?: InitialWorkflow;
  /** The sites the Doctor's link sheet can be printed for (the dashboard gives them; elsewhere none). */
  sheetSites?: readonly SheetSite[];
}) {
  const [entries, setEntries] = useState<WorkflowListEntry[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [guard, setGuard] = useState<CloseGuardState>("idle");
  const [exit, setExit] = useState<"close" | "back">("close");
  const secretFilled = useRef(false);
  /** The `initial` workflow is opened once, when the list has arrived; after that the Owner's own choice stands. */
  const initialDone = useRef(initial === undefined);

  // The list is read when the dialog opens and again each time the Owner comes back to it from a run.
  useEffect(() => {
    if (opened !== null) return;
    let alive = true;
    void fetchWorkflows().then((result) => {
      if (!alive) return;
      if (!result.ok) return setFailure(result.message);
      setEntries(result.value);
      const wanted = initial && !initialDone.current ? result.value.find((entry) => entry.definition.id === initial.workflowId) : undefined;
      initialDone.current = true;
      const accountKey = wanted && initial ? accountKeyFor(wanted.definition.scope, initial.accountKeys) : null;
      if (wanted && accountKey) setOpened({ definition: wanted.definition, accountKey });
    });
    return () => {
      alive = false;
    };
  }, [opened, initial]);

  const onSecretChange = useCallback((filled: boolean) => {
    secretFilled.current = filled;
    // A saved (or cleared) secret ends any ask in progress.
    if (!filled) setGuard("idle");
  }, []);

  function leave(kind: "close" | "back") {
    if (kind === "close") return onClose();
    setOpened(null);
  }

  function requestExit(kind: "close" | "back") {
    const step = closeGuardStep(guard, "close", secretFilled.current);
    setGuard(step.state);
    setExit(kind);
    if (step.close) leave(kind);
  }

  function answerGuard(event: "yes" | "no") {
    const step = closeGuardStep(guard, event, secretFilled.current);
    setGuard(step.state);
    if (step.close) {
      secretFilled.current = false;
      leave(exit);
    }
  }

  const groups = entries ? groupWorkflows(entries) : [];
  const accountName = opened ? accountLabelParts(opened.accountKey) : null;
  return (
    <Dialog
      open
      lightDismiss={false}
      wide
      title="Λογαριασμοί και κλειδιά"
      description={ui("Οι λογαριασμοί και τα κλειδιά των υπηρεσιών που χρησιμοποιεί ο επεξεργαστής. Κάθε ροή λέει τι γίνεται αυτόματα και τι κάνετε εσείς.")}
      onClose={() => requestExit("close")}
      onForcedClose={onClose}
    >
      <style href="cp-workflows-dialog" precedence="default">
        {WORKFLOWS_STYLES}
      </style>
      {guard !== "idle" ? <CloseGuardAsk state={guard} onYes={() => answerGuard("yes")} onNo={() => answerGuard("no")} /> : null}
      {opened ? (
        <>
          <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={() => requestExit("back")}>
            {ui("Πίσω στη λίστα")}
          </button>
          {accountName && accountName.name !== "" ? <p className="cp-workflows-meta">{ui(accountName.label, { name: accountName.name })}</p> : null}
          <WorkflowRun definition={opened.definition} accountKey={opened.accountKey} onSecretChange={onSecretChange} />
        </>
      ) : (
        <>
          {failure ? (
            <p role="alert" className="admin-dialog-error">
              {failure}
            </p>
          ) : null}
          {entries === null && !failure ? <p role="status">{ui("Φόρτωση…")}</p> : null}
          {entries?.length === 0 ? <EmptyState title={WORKFLOWS_EMPTY_TITLE} text={WORKFLOWS_EMPTY_TEXT} /> : null}
          {groups.map((group) => (
            <section key={group.scope} className="cp-workflows-group" aria-label={ui(group.title)}>
              <h3>{ui(group.title)}</h3>
              <ul className="cp-workflows-list">
                {group.entries.map((entry) => (
                  <WorkflowRow key={entry.definition.id} entry={entry} siteSlugs={siteSlugs} onOpen={(accountKey) => setOpened({ definition: entry.definition, accountKey })} />
                ))}
              </ul>
            </section>
          ))}
          {entries ? <DoctorVisit steps={doctorVisitSteps(entries, siteSlugs)} onOpen={(step) => setOpened({ definition: step.definition, accountKey: step.accountKey })} /> : null}
          {entries ? <DoctorSheet sites={sheetSites} /> : null}
        </>
      )}
    </Dialog>
  );
}
