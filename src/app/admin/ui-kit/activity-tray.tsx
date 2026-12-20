"use client";

import { Check, ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";
import { ProgressBar } from "./progress-bar";
import type { StatusTone } from "./status-pill";

type ActivityStepState = "done" | "now" | "todo" | "failed";

interface ActivityStep {
  /** Greek; shown through `ui()`. */
  label: string;
  state: ActivityStepState;
}

interface ActivityTrayProps {
  /** Greek; shown through `ui()`. */
  title: string;
  tone: StatusTone;
  /** 0–1, or `null` when the share done is not known (no bar). */
  progress: number | null;
  /** The elapsed time, e.g. "1:42". */
  clock?: string;
  steps?: readonly ActivityStep[];
  /** The tray's buttons («Ξανά», «Λεπτομέρειες»…). */
  actions?: ReactNode;
  /** The box's name for a screen reader (already in the interface language); several boxes at once each name their own. Default «Δραστηριότητα». */
  label?: string;
  expanded: boolean;
  onToggle: () => void;
  /** Closes the box; `undefined` (a request still running) draws no ✕ (UXF2-B5-B, B5-14). */
  onClose?: () => void;
}

/** What a step's dot shows: a tick when done, a cross when failed, else its number. */
function stepMark(step: ActivityStep, index: number): ReactNode {
  if (step.state === "done") return <Check aria-hidden="true" size={14} />;
  if (step.state === "failed") return <X aria-hidden="true" size={14} />;
  return index + 1;
}

/** A step's state in words, for a screen reader (the dot alone says it by colour). */
const STEP_STATE_WORDS: Readonly<Record<ActivityStepState, string>> = {
  done: "ολοκληρώθηκε",
  now: "σε εξέλιξη",
  todo: "σε αναμονή",
  failed: "απέτυχε",
};

/** The CSS variable that holds the tray's height, so the docked «Επόμενο που λείπει» bar can stand above it on a phone (UXF2-B5-A). */
const TRAY_HEIGHT_VARIABLE = "--kit-tray-h";

/**
 * What stands in the bottom corner: the tray itself while it is placed there (`position: fixed`), else the column that
 * holds it with the other runs' trays (`.cp-tray-stack`, folded to one line on a phone), which is then the height to clear.
 */
export function trayCorner<Box extends { parentElement: Box | null }>(tray: Box, position: string): Box {
  if (position === "fixed" || tray.parentElement === null) return tray;
  return tray.parentElement;
}

/**
 * Keeps `TRAY_HEIGHT_VARIABLE` on the page as the corner's height while a tray is shown (UXF2-B5-A review R5). The tray
 * and its parent are both watched: a second run's tray turns the parent into the stack, and a closed one turns it back.
 * The last tray to go takes the variable with it.
 */
function useTrayHeight(tray: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = tray.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    const measure = () => {
      const corner = trayCorner(element, getComputedStyle(element).position);
      root.style.setProperty(TRAY_HEIGHT_VARIABLE, `${corner.offsetHeight}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.parentElement) observer.observe(element.parentElement);
    return () => {
      observer.disconnect();
      // Another run's tray still shown keeps the variable (its own observer measures the corner again).
      if (!document.querySelector(".kit-tray")) root.style.removeProperty(TRAY_HEIGHT_VARIABLE);
    };
  }, [tray]);
}

/**
 * The corner box of a running operation (plan 62 Phase 5): a publish or a build keeps going while the Owner works.
 * Bottom right (full width on a phone), over everything but dialogs. The head shows the title, the clock and the
 * buttons to show the steps and to close; the steps list shows while `expanded`. The box is a polite live region,
 * so a new title or step is read out; the clock is not (it would speak every second).
 */
export function ActivityTray({ title, tone, progress, clock, steps, actions, label, expanded, onToggle, onClose }: ActivityTrayProps) {
  const hasSteps = Boolean(steps && steps.length > 0);
  // The chevron shows or hides the steps; «Λεπτομέρειες» is the tray's own button, which opens a dialog (UXF2-B5-B, B5-29).
  const stepsToggleName = expanded ? "Απόκρυψη βημάτων" : "Βήματα";
  const trayRef = useRef<HTMLElement>(null);
  useTrayHeight(trayRef);
  return (
    <section ref={trayRef} className="kit-tray" data-activity-tray="" data-tone={tone} aria-live="polite" aria-label={label ?? ui("Δραστηριότητα")}>
      <KitStyles />
      <div className="kit-tray-head">
        <span className="kit-tray-dot" aria-hidden="true" />
        <p className="kit-tray-title">{ui(title)}</p>
        {clock ? (
          <span className="kit-tray-clock" aria-hidden="true">
            {clock}
          </span>
        ) : null}
        {hasSteps ? (
          <button type="button" className="kit-icon-button" aria-expanded={expanded} aria-label={ui(stepsToggleName)} title={ui(stepsToggleName)} onClick={onToggle}>
            {expanded ? <ChevronDown aria-hidden="true" size={18} /> : <ChevronUp aria-hidden="true" size={18} />}
          </button>
        ) : null}
        {onClose ? (
          <button type="button" className="kit-icon-button" aria-label={ui("Κλείσιμο")} title={ui("Κλείσιμο")} onClick={onClose}>
            <X aria-hidden="true" size={18} />
          </button>
        ) : null}
      </div>
      {progress === null ? null : <ProgressBar value={progress} tone={tone} label={ui(title)} />}
      {hasSteps && expanded ? (
        <ol className="kit-steps">
          {steps?.map((step, index) => (
            <li key={`${index}-${step.label}`} data-state={step.state} aria-current={step.state === "now" ? "step" : undefined}>
              <span className="kit-step-dot" aria-hidden="true">
                {stepMark(step, index)}
              </span>
              <span>
                {ui(step.label)}
                <span className="kit-visually-hidden"> — {ui(STEP_STATE_WORDS[step.state])}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {actions ? <div className="kit-tray-actions">{actions}</div> : null}
    </section>
  );
}
