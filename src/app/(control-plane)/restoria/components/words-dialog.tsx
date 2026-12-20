"use client";

import { useState } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { ui } from "@/lib/ui-text";
import { WORDS_DIALOG_DESCRIPTION, WORDS_DIALOG_TITLE, wordsYouWillSee } from "../lib/words-copy";

/**
 * «Γλωσσάρι» (UXF-41): the vendor and technical words of the publish dialogs, one line each. Read-only: the
 * one button closes it, Esc too (the dialog's own), and the focus goes back to the button that opened it.
 */
export function WordsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open lightDismiss title={WORDS_DIALOG_TITLE} description={WORDS_DIALOG_DESCRIPTION} onClose={onClose}>
      <dl className="cp-words">
        {wordsYouWillSee().map((word) => (
          <div key={word.entry.name} className="cp-words-row">
            <dt>
              <strong>{ui(word.entry.name)}</strong>
            </dt>
            <dd>{ui(word.line)}</dd>
          </div>
        ))}
      </dl>
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-primary" {...{ [AUTOFOCUS]: "" }} onClick={onClose}>
          {ui("Κλείσιμο")}
        </button>
      </div>
    </Dialog>
  );
}

/** The link under a publish dialog that opens «Γλωσσάρι»; it keeps its own open state. */
export function WordsLink() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className="admin-dialog-text cp-words-link">
        <button type="button" className="admin-dialog-button" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          {ui(WORDS_DIALOG_TITLE)}
        </button>
      </p>
      {open ? <WordsDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}
