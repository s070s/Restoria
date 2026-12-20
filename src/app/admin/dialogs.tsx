"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { SETTINGS_PANEL_WIDTH_CSS, SETTINGS_PANEL_WIDTH_NARROW, SETTINGS_PANEL_WIDTH_VAR, SHEET_WIDTH, SHEET_WIDTH_WIDE, Z_LAYERS } from "@/lib/admin-layout";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { dialogStack, openDialogElement } from "@/lib/dialog-stack";
import { SHEET_ATTRIBUTE } from "@/lib/editor-shortcuts";
import { foldedEquals } from "@/lib/text-fold";
import { ui } from "@/lib/ui-text";
import { DialogSurfaceCentre, DialogSurfaceSide } from "./dialogs-parts";
import { fieldSizeClass } from "./field-size";
import { RequiredLegend, RequiredMark } from "./required-mark";
import { useEscapeLayer } from "./ui-kit/use-escape-layer";

/**
 * The editor's dialogs (plan 34, DESIGN §4.3) on the native `<dialog>` element opened with `showModal()`:
 * the browser makes the rest of the page inert, traps focus and turns Esc into a `cancel` event. They replace
 * `window.confirm` / `window.prompt`, and the control-plane dashboard builds its site dialogs on them too.
 *
 * - `Dialog` is mounted only while `open`; its title labels it (`aria-labelledby`) and its body paragraph
 *   describes it (`aria-describedby`). Esc calls `onClose`. When it closes, focus returns to the element that
 *   had it when the dialog opened (unless something else took focus meanwhile, or that element is gone). Esc goes
 *   through the dialog stack (`src/lib/dialog-stack.ts`): only the top layer — this dialog, or a popover or an image
 *   picker opened over it — takes it. Each dialog also holds a hidden polite live region (`ANNOUNCER_ATTRIBUTE`),
 *   which the editor's announcer writes to while this dialog is the top modal: the page's own region is inert then.
 * - `lightDismiss` (every call states it): a click on the dark backdrop closes the dialog like Esc. It is on for every
 *   dialog that is not busy; a dialog with a form still stays open when a field of the form was changed from the value
 *   it started with (`changedFields`), so a stray click never loses what was typed (Esc, the X and «Άκυρο» still close
 *   it). It is off only for a dialog that is working or must not be left by a click. The list of every call site and
 *   its answer is in `src/lib/dialog-light-dismiss.test.ts`.
 * - Initial focus goes to the element marked `data-autofocus` (`AUTOFOCUS`): the input of a prompt or a
 *   type-to-confirm, «Άκυρο» in a destructive confirm, the confirming button otherwise. An input's text is
 *   selected, so a rename starts by typing over the old name. A centred dialog with no mark starts on its first field
 *   (`initialFocusTarget`).
 * - `useDialogs()` is the promise API (`await dialogs.confirm(…)`), rendering one dialog at a time through
 *   its `element`; a new request cancels the one still open.
 * - Every text a dialog shows — title, body sentence, labels, buttons, the prompt's error — is shown through
 *   `ui()` (plan 39 W3), so callers pass the Greek text and it needs only its English entry.
 * - `placement: "side"` (plan 62 Phase 5) opens the same modal `<dialog>` as a sheet on the right edge, full
 *   height (full width on a phone): a head with the title, the `subtitle` and a close button, a body that scrolls,
 *   and the `footer` (the sheet's buttons) pinned at the bottom. A centred dialog shows `subtitle` under its title
 *   and `footer` after its body.
 */

/** The attribute that marks a dialog's initial focus target. */
export const AUTOFOCUS = "data-autofocus";
/** The attribute of a dialog's hidden live region (see the file comment). */
export const ANNOUNCER_ATTRIBUTE = "data-dialog-announcer";

const CANCEL = "Άκυρο";

/** A body that is plain text, in the interface language; any other node as given (its parts translate themselves). */
function shownNode(node: ReactNode): ReactNode {
  return typeof node === "string" ? ui(node) : node;
}

