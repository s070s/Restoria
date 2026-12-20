"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { ui } from "@/lib/ui-text";
import { ADMIN_TITLE_ID } from "../AdminApp";

/** The dashboard, where «Οι ιστότοποί μου» leads (the same relative address as the load failure screen's link). */
const DASHBOARD_HREF = "/restoria";

/** The sentence the editor shows in place of a frame that could not be drawn. */
export const FRAME_ERROR_SENTENCE =
  "Κάτι δεν μπόρεσε να εμφανιστεί και ο επεξεργαστής σταμάτησε. Οι αλλαγές σας αποθηκεύονται· αν δεν αποθηκευτούν, μένουν κρατημένες σε αυτόν τον περιηγητή και τις προσφέρει ο ιστότοπος την επόμενη φορά που θα τον ανοίξετε.";

/** The same, for a site that cannot be edited: there is nothing to save or keep. */
export const READ_ONLY_FRAME_ERROR_SENTENCE = "Κάτι δεν μπόρεσε να εμφανιστεί και ο επεξεργαστής σταμάτησε.";

interface FrameErrorBoundaryProps {
  onCatch: () => void;
  /** The editor's heading (the site's name), shown above the sentence like the load failure screen does. */
  title: string;
  readOnly: boolean;
  children: ReactNode;
}

/**
 * One error while drawing any part of the editor frame (a panel, a field, a dialog) used to unmount the whole
 * editor and show the generic error page, losing what was typed in the last two seconds (EDITOR-SHELL-03). It
 * is rendered by `Shell` below the hooks that own the document and the save, so they stay mounted: `onCatch`
 * saves the edit and keeps a copy, and this shows a sentence with «Φόρτωση ξανά» and the way back to the list.
 * The preview has its own boundaries; this one is for the rest.
 */
export class FrameErrorBoundary extends Component<FrameErrorBoundaryProps, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[admin] the editor frame failed to render", error, info.componentStack);
    this.props.onCatch();
  }

  /** The keyboard goes to the heading when the sentence replaces the frame (the same as the load failure screen). */
  componentDidUpdate(_: FrameErrorBoundaryProps, previous: { error: Error | null }) {
    if (!previous.error && this.state.error) document.getElementById(ADMIN_TITLE_ID)?.focus();
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main style={{ padding: "2rem 1.5rem", fontFamily: "system-ui, -apple-system, sans-serif" }}>
        <h1 id={ADMIN_TITLE_ID} tabIndex={-1}>
          {this.props.title}
        </h1>
        <p role="alert">{ui(this.props.readOnly ? READ_ONLY_FRAME_ERROR_SENTENCE : FRAME_ERROR_SENTENCE)}</p>
        <p>
          <button
            type="button"
            style={{ font: "inherit", minHeight: 44, padding: "0.5rem 1.25rem", cursor: "pointer" }}
            onClick={() => window.location.reload()}
          >
            {ui("Φόρτωση ξανά")}
          </button>
        </p>
        <p>
          <a href={DASHBOARD_HREF}>{ui("Οι ιστότοποί μου")}</a>
        </p>
      </main>
    );
  }
}
