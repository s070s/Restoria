"use client";

import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { KeyCaps } from "@/app/admin/ui-kit/key-caps";
import { ui } from "@/lib/ui-text";
import { HELP_DESCRIPTION, HELP_LABEL, HELP_ROUTE, HELP_SHORTCUTS, HELP_STEPS } from "../lib/dashboard-help";

/**
 * «Βοήθεια» of the dashboard (UXF-26): the route from a new client to the handover, one line per stop, and the keys
 * that save clicks. Read-only: the one button closes it, and Esc does too (the dialog's own).
 */
export function DashboardHelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open lightDismiss title={HELP_LABEL} description={HELP_DESCRIPTION} onClose={onClose}>
      <div className="cp-help">
        <p className="cp-help-route">
          <strong>{ui(HELP_ROUTE)}</strong>
        </p>
        <ol className="cp-help-steps">
          {HELP_STEPS.map((step) => (
            <li key={step.name}>
              <strong>{ui(step.name)}</strong>
              <span> — {ui(step.text)}</span>
            </li>
          ))}
        </ol>
        <h3 className="cp-help-heading">{ui("Συντομεύσεις")}</h3>
        <ul className="cp-help-keys">
          {HELP_SHORTCUTS.map((shortcut) => (
            <li key={shortcut.keys}>
              <KeyCaps shortcut={shortcut.keys} className="cp-kbd" />
              {/* The key caps are decoration (aria-hidden): the keys are read from here. */}
              <span className="kit-visually-hidden">{shortcut.keys}</span>
              <span> {ui(shortcut.text)}</span>
            </li>
          ))}
        </ul>
        <div className="admin-dialog-actions">
          <button type="button" className="admin-dialog-button admin-dialog-primary" {...{ [AUTOFOCUS]: "" }} onClick={onClose}>
            {ui("Κλείσιμο")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