interface DialogProps {
  open: boolean;
  title: string;
  /** The body paragraph; the dialog's `aria-describedby` points at it. */
  description?: ReactNode;
  /** Esc, or a close the browser forced; also a click on the backdrop when `lightDismiss`. */
  onClose: () => void;
  /**
   * A close the browser forced (the `<dialog>` is already shut when it is called), instead of `onClose`: a dialog that asks
   * before closing cannot ask over a shut dialog, so it keeps its work and closes (default: `onClose`).
   */
  onForcedClose?: () => void;
  /** Whether a click on the backdrop closes the dialog (see the file comment). */
  lightDismiss: boolean;
  children?: ReactNode;
  /** A wider panel, for lists (history, insert picker): as a side sheet `SHEET_WIDTH_WIDE` instead of `SHEET_WIDTH`. */
  wide?: boolean;
  /** Centred (the default) or a sheet on the right edge. */
  placement?: DialogPlacement;
  /** A short line under the title (Greek; shown through `ui()`). */
  subtitle?: string;
  /** The dialog's buttons: pinned under a side sheet's scrolling body, after a centred dialog's body. */
  footer?: ReactNode;
  /** An extra class on the `<dialog>`, for a dialog with its own placement (the variation dialog). */
  className?: string;
  /** The dialog edits the site's document (the settings sheet): Ctrl+Z and Ctrl+Y act in it (`modalContext`). */
  undoSheet?: boolean;
  /**
   * `false` = a side sheet that is not modal (the settings panel beside the preview, UXF-14): opened with `show()`, so no
   * backdrop and the page stays live; it sits under the editor's bars, 400 px wide, 480 px from 1280 px (`SETTINGS_PANEL_WIDTH_CSS`), and Esc still closes it through the
   * dialog stack. Default `true` (modal). Only meaningful for `placement: "side"`.
   */
  modal?: boolean;
  /** A small status in a side sheet's head, between the title and the close button (the settings sheet's save status). */
  headerExtra?: ReactNode;
}

type DialogPlacement = "center" | "side";

/** The part of the `<dialog>` box that decides a backdrop click: its edges in viewport pixels. */
interface BoxEdges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Whether a click was on the backdrop, not on the dialog. The press and the click must both have the `<dialog>`
 * itself as target (a drag that starts inside and ends outside is not a backdrop click), and the point must lie
 * outside the dialog's box: the padding and the scrollbar of the box also have the `<dialog>` as target but are
 * the dialog, not the backdrop.
 */
export function isBackdropClick(
  pressTarget: EventTarget | null,
  clickTarget: EventTarget | null,
  dialog: EventTarget & { getBoundingClientRect(): BoxEdges },
  point: { x: number; y: number },
): boolean {
  if (pressTarget !== dialog || clickTarget !== dialog) return false;
  const box = dialog.getBoundingClientRect();
  return point.x < box.left || point.x > box.right || point.y < box.top || point.y > box.bottom;
}

/** The form fields whose value says something the person did: not buttons, hidden or file inputs. */
const FORM_FIELD_SELECTOR = "form input:not([type=hidden]):not([type=file]):not([type=button]):not([type=submit]):not([type=reset]), form textarea, form select";

/** What a field holds, as one string: whether it is ticked for a tick box or radio, else its value. */
function fieldState(field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): string {
  if ("checked" in field && (field.type === "checkbox" || field.type === "radio")) return field.checked ? "on" : "off";
  return field.value;
}

/** Notes the starting state of every form field of `dialog` not seen yet (a field that appears later is noted when first touched). */
export function rememberFields(dialog: ParentNode, starting: Map<Element, string>): void {
  for (const field of dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(FORM_FIELD_SELECTOR)) {
    if (!starting.has(field)) starting.set(field, fieldState(field));
  }
}

/** Whether a form field of `dialog` holds something other than what it started with. */
export function changedFields(dialog: ParentNode, starting: ReadonlyMap<Element, string>): boolean {
  for (const field of dialog.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(FORM_FIELD_SELECTOR)) {
    const before = starting.get(field);
    if (before !== undefined && before !== fieldState(field)) return true;
  }
  return false;
}

/** A modal dialog, rendered only while `open` (see the file comment). */
export function Dialog(props: DialogProps) {
  if (!props.open) return null;
  return <DialogSurface {...props} />;
}

/** The `<dialog>`'s classes: the base, the width, the placement, then the caller's own. */
function dialogClasses(wide: boolean | undefined, placement: DialogPlacement, nonModal: boolean, className: string | undefined): string {
  const classes = [
    "admin-dialog",
    wide ? "admin-dialog-wide" : "",
    placement === "side" ? "admin-dialog-side" : "",
    nonModal ? "admin-dialog-nonmodal" : "",
    className ?? "",
  ];
  return classes.filter(Boolean).join(" ");
}

