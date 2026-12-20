"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * plan 15 task 15 / SPEC.md §3.8.1: an in-session undo/redo stack for the
 * editor's document, deliberately separate from both the saved draft
 * (autosave, p15-04) and the version history — it lives only in this tab's memory,
 * and undoing never touches the network; the rewound state just autosaves
 * normally like any other edit.
 *
 * The field-kit widgets (`./field-kit.tsx`) fire `onChange` on every
 * keystroke, not on blur, and every panel (`content-forms.tsx`,
 * `style-editor.tsx`, `tab-pages.tsx`, `spec-editor.tsx`) already calls
 * `setContent` that same way — rewiring every call site to commit on blur
 * instead would ripple across the whole editor. So `content` still updates
 * live on every call (typing stays responsive), but a snapshot only lands on
 * the undo stack once a short pause follows a burst of calls: one undo step
 * per pause-separated burst of edits (one keystroke run, one drag-reorder,
 * one toggle click), not one per keystroke.
 *
 * Typing in one text field is one step until the field is left (live test plan 41: a slow typist's pauses
 * split «Unageo» into letters, and Ctrl+Z went back to «Un»): an edit made while a text field has the
 * keyboard names that field as its `source`, and its burst waits for the field's blur (`settleBurst`), an edit
 * from another source, or `TYPING_IDLE_MS` without a keystroke (a field removed while focused never blurs).
 *
 * The rules live in `UndoHistory` (framework-free, timers injectable, so a node
 * test walks them: `undo-history.test.ts`); `useUndoStack` is a thin hook over it.
 */

const COMMIT_DEBOUNCE_MS = 500;
/** How long a text field's typing stays one step without a keystroke, in case its blur never comes. */
const TYPING_IDLE_MS = 5000;
const MAX_HISTORY = 100;

export interface UndoTimers {
  set(fn: () => void, ms: number): unknown;
  clear(id: unknown): void;
}

const BROWSER_TIMERS: UndoTimers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

/** What the editor renders from: the document and whether «Αναίρεση» / «Επανάληψη» have anything to do. */
export interface UndoView<T> {
  content: T;
  canUndo: boolean;
  canRedo: boolean;
}

export class UndoHistory<T> {
  private current: T;
  private past: T[] = [];
  private future: T[] = [];
  /**
   * The snapshot from just before the burst of edits currently in flight — what gets pushed onto `past` once the
   * burst settles. `null` means no burst is pending.
   */
  private burstStart: T | null = null;
  /** The text field the pending burst was typed in, or `null` for any other edit. */
  private burstSource: unknown = null;
  /** Boxed, so a timer id that happens to be falsy (0, from a fake clock) still counts as pending. */
  private timer: { id: unknown } | null = null;
  private readonly onChange: (view: UndoView<T>) => void;
  private readonly timers: UndoTimers;

  constructor(initial: T, onChange: (view: UndoView<T>) => void, timers: UndoTimers = BROWSER_TIMERS) {
    this.current = initial;
    this.onChange = onChange;
    this.timers = timers;
  }

  view(): UndoView<T> {
    return { content: this.current, canUndo: this.past.length > 0 || this.burstStart !== null, canRedo: this.future.length > 0 };
  }

  /**
   * Takes the next document, or an updater `(prev) => next` that is handed the latest document. `source` is the
   * text field it was typed in (see the module note), else `null`.
   */
  set(next: T | ((prev: T) => T), source: unknown = null): void {
    const resolved = typeof next === "function" ? (next as (prev: T) => T)(this.current) : next;
    // Nothing changed (a form wrote back the value it already had): no undo step, and the redo list stays.
    if (resolved === this.current) return;
    // Typing moved to another field (or a click followed the typing): what came before is its own step.
    if (this.burstStart !== null && source !== this.burstSource) this.settleBurst();
    if (this.burstStart === null) {
      // A fresh burst starting invalidates any redo history right away — waiting for the debounce to settle
      // would let a stray Ctrl+Shift+Z typed mid-edit redo into a future a new edit has already replaced.
      this.burstStart = this.current;
      this.future = [];
    }
    this.burstSource = source;
    this.current = resolved;
    this.stopTimer();
    const pause = source === null ? COMMIT_DEBOUNCE_MS : TYPING_IDLE_MS;
    this.timer = { id: this.timers.set(() => this.commitBurst(), pause) };
    this.emit();
  }

