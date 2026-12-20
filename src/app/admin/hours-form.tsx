"use client";

import { useEffect, useId, useRef, useState } from "react";
import { editorLabels } from "@/lib/editor-labels.el";
import { fieldProblem, isRequiredPath } from "@/lib/field-checks";
import { shownLabel } from "@/lib/field-labels";
import type { TimeRange } from "@/lib/hours";
import {
  canSplitDay,
  copyAnnouncementFor,
  customWeekToHold,
  dayPatchForRemovedRange,
  dayPatchForSecondStretch,
  dayPatchForTick,
  dayRowProblem,
  daysAfterCopyingMonday,
  daysOfSchedule,
  HOURS_SCHEDULES,
  HOURS_STEP_TIMES,
  parseTypedTime,
  scheduleIdOf,
  weekdayLabel,
  weekOfCustomChoice,
  WEEKDAY_SHORT_EL,
  weekSummary,
  type HoursCopyResult,
  type HoursDay,
} from "@/lib/hours-edit";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { LABEL_PATH_ATTRIBUTE } from "@/lib/settings-focus";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { RequiredLegend, RequiredMark } from "./required-mark";
import { SubgroupTitle, type SubgroupLevelChoice } from "./ui-kit/subgroup-title";

/** The legend above the days: the «*» sits on each open day, so it says what it stands for (UXF2-B4-I). */
const HOURS_LEGEND = "Οι ώρες είναι υποχρεωτικές για κάθε ανοιχτή μέρα.";

/** The times are required on an open day; the day's name is their only visible label, so it carries one «*»
 *  (14 marks on a full week would be noise) while every time input keeps aria-required. */
const TIMES_REQUIRED = isRequiredPath("contact.hours.ranges.open");

/** The drop-down's choices that are not a usual schedule: the week as it is (the grid) and no hours yet. */
const CUSTOM_CHOICE = "custom";
const LATER_CHOICE = "later";

/** An hours input's name: the day and the field, plus the range's number when the day has more than one. */
function rangeFieldName(day: HoursDay, rangeIndex: number, field: string): string {
  const number = day.ranges.length > 1 ? ` ${rangeIndex + 1}` : "";
  return `${weekdayLabel(day.day)} — ${field}${number}`;
}

function edgeLabel(edge: "open" | "close"): string {
  const entry = editorLabels[`contact.hours.ranges.${edge}`];
  return entry ? shownLabel(entry).label : edge;
}

/**
 * One clock time of a range. Its path for the editor's «Μετάβαση» is the one a refused save names
 * (`contact.hours.<day>.ranges.<range>.open`, `data-server-path`); what is wrong with the day is said once, in the
 * row's own line (`rowProblemId`, set only while the row has a problem). A typed time («9», «9.30», «930») is read on
 * leaving the field and written as «ΩΩ:ΛΛ»; the form's one step list (`stepListId`) suggests the half hours.
 */
function TimeInput({
  day,
  dayIndex,
  rangeIndex,
  edge,
  value,
  onChange,
  inputClass,
  stepListId,
  rowProblemId,
}: {
  day: HoursDay;
  dayIndex: number;
  rangeIndex: number;
  edge: "open" | "close";
  value: string;
  onChange: (next: string) => void;
  inputClass: string;
  stepListId: string;
  rowProblemId?: string;
}) {
  const path = `contact.hours.ranges.${edge}`;
  const problem = fieldProblem(path, value);
  const required = isRequiredPath(path);
  const name = rangeFieldName(day, rangeIndex, edgeLabel(edge));
  // Tabbing through a box must not rewrite what was there: «9.30» is read only when it was typed in this visit.
  const valueAtFocus = useRef(value);
  return (
    <input
      type="text"
      inputMode="decimal"
      autoComplete="off"
      placeholder="09:00"
      list={stepListId}
      data-hours-time=""
      className={`${inputClass} ${fieldSizeClass("", "time")}`}
      aria-label={name}
      aria-invalid={problem ? true : undefined}
      aria-required={required || undefined}
      aria-describedby={rowProblemId}
      data-server-path={`contact.hours.${dayIndex}.ranges.${rangeIndex}.${edge}`}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onFocus={(event) => {
        valueAtFocus.current = event.target.value;
      }}
      onBlur={(event) => {
        if (event.target.value === valueAtFocus.current) return;
        const time = parseTypedTime(event.target.value);
        if (time && time !== value) onChange(time);
      }}
    />
  );
}

