/**
 * Two small rules of the «Ρυθμίσεις email» panel (UXF-19), pure so a test can drive them without a browser.
 */

/** What `revealAndFocus` needs of an input: the part of the DOM element it touches. */
interface FocusableField {
  closest(selector: string): { open: boolean } | null;
  focus(): void;
}

/** Focus a wrong field; a field inside a closed «Για προχωρημένους» fold opens it first (focus on a hidden input does nothing). */
export function revealAndFocus(box: FocusableField | null): void {
  if (!box) return;
  const fold = box.closest("details");
  if (fold) fold.open = true;
  box.focus();
}

/** Numbers the answers of «Δοκιμή σύνδεσης»: only the newest request may show its answer, and an edit makes a running one stale. */
export function createLatestRequest() {
  let newest = 0;
  return {
    start: (): number => ++newest,
    cancel: (): void => {
      newest += 1;
    },
    isCurrent: (ticket: number): boolean => ticket === newest,
  };
}