/** A field first, else any other control but the head's «X». */
const FIRST_CONTROL_SELECTORS = ['input:not([type="hidden"]), select, textarea', "button:not(.admin-dialog-close), a[href], summary"];

/**
 * Where a dialog's focus starts: the marked element. A centred dialog without one starts on its first field or button,
 * not on the «X», which stands first in the document and would take the browser's own initial focus; a side sheet keeps
 * the browser's.
 */
export function initialFocusTarget(dialog: Pick<HTMLElement, "querySelector" | "querySelectorAll">, placement: DialogPlacement): HTMLElement | null {
  const marked = dialog.querySelector<HTMLElement>(`[${AUTOFOCUS}]`);
  if (marked || placement === "side") return marked;
  for (const selector of FIRST_CONTROL_SELECTORS) {
    const shown = Array.from(dialog.querySelectorAll<HTMLElement>(selector)).find((control) => !control.matches(":disabled") && control.getClientRects().length > 0);
    if (shown) return shown;
  }
  return null;
}

function DialogSurface({
  title,
  description,
  onClose,
  onForcedClose,
  lightDismiss,
  children,
  wide,
  className,
  placement = "center",
  subtitle,
  footer,
  undoSheet,
  modal = true,
  headerExtra,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  // The mode is fixed while the dialog is mounted: a caller that changes it remounts the dialog (a `key`).
  const [openedModal] = useState(modal);
  useEscapeLayer(onClose);
  // Where the last press started, to tell a backdrop click from a drag that ended on the backdrop.
  const pressTarget = useRef<EventTarget | null>(null);
  // The starting value of each form field, to tell a form that was typed in from one that was not (see `lightDismiss`).
  const startingFields = useRef(new Map<Element, string>());
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = description ? `${id}-description` : undefined;
  const subtitleLine = subtitle ? <p className="admin-dialog-subtitle">{ui(subtitle)}</p> : null;
  const descriptionLine = description ? (
    <p id={descriptionId} className="admin-dialog-text">
      {shownNode(description)}
    </p>
  ) : null;
  const footerRow = footer ? <div className="admin-dialog-footer">{footer}</div> : null;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) openDialogElement(dialog, openedModal);
    rememberFields(dialog, startingFields.current);
    const target = initialFocusTarget(dialog, placement);
    if (target) {
      target.focus();
      if (target instanceof HTMLInputElement) target.select();
    }
    return () => {
      if (dialog.open) dialog.close();
      const active = document.activeElement;
      const focusLost = !active || active === document.body || dialog.contains(active);
      if (focusLost && opener?.isConnected) opener.focus();
    };
  }, [openedModal, placement]);

  const layout = { title, titleId, subtitleLine, headerExtra, onClose, descriptionLine, footerRow };

  return (
    <dialog
      ref={ref}
      className={dialogClasses(wide, placement, !openedModal && placement === "side", className)}
      data-placement={placement === "side" ? "side" : undefined}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      {...(undoSheet ? { [SHEET_ATTRIBUTE]: "" } : {})}
      onCancel={(event) => {
        // A close request the stack did not take as a key (it would have prevented the default): the top layer
        // answers it, which is this dialog unless something was opened over it.
        event.preventDefault();
        if (!dialogStack.escapeTop()) onClose();
      }}
      onPointerDown={(event) => {
        pressTarget.current = event.target;
        if (ref.current) rememberFields(ref.current, startingFields.current);
      }}
      onFocus={() => {
        if (ref.current) rememberFields(ref.current, startingFields.current);
      }}
      onClick={(event) => {
        const pressed = pressTarget.current;
        pressTarget.current = null;
        if (!lightDismiss || !ref.current) return;
        if (!isBackdropClick(pressed, event.target, ref.current, { x: event.clientX, y: event.clientY })) return;
        if (!changedFields(ref.current, startingFields.current)) onClose();
      }}
      onClose={() => {
        // A close the browser forced (a second Esc). A queued close event of a dialog that is open again
        // (React's development double mount) is not one.
        if (!ref.current?.open) (onForcedClose ?? onClose)();
      }}
    >
      <style href="admin-dialogs" precedence="default">
        {DIALOG_STYLES}
      </style>
      <div className="visually-hidden" aria-live="polite" {...{ [ANNOUNCER_ATTRIBUTE]: "" }} />
      {placement === "side" ? (
        <DialogSurfaceSide {...layout}>{children}</DialogSurfaceSide>
      ) : (
        <DialogSurfaceCentre {...layout}>{children}</DialogSurfaceCentre>
      )}
    </dialog>
  );
}