interface DayRowProps {
  days: readonly HoursDay[];
  dayIndex: number;
  update: (dayIndex: number, patch: Partial<HoursDay>) => void;
  updateRange: (dayIndex: number, rangeIndex: number, patch: Partial<TimeRange>) => void;
  inputClass: string;
  buttonClass: string;
  stepListId: string;
  /** Monday's row only: the button that gives Tuesday to Friday Monday's hours. */
  copyToWeekdays?: () => void;
}

type DayRowRangesProps = Pick<DayRowProps, "dayIndex" | "update" | "updateRange" | "inputClass" | "buttonClass" | "stepListId" | "copyToWeekdays"> & {
  day: HoursDay;
  describedBy: string | undefined;
};

/** The day's switch and name; the name carries the «*» on an open day with times. */
function DayRowSwitch({ days, dayIndex, update }: Pick<DayRowProps, "days" | "dayIndex" | "update">) {
  const day = days[dayIndex];
  const dayName = weekdayLabel(day.day);
  return (
    <label className="field-toggle">
      <input
        type="checkbox"
        role="switch"
        checked={day.open}
        aria-label={ui("{day}: ανοιχτά", { day: dayName })}
        onChange={(event) => update(dayIndex, dayPatchForTick(days, dayIndex, event.target.checked))}
      />
      <span className="hours-day-name">
        {dayName}
        {TIMES_REQUIRED && day.open && day.ranges.length > 0 ? <RequiredMark spoken={false} /> : null}
      </span>
    </label>
  );
}

/** The day's stretches (two times each, «Αφαίρεση» on the extra ones), «+ δεύτερο διάστημα», or «Κλειστά», and Monday's copy button. */
function DayRowRanges({ day, dayIndex, update, updateRange, inputClass, buttonClass, stepListId, describedBy, copyToWeekdays }: DayRowRangesProps) {
  const dayName = weekdayLabel(day.day);
  const addSecondStretch = () => update(dayIndex, dayPatchForSecondStretch(day));
  return (
    <div className="hours-ranges">
      {day.open ? (
        <>
          {day.ranges.map((range, rangeIndex) => (
            <span key={rangeIndex} className="hours-range">
              <TimeInput
                day={day}
                dayIndex={dayIndex}
                rangeIndex={rangeIndex}
                edge="open"
                value={range.open}
                inputClass={inputClass}
                stepListId={stepListId}
                rowProblemId={describedBy}
                onChange={(open) => updateRange(dayIndex, rangeIndex, { open })}
              />
              <span>–</span>
              <TimeInput
                day={day}
                dayIndex={dayIndex}
                rangeIndex={rangeIndex}
                edge="close"
                value={range.close}
                inputClass={inputClass}
                stepListId={stepListId}
                rowProblemId={describedBy}
                onChange={(close) => updateRange(dayIndex, rangeIndex, { close })}
              />
              {rangeIndex > 0 ? (
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => update(dayIndex, dayPatchForRemovedRange(day, rangeIndex))}
                  aria-label={ui("Αφαίρεση ωραρίου {open}–{close} ({day})", { open: range.open, close: range.close, day: dayName })}
                >
                  {ui("Αφαίρεση")}
                </button>
              ) : null}
            </span>
          ))}
          {canSplitDay(day) ? (
            <button type="button" className={buttonClass} onClick={addSecondStretch} aria-label={ui("+ δεύτερο διάστημα ({day})", { day: dayName })}>
              {ui("+ δεύτερο διάστημα")}
            </button>
          ) : null}
        </>
      ) : (
        // A closed day keeps its ranges in the document (they come back when it is re-opened) but has none to show or edit.
        <span className="field-desc">{ui("Κλειστά")}</span>
      )}
      {copyToWeekdays ? (
        <button type="button" className={buttonClass} onClick={copyToWeekdays}>
          {ui("Ίδιο για όλες τις καθημερινές")}
        </button>
      ) : null}
    </div>
  );
}

/**
 * A day as one row: its name, an open/closed switch, then «Κλειστά» or its stretches (two times each) with
 * «+ δεύτερο διάστημα» for a day with one and «Αφαίρεση» for the extra ones; one line under the row says what is wrong.
 */