  /** Whether the pending burst was typed in `source` (its blur then ends the burst). */
  isTypingIn(source: unknown): boolean {
    return this.burstStart !== null && source !== null && source === this.burstSource;
  }

  /** The burst still in its pause becomes an undo step now. */
  settleBurst(): void {
    this.stopTimer();
    this.commitBurst();
  }

  /**
   * The burst from `source` taken back without an undo step (a drag cancelled with Esc): the document returns to
   * what it was before the burst. `false` when no burst from `source` is pending (its step already closed).
   */
  revertBurst(source: unknown): boolean {
    if (!this.isTypingIn(source) || this.burstStart === null) return false;
    this.stopTimer();
    this.current = this.burstStart;
    this.burstStart = null;
    this.burstSource = null;
    this.emit();
    return true;
  }

  /** Steps back once; answers the document it then stands at (the same one when there is nothing to take back). */
  undo(): T {
    this.stopTimer();
    // A still-in-flight (debounced, not yet committed) burst counts as the current position — step back to the
    // state before it first, rather than silently discarding those uncommitted edits.
    if (this.burstStart !== null) {
      const target = this.burstStart;
      this.burstStart = null;
      this.burstSource = null;
      this.moveTo(target, this.past);
      return this.current;
    }
    if (this.past.length === 0) return this.current;
    const target = this.past[this.past.length - 1];
    this.moveTo(target, this.past.slice(0, -1));
    return this.current;
  }

  redo(): void {
    if (this.future.length === 0) return;
    const [target, ...rest] = this.future;
    this.past = [...this.past, this.current];
    this.future = rest;
    this.current = target;
    this.emit();
  }

  /**
   * `rewrite` applied to the live document AND to every step before and after it, as no step of its own: a renamed
   * photo (UXF-05) is renamed in every state Ctrl+Z can reach, so undoing never brings back a name that is gone.
   * Answers the new live document, or `null` when the live document did not change.
   */
  rewriteAll(rewrite: (doc: T) => T): T | null {
    const before = this.current;
    this.current = rewrite(this.current);
    this.past = this.past.map(rewrite);
    this.future = this.future.map(rewrite);
    if (this.burstStart !== null) this.burstStart = rewrite(this.burstStart);
    this.emit();
    return this.current === before ? null : this.current;
  }

  /** Drops all history without touching the document (a publish, leaving the editor). */
  clear(): void {
    this.stopTimer();
    this.past = [];
    this.future = [];
    this.burstStart = null;
    this.burstSource = null;
    this.emit();
  }

  /** Stops the pending timer (unmount). */
  dispose(): void {
    this.stopTimer();
  }

  private moveTo(target: T, past: T[]): void {
    this.future = [this.current, ...this.future];
    this.past = past;
    this.current = target;
    this.emit();
  }

  private commitBurst(): void {
    this.timer = null;
    if (this.burstStart === null) return;
    this.past = [...this.past, this.burstStart].slice(-MAX_HISTORY);
    this.burstStart = null;
    this.burstSource = null;
    this.future = [];
    this.emit();
  }

  private stopTimer(): void {
    if (!this.timer) return;
    this.timers.clear(this.timer.id);
    this.timer = null;
  }

  private emit(): void {
    this.onChange(this.view());
  }
}

