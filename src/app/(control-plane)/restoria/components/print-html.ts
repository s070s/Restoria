/**
 * Prints a finished HTML page (the handover pack, the build-key sheet): the page goes into a hidden frame of this window
 * and the browser's print dialog opens on it, so the Owner sees the preview and picks the printer. A frame that does not
 * open, or a print the browser refuses, is a failure result (UXF-21, R-145) the caller turns into a sentence, never a
 * silent nothing. The pages hold no key and no password, so nothing private is in the frame.
 */

/** Shown when the print did not open. The page prints in a hidden frame of the same window, so no pop-up setting is involved. */
export const PRINT_FAILED_SENTENCE = "Η εκτύπωση δεν άνοιξε. Δοκιμάστε ξανά· αν πάλι δεν ανοίξει, ανανεώστε τη σελίδα.";

export type PrintResult = { ok: true } | { ok: false };

/** The window of a loaded page: what printing needs of it. */
export interface PrintableWindow {
  print(): void;
  /** `done` runs once the print dialog has closed. */
  onAfterPrint(done: () => void): void;
}

/** Where the page is shown for printing (a hidden frame in the browser; a fake in the tests). */
export interface PrintHost {
  /** Loads `html`; resolves the page's window, or `null` when it did not open. */
  show(html: string): Promise<PrintableWindow | null>;
  remove(): void;
}

/** How long the frame may take to load before the print counts as failed. */
const FRAME_LOAD_TIMEOUT_MS = 10_000;

export async function printHtml(html: string, host: PrintHost): Promise<PrintResult> {
  try {
    const printable = await host.show(html);
    if (!printable) {
      host.remove();
      return { ok: false };
    }
    printable.onAfterPrint(() => host.remove());
    printable.print();
    return { ok: true };
  } catch {
    host.remove();
    return { ok: false };
  }
}

/** The hidden frame of this window. */
export function browserPrintHost(): PrintHost {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;visibility:hidden";
  return {
    remove: () => frame.remove(),
    show: (html) =>
      new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve(null), FRAME_LOAD_TIMEOUT_MS);
        frame.addEventListener("load", () => {
          window.clearTimeout(timer);
          const printing = frame.contentWindow;
          if (!printing) return resolve(null);
          printing.focus();
          resolve({ print: () => printing.print(), onAfterPrint: (done) => printing.addEventListener("afterprint", done) });
        });
        frame.srcdoc = html;
        document.body.appendChild(frame);
      }),
  };
}
