import { doctorLinksSheetHtml, type DoctorLinksSite } from "../lib/doctor-links-sheet";
import { browserPrintHost, printHtml, type PrintResult } from "./print-html";

/**
 * Prints the Doctor's link sheet (RS-AUTO-05-e) through a hidden frame and the browser's print dialog (`print-html.ts`),
 * so the Owner sees the preview, prints it or saves it as a PDF. A print that did not open answers `{ ok: false }`.
 */
export function printDoctorLinksSheet(site: DoctorLinksSite): Promise<PrintResult> {
  return printHtml(doctorLinksSheetHtml(site), browserPrintHost());
}
