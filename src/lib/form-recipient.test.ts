import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formDeliveryUpdater, isPlainFormAddress, withFormDelivery, withFormRecipient } from "./form-recipient";
import { DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";

/** UXF-34 review MAJ1: the delivery switch and «Παραλήπτης φόρμας» share `integrations.formDelivery`. */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

test("MAJ1: switching delivery off and on keeps «Παραλήπτης φόρμας»", () => {
  const typed = withFormRecipient({ ...DOCTOR, integrations: { ...DOCTOR.integrations, formDelivery: { enabled: true } } }, "forms@example.gr");
  const off = withFormDelivery(typed, false);
  assert.deepEqual(off.integrations.formDelivery, { enabled: false, recipient: "forms@example.gr" });
  const on = withFormDelivery(off, true);
  assert.deepEqual(on.integrations.formDelivery, { enabled: true, recipient: "forms@example.gr" });
});

test("MAJ1: switching delivery on a document with no recipient adds none", () => {
  const on = withFormDelivery({ ...DOCTOR, integrations: { ...DOCTOR.integrations, formDelivery: { enabled: false } } }, true);
  assert.deepEqual(on.integrations.formDelivery, { enabled: true });
});

test("M1: one address rule for the editor's status line and the publish (a plain address, no spaces, quotes or second @)", () => {
  assert.equal(isPlainFormAddress("forms@example.gr"), true);
  for (const bad of ["abc", "a b@example.gr", "a@b@example.gr", 'a"b@example.gr', "forms@example", ""]) assert.equal(isPlainFormAddress(bad), false, bad);
});

test("L-B: the switch's updater changes only `enabled`, and the Φόρμες tab hands exactly that updater to setContent", () => {
  const typed = withFormRecipient({ ...DOCTOR, integrations: { ...DOCTOR.integrations, formDelivery: { enabled: true } } }, "forms@example.gr");
  assert.deepEqual(formDeliveryUpdater(false)(typed).integrations.formDelivery, { enabled: false, recipient: "forms@example.gr" });
  const source = readFileSync(resolve(process.cwd(), "src/app/admin/tab-forms.tsx"), "utf8");
  assert.ok(source.includes("setContent(formDeliveryUpdater(enabled))"), "the switch calls formDeliveryUpdater");
  assert.ok(!/formDelivery:\s*\{/.test(source), "the tab writes no formDelivery object itself");
});
