"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ui } from "@/lib/ui-text";
import { PROGRESS_POLL_MS } from "../lib/publish-copy";
import { DESTRUCTIVE_CONFIRM_WORD, type WorkflowDefinition, type WorkflowState } from "../lib/workflow-model";
import { mayExecute, needsTypedWord, RUN_ACTION_LABELS, runActionLabel, runActions, runStepLabel, shouldPoll, type RunAction } from "../lib/workflow-run-model";
import { STATE_WORDS, type WorkflowRunSummary } from "../lib/workflows-list";
import { stepStateLabel } from "../publish/types";
import { HumanStepCard } from "./human-step-card";
import { confirmWorkflowRequest, fetchWorkflowRun, parkWorkflowRequest, planWorkflowRequest, retryStepRequest, type WorkflowPlan } from "./workflows-api";

/**
 * One workflow for one account (RS-AUTO-01-f): «Έλεγχος» shows the plan (read only), the confirm (the workflow's title) confirms it with its
 * hash (a plan with a destructive step asks for the word «ΔΙΑΓΡΑΦΗ» first), the saved run is read again every
 * `PROGRESS_POLL_MS` while something works, a failed step shows its sentence and «Επανάληψη βήματος», a step that waits
 * for the Owner shows its card (`human-step-card.tsx`), and «Για αργότερα» / «Συνέχεια» park and resume the run. What each
 * state shows is `lib/workflow-run-model.ts`.
 */

interface WorkflowRunProps {
  readonly definition: WorkflowDefinition;
  readonly accountKey: string;
  /** Tells the dialog a secret is in a paste box (closing asks twice then). */
  readonly onSecretChange: (filled: boolean) => void;
}

/** The plan's steps with their words; a destructive one says so. */
function PlanList({ plan }: { plan: WorkflowPlan }) {
  return (
    <>
      <ul className="cp-workflow-steps" aria-label={ui("Σχέδιο")}>
        {plan.steps.map((step) => (
          <li key={step.id}>
            <strong>{ui(step.title)}</strong> — {ui(stepStateLabel(step.state, null))}
            {step.destructive ? ` (${ui("διαγράφει ή αντικαθιστά")})` : ""}
            {step.detail ? <span className="cp-workflow-note"> {ui(step.detail)}</span> : null}
          </li>
        ))}
      </ul>
      {plan.warnings.map((warning) => (
        <p key={warning} role="status" className="cp-workflow-note">
          {ui(warning)}
        </p>
      ))}
    </>
  );
}

