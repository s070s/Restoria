"use client";

import { useState } from "react";
import { repairStep, type RepairEvent, type RepairState } from "../lib/attention-copy";

/**
 * The state of «Επισκευή με τη σειρά» (RS-SCALE-08, \`repairStep\` is the rule). It is closure state, not React state:
 * the answers that move it come from callbacks (the tray, a dialog) that must always see the latest queue, and
 * nothing is drawn from it. \`dispatch\` answers the site whose repair dialog should open now, or \`null\`.
 */
export function useRepairQueue(): { dispatch: (event: RepairEvent) => string | null } {
  const [queue] = useState(() => {
    let state: RepairState = { queue: [], awaiting: null, pending: null };
    return {
      dispatch: (event: RepairEvent): string | null => {
        const step = repairStep(state, event);
        state = step.state;
        return step.open;
      },
    };
  });
  return queue;
}