function DayRow({ days, dayIndex, update, updateRange, inputClass, buttonClass, stepListId, copyToWeekdays }: DayRowProps) {
  const day = days[dayIndex];
  const rowProblem = dayRowProblem(day);
  const rowProblemId = `hours-${dayIndex}-problem`;
  const describedBy = rowProblem ? rowProblemId : undefined;
  return (
    <div className="hours-day" data-day={day.day}>
      <DayRowSwitch days={days} dayIndex={dayIndex} update={update} />
      <DayRowRanges
        day={day}
        dayIndex={dayIndex}
        update={update}
        updateRange={updateRange}
        inputClass={inputClass}
        buttonClass={buttonClass}
        stepListId={stepListId}
        describedBy={describedBy}
        copyToWeekdays={copyToWeekdays}
      />
      {/* Always in the page, so the problem is said when it arrives (UXF2-B7-B, B7-08). */}
      <p id={rowProblemId} role="status" className={rowProblem ? "save-status save-status-error hours-message hours-error" : "hours-live"}>
        {rowProblem ?? ""}
      </p>
    </div>
  );
}

/**
 * Under the one-line summary: «+ δεύτερο διάστημα» with a button per day that has one stretch, so splitting a day is
 * one click; it opens the grid on the new stretch.
 */
function SummarySplit({ days, split, buttonClass }: { days: readonly HoursDay[]; split: (dayIndex: number) => void; buttonClass: string }) {
  const labelId = useId();
  if (!days.some(canSplitDay)) return null;
  return (
    <div className="hours-ranges" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="field-desc">
        {ui("+ δεύτερο διάστημα")}
      </span>
      {days.map((day, dayIndex) =>
        canSplitDay(day) ? (
          <button
            key={day.day}
            type="button"
            className={buttonClass}
            onClick={() => split(dayIndex)}
            aria-label={ui("+ δεύτερο διάστημα ({day})", { day: weekdayLabel(day.day) })}
          >
            {ui(WEEKDAY_SHORT_EL[day.day])}
          </button>
        ) : null,
      )}
    </div>
  );
}

/** The «Συνηθισμένο ωράριο» label and drop-down: the usual schedules, «Δικό μου ωράριο…» and, where offered, «Αργότερα». */
function HoursFormChoice({
  dropDownId,
  inputClass,
  choice,
  laterOffered,
  onChoose,
}: {
  dropDownId: string;
  inputClass: string;
  choice: string;
  laterOffered: boolean;
  onChoose: (next: string) => void;
}) {
  return (
    <>
      <label htmlFor={dropDownId} className="field-label">
        {ui("Συνηθισμένο ωράριο")}
      </label>
      <select id={dropDownId} className={`${inputClass} ${fieldSizeClass("", "select")}`} value={choice} onChange={(event) => onChoose(event.target.value)}>
        {HOURS_SCHEDULES.map((schedule) => (
          <option key={schedule.id} value={schedule.id}>
            {ui(schedule.label)}
          </option>
        ))}
        <option value={CUSTOM_CHOICE}>{ui("Δικό μου ωράριο…")}</option>
        {laterOffered ? <option value={LATER_CHOICE}>{ui("Αργότερα")}</option> : null}
      </select>
    </>
  );
}

/** The one-line week summary with «Αλλαγή ανά ημέρα» and the per-day split buttons, shown while the grid is closed. */
function HoursFormSummary({
  value,
  buttonClass,
  onOpenGrid,
  split,
}: {
  value: readonly HoursDay[];
  buttonClass: string;
  onOpenGrid: () => void;
  split: (dayIndex: number) => void;
}) {
  return (
    <>
      <p className="field-desc hours-summary">{weekSummary(value)}</p>
      <button type="button" className={buttonClass} onClick={onOpenGrid}>
        {ui("Αλλαγή ανά ημέρα")}
      </button>
      <SummarySplit days={value} split={split} buttonClass={buttonClass} />
    </>
  );
}

