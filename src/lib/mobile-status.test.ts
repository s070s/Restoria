import assert from "node:assert/strict";
import { test } from "node:test";
import { messengerLinks, parseMobile } from "@/lib/messengers";
import { mobileStatus } from "@/lib/mobile-status";

// Fictional numbers only: 69XXXXXXXX-shaped test values and the two reserved demo ranges.
const both = { whatsapp: true, viber: true };

test("mobileStatus: an empty field (null) says nothing", () => {
  assert.equal(mobileStatus(null, both), null);
});

test("mobileStatus: everything Save would reject is an error, including whitespace", () => {
  for (const raw of ["", "   ", "abc", "210 123 4567", "+30 210 123 4567", "07700 900123"]) {
    const s = mobileStatus(raw, both);
    assert.equal(s?.tone, "error", JSON.stringify(raw));
    assert.match(s!.text, /αποθήκευση θα αποτύχει/);
  }
});

test("mobileStatus: the reserved placeholder warns (and beats the ok message)", () => {
  for (const raw of ["+44 7700 900123", "+30 690 000 0000"]) {
    const s = mobileStatus(raw, both);
    assert.equal(s?.tone, "warn", raw);
    assert.match(s!.text, /Δοκιμαστικός αριθμός/);
  }
  // Even with both buttons switched off the number is still a demo one: the warning is about the number.
  assert.equal(mobileStatus("+44 7700 900123", { whatsapp: false, viber: false })?.tone, "warn");
});

test("mobileStatus: a usable number lists exactly the enabled apps", () => {
  assert.deepEqual(mobileStatus("6912345678", both), { tone: "ok", text: "Θα εμφανιστούν κουμπιά: WhatsApp, Viber." });
  assert.equal(mobileStatus("6912345678", { whatsapp: true, viber: false })?.text, "Θα εμφανιστούν κουμπιά: WhatsApp.");
  assert.equal(mobileStatus("+30 691 234 5678", { whatsapp: false, viber: true })?.text, "Θα εμφανιστούν κουμπιά: Viber.");
  assert.match(mobileStatus("6912345678", { whatsapp: false, viber: false })!.text, /δεν θα εμφανιστούν κουμπιά/);
  assert.equal(mobileStatus("6912345678", {})?.text, "Θα εμφανιστούν κουμπιά: WhatsApp, Viber.", "no setting means both on, as on the site");
});

test("mobileStatus never disagrees with the module the schema and the footer use", () => {
  const numbers = ["6912345678", "+30 691 234 5678", "0030 691 234 5678", "+49 170 1234567", "69123", "210 123 4567", "  ", "+44 7700 900123"];
  const settings = [both, { whatsapp: true, viber: false }, { whatsapp: false, viber: true }, { whatsapp: false, viber: false }, {}];
  for (const raw of numbers) {
    for (const apps of settings) {
      const s = mobileStatus(raw, apps);
      const where = `${JSON.stringify(raw)} ${JSON.stringify(apps)}`;
      // Save is refused exactly when parseMobile refuses the number (the schema's rule) ...
      assert.equal(s?.tone === "error", parseMobile(raw) === null, where);
      // ... and the ok line names exactly the buttons messengerLinks would draw.
      if (s?.tone === "ok") {
        const labels = messengerLinks(raw, apps).map((link) => link.label);
        assert.ok(labels.every((label) => s.text.includes(label)), where);
        assert.equal(s.text.includes("WhatsApp"), labels.includes("WhatsApp"), where);
        assert.equal(s.text.includes("Viber"), labels.includes("Viber"), where);
      }
    }
  }
});
