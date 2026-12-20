"use client";

import { useEffect, useId, useImperativeHandle, useState, type Ref } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { fieldSizeClass } from "@/app/admin/field-size";
import { RequiredLegend, RequiredMark } from "@/app/admin/required-mark";
import { ui } from "@/lib/ui-text";
import {
  cleanColleague,
  COLLEAGUE_HINTS,
  COLLEAGUE_LABELS,
  colleagueProblemSentence,
  colleagueProblems,
  MAX_COLLEAGUES,
  requiredColleagueFields,
  type Colleague,
  type ColleagueField,
  type ColleagueProblem,
} from "../lib/colleague-rules";
import { COLLEAGUES_HINT, COLLEAGUES_LABEL } from "../lib/publish-copy";
import { colleaguesRequest, saveColleaguesRequest } from "./publish-api";
import { useShownFields } from "./shown-fields";

/**
 * «Συνεργάτες» inside «Ρυθμίσεις δημοσίευσης…» (plan 39 task 1): one row per colleague (Όνομα · Email · GitHub),
 * «Προσθήκη» and «Αφαίρεση» change the rows here only. The sheet's one «Αποθήκευση» (UXF-07) stores the whole list
 * through the handle below (`check` first, then `save`, which the route checks again); the list is sent after the
 * settings and even when the Cloudflare key check refused, so it never waits for that check. Until the list is saved,
 * the status line says it has changes.
 */

/** What the sheet's «Αποθήκευση» and «Κλείσιμο» ask of the list. */
export interface ColleaguesHandle {
  /** Shows the problems of the rows and focuses the first wrong field; `true` when the list can be sent. */
  check: () => boolean;
  /** Stores the list when it has changes; `true` when it is stored (or had nothing new). */
  save: () => Promise<boolean>;
  /** The rows differ from the stored list. */
  hasChanges: () => boolean;
}

const FIELDS: readonly ColleagueField[] = ["name", "email"];
const EMPTY_ROW: Colleague = { name: "", email: "", githubLogin: "" };

/** The list's status line: loading, saved, changed and not saved yet, or how many colleagues there are. */
export function colleaguesStatus(rows: readonly Colleague[] | null, state: { error: boolean; saved: boolean; changed: boolean }): string {
  if (rows === null) return state.error ? "" : ui("Φόρτωση…");
  if (state.saved) return ui("Η λίστα αποθηκεύτηκε.");
  if (state.changed) return ui("Η λίστα έχει αλλαγές που δεν αποθηκεύτηκαν· πατήστε «Αποθήκευση».");
  return ui("Συνεργάτες: {count}.", { count: rows.length });
}

/** The problem a refusal names (`details.index` and `details.field`), else `null` (said under the list). */
function refusalProblem(body: Record<string, unknown> | null, message: string): ColleagueProblem | null {
  const index = typeof body?.index === "number" ? body.index : -1;
  const field = body?.field;
  if (index < 0 || (field !== "name" && field !== "email" && field !== "githubLogin")) return null;
  return { index, field, message };
}

/**
 * The fold holding the list is open when there is something to see: colleagues already stored, a change not saved yet, or
 * a problem to read (UXF3-S, C3-19). A one-time setup sheet otherwise shows «Συνεργάτες» as a single closed line.
 */
export function colleaguesFoldOpen(rows: readonly Colleague[] | null, changed: boolean, hasProblem = false): boolean {
  return (rows?.length ?? 0) > 0 || changed || hasProblem;
}

