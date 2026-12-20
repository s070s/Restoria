/**
 * UXF-21 (R-145): printing a sheet never fails silently: a blocked or failed print hands back a failure result the
 * dashboard turns into a sentence.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PRINT_FAILED_ALTERNATIVE } from "../components/handover-dialog";
import { printBuildKeySheet } from "../components/build-key-sheet-print";
import { PRINT_FAILED_SENTENCE, printHtml, type PrintableWindow, type PrintHost } from "../components/print-html";
import { ENGLISH } from "@/lib/ui-text/english";

function hostOf(show: () => Promise<PrintableWindow | null>): PrintHost & { removed: number } {
  const host = { removed: 0, show, remove: () => void (host.removed += 1) };
  return host;
}

test("a window that opens is printed and the frame is removed after printing", async () => {
  const calls: string[] = [];
  let afterPrint: () => void = () => {};
  const host = hostOf(async () => ({ print: () => void calls.push("print"), onAfterPrint: (done) => void (afterPrint = done) }));
  assert.deepEqual(await printHtml("<p>x</p>", host), { ok: true });
  assert.deepEqual(calls, ["print"]);
  assert.equal(host.removed, 0);
  afterPrint();
  assert.equal(host.removed, 1);
});

test("a blocked window (none given back) is a failure result and the frame is removed", async () => {
  const host = hostOf(async () => null);
  assert.deepEqual(await printHtml("<p>x</p>", host), { ok: false });
  assert.equal(host.removed, 1);
});

test("a print that throws, or a frame that cannot be made, is a failure result too", async () => {
  const throwing = hostOf(async () => ({ print: () => { throw new Error("blocked"); }, onAfterPrint: () => {} }));
  assert.deepEqual(await printHtml("<p>x</p>", throwing), { ok: false });
  assert.equal(throwing.removed, 1);
  const broken = hostOf(async () => { throw new Error("no frame"); });
  assert.deepEqual(await printHtml("<p>x</p>", broken), { ok: false });
});

test("the failure sentence tells the Owner what to do, in Greek and in English", () => {
  // UXF-21 fix L1: the page prints in a hidden frame of this window, so no pop-up setting is involved.
  assert.equal(PRINT_FAILED_SENTENCE, "Η εκτύπωση δεν άνοιξε. Δοκιμάστε ξανά· αν πάλι δεν ανοίξει, ανανεώστε τη σελίδα.");
  assert.equal(ENGLISH[PRINT_FAILED_SENTENCE], "Printing did not open. Try again; if it still does not open, reload the page.");
  assert.doesNotMatch(`${PRINT_FAILED_SENTENCE} ${ENGLISH[PRINT_FAILED_SENTENCE]}`, /αναδυόμεν|pop-?up/i);
  // The handover dialog adds the other way to get the pack.
  assert.equal(PRINT_FAILED_ALTERNATIVE, "Ή πατήστε «Λήψη ως αρχείο κειμένου (.txt)».");
  assert.equal(ENGLISH[PRINT_FAILED_ALTERNATIVE], "Or press “Download as a text file (.txt)”.");
});

test("UXF-21 fix L3: English entries that do not load make the key sheet print a failure result, never an unhandled rejection", async () => {
  const result = await printBuildKeySheet(async () => {
    throw new Error("chunk did not load");
  });
  assert.deepEqual(result, { ok: false });
});
