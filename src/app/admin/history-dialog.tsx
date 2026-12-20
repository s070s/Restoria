"use client";

import { useState } from "react";
import type { HistoryEntry } from "@/lib/history";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { Dialog } from "./dialogs";
import { HistoryPanel } from "./history-panel";

/**
 * «Ιστορικό εκδόσεων…» (plan 34, DESIGN §4.3): the version list in a modal dialog, opened from the File menu and
 * loaded with `next/dynamic`. The list loads as the dialog opens (`HistoryPanel`).
 */
export default function HistoryDialog({
  historyUrl,
  generation,
  onLoadVersion,
  onRestore,
  readOnly,
  onClose,
}: {
  historyUrl: string;
  generation: number;
  onLoadVersion: (content: Content, entry: HistoryEntry) => Promise<void>;
  onRestore: (content: Content, entry: HistoryEntry) => Promise<void>;
  readOnly: boolean;
  onClose: () => void;
}) {
  // A preview or restore under way keeps the dialog open: its failure shows in the list.
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open lightDismiss={!busy} title="Ιστορικό εκδόσεων" onClose={onClose} wide>
      <HistoryPanel
        historyUrl={historyUrl}
        generation={generation}
        onLoadVersion={onLoadVersion}
        onRestore={onRestore}
        readOnly={readOnly}
        onBusyChange={setBusy}
      />
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button" onClick={onClose} data-autofocus="">
          {ui("Κλείσιμο")}
        </button>
      </div>
    </Dialog>
  );
}