/** The dialog's button row: «Άκυρο» first, the action last (right). */
function Actions({ children }: { children: ReactNode }) {
  return <div className="admin-dialog-actions">{children}</div>;
}

export interface ConfirmOptions {
  title: string;
  message: ReactNode;
  /** Default «Επιβεβαίωση». */
  confirmLabel?: string;
  /** Default «Άκυρο»; a Yes/No question passes «Όχι»; `null` = a message to acknowledge, with one button. */
  cancelLabel?: string | null;
  /** A destructive action: the confirming button is red and «Άκυρο» gets the initial focus. */
  destructive?: boolean;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Επιβεβαίωση",
  cancelLabel = CANCEL,
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmOptions & { open: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog open={open} lightDismiss title={title} description={message} onClose={onCancel}>
      <Actions>
        {cancelLabel === null ? null : (
          <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onCancel} {...(destructive ? { [AUTOFOCUS]: "" } : {})}>
            {ui(cancelLabel)}
          </button>
        )}
        <button
          type="button"
          className={destructive ? "admin-dialog-button admin-dialog-danger" : "admin-dialog-button admin-dialog-primary"}
          onClick={onConfirm}
          {...(destructive ? {} : { [AUTOFOCUS]: "" })}
        >
          {ui(confirmLabel)}
        </button>
      </Actions>
    </Dialog>
  );
}

export interface PromptOptions {
  title: string;
  message?: ReactNode;
  /** The input's label. */
  label: string;
  initialValue?: string;
  /** Default «Αποθήκευση». */
  confirmLabel?: string;
  /** A full Greek sentence when the (trimmed) value cannot be used, else `null`. */
  validate?: (value: string) => string | null;
  /** The full Greek sentence shown when it is submitted empty; default `EMPTY_NAME_ERROR` (for a prompt that asks for a name). */
  emptyError?: string;
}

/**
 * What submitting `value` gives: the trimmed value, or the error sentence to show. An empty value is never
 * submitted, so it is `{ empty: true }` rather than an error: the form answers it with `EMPTY_NAME_ERROR` and puts the
 * keyboard back on the field (the button stays enabled and says why it did nothing, RS-UI-E06).
 */
export function promptOutcome(
  value: string,
  validate?: (value: string) => string | null,
): { value: string } | { error: string } | { empty: true } {
  const trimmed = value.trim();
  if (!trimmed) return { empty: true };
  const error = validate?.(trimmed) ?? null;
  return error ? { error } : { value: trimmed };
}

/** Shown under the prompt's field when it is submitted empty. */
const EMPTY_NAME_ERROR = "Γράψτε ένα όνομα.";

/** The sentence an empty submit shows for these prompt options. */
export function promptEmptyError(options: Pick<PromptOptions, "emptyError">): string {
  return options.emptyError ?? EMPTY_NAME_ERROR;
}

export function PromptDialog({
  open,
  onSubmit,
  onCancel,
  ...options
}: PromptOptions & { open: boolean; onSubmit: (value: string) => void; onCancel: () => void }) {
  return (
    <Dialog open={open} lightDismiss title={options.title} description={options.message} onClose={onCancel}>
      <PromptForm options={options} onSubmit={onSubmit} onCancel={onCancel} />
    </Dialog>
  );
}

