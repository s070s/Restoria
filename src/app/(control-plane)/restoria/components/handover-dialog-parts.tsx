"use client";

import type { RefObject } from "react";
import { AUTOFOCUS } from "@/app/admin/dialogs";
import { MenuButton } from "@/app/admin/menubar";
import { ui } from "@/lib/ui-text";
import { HANDOVER_ACTOR_HEADS, handoverStateLabel, type HandoverStep } from "../lib/handover";
import { SettingsForMessages } from "./publish-dialog-parts";

/** The parts of `handover-dialog.tsx` that draw one region each and need nothing from it: the footer's rows, a step's top and error, the notes under the list. */

/** The pack's hint and buttons (UXF2-B12-H): the button says what it does, the hint says how to get a file instead. */
const PACK_LABEL = "Εκτύπωση πακέτου παράδοσης…";
const PACK_PRINT_HINT = "Ανοίγει την εκτύπωση· για αρχείο διαλέξτε «Αποθήκευση ως PDF».";
/** The pack as a plain text file, for a person who wants the text (UXF-21); the pack itself is printed. */
const PACK_TEXT_LABEL = "Λήψη ως αρχείο κειμένου (.txt)";
/** The phone's one button for the two pack buttons above (B5-22). */
const PACK_MENU_LABEL = "Πακέτο παράδοσης";
/** What the pack's button (or the phone's menu button) says while the pack is made. */
const PACK_BUSY_LABEL = "Φτιάχνεται…";

/** The button that marks the client «Παραδόθηκε» (UXF-20): a step of its own, never a side effect of the pack. */
const HAND_OVER_LABEL = "Σήμανση ως παραδομένο";
const UNDO_LABEL = "Αναίρεση";

/** The ids the footer's buttons are described by. */
const PRINT_HINT_ID = "cp-handover-print-hint";
const BLOCKED_ID = "cp-handover-blocked";

/** The two sentences above the footer's buttons: what the print does, and why the mark waits (when it does). */
export function HandoverFooterNotes({ handOverBlocked }: { handOverBlocked: string | null }) {
  return (
    <>
      <p id={PRINT_HINT_ID} className="admin-dialog-hint cp-handover-footer-note">
        {ui(PACK_PRINT_HINT)}
      </p>
      {handOverBlocked ? (
        <p id={BLOCKED_ID} className="admin-dialog-hint cp-handover-footer-note">
          {handOverBlocked}
        </p>
      ) : null}
    </>
  );
}

/** The pack's two buttons, and the phone's one menu in their place. */
export function HandoverFooterPack({ complete, packBusy, onPrint, onText }: { complete: boolean; packBusy: boolean; onPrint: () => void; onText: () => void }) {
  return (
    <>
      {/* A phone shows the two pack buttons as one menu (B5-22); the styles hide the one that does not fit the screen. */}
      <span className="cp-handover-pack-wide">
        <button
          type="button"
          className={complete ? "admin-dialog-button admin-dialog-primary" : "admin-dialog-button"}
          onClick={onPrint}
          disabled={packBusy}
          aria-describedby={PRINT_HINT_ID}
          {...(complete ? { [AUTOFOCUS]: "" } : {})}
        >
          {ui(packBusy ? PACK_BUSY_LABEL : PACK_LABEL)}
        </button>
        <button type="button" className="admin-dialog-button" onClick={onText} disabled={packBusy}>
          {ui(PACK_TEXT_LABEL)}
        </button>
      </span>
      <span className="cp-handover-pack-narrow">
        <MenuButton
          label={packBusy ? PACK_BUSY_LABEL : PACK_MENU_LABEL}
          items={[
            { label: PACK_LABEL, hint: PACK_PRINT_HINT, onSelect: onPrint, disabled: packBusy },
            { label: PACK_TEXT_LABEL, onSelect: onText, disabled: packBusy },
          ]}
          className={complete ? "admin-dialog-button admin-dialog-primary" : "admin-dialog-button"}
          menuClassName="admin-menu-compact"
        >
          {ui(packBusy ? PACK_BUSY_LABEL : PACK_MENU_LABEL)} ▾
        </MenuButton>
      </span>
    </>
  );
}

/** «Σήμανση ως παραδομένο»: `aria-disabled`, not `disabled`, so it keeps its place in the tab order and its reason is reachable. */
export function HandoverFooterMark({
  markRef,
  canHandOver,
  handOverBlocked,
  onHandOver,
}: {
  markRef: RefObject<HTMLButtonElement | null>;
  canHandOver: boolean;
  handOverBlocked: string | null;
  onHandOver: () => void;
}) {
  return (
    <button
      ref={markRef}
      type="button"
      className="admin-dialog-button cp-handover-mark"
      onClick={canHandOver ? onHandOver : undefined}
      aria-disabled={!canHandOver || undefined}
      aria-describedby={handOverBlocked ? BLOCKED_ID : undefined}
    >
      {ui(HAND_OVER_LABEL)}
    </button>
  );
}

/** A step's top: its title, where it stands, and who does what in one sentence. */
export function StepRowHeader({ step, title, time, summary }: { step: HandoverStep; title: string; time: string; summary: string }) {
  return (
    <>
      <span className="cp-handover-title">{title}</span>
      <span className="cp-handover-state">{ui(handoverStateLabel(step))}</span>
      <span className="cp-handover-detail">
        <strong className="cp-handover-actor">{ui(step.head ?? HANDOVER_ACTOR_HEADS[step.actor])}</strong>
        {time}. {summary}
        {step.checked ? ` ${ui("(Ελέγχεται από τον επεξεργαστή.)")}` : ""}
      </span>
    </>
  );
}

/** Why a step's check or tick failed, with the settings button when the message names one; the focus moves to it (the parent's effect). */
export function StepRowError({ error, errorRef }: { error: string; errorRef: RefObject<HTMLParagraphElement | null> }) {
  return (
    <>
      <p ref={errorRef} className="admin-dialog-error cp-handover-error" tabIndex={-1}>
        {ui(error)}
      </p>
      <SettingsForMessages messages={[error]} className="admin-dialog-button cp-handover-settings" />
    </>
  );
}

/** The notes under the step list: what the pack did, what the mark did, and «Αναίρεση» once the mark ran. */
export function HandoverDialogNotes({
  packNote,
  handOverNote,
  showUndo,
  undoRef,
  handOverBusy,
  onUndo,
}: {
  packNote: string | null;
  handOverNote: string | null;
  showUndo: boolean;
  undoRef: RefObject<HTMLButtonElement | null>;
  handOverBusy: boolean;
  onUndo: () => void;
}) {
  return (
    <>
      <p className="admin-dialog-text" role="status">
        {packNote ?? ""}
      </p>
      <p className="admin-dialog-text" role="status">
        {handOverNote ?? ""}
      </p>
      {showUndo ? (
        <button ref={undoRef} type="button" className="admin-dialog-button" onClick={onUndo} disabled={handOverBusy}>
          {ui(UNDO_LABEL)}
        </button>
      ) : null}
    </>
  );
}
