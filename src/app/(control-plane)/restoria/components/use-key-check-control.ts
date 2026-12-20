"use client";

import { useEffect, useState } from "react";

/** What the dashboard's fleet check of the build keys asks of its stop switch. */
interface KeyCheckControl {
  /** A new check starts: an earlier stop no longer counts. */
  reset: () => void;
  /** «Διακοπή ελέγχου κλειδιών»: the check ends after the site it is asking. */
  stop: () => void;
  isStopped: () => boolean;
  /** The page was left: the check ended and says nothing more. */
  hasLeft: () => boolean;
}

/**
 * The stop switch of a running fleet check (RS-SCALE-08), like the arrival check's \`cancelled\` flag: plain closure
 * state, so the check loop can read it between sites while the page's render never reads it. Leaving the page stops
 * the check.
 */
export function useKeyCheckControl(): KeyCheckControl {
  const [control] = useState(() => {
    let stopped = false;
    let left = false;
    return {
      reset: () => {
        stopped = false;
      },
      stop: () => {
        stopped = true;
      },
      isStopped: () => stopped,
      hasLeft: () => left,
      leave: () => {
        left = true;
        stopped = true;
      },
      enter: () => {
        left = false;
      },
    };
  });
  useEffect(() => {
    control.enter();
    return control.leave;
  }, [control]);
  return control;
}
