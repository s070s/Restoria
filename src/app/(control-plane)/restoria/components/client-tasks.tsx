"use client";

import { useId, useState, type FormEvent } from "react";
import { fieldSizeClass } from "@/app/admin/field-size";
import { GreekDateLine, greekDateText } from "@/app/admin/greek-date-line";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { localDateString } from "@/lib/editor-values";
import { ui } from "@/lib/ui-text";
import { taskDisplayTitle, taskProblem, TASK_TITLE_REQUIRED, type ClientNextStep, type ClientTask } from "../lib/client-rules";
import {
  ADD_TASK_LABEL,
  AUTO_TASK_NOTE,
  dueDateLabel,
  REMOVE_TASK_LABEL,
  TASK_DATE_HINT,
  TASK_DATE_LABEL,
  TASK_LABEL,
  TASKS_HINT,
  TASKS_TITLE,
} from "../lib/clients-copy";
import { addTaskRequest, removeTaskRequest, setTaskDoneRequest, type TasksAnswer } from "./client-api";
import type { ApiResultWithBody } from "./site-api";

/** «Αφαίρεση» of an own task: while a request runs it is `aria-disabled` and its click is ignored, never natively disabled (CP2-07). */
export function RemoveTaskButton({ title, busy, onRemove }: { title: string; busy: boolean; onRemove: () => void }) {
  return (
    <button
      type="button"
      className="cp-button"
      aria-label={`${ui(REMOVE_TASK_LABEL)}: ${ui(title)}`}
      aria-disabled={busy || undefined}
      onClick={() => {
        if (!busy) onRemove();
      }}
    >
      {ui(REMOVE_TASK_LABEL)}
    </button>
  );
}

/** The handover steps and the own tasks, one ticked row each; the tick and the removal are handled by the parent. */
function ClientTasksList({
  tasks,
  today,
  busy,
  onTick,
  onRemove,
}: {
  tasks: readonly ClientTask[];
  today: string;
  busy: boolean;
  onTick: (task: ClientTask, done: boolean) => void;
  onRemove: (task: ClientTask) => void;
}) {
  return (
    <ul className="cp-clients-tasks">
      {tasks.map((task) => (
        <li key={task.id}>
          <label>
            <input type="checkbox" checked={task.done} disabled={task.auto === true} onChange={(event) => onTick(task, event.target.checked)} />
            <span className={task.done ? "cp-clients-done" : undefined}>{ui(taskDisplayTitle(task.title))}</span>
          </label>
          {task.auto ? <span className="cp-clients-due">{ui(AUTO_TASK_NOTE)}</span> : null}
          {task.dueDate ? <span className="cp-clients-due">{ui(dueDateLabel(task.dueDate, task.done, today))}</span> : null}
          {task.kind === "own" ? <RemoveTaskButton title={task.title} busy={busy} onRemove={() => onRemove(task)} /> : null}
        </li>
      ))}
    </ul>
  );
}

/** The add form: title, optional date and «Προσθήκη»; its values and its submit belong to the parent. */
function ClientTasksAddForm({
  id,
  title,
  dueDate,
  dueText,
  problem,
  busy,
  onTitleChange,
  onDueDateChange,
  onSubmit,
}: {
  id: string;
  title: string;
  dueDate: string;
  dueText: string | null;
  problem: { field: "title" | "dueDate"; message: string } | null;
  busy: boolean;
  onTitleChange: (value: string) => void;
  onDueDateChange: (value: string) => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <form className="cp-clients-add" onSubmit={onSubmit} noValidate>
      {TASK_TITLE_REQUIRED ? <RequiredLegend /> : null}
      <div className="cp-clients-field">
        <label htmlFor={`${id}-title`}>
          {ui(TASK_LABEL)}
          {TASK_TITLE_REQUIRED ? <RequiredMark /> : null}
        </label>
        <input
          id={`${id}-title`}
          aria-required={TASK_TITLE_REQUIRED || undefined}
          className={`cp-input ${fieldSizeClass("title", "text")}`}
          autoComplete="off"
          value={title}
          aria-invalid={problem?.field === "title" || undefined}
          onChange={(event) => onTitleChange(event.target.value)}
        />
      </div>
      <div className="cp-clients-field">
        <label htmlFor={`${id}-dueDate`}>{ui(TASK_DATE_LABEL)}</label>
        <input
          id={`${id}-dueDate`}
          className={`cp-input ${fieldSizeClass("dueDate", "date")}`}
          type="date"
          lang="el"
          value={dueDate}
          aria-describedby={[`${id}-dueDate-hint`, dueText !== null ? `${id}-dueDate-date` : undefined].filter(Boolean).join(" ")}
          aria-invalid={problem?.field === "dueDate" || undefined}
          onChange={(event) => onDueDateChange(event.target.value)}
        />
        <GreekDateLine id={`${id}-dueDate-date`} text={dueText} className="cp-clients-hint" />
      </div>
      <button type="submit" className="cp-button" aria-disabled={busy || undefined}>
        {ui(ADD_TASK_LABEL)}
      </button>
    </form>
  );
}