/** The grid: the step-times list, one row per day and the status line that says what a copy of Monday did. */
function HoursFormGrid({
  value,
  update,
  updateRange,
  inputClass,
  buttonClass,
  stepListId,
  copyMondayToWeekdays,
  copied,
  undoHint,
}: {
  value: readonly HoursDay[];
  update: DayRowProps["update"];
  updateRange: DayRowProps["updateRange"];
  inputClass: string;
  buttonClass: string;
  stepListId: string;
  copyMondayToWeekdays: () => void;
  copied: HoursCopyResult | null;
  undoHint: boolean;
}) {
  const hasMonday = value.some((day) => day.day === "monday");
  return (
    <>
      <datalist id={stepListId}>
        {HOURS_STEP_TIMES.map((time) => (
          <option key={time} value={time} />
        ))}
      </datalist>
      {value.map((day, dayIndex) => (
        <DayRow
          key={day.day}
          days={value}
          dayIndex={dayIndex}
          update={update}
          updateRange={updateRange}
          inputClass={inputClass}
          buttonClass={buttonClass}
          stepListId={stepListId}
          copyToWeekdays={day.day === "monday" ? copyMondayToWeekdays : undefined}
        />
      ))}
      {/* In the page before the first copy, so a screen reader announces the text once it appears. */}
      {hasMonday ? (
        <p role="status" className="field-desc hours-copy-result">
          {copyAnnouncementFor(copied, value, undoHint)}
        </p>
      ) : null}
    </>
  );
}

/**
 * The opening-hours form, shared by the site editor and «Νέος πελάτης…». It starts with the «Συνηθισμένο ωράριο»
 * drop-down: a usual schedule fills the whole week at once and shows as a one-line summary; «Δικό μου ωράριο…», or
 * «Αλλαγή ανά ημέρα», opens the grid of one row per day (see `DayRow`), and a day's button under the summary opens it
 * with that day split (see `SummarySplit`). A week that is no usual schedule shows the grid.
 * Both callers write the same days (`{ day, open, ranges }`), so a week typed in the dialog opens unchanged in the editor.
 * The styles are the form's own, so it looks right wherever it is placed.
 */