export function ColleaguesSection({ handle }: { handle?: Ref<ColleaguesHandle> }) {
  const required = requiredColleagueFields();
  const id = useId();
  const [rows, setRows] = useState<Colleague[] | null>(null);
  /** The route's refusal, or the list's too many rows (the form's own rules passed, or the list is too long). */
  const [problem, setProblem] = useState<ColleagueProblem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shown = useShownFields<string>();
  const [saved, setSaved] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    void colleaguesRequest().then((result) => {
      if (!result.ok) return setError(result.message);
      setRows(result.value);
    });
  }, []);

  // A refused field takes the focus, so its sentence (next to it) is read first.
  useEffect(() => {
    if (problem && problem.index >= 0) document.getElementById(`${id}-${problem.index}-${problem.field}`)?.focus();
  }, [problem, id]);

  /** The list now differs from the stored one: «Αποθηκεύτηκε» goes, and so does a red sentence about the old list. */
  const markChanged = () => {
    setSaved(false);
    setChanged(true);
    setError(null);
  };
  /** Every problem of the rows now, by `row-field`; a field shows its own once it was left or the list was saved. */
  const rowProblems = new Map<string, string>();
  for (const found of colleagueProblems((rows ?? []).map((row) => cleanColleague(row)))) {
    if (found.index >= 0) rowProblems.set(`${found.index}-${found.field}`, found.message);
  }
  const rowProblemOf = (index: number, field: ColleagueField): string | null => {
    if (problem?.index === index && problem.field === field) return problem.message;
    return shown.isShown(`${index}-${field}`) ? (rowProblems.get(`${index}-${field}`) ?? null) : null;
  };

  const change = (index: number, field: ColleagueField, value: string) => {
    markChanged();
    if (problem?.index === index && problem.field === field) setProblem(null);
    setRows((current) => (current ?? []).map((row, at) => (at === index ? { ...row, [field]: value } : row)));
  };
  const add = () => {
    if ((rows?.length ?? 0) >= MAX_COLLEAGUES) return;
    markChanged();
    setRows((current) => [...(current ?? []), EMPTY_ROW]);
  };
  const remove = (index: number) => {
    markChanged();
    setProblem(null);
    // The rows after the removed one change places, so what was left is forgotten.
    shown.reset();
    setRows((current) => (current ?? []).filter((_, at) => at !== index));
  };

  const check = (): boolean => {
    if (!rows) return true;
    const cleaned = rows.map((row) => cleanColleague(row));
    shown.submit();
    const found = colleagueProblems(cleaned)[0];
    if (!found) {
      setProblem(null);
      return true;
    }
    // The row's first wrong field takes the focus; its sentence is under it (a too long list: above the list).
    if (found.index < 0) setProblem({ ...found, message: colleagueProblemSentence(found, cleaned.length) });
    else document.getElementById(`${id}-${found.index}-${found.field}`)?.focus();
    return false;
  };

  const save = async (): Promise<boolean> => {
    if (!rows || !changed) return true;
    setSaved(false);
    setError(null);
    const result = await saveColleaguesRequest(rows.map((row) => cleanColleague(row)));
    if (!result.ok) {
      const refused = refusalProblem(result.body, result.message);
      if (refused) setProblem(refused);
      else setError(result.message);
      return false;
    }
    setRows(result.value);
    shown.reset();
    setSaved(true);
    setChanged(false);
    return true;
  };

  useImperativeHandle(handle, () => ({ check, save, hasChanges: () => changed }));

  const listProblem = problem && problem.index < 0 ? problem.message : null;
  const status = colleaguesStatus(rows, { error: error !== null, saved, changed });

  return (
    <section className="cp-colleagues" aria-labelledby={`${id}-title`}>
      {/* `saved` too: a list emptied and saved keeps the fold open on its «Αποθηκεύτηκε» line (UXF3-S review). */}
      <details open={colleaguesFoldOpen(rows, changed || saved, error !== null || listProblem !== null)}>
        <summary id={`${id}-title`} className="admin-dialog-label">
          {ui(COLLEAGUES_LABEL)}
        </summary>
        <p id={`${id}-hint`} className="admin-dialog-hint">
          {ui(COLLEAGUES_HINT)}
        </p>
        <p className="admin-dialog-text" role="status">
          {status}
        </p>
        {rows !== null && rows.length > 0 ? <RequiredLegend /> : null}
        {(rows ?? []).map((row, index) => (
          <ColleaguesSectionRow
            key={index}
            id={id}
            index={index}
            row={row}
            required={required}
            problemOf={rowProblemOf}
            onLeave={(key) => shown.leave(key)}
            onChange={change}
            onRemove={remove}
          />
        ))}
        {listProblem || error ? <ColleaguesSectionAlert message={listProblem ?? error ?? ""} /> : null}
        {rows !== null ? <ColleaguesSectionAdd full={rows.length >= MAX_COLLEAGUES} onAdd={add} /> : null}
      </details>
      <style href="cp-colleagues" precedence="default">
        {COLLEAGUES_STYLES}
      </style>
    </section>
  );
}

