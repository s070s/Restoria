/** How long after a press ends without a click (finger slid off, drag) the held checks wait before they run. */
export const PRESS_SETTLE_MS = 300;

export interface BlurCheckGate {
  /** A press started somewhere in the form: checks asked for from now on wait until it settles. */
  pointerDown(doc: EventTarget): void;
  /** Runs the check at once when no press is in progress, else holds it back until the press settles. */
  run(check: () => void): void;
  /** Drops the held checks and the listeners (the form was taken off the page). */
  cancel(): void;
}

/**
 * Holds a field's blur check until the press that caused the blur has settled (AUD-05-b-001). An error line that appears
 * on blur moves the control under the pointer between press and release, so the click would land on the line instead of
 * the control and be lost. Touch fires `pointerup` before the blur, so the click is what ends a press; `pointerup`
 * without a click (and `pointercancel`) only starts a short fallback timer. Pure: nothing here touches `window` or
 * `document` itself, the page's document is handed in by the press (server rendering never calls it).
 */
export function createBlurCheckGate<Handle = ReturnType<typeof setTimeout>>(
  schedule: (callback: () => void, delayMs: number) => Handle = setTimeout as unknown as (callback: () => void, delayMs: number) => Handle,
  cancelScheduled: (handle: Handle) => void = clearTimeout as unknown as (handle: Handle) => void,
): BlurCheckGate {
  let pressing = false;
  let listeningOn: EventTarget | null = null;
  let fallbackTimer: Handle | null = null;
  let held: Array<() => void> = [];

  function stopListening() {
    if (listeningOn) {
      listeningOn.removeEventListener("click", settle, true);
      listeningOn.removeEventListener("pointerup", startFallback);
      listeningOn.removeEventListener("pointercancel", settle);
      listeningOn = null;
    }
    if (fallbackTimer !== null) {
      cancelScheduled(fallbackTimer);
      fallbackTimer = null;
    }
  }

  // The click's own effect (the box ticks, the form sends) happens first: the held checks run on the next tick.
  function settle() {
    stopListening();
    pressing = false;
    const checks = held;
    held = [];
    if (checks.length === 0) return;
    schedule(() => checks.forEach((check) => check()), 0);
  }

  function startFallback() {
    if (fallbackTimer !== null) cancelScheduled(fallbackTimer);
    fallbackTimer = schedule(settle, PRESS_SETTLE_MS);
  }

  return {
    pointerDown(doc) {
      pressing = true;
      if (listeningOn) return;
      listeningOn = doc;
      doc.addEventListener("click", settle, { capture: true, once: true });
      doc.addEventListener("pointerup", startFallback);
      doc.addEventListener("pointercancel", settle);
    },
    run(check) {
      if (!pressing) {
        check();
        return;
      }
      held.push(check);
    },
    cancel() {
      stopListening();
      pressing = false;
      held = [];
    },
  };
}