export function HoursForm({
  value,
  onChange,
  heading,
  legend = true,
  inputClass = "field-input",
  buttonClass = "button-ghost",
  undoHint = true,
  later,
  selectId,
}: {
  value: readonly HoursDay[];
  onChange: (next: HoursDay[]) => void;
  /** The level of «Ωράριο λειτουργίας»: one below the heading the form sits under; none when the caller has its own title. */
  heading?: SubgroupLevelChoice;
  /** «* Υποχρεωτικό» above the days; `false` where the caller's form shows one legend for all its fields. */
  legend?: boolean;
  /** The class of the time boxes (the editor's field class, or the dialog's). */
  inputClass?: string;
  /** The class of the form's buttons (the editor's quiet button, or the dialog's: the editor's class has no style there). */
  buttonClass?: string;
  /** «Αναίρεση με Ctrl+Z.» after a copy; `false` where the form has no undo. */
  undoHint?: boolean;
  /** Where hours may be left for later («Αργότερα»): adds that choice; `chosen` while no hours are set. */
  later?: { chosen: boolean; choose: () => void };
  /** The drop-down's id, for a caller that points at it; a generated one by default. */
  selectId?: string;
}) {
  // The last copy of Monday and the week it made: said in the status line under the grid only while `value` is that week.
  const [copied, setCopied] = useState<HoursCopyResult | null>(null);
  const [gridOpened, setGridOpened] = useState(false);
  const update = (dayIndex: number, patch: Partial<HoursDay>) => {
    // An edit that makes the week a usual schedule must not remove the grid under the hands that are editing it.
    setGridOpened(true);
    onChange(value.map((day, index) => (index === dayIndex ? { ...day, ...patch } : day)));
  };
  const updateRange = (dayIndex: number, rangeIndex: number, patch: Partial<TimeRange>) => {
    const ranges = value[dayIndex].ranges.map((range, index) => (index === rangeIndex ? { ...range, ...patch } : range));
    update(dayIndex, { ranges });
  };
  const copyMondayToWeekdays = () => {
    setGridOpened(true);
    const days = daysAfterCopyingMonday(value, "weekdays");
    onChange(days);
    setCopied({ target: "weekdays", days });
  };
  const stepListId = useId();
  const generatedSelectId = useId();
  const dropDownId = selectId ?? generatedSelectId;
  const choice = later?.chosen ? LATER_CHOICE : gridOpened ? CUSTOM_CHOICE : (scheduleIdOf(value) ?? CUSTOM_CHOICE);
  const group = useRef<HTMLDivElement>(null);
  const focusWhenGridShows = useRef<string | null>(null);
  // A button of the summary removes itself when it opens the grid: the focus goes to what it asked for.
  useEffect(() => {
    if (!focusWhenGridShows.current || !gridOpened) return;
    const selector = focusWhenGridShows.current;
    focusWhenGridShows.current = null;
    group.current?.querySelector<HTMLInputElement>(selector)?.focus();
  }, [gridOpened]);
  const splitFromSummary = (dayIndex: number) => {
    focusWhenGridShows.current = `[data-server-path="contact.hours.${dayIndex}.ranges.1.open"]`;
    update(dayIndex, dayPatchForSecondStretch(value[dayIndex]));
  };
  const showGrid = gridOpened || choice === CUSTOM_CHOICE;
  const heldCustomWeek = useRef<readonly HoursDay[] | null>(null);
  const choose = (next: string) => {
    const laterChosen = later?.chosen ?? false;
    heldCustomWeek.current = customWeekToHold(value, heldCustomWeek.current, laterChosen);
    if (next === LATER_CHOICE) {
      later?.choose();
      return;
    }
    if (next === CUSTOM_CHOICE) {
      const week = weekOfCustomChoice(heldCustomWeek.current, laterChosen);
      if (week) onChange(week);
      setGridOpened(true);
      return;
    }
    const schedule = HOURS_SCHEDULES.find((candidate) => candidate.id === next);
    if (!schedule) return;
    onChange(daysOfSchedule(schedule));
    setGridOpened(false);
  };
  const openGridFromSummary = () => {
    focusWhenGridShows.current = '[data-day] input[role="switch"]';
    setGridOpened(true);
  };
  // The times are required fields (`isRequiredPath`) and show only on an open day.
  const timesShown = value.some((day) => day.open && day.ranges.length > 0);
  const showLegend = legend && timesShown && TIMES_REQUIRED && showGrid && !later?.chosen;
  return (
    <div className="field-group" ref={group} {...{ [LABEL_PATH_ATTRIBUTE]: "contact.hours" }}>
      <style href="hours-form" precedence="default">
        {HOURS_FORM_STYLES}
      </style>
      {heading ? <SubgroupTitle level={heading}>{ui("Ωράριο λειτουργίας")}</SubgroupTitle> : null}
      {showLegend ? <RequiredLegend text={HOURS_LEGEND} /> : null}
      <HoursFormChoice dropDownId={dropDownId} inputClass={inputClass} choice={choice} laterOffered={later !== undefined} onChoose={choose} />
      {later?.chosen ? <p className="field-desc">{ui("Δεν έχει οριστεί ωράριο.")}</p> : null}
      {!later?.chosen && !showGrid ? (
        <HoursFormSummary value={value} buttonClass={buttonClass} onOpenGrid={openGridFromSummary} split={splitFromSummary} />
      ) : null}
      {!later?.chosen && showGrid ? (
        <HoursFormGrid
          value={value}
          update={update}
          updateRange={updateRange}
          inputClass={inputClass}
          buttonClass={buttonClass}
          stepListId={stepListId}
          copyMondayToWeekdays={copyMondayToWeekdays}
          copied={copied}
          undoHint={undoHint}
        />
      ) : null}
    </div>
  );
}

/** The form's own styles (they were in the editor's stylesheet, `admin-styles.ts`). */
const HOURS_FORM_STYLES = `
.hours-day { display: grid; grid-template-columns: 10rem minmax(0, 1fr); align-items: center; gap: 0.5rem 0.75rem; padding: 0.4rem 0; }
.hours-day-name { font-weight: 600; }
.hours-ranges { display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap; }
.hours-range { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
/* A time box beside its dash keeps its own width: a 100% box would wrap onto a line of its own. */
.hours-range > .field-size-s { inline-size: 8rem; }
.hours-message { grid-column: 1 / -1; margin: 0; font-size: 0.85rem; }
.hours-error { color: ${P.danger}; }
/* The empty live regions: in the page, so a problem is said when it arrives, with no box and no gap. */
.hours-live { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
`;