/** One input of a colleague row: label, field, hint and, when it is wrong, the sentence that says why. */
function ColleaguesSectionField({ fieldId, field, value, isRequired, wrong, onBlur, onChange }: {
  fieldId: string;
  field: ColleagueField;
  value: string;
  isRequired: boolean;
  wrong: string | null;
  onBlur: () => void;
  onChange: (value: string) => void;
}) {
  return (
    <div className="admin-dialog-field">
      <label htmlFor={fieldId} className="admin-dialog-label">
        {ui(COLLEAGUE_LABELS[field])}
        {isRequired ? <RequiredMark /> : null}
      </label>
      <input
        id={fieldId}
        aria-required={isRequired || undefined}
        className={`admin-dialog-input ${fieldSizeClass(field, field === "email" ? "email" : "text")}`}
        type={field === "email" ? "email" : "text"}
        value={value}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={wrong !== null || undefined}
        aria-describedby={wrong ? `${fieldId}-hint ${fieldId}-error` : `${fieldId}-hint`}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={`${fieldId}-hint`} className="admin-dialog-hint">
        {ui(COLLEAGUE_HINTS[field])}
      </p>
      {wrong ? (
        <p id={`${fieldId}-error`} className="admin-dialog-error cp-form-alert" role="alert">
          {ui(wrong)}
        </p>
      ) : null}
    </div>
  );
}

/** One colleague: the numbered fieldset with its fields and «Αφαίρεση». */
function ColleaguesSectionRow({ id, index, row, required, problemOf, onLeave, onChange, onRemove }: {
  id: string;
  index: number;
  row: Colleague;
  required: ReadonlySet<ColleagueField>;
  problemOf: (index: number, field: ColleagueField) => string | null;
  onLeave: (key: string) => void;
  onChange: (index: number, field: ColleagueField, value: string) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <fieldset className="cp-colleague">
      <legend>{ui("Συνεργάτης {number}", { number: index + 1 })}</legend>
      {FIELDS.map((field) => (
        <ColleaguesSectionField
          key={field}
          fieldId={`${id}-${index}-${field}`}
          field={field}
          value={row[field]}
          isRequired={required.has(field)}
          wrong={problemOf(index, field)}
          onBlur={() => onLeave(`${index}-${field}`)}
          onChange={(value) => onChange(index, field, value)}
        />
      ))}
      <button type="button" className="admin-dialog-button" onClick={() => onRemove(index)} aria-label={ui("Αφαίρεση του συνεργάτη {number}", { number: index + 1 })}>
        {ui("Αφαίρεση")}
      </button>
    </fieldset>
  );
}

/** The red sentence under the list: the list's own problem, or the route's error. */
function ColleaguesSectionAlert({ message }: { message: string }) {
  return (
    <p className="admin-dialog-error cp-form-alert" role="alert">
      {ui(message)}
    </p>
  );
}

/** «Προσθήκη», which stays focusable but inert (aria-disabled) once the list is full. */
function ColleaguesSectionAdd({ full, onAdd }: { full: boolean; onAdd: () => void }) {
  return (
    <div className="admin-dialog-actions">
      <button type="button" className="admin-dialog-button" onClick={onAdd} aria-disabled={full || undefined}>
        {ui("Προσθήκη")}
      </button>
    </div>
  );
}

const COLLEAGUES_STYLES = `
.cp-colleagues { margin: 1.25rem 0 0; padding: 1rem 0 0; border-top: 1px solid ${P.hairline}; }
.cp-colleagues summary { margin: 0 0 0.25rem; cursor: pointer; }
.cp-colleague { min-width: 0; margin: 0 0 0.75rem; padding: 0.6rem 0.75rem; border: 1px solid ${P.hairline}; border-radius: 8px; }
.cp-colleague legend { padding: 0 0.25rem; font-weight: 600; font-size: 0.875rem; }
`;