/** The saved run's steps; a failed one has its sentence and, when the run allows it, «Επανάληψη βήματος». */
function RunList({ definition, run, canRetry, onRetry }: { definition: WorkflowDefinition; run: WorkflowRunSummary; canRetry: boolean; onRetry: (stepId: string) => void }) {
  return (
    <ul className="cp-workflow-steps" aria-label={ui("Βήματα")}>
      {run.steps.map((step, index) => (
        <li key={step.id}>
          <strong>{ui(definition.steps[index]?.title ?? step.id)}</strong> — {ui(runStepLabel(step.state))}
          {step.detail ? <span className="cp-workflow-note"> {ui(step.detail)}</span> : null}
          {(step.state === "failed" || step.state === "running" || (step.state === "waiting_for_you" && definition.steps[index]?.kind !== "human")) && canRetry ? (
            <>
              {" "}
              <button type="button" className="admin-dialog-button" onClick={() => onRetry(step.id)}>
                {ui(RUN_ACTION_LABELS.retry)}
              </button>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** The word box of a destructive plan. */
function TypedWordBox({ typed, onChange }: { typed: string; onChange: (typed: string) => void }) {
  return (
    <div className="admin-dialog-field">
      <label className="admin-dialog-label">
        {ui("Αυτή η ροή διαγράφει ή αντικαθιστά κάτι. Για να συνεχίσετε, πληκτρολογήστε τη λέξη «{word}».", { word: DESTRUCTIVE_CONFIRM_WORD })}
        <input type="text" className={`admin-dialog-input ${fieldSizeClass("name", "text")}`} autoComplete="off" spellCheck={false} value={typed} onChange={(event) => onChange(event.target.value)} />
      </label>
    </div>
  );
}

export function WorkflowRun({ definition, accountKey, onSecretChange }: WorkflowRunProps) {
  const [run, setRun] = useState<WorkflowRunSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [plan, setPlan] = useState<WorkflowPlan | null>(null);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [submittedStepId, setSubmittedStepId] = useState<string | null>(null);
  const alive = useRef(true);

  const showRun = useCallback((result: Awaited<ReturnType<typeof fetchWorkflowRun>>) => {
    if (!alive.current) return;
    if (result.ok) setRun(result.value.run);
    else setProblem(result.message);
    setLoaded(true);
  }, []);

  const reload = useCallback(async () => showRun(await fetchWorkflowRun(definition.id, accountKey)), [definition.id, accountKey, showRun]);

  useEffect(() => {
    alive.current = true;
    void fetchWorkflowRun(definition.id, accountKey).then(showRun);
    return () => {
      alive.current = false;
    };
  }, [definition.id, accountKey, showRun]);

  const state: WorkflowState = run?.state ?? "never_run";
  useEffect(() => {
    if (!shouldPoll(state, busy)) return;
    const timer = window.setInterval(() => void reload(), PROGRESS_POLL_MS);
    return () => window.clearInterval(timer);
  }, [state, busy, reload]);

  /** Runs one request: busy while it works, its refusal shown, the run read again after it. */
  async function act(work: () => Promise<{ ok: true } | { ok: false; message: string }>) {
    setBusy(true);
    setProblem(null);
    const result = await work();
    if (!result.ok) setProblem(result.message);
    await reload();
    if (alive.current) setBusy(false);
  }

  const check = () =>
    act(async () => {
      const result = await planWorkflowRequest(definition.id, accountKey);
      if (result.ok) {
        setPlan(result.value);
        setTyped("");
      }
      return result;
    });

  const execute = () =>
    act(async () => {
      if (!plan) return { ok: false, message: ui("Πατήστε πρώτα «Έλεγχος».") };
      const result = await confirmWorkflowRequest(definition.id, accountKey, plan.planHash, needsTypedWord(plan.steps) ? typed : undefined);
      if (result.ok) setPlan(null);
      // A plan that changed since the check is shown again, never run.
      else if (result.code === "plan_changed") setPlan(null);
      return result;
    });

  const retry = (stepId: string) => act(() => retryStepRequest(definition.id, accountKey, stepId));
  const park = (parked: boolean) => act(() => parkWorkflowRequest(definition.id, accountKey, parked));

  const actions = runActions(state, plan !== null);
  const handlers: Readonly<Record<RunAction, () => unknown>> = {
    check,
    execute,
    retry: () => undefined,
    park: () => park(true),
    unpark: () => park(false),
  };
  const waitingStep = run?.steps.findIndex((step) => step.state === "waiting_for_you") ?? -1;
  const cardIndexes = run ? run.steps.flatMap((step, index) => (index === waitingStep || step.id === submittedStepId ? [index] : [])) : [];
  const executeBlocked = plan !== null && !mayExecute(plan.steps, typed);

  return (
    <div className="cp-workflow-run">
      <h3>{ui(definition.title)}</h3>
      <p role="status" className="cp-workflow-state">
        {ui(STATE_WORDS[state])}
      </p>
      {!loaded ? <p role="status">{ui("Φόρτωση…")}</p> : null}
      {plan ? <PlanList plan={plan} /> : null}
      {!plan && run ? <RunList definition={definition} run={run} canRetry={actions.includes("retry") && !busy} onRetry={(stepId) => void retry(stepId)} /> : null}
      {plan && needsTypedWord(plan.steps) ? <TypedWordBox typed={typed} onChange={setTyped} /> : null}
      {!plan
        ? cardIndexes.map((index) => (
            <HumanStepCard
              key={definition.steps[index].id}
              workflowId={definition.id}
              accountKey={accountKey}
              step={definition.steps[index]}
              stepRun={run?.steps[index] ?? { id: definition.steps[index].id, state: "pending" }}
              inputs={run?.inputs ?? {}}
              onSecretChange={onSecretChange}
              onSubmitted={() => {
                setSubmittedStepId(definition.steps[index].id);
                void reload();
              }}
            />
          ))
        : null}
      {problem ? (
        <p role="alert" className="admin-dialog-error">
          {problem}
        </p>
      ) : null}
      <div className="cp-workflow-row">
        {actions
          .filter((action) => action !== "retry")
          .map((action) => (
            <button
              key={action}
              type="button"
              className={action === "execute" ? "admin-dialog-button admin-dialog-primary" : "admin-dialog-button"}
              aria-disabled={busy || (action === "execute" && executeBlocked) || undefined}
              onClick={() => (busy || (action === "execute" && executeBlocked) ? undefined : void handlers[action]())}
            >
              {ui(runActionLabel(action, definition.title))}
            </button>
          ))}
      </div>
    </div>
  );
}