function PromptForm({ options, onSubmit, onCancel }: { options: PromptOptions; onSubmit: (value: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState(options.initialValue ?? "");
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const errorId = `${id}-error`;
  const input = useRef<HTMLInputElement>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const outcome = promptOutcome(value, options.validate);
    if ("error" in outcome) setError(outcome.error);
    else if ("value" in outcome) onSubmit(outcome.value);
    else {
      setError(promptEmptyError(options));
      input.current?.focus();
    }
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className="admin-dialog-field">
        <RequiredLegend />
        <label htmlFor={id} className="admin-dialog-label">
          {ui(options.label)}
          <RequiredMark />
        </label>
        <input
          ref={input}
          id={id}
          className={`admin-dialog-input ${fieldSizeClass("", "text")}`}
          aria-required="true"
          value={value}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          {...{ [AUTOFOCUS]: "" }}
        />
        {error ? (
          <p id={errorId} className="admin-dialog-error" role="alert">
            {ui(error)}
          </p>
        ) : null}
      </div>
      <Actions>
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onCancel}>
          {ui(CANCEL)}
        </button>
        <button type="submit" className="admin-dialog-button admin-dialog-primary">
          {ui(options.confirmLabel ?? "Αποθήκευση")}
        </button>
      </Actions>
    </form>
  );
}

export interface TypeToConfirmOptions {
  title: string;
  /** The sentence that says what happens and what to type (DESIGN §4.7, «Διαγραφή»). */
  message: ReactNode;
  /** The name the person sees, e.g. «Ιατρείο Παπαδόπουλου». */
  displayName: string;
  /** The folder name the message shows, accepted too. */
  folderName?: string;
  /** The input's label; default «Όνομα στη λίστα» (the name the site has in the list, `displayName`). */
  label?: string;
  /** Default «Διαγραφή». */
  confirmLabel?: string;
}

/** `s` with every run of punctuation or symbols read as one space: «Δρ. Παπαδόπουλος» ~ «Δρ Παπαδόπουλος». */
function withoutPunctuation(s: string): string {
  return s.replace(/[^\p{L}\p{N}]+/gu, " ");
}

/**
 * Whether `typed` confirms: it equals `displayName` or `folderName` once both are folded (trimmed, NFC,
 * case-, accent- and final-sigma-insensitive, `foldText`) and punctuation is read as a space. The dialog is bound to
 * one site or to the whole trash, so the typed text only proves intent; exact case, accents and punctuation are not
 * asked for — «Δρ Παπαδόπουλος» confirms «Δρ. Παπαδόπουλος», and «iatreio papadopoulou» the folder
 * «iatreio-papadopoulou».
 */
export function typeToConfirmMatches(typed: string, displayName: string, folderName?: string): boolean {
  const loose = withoutPunctuation(typed);
  return (
    foldedEquals(loose, withoutPunctuation(displayName)) ||
    (folderName !== undefined && foldedEquals(loose, withoutPunctuation(folderName)))
  );
}

/** Shown under the input while what is typed does not match yet (plain text, no live region: it would speak on every key). */
export const TYPE_TO_CONFIRM_MISMATCH = "Το κείμενο δεν ταιριάζει ακόμη με το όνομα που ζητείται· η διαγραφή ενεργοποιείται μόλις ταιριάξει.";

export function TypeToConfirmDialog({
  open,
  onConfirm,
  onCancel,
  ...options
}: TypeToConfirmOptions & { open: boolean; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Dialog open={open} lightDismiss title={options.title} description={options.message} onClose={onCancel}>
      <TypeToConfirmForm options={options} onConfirm={onConfirm} onCancel={onCancel} />
    </Dialog>
  );
}

function TypeToConfirmForm({ options, onConfirm, onCancel }: { options: TypeToConfirmOptions; onConfirm: () => void; onCancel: () => void }) {
  const [typed, setTyped] = useState("");
  const id = useId();
  const hintId = `${id}-hint`;
  const matches = typeToConfirmMatches(typed, options.displayName, options.folderName);
  const mismatch = typed.trim() !== "" && !matches;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (matches) onConfirm();
      }}
    >
      <div className="admin-dialog-field">
        <RequiredLegend />
        <label htmlFor={id} className="admin-dialog-label">
          {ui(options.label ?? "Όνομα στη λίστα")}
          <RequiredMark />
        </label>
        <input
          id={id}
          className={`admin-dialog-input ${fieldSizeClass("name", "text")}`}
          aria-required="true"
          value={typed}
          autoComplete="off"
          spellCheck={false}
          aria-describedby={mismatch ? hintId : undefined}
          onChange={(event) => setTyped(event.target.value)}
          {...{ [AUTOFOCUS]: "" }}
        />
        {mismatch ? (
          <p id={hintId} className="admin-dialog-hint">
            {ui(TYPE_TO_CONFIRM_MISMATCH)}
          </p>
        ) : null}
      </div>
      <Actions>
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onCancel}>
          {ui(CANCEL)}
        </button>
        <button type="submit" className="admin-dialog-button admin-dialog-danger" disabled={!matches}>
          {ui(options.confirmLabel ?? "Διαγραφή")}
        </button>
      </Actions>
    </form>
  );
}

