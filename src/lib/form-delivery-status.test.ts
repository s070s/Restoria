import assert from "node:assert/strict";
import { test } from "node:test";
import { formDeliveryStatus, formDeliveryStatusSentence } from "./form-delivery-status";
import type { Content } from "./schema";
import { DOCTOR_EXAMPLE, loadContent } from "./test-fixtures/spec-harness";

/** UXF-34: the one line next to «Παραλήπτης φόρμας» that says whether the contact form sends. */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
const SITE_KEY = "0x4AAAAAAATestOnlySiteKey00";
/** UXF2-B4-C: the editor cannot see the domain's email forwarding, so the sending sentence says so and asks for a test. */
const OPEN_POINT = "Ο επεξεργαστής δεν μπορεί να ελέγξει αν η διεύθυνση έχει επιβεβαιωθεί στην προώθηση email του τομέα· μετά τη δημοσίευση στείλτε ένα δοκιμαστικό μήνυμα από τη φόρμα.";

function site(options: { enabled: boolean; siteKey: string | null; recipient?: string; contactEmail: string | null }): Content {
  const { enabled, siteKey, recipient, contactEmail } = options;
  const formDelivery = recipient === undefined ? { enabled } : { enabled, recipient };
  return {
    ...DOCTOR,
    contact: { ...DOCTOR.contact, email: contactEmail },
    integrations: { ...DOCTOR.integrations, formDelivery, turnstile: { siteKey } },
  };
}

test("the form sends: delivery on, a Turnstile key and an address (the recipient wins over «Email επικοινωνίας»)", () => {
  const content = site({ enabled: true, siteKey: SITE_KEY, recipient: "forms@example.gr", contactEmail: "info@example.gr" });
  assert.deepEqual(formDeliveryStatus(content), { sends: true, email: "forms@example.gr", source: "recipient" });
  assert.equal(formDeliveryStatusSentence(formDeliveryStatus(content)), `Η φόρμα είναι ρυθμισμένη να στέλνει στο forms@example.gr. ${OPEN_POINT}`);
});

test("with no recipient the form sends to «Email επικοινωνίας»", () => {
  const content = site({ enabled: true, siteKey: SITE_KEY, contactEmail: "info@example.gr" });
  assert.deepEqual(formDeliveryStatus(content), { sends: true, email: "info@example.gr", source: "contact" });
  // L2: the line names where the address comes from, so a reader sees it is not a recipient typed here.
  assert.equal(formDeliveryStatusSentence(formDeliveryStatus(content)), `Η φόρμα είναι ρυθμισμένη να στέλνει στο «Email επικοινωνίας» (info@example.gr). ${OPEN_POINT}`);
});

test("reason 1: delivery switched off", () => {
  const status = formDeliveryStatus(site({ enabled: false, siteKey: SITE_KEY, contactEmail: "info@example.gr" }));
  assert.deepEqual(status, { sends: false, reason: "off" });
  assert.equal(formDeliveryStatusSentence(status), "Η φόρμα δεν στέλνει ακόμη: η αποστολή φορμών είναι απενεργοποιημένη.");
});

test("reason 2: no address (an empty recipient and no «Email επικοινωνίας»)", () => {
  const status = formDeliveryStatus(site({ enabled: true, siteKey: SITE_KEY, contactEmail: null }));
  assert.deepEqual(status, { sends: false, reason: "address" });
  assert.equal(formDeliveryStatusSentence(status), "Η φόρμα δεν στέλνει ακόμη: δεν έχει οριστεί έγκυρο email παραλαβής.");
});

test("M1: a typed recipient that is not a plain address is reason 2, and so is an empty recipient with an unusable «Email επικοινωνίας»", () => {
  const badRecipient = formDeliveryStatus(site({ enabled: true, siteKey: SITE_KEY, recipient: "abc", contactEmail: "info@example.gr" }));
  assert.deepEqual(badRecipient, { sends: false, reason: "address" });
  const badContact = formDeliveryStatus(site({ enabled: true, siteKey: SITE_KEY, contactEmail: "info at example" }));
  assert.deepEqual(badContact, { sends: false, reason: "address" });
  assert.equal(formDeliveryStatusSentence(badContact), "Η φόρμα δεν στέλνει ακόμη: δεν έχει οριστεί έγκυρο email παραλαβής.");
  // The publish refuses a space in an address: the line must not say the form sends there.
  assert.deepEqual(formDeliveryStatus(site({ enabled: true, siteKey: SITE_KEY, recipient: "a b@example.gr", contactEmail: "info@example.gr" })), { sends: false, reason: "address" });
});

test("reason 3: no spam check (the Turnstile key, said in plain words)", () => {
  for (const siteKey of [null, ""]) {
    const status = formDeliveryStatus(site({ enabled: true, siteKey, contactEmail: "info@example.gr" }));
    assert.deepEqual(status, { sends: false, reason: "spam-check" });
    assert.equal(formDeliveryStatusSentence(status), "Η φόρμα δεν στέλνει ακόμη: ο ιστότοπος δεν έχει ακόμη έλεγχο κατά των spam.");
  }
});

test("the first reason to fix is told: off before address before spam check", () => {
  assert.deepEqual(formDeliveryStatus(site({ enabled: false, siteKey: null, contactEmail: null })), { sends: false, reason: "off" });
  assert.deepEqual(formDeliveryStatus(site({ enabled: true, siteKey: null, contactEmail: null })), { sends: false, reason: "address" });
});

test("no vendor word in any status text", () => {
  const sentences = [
    formDeliveryStatusSentence({ sends: true, email: "a@b.gr", source: "recipient" }),
    formDeliveryStatusSentence({ sends: true, email: "a@b.gr", source: "contact" }),
    ...(["off", "address", "spam-check"] as const).map((reason) => formDeliveryStatusSentence({ sends: false, reason })),
  ];
  for (const sentence of sentences) assert.doesNotMatch(sentence, /Turnstile|Brevo|Routing|Cloudflare/i, sentence);
});

test("UXF2-B4-C: the sending sentence claims only what is configured, never that the form sends", () => {
  const sentence = formDeliveryStatusSentence({ sends: true, email: "a@b.gr", source: "recipient" });
  assert.match(sentence, /είναι ρυθμισμένη να στέλνει/);
  assert.match(sentence, /δοκιμαστικό μήνυμα/);
  assert.doesNotMatch(sentence, /^Η φόρμα στέλνει/);
});
