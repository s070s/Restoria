import { buildKeySheetHtml } from "../lib/build-key-sheet";
import { browserPrintHost, printHtml, type PrintResult } from "./print-html";

/** Loads the English entries; replaceable so a test can make the load fail. */
type EnglishLoader = () => Promise<typeof import("@/lib/ui-text/english")>;

/**
 * Prints the Doctor's build-key sheet (Greek page, then English page; RS-SCALE-08): the page goes into a hidden frame
 * of this window and the browser's print dialog opens on it, so the Owner sees the preview and picks the printer
 * (`print-html.ts`). The sheet holds no key and no site data, so nothing private is in the frame. A print that did not
 * open answers `{ ok: false }`, for the caller to say so (UXF-21).
 */
export async function printBuildKeySheet(loadEnglish: EnglishLoader = () => import("@/lib/ui-text/english")): Promise<PrintResult> {
  // The English page is the interface's English entries, loaded on demand (as the command search does).
  let ENGLISH: Awaited<ReturnType<EnglishLoader>>["ENGLISH"];
  try {
    ({ ENGLISH } = await loadEnglish());
  } catch {
    // A chunk that did not load is a print that did not open, said out loud like the other failures.
    return { ok: false };
  }
  return printHtml(buildKeySheetHtml(ENGLISH), browserPrintHost());
}
