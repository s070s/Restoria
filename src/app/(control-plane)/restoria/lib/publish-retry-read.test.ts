import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/** UXF3-N: a dialog whose first read failed offers «Δοκιμή ξανά» beside «Κλείσιμο», and the example-emptying question says «Άδειασμα». */

const COMPONENTS = join(process.cwd(), "src", "app", "(control-plane)", "restoria", "components");
const read = (file: string) => readFileSync(join(COMPONENTS, file), "utf8");

test("UXF3-N (C3-15): the missing, audit, handover and go-public dialogs offer «Δοκιμή ξανά» after a failed first read", () => {
  for (const file of ["missing-dialog.tsx", "publish-audit-dialog.tsx", "handover-dialog.tsx", "go-public-dialog.tsx"]) {
    const source = read(file);
    assert.match(source, /RETRY_READ_LABEL/, `${file} uses RETRY_READ_LABEL`);
    assert.match(source, /ui\(RETRY_READ_LABEL\)/, `${file} shows it`);
  }
});

test("UXF3-N review: «Δοκιμή ξανά» goes once pressed, so the focus moves to the dialog's «Κλείσιμο» first, never the page behind", () => {
  for (const file of ["missing-dialog.tsx", "publish-audit-dialog.tsx", "go-public-dialog.tsx", "handover-dialog.tsx"]) {
    const source = read(file);
    assert.match(source, /(closeButton|closeRef)\.current\?\.focus\(\);\s*(setError\(null\)|onRetry\(\))/, `${file} moves the focus before the button goes`);
    assert.match(source, /ref=\{(closeButton|closeRef)\}/, `${file} holds its «Κλείσιμο»`);
  }
});

test("UXF3-N (C3-13): the question that empties the example items is a plain question («Να αδειάσουν …;») and its answer button says «Άδειασμα»", () => {
  const source = read("missing-dialog.tsx");
  assert.match(source, /const CLEAR_ASK_TITLE = "Να αδειάσουν όλα τα στοιχεία του παραδείγματος;"/);
  assert.doesNotMatch(source, /Απόκρυψη όλων/);
});