/**
 * «Εργασίες» of one client (plan 39 task 6): the handover steps and the Owner's own tasks, each ticked at once
 * (shown at once, stored by the route, put back when the route refuses); a step his linked site answers (`auto`,
 * RS-UX-FIX-01) is a read-only state, shown as the site has it; «Προσθήκη» adds an own task with an
 * optional date, «Αφαίρεση» removes one.
 */
export function ClientTasks({
  clientId,
  tasks,
  onTasks,
}: {
  clientId: number;
  tasks: readonly ClientTask[];
  /** The tasks to show; `nextStep` comes with a stored answer (the list row's «next step»), never with the box changed at once. */
  onTasks: (tasks: ClientTask[], nextStep?: ClientNextStep | null) => void;
}) {
  const id = useId();
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const dueText = greekDateText(dueDate);
  const [problem, setProblem] = useState<{ field: "title" | "dueDate"; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The Owner's own day: the UTC day is still yesterday between midnight and 02:00 / 03:00 in Greece.
  const today = localDateString(new Date());

  async function run(request: Promise<ApiResultWithBody<TasksAnswer>>): Promise<boolean> {
    setBusy(true);
    setError(null);
    const result = await request;
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return false;
    }
    onTasks(result.value.tasks, result.value.nextStep);
    return true;
  }

  /** The box changes at once; the stored list replaces it, or the tick is undone when it could not be stored. */
  async function tick(task: ClientTask, done: boolean) {
    const before = [...tasks];
    setError(null);
    onTasks(tasks.map((item) => (item.id === task.id ? { ...item, done } : item)));
    const result = await setTaskDoneRequest(clientId, task.id, done);
    if (result.ok) return onTasks(result.value.tasks, result.value.nextStep);
    onTasks(before);
    setError(result.message);
  }

  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const cleanTitle = title.trim();
    const found = taskProblem(cleanTitle, dueDate);
    setProblem(found);
    if (found) return document.getElementById(`${id}-${found.field}`)?.focus();
    const added = await run(addTaskRequest(clientId, { title: cleanTitle, dueDate }));
    if (!added) return;
    setTitle("");
    setDueDate("");
  };

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h3 id={`${id}-heading`}>{ui(TASKS_TITLE)}</h3>
      <p className="cp-clients-hint">{ui(TASKS_HINT)}</p>
      <ClientTasksList
        tasks={tasks}
        today={today}
        busy={busy}
        onTick={(task, done) => void tick(task, done)}
        onRemove={(task) => void run(removeTaskRequest(clientId, task.id))}
      />
      <ClientTasksAddForm
        id={id}
        title={title}
        dueDate={dueDate}
        dueText={dueText}
        problem={problem}
        busy={busy}
        onTitleChange={setTitle}
        onDueDateChange={setDueDate}
        onSubmit={add}
      />
      {/* Under the row, not under its field: both inputs and the button then line up. */}
      <p id={`${id}-dueDate-hint`} className="cp-clients-hint cp-clients-row-hint">
        {ui(TASK_DATE_HINT)}
      </p>
      {problem || error ? (
        <p className="cp-clients-error" role="alert">
          {ui(problem?.message ?? error ?? "")}
        </p>
      ) : null}
    </section>
  );
}
