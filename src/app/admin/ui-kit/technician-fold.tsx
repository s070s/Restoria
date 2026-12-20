"use client";

import { useState } from "react";
import { ui } from "@/lib/ui-text";
import { COPIED_LABEL, COPIED_MS, COPY_LABEL } from "./labels";

const TECHNICIAN_FOLD_LABEL = "Για τον τεχνικό σας";
const TECHNICIAN_LEAD_IN = "Ζητήστε από τον τεχνικό σας να τρέξει:";

const TECHNICIAN_FOLD_STYLES = `
.cp-technician-fold { margin: 0 0 0.75rem; }
.cp-technician-fold summary { min-height: 44px; padding: 0.6rem 0; box-sizing: border-box; cursor: pointer; }
.cp-technician-command { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; margin: 0 0 0.5rem; }
.cp-technician-fold .cp-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.cp-technician-command code { padding: 0.3rem 0.5rem; border-radius: 4px; background: rgba(127, 127, 127, 0.15); font-family: ui-monospace, SFMono-Regular, Consolas, monospace; overflow-wrap: anywhere; user-select: all; }
`;

/** The command in a code line with «Αντιγραφή»; a browser that blocks the clipboard still shows it, selected. */
function CommandLine({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  const copy = (event: { currentTarget: HTMLElement }) => {
    const code = event.currentTarget.parentElement?.querySelector("code");
    navigator.clipboard?.writeText(command).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
      },
      () => {
        if (code) window.getSelection()?.selectAllChildren(code);
      },
    );
  };
  return (
    <div className="cp-technician-command">
      <code>{command}</code>
      <button type="button" className="admin-dialog-button" onClick={copy}>
        {ui(copied ? COPIED_LABEL : COPY_LABEL)}
      </button>
      {/* The label change alone is not announced (as the handover dialog's copy button). */}
      <span className="cp-visually-hidden" role="status">
        {copied ? ui(COPIED_LABEL) : ""}
      </span>
    </div>
  );
}

/**
 * «Για τον τεχνικό σας»: the command a failure message leaves out for the Owner, closed by default. Nothing for
 * `null`. `note` is one more sentence for the technician (the settings dialog's «once, as that account»).
 */
export function TechnicianFold({ command, note }: { command: string | null; note?: string }) {
  if (command === null) return null;
  return (
    <details className="cp-technician-fold">
      <style href="cp-technician-fold" precedence="default">
        {TECHNICIAN_FOLD_STYLES}
      </style>
      <summary>{ui(TECHNICIAN_FOLD_LABEL)}</summary>
      <p className="admin-dialog-hint">{ui(TECHNICIAN_LEAD_IN)}</p>
      <CommandLine command={command} />
      {note ? <p className="admin-dialog-hint">{ui(note)}</p> : null}
    </details>
  );
}