type DialogRequest =
  | { key: number; kind: "confirm"; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { key: number; kind: "prompt"; options: PromptOptions; resolve: (value: string | null) => void }
  | { key: number; kind: "typeToConfirm"; options: TypeToConfirmOptions; resolve: (value: boolean) => void };

/** What a request resolves to when it is cancelled (Esc, «Άκυρο», replaced, unmounted). */
function cancelRequest(request: DialogRequest) {
  if (request.kind === "prompt") request.resolve(null);
  else request.resolve(false);
}

export interface DialogsApi {
  /** `true` when confirmed. */
  confirm(options: ConfirmOptions): Promise<boolean>;
  /** The trimmed value, or `null` when cancelled. */
  prompt(options: PromptOptions): Promise<string | null>;
  /** `true` when the name was typed and confirmed. */
  typeToConfirm(options: TypeToConfirmOptions): Promise<boolean>;
}

/**
 * The promise API over the three dialogs. The functions are stable (safe in a context value); render
 * `element` once, where the dialog should live in the tree.
 */
export function useDialogs(): DialogsApi & { element: ReactNode } {
  const [request, setRequest] = useState<DialogRequest | null>(null);
  const pending = useRef<DialogRequest | null>(null);
  const counter = useRef(0);

  const show = useCallback((make: (key: number) => DialogRequest) => {
    if (pending.current) cancelRequest(pending.current);
    counter.current += 1;
    const next = make(counter.current);
    pending.current = next;
    setRequest(next);
  }, []);

  const settle = useCallback((done: DialogRequest, settleIt: () => void) => {
    if (pending.current !== done) return;
    pending.current = null;
    setRequest(null);
    settleIt();
  }, []);

  useEffect(
    () => () => {
      if (pending.current) cancelRequest(pending.current);
      pending.current = null;
    },
    [],
  );

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => show((key) => ({ key, kind: "confirm", options, resolve }))),
    [show],
  );
  const prompt = useCallback(
    (options: PromptOptions) => new Promise<string | null>((resolve) => show((key) => ({ key, kind: "prompt", options, resolve }))),
    [show],
  );
  const typeToConfirm = useCallback(
    (options: TypeToConfirmOptions) => new Promise<boolean>((resolve) => show((key) => ({ key, kind: "typeToConfirm", options, resolve }))),
    [show],
  );

  let element: ReactNode = null;
  if (request) {
    const cancel = () => settle(request, () => cancelRequest(request));
    if (request.kind === "confirm") {
      element = <ConfirmDialog key={request.key} open {...request.options} onConfirm={() => settle(request, () => request.resolve(true))} onCancel={cancel} />;
    } else if (request.kind === "prompt") {
      element = <PromptDialog key={request.key} open {...request.options} onSubmit={(value) => settle(request, () => request.resolve(value))} onCancel={cancel} />;
    } else {
      element = (
        <TypeToConfirmDialog key={request.key} open {...request.options} onConfirm={() => settle(request, () => request.resolve(true))} onCancel={cancel} />
      );
    }
  }

  return { confirm, prompt, typeToConfirm, element };
}

/** Under this width a side sheet takes the whole screen (`PHONE_QUERY`, `editor-context.ts`). */
const PHONE_MAX_WIDTH = 767;

/** The «circle-alert» icon (lucide's geometry) as a URL-encoded SVG: the mask of every dialog error line's icon. */
const ERROR_ICON_SVG =
  "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'/%3E%3Cline x1='12' x2='12' y1='8' y2='12'/%3E%3Cline x1='12' x2='12.01' y1='16' y2='16'/%3E%3C/svg%3E";