export interface UndoStack<T> {
  content: T;
  /** Takes the next document, or an updater `(prev) => next` that is handed the *latest* document (never a
   *  render's closure) — the form a stable, memoized `onChange` handler needs, since it cannot close over
   *  `content` without changing identity on every keystroke. A document identical to the current one is no edit. */
  setContent: (next: T | ((prev: T) => T)) => void;
  /** One announced command (hide, move, delete…): always an undo step of its own, never merged with the
   *  edits just before or after it, so the «Αναίρεση» its notice offers undoes exactly that command. */
  setContentStep: (next: T) => void;
  /**
   * One gesture (a drag on the preview) as ONE undo step: every edit from the same `source` object joins the step,
   * `settle` closes it, `revert` takes it back without a step (`false` once it is already closed).
   */
  setContentFrom: (next: T | ((prev: T) => T), source: object) => void;
  settle: () => void;
  revert: (source: object) => boolean;
  /** `rewrite` applied to the live document and every undo and redo step (`UndoHistory.rewriteAll`). */
  rewriteAll: (rewrite: (doc: T) => T) => T | null;
  /** One step back; answers the document it stands at then, so a caller can tell the saver at once (UXF-12). */
  undo: () => T;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Drops all history without touching `content` — call on leaving the editor. */
  clear: () => void;
}

/** The input types whose keystrokes are typing (a checkbox, a colour or a range is a click, one step each). */
const TYPED_INPUT_TYPES = new Set(["", "text", "search", "url", "email", "tel", "number", "password"]);

/** The DOM event a text field sends to end its typing step without losing the keyboard. */
const SETTLE_TYPING_EVENT = "restoria-settle-typing";

/**
 * Ends the typing step of `field` now: what was typed so far becomes one undo step. A rich text toolbar action
 * calls it before and after its change, so Ctrl+Z takes back one action at a time.
 */
export function settleTyping(field: Element): void {
  field.dispatchEvent(new Event(SETTLE_TYPING_EVENT, { bubbles: true }));
}

/** The text field that has the keyboard, or `null` (see the module note: typing in it is one step until blur). */
function typingSource(element: Element | null): Element | null {
  if (!element) return null;
  if (element instanceof HTMLTextAreaElement) return element;
  if (element instanceof HTMLInputElement) return TYPED_INPUT_TYPES.has(element.getAttribute("type") ?? "") ? element : null;
  return element instanceof HTMLElement && element.isContentEditable ? element : null;
}

export function useUndoStack<T>(initial: T): UndoStack<T> {
  const [view, setView] = useState<UndoView<T>>(() => ({ content: initial, canUndo: false, canRedo: false }));
  // One history for the editor's lifetime; it tells React of every change through `setView` (a stable setter).
  const [history] = useState(() => new UndoHistory<T>(initial, setView));

  useEffect(() => () => history.dispose(), [history]);

  // Leaving the field typed in ends its step (the edits typed there are one «Αναίρεση»); so does `settleTyping`.
  useEffect(() => {
    function onFieldDone(event: Event) {
      if (history.isTypingIn(event.target)) history.settleBurst();
    }
    document.addEventListener("focusout", onFieldDone, true);
    document.addEventListener(SETTLE_TYPING_EVENT, onFieldDone, true);
    return () => {
      document.removeEventListener("focusout", onFieldDone, true);
      document.removeEventListener(SETTLE_TYPING_EVENT, onFieldDone, true);
    };
  }, [history]);

  const setContent = useCallback(
    (next: T | ((prev: T) => T)) => history.set(next, typingSource(document.activeElement)),
    [history],
  );
  const settleBurst = useCallback(() => history.settleBurst(), [history]);
  const setContentStep = useCallback(
    (next: T) => {
      // The typing still in its pause becomes its own step first; then the command is committed at once.
      settleBurst();
      setContent(next);
      settleBurst();
    },
    [settleBurst, setContent],
  );
  const setContentFrom = useCallback((next: T | ((prev: T) => T), source: object) => history.set(next, source), [history]);
  const revert = useCallback((source: object) => history.revertBurst(source), [history]);
  const rewriteAll = useCallback((rewrite: (doc: T) => T) => history.rewriteAll(rewrite), [history]);
  const undo = useCallback(() => history.undo(), [history]);
  const redo = useCallback(() => history.redo(), [history]);
  const clear = useCallback(() => history.clear(), [history]);

  return {
    content: view.content,
    setContent,
    setContentStep,
    setContentFrom,
    settle: settleBurst,
    revert,
    rewriteAll,
    undo,
    redo,
    canUndo: view.canUndo,
    canRedo: view.canRedo,
    clear,
  };
}
