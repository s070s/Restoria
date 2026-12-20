"use client";

import { useEffect, useState } from "react";
import { ui } from "@/lib/ui-text";
import {
  RELOAD_PAGE_LABEL,
  SLOW_REQUEST_MS,
  SLOW_REQUEST_NOTE,
  STUCK_REQUEST_MS,
  STUCK_REQUEST_NOTE,
  slowRequestStage,
  type SlowRequestStage,
} from "../lib/dashboard-copy";

/** The stage of a request running since `busy` turned true; back to "none" as soon as it ends. */
function useSlowRequestStage(busy: boolean): SlowRequestStage {
  const [stage, setStage] = useState<SlowRequestStage>("none");
  useEffect(() => {
    if (!busy) return;
    const startedAt = Date.now();
    const update = () => setStage(slowRequestStage(Date.now() - startedAt));
    const timers = [setTimeout(update, SLOW_REQUEST_MS), setTimeout(update, STUCK_REQUEST_MS)];
    return () => {
      timers.forEach(clearTimeout);
      // The next request starts from no note again.
      setStage("none");
    };
  }, [busy]);
  return busy ? stage : "none";
}

interface SlowRequestNoteProps {
  /** The dialog's request is running (`RequestGuard.busy`). */
  busy: boolean;
  /**
   * Offer «Ανανέωση σελίδας» after `STUCK_REQUEST_MS`. Off where the page itself still has work after the answer
   * (the client sheet uploads its photos from here), so a reload would lose it.
   */
  offerReload?: boolean;
}

/**
 * A create dialog's note on a busy PC (plan 70): after 15 s that it is still working, after 60 s that a reload is
 * safe. The dialog keeps waiting either way — the server finishes what it started.
 */
export function SlowRequestNote({ busy, offerReload = true }: SlowRequestNoteProps) {
  const stage = useSlowRequestStage(busy);
  if (stage === "none") return null;
  if (stage === "slow" || !offerReload) {
    return (
      <p className="admin-dialog-hint" role="status">
        {ui(SLOW_REQUEST_NOTE)}
      </p>
    );
  }
  return (
    <div className="admin-dialog-hint" role="status">
      <p>{ui(STUCK_REQUEST_NOTE)}</p>
      <button type="button" className="admin-dialog-button" onClick={() => window.location.reload()}>
        {ui(RELOAD_PAGE_LABEL)}
      </button>
    </div>
  );
}