const DIALOG_STYLES = `
.admin-dialog { box-sizing: border-box; width: min(${SHEET_WIDTH}px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); overflow: auto; margin: auto; padding: var(--rs-space-4); border: 1px solid ${P.border}; border-radius: var(--rs-radius-lg, 14px); background: ${P.surface}; color: ${P.ink}; font-family: var(--rs-font, system-ui, -apple-system, sans-serif); font-size: 0.95rem; line-height: 1.45; box-shadow: var(--rs-shadow-2, 0 24px 60px rgba(20, 18, 12, 0.25)); }
.admin-dialog-wide { width: min(56rem, calc(100vw - 32px)); }
/* The dimming behind a modal: stronger in the dark theme, where half-black barely darkens an already dark page. A
   variable (::backdrop inherits from its dialog), so a dialog that sets its own backdrop (the variation dialog) still wins. */
:root { --rs-dialog-backdrop: rgba(12, 10, 6, 0.5); }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --rs-dialog-backdrop: rgba(0, 0, 0, 0.72); } }
:root[data-theme="dark"] { --rs-dialog-backdrop: rgba(0, 0, 0, 0.72); }
.admin-dialog::backdrop { background: var(--rs-dialog-backdrop, rgba(12, 10, 6, 0.5)); }
.admin-dialog-title { margin: 0 0 var(--rs-space-2); font-size: 1.15rem; line-height: 1.3; }
.admin-dialog-subtitle { margin: calc(-1 * var(--rs-space-1)) 0 var(--rs-space-3); font-size: 0.875rem; color: ${P.muted}; }
.admin-dialog-text { margin: 0 0 var(--rs-space-3); overflow-wrap: anywhere; }
.admin-dialog-field { display: flex; flex-direction: column; gap: var(--rs-space-1); margin: 0 0 var(--rs-space-3); }
.admin-dialog-label { font-weight: 600; font-size: 0.875rem; }
.admin-dialog-input { font: inherit; min-height: var(--rs-input-h, 42px); padding: 0.4rem 0.75rem; border: 1px solid ${P.control}; border-radius: var(--rs-radius-md, 10px); background: ${P.surface}; color: ${P.ink}; }
.admin-dialog-input[aria-invalid="true"] { border-color: ${P.danger}; border-width: 2px; }
.admin-dialog-error { display: flex; gap: 6px; margin: 0; font-size: 0.85rem; font-weight: 600; color: ${P.danger}; }
/* The icon is drawn by the style, so every error line has it without a change of markup; it paints in the text colour, also under forced colours. */
.admin-dialog-error::before { content: ""; flex: none; width: 1em; height: 1em; margin-top: 0.15em; background: currentColor; -webkit-mask: url("data:image/svg+xml,${ERROR_ICON_SVG}") center / contain no-repeat; mask: url("data:image/svg+xml,${ERROR_ICON_SVG}") center / contain no-repeat; }
.admin-dialog-hint { margin: 0; font-size: 0.85rem; color: ${P.muted}; }
.admin-dialog-actions, .admin-dialog-footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--rs-space-2); margin-top: var(--rs-space-2); }
.admin-dialog-button { font: inherit; font-size: 0.9rem; min-height: var(--rs-control-h, 38px); min-width: 6rem; padding: 0.4rem 1rem; border: 1px solid ${P.control}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.admin-dialog-button:hover:not(:disabled, [aria-disabled="true"]) { background: ${P.surfaceAlt}; }
.admin-dialog-button[aria-disabled="true"] { cursor: default; }
.admin-dialog-primary, .admin-dialog-primary:hover:not(:disabled) { border-color: ${P.accent}; background: ${P.accent}; color: ${P.onAccent}; font-weight: 600; }
.admin-dialog-danger, .admin-dialog-danger:hover:not(:disabled) { border-color: ${P.danger}; background: ${P.danger}; color: ${P.surface}; }
.admin-dialog-button:disabled { opacity: 0.55; cursor: default; }
/* A delete button stands apart from the cancel beside it. */
.admin-dialog-actions .admin-dialog-danger { margin-inline-start: var(--rs-space-4); }
.admin-dialog-quiet { border-color: transparent; background: transparent; }
.admin-dialog-quiet:hover:not(:disabled, [aria-disabled="true"]) { border-color: transparent; background: ${P.surfaceAlt}; }
.admin-dialog-button[aria-busy="true"] { cursor: progress; opacity: 1; }
.admin-dialog :is(button, [href], input, select, textarea, summary, [tabindex]):focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
.admin-dialog-side { width: min(${SHEET_WIDTH}px, 100%); max-width: 100%; height: 100dvh; max-height: 100dvh; margin: 0 0 0 auto; padding: 0; border: 0; border-left: 1px solid ${P.border}; border-radius: 0; overflow: hidden; }
.admin-dialog-side.admin-dialog-wide { width: min(${SHEET_WIDTH_WIDE}px, 100%); }
.admin-dialog-side[open] { display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
${SETTINGS_PANEL_WIDTH_CSS}
/* A side sheet that is not modal (the settings panel, UXF-14): fixed under the editor's bars, beside the live preview. */
.admin-dialog-side.admin-dialog-nonmodal { position: fixed; z-index: ${Z_LAYERS.settingsPanel}; inset: var(--editor-bar-h, 0px) 0 auto auto; width: min(var(${SETTINGS_PANEL_WIDTH_VAR}, ${SETTINGS_PANEL_WIDTH_NARROW}px), 100%); height: calc(100dvh - var(--editor-bar-h, 0px)); max-height: none; box-shadow: var(--rs-shadow-2, -8px 0 24px rgba(20, 18, 12, 0.12)); }
/* The live region is out of flow in every page that shows a dialog: the editor's own \`.visually-hidden\` does not exist in the
   dashboard, where the region then became the sheet's first grid row, pushed the head into the stretching row and the body
   into an auto row that never scrolled, so the body ran under the title row and the close button (the sheet's grid needs
   exactly head, body and footer as its rows). */
.admin-dialog > [${ANNOUNCER_ATTRIBUTE}] { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0; }
/* The head is opaque and above the body, so nothing the body draws ever covers the title or the close button. */
.admin-dialog-head { position: relative; z-index: 1; display: flex; gap: var(--rs-space-3); align-items: flex-start; padding: var(--rs-space-3) var(--rs-space-4); border-bottom: 1px solid ${P.hairline}; background: ${P.surface}; }
.admin-dialog-heading { flex: 1; min-width: 0; }
/* A centred dialog scrolls as a whole, so its head is only the title row: no padding, line or ground of its own. */
.admin-dialog-head-centre { padding: 0; margin: 0 0 var(--rs-space-2); border-bottom: 0; background: transparent; }
.admin-dialog-head-centre .admin-dialog-title { margin: 0; }
.admin-dialog-head-centre .admin-dialog-subtitle { margin: 0.2rem 0 0; }
.admin-dialog-side .admin-dialog-title { margin: 0; font-size: 1.25rem; }
.admin-dialog-side .admin-dialog-subtitle { margin: 0.2rem 0 0; }
.admin-dialog-close { flex: none; display: inline-grid; place-items: center; width: var(--rs-control-h, 38px); height: var(--rs-control-h, 38px); padding: 0; border: 1px solid transparent; border-radius: 999px; background: transparent; color: ${P.ink}; cursor: pointer; }
.admin-dialog-close:hover { background: ${P.surfaceAlt}; }
/* The body is the containing block of anything absolutely placed inside it (a visually hidden label), so only the body
   scrolls and the head with its close button never scrolls out of view. */
.admin-dialog-body { position: relative; overflow: auto; min-height: 0; padding: var(--rs-space-3) var(--rs-space-4); }
.admin-dialog-side .admin-dialog-footer { margin: 0; padding: var(--rs-space-3) var(--rs-space-4); border-top: 1px solid ${P.hairline}; }
html:has(.admin-dialog:modal) { overflow: hidden; }
@media (max-width: ${PHONE_MAX_WIDTH}px) {
  .admin-dialog-side, .admin-dialog-side.admin-dialog-wide { width: 100%; border-left: 0; }
  /* A full-screen sheet keeps its close button and its footer clear of a phone's notch and home bar. */
  .admin-dialog-side .admin-dialog-head { padding-top: max(1rem, env(safe-area-inset-top)); }
  .admin-dialog-side .admin-dialog-footer { padding-bottom: max(1rem, env(safe-area-inset-bottom)); }
  .admin-dialog-side .admin-dialog-body:last-child { padding-bottom: max(1rem, env(safe-area-inset-bottom)); }
}
@media (pointer: coarse) {
  .admin-dialog-button, .admin-dialog-input, .admin-dialog-close { min-height: 44px; }
  .admin-dialog-close { width: 44px; }
}
`;
