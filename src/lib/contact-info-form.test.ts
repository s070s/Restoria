import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, isValidElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ContactInfoForm, FullAddressNotice, SocialLinksForm } from "@/app/admin/content-forms";
import { fullAddressFrom } from "@/lib/address";
import { LocaleProvider } from "@/app/admin/locale-context";
import { editorLabels } from "@/lib/editor-labels.el";
import { withFormRecipient } from "@/lib/form-recipient";
import { parseContent, type Content } from "@/lib/schema";
import { SOCIAL_PLATFORMS } from "@/lib/socials";

/**
 * `ContactInfoForm` is a memoized function component that calls no hook, so — like `IdentityForm`
 * (`identity-form.test.ts`) and the section editors — its element tree can be read by calling the function
 * inside the memo, and the `onChange` of a widget in it called as the widget would call it. The mobile status
 * line is a component of its own, so what it says is read from the server-rendered markup.
 */
type Contact = Content["contact"];

// The fictional doctor example (both verticals carry a `contact`): its mobile is the reserved placeholder.
const CONTACT: Contact = parseContent(
  JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")),
).contact;

/** Every widget under `node` that has a `path`, in tree order. */
function widgets(node: ReactNode, found: Array<{ path: string; props: Record<string, unknown> }> = []) {
  if (Array.isArray(node)) {
    node.forEach((child) => widgets(child, found));
    return found;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return found;
  if (typeof node.props.path === "string") found.push({ path: node.props.path, props: node.props });
  widgets(node.props.children as ReactNode, found);
  return found;
}

/** The form for `contact`, with what its widgets write collected in `written`. */
function form(contact: Contact) {
  const written: Contact[] = [];
  const onChange = (next: Contact) => written.push(next);
  // The social fields are their own form (`SocialLinksForm`), which `ContactInfoForm` draws unless told not to.
  const all = [...widgets(ContactInfoForm.type({ value: contact, onChange })), ...widgets(SocialLinksForm.type({ value: contact, onChange }))];
  const paths = all.map((w) => w.path);
  const write = (path: string, next: unknown) => {
    const widget = all.find((w) => w.path === path);
    assert.ok(widget, `the contact form has no widget at ${path}`);
    (widget.props.onChange as (value: unknown) => void)(next);
  };
  return { written, paths, write };
}

/** The form as the server renders it, inside the editor's language context (the address parts are ΕΛ/EN fields). */
function renderForm(contact: Contact): string {
  const Provider = LocaleProvider as unknown as (props: { children?: ReactNode }) => ReturnType<typeof createElement>;
  return renderToStaticMarkup(createElement(Provider, null, createElement(ContactInfoForm, { value: contact, onChange: () => {} })));
}

/** The server-rendered form: what the status line under the mobile field says, and how it is styled. */
function statusLines(contact: Contact): Array<{ className: string; text: string }> {
  const markup = renderForm(contact);
  return [...markup.matchAll(/<p role="status" class="(save-status[^"]*)">([^<]*)<\/p>/g)].map((m) => ({ className: m[1], text: m[2] }));
}

test("the mobile field sits right after the landline, and the two app switches follow it only while a number is set", () => {
  const withNumber = form({ ...CONTACT, mobile: "6912345678" }).paths;
  assert.deepEqual(withNumber.slice(0, 5), [
    "contact.phone",
    "contact.mobile",
    "contact.mobileApps.whatsapp",
    "contact.mobileApps.viber",
    "contact.email",
  ]);
  const without = form({ ...CONTACT, mobile: null }).paths;
  assert.deepEqual(without.slice(0, 3), ["contact.phone", "contact.mobile", "contact.email"]);
  assert.ok(!without.some((path) => path.startsWith("contact.mobileApps.")), "no number, nothing to switch off");
  for (const path of [...withNumber, ...without]) assert.ok(path in editorLabels, `${path} has a Greek label`);
});

test("the mobile field writes null when emptied and the number as typed otherwise; a switch writes its own app and keeps the other", () => {
  const { written, write } = form({ ...CONTACT, mobile: "6912345678", mobileApps: { whatsapp: true, viber: true } });
  write("contact.mobile", null);
  write("contact.mobile", "+30 691 234 5678");
  write("contact.mobileApps.viber", false);
  write("contact.mobileApps.whatsapp", false);
  assert.equal(written[0].mobile, null, "emptied: null, which the schema accepts (an empty string does not)");
  assert.equal(written[1].mobile, "+30 691 234 5678", "stored as typed, like the landline");
  assert.deepEqual(written[2].mobileApps, { whatsapp: true, viber: false });
  assert.deepEqual(written[3].mobileApps, { whatsapp: false, viber: true });
  assert.deepEqual({ ...written[2], mobileApps: CONTACT.mobileApps }, { ...CONTACT, mobile: "6912345678" }, "nothing else moved");
});

test("the mobile field is a phone input, as the landline is", () => {
  const { paths } = form(CONTACT);
  assert.ok(paths.includes("contact.mobile"));
  const markup = renderForm({ ...CONTACT, mobile: "6912345678" });
  // The input that shows the number: type=tel, holding exactly what is stored.
  assert.match(markup, /<input[^>]*type="tel"[^>]*value="6912345678"/);
});

test("the status line under the field: amber for the demo placeholder, green for a usable number, red when Save would fail, absent when empty", () => {
  const placeholder = statusLines({ ...CONTACT, mobile: "+44 7700 900123" });
  assert.equal(placeholder.length, 1);
  assert.equal(placeholder[0].className, "save-status save-status-warn");
  assert.match(placeholder[0].text, /^Δοκιμαστικός αριθμός/);

  const usable = statusLines({ ...CONTACT, mobile: "6912345678" });
  assert.deepEqual(usable, [{ className: "save-status save-status-ok", text: "Θα εμφανιστούν κουμπιά: WhatsApp, Viber." }]);
  assert.equal(
    statusLines({ ...CONTACT, mobile: "6912345678", mobileApps: { whatsapp: true, viber: false } })[0].text,
    "Θα εμφανιστούν κουμπιά: WhatsApp.",
    "it follows the switches",
  );

  const wrong = statusLines({ ...CONTACT, mobile: "210 123 4567" });
  assert.equal(wrong[0].className, "save-status save-status-error");
  assert.match(wrong[0].text, /αποθήκευση θα αποτύχει/);

  assert.deepEqual(statusLines({ ...CONTACT, mobile: null }), [], "an empty field is the normal no-buttons state: nothing said");
});

test("the social fields are one per platform of the footer's list, in its order, and an emptied one writes null", () => {
  const { paths, written, write } = form(CONTACT);
  const socialPaths = paths.filter((path) => path.startsWith("contact.socials."));
  assert.deepEqual(
    socialPaths,
    SOCIAL_PLATFORMS.map(({ key }) => `contact.socials.${key}`),
  );
  assert.deepEqual(
    SOCIAL_PLATFORMS.map(({ key }) => key),
    ["linkedin", "instagram", "facebook", "tiktok", "youtube", "x", "threads", "pinterest"],
  );
  for (const path of socialPaths) assert.ok(path in editorLabels, `${path} has a Greek label`);

  // Every platform, not only the three the form used to hand-write: emptied is null, typed is kept, the rest stays.
  for (const { key } of SOCIAL_PLATFORMS) {
    written.length = 0;
    write(`contact.socials.${key}`, null);
    write(`contact.socials.${key}`, "https://example.gr/profile");
    assert.equal(written[0].socials[key], null, `${key}: emptied writes null`);
    assert.equal(written[1].socials[key], "https://example.gr/profile", key);
    assert.deepEqual(
      { ...written[1].socials, [key]: CONTACT.socials[key] },
      CONTACT.socials,
      `${key}: the other platforms are untouched`,
    );
  }
});

test("street, area and city are ΕΛ/EN fields: the Greek part and its English spelling, an emptied English one removed", () => {
  const greekOnly: Contact = {
    ...CONTACT,
    address: { street: "Οδός 1", zip: "54600", area: "Κέντρο", city: "Θεσσαλονίκη", full: "Οδός 1, Κέντρο, 54600 Θεσσαλονίκη" },
  };
  const { written, write } = form(greekOnly);
  write("contact.address.city", { el: "Θεσσαλονίκη", en: "Thessaloniki" });
  write("contact.address.street", { el: "Οδός 2", en: "" });
  assert.equal(written[0].address.city, "Θεσσαλονίκη");
  assert.equal(written[0].address.cityEn, "Thessaloniki");
  assert.deepEqual(written[1].address, { ...greekOnly.address, street: "Οδός 2" }, "no English typed: no new key, so it saves as before");

  const { written: cleared, write: clear } = form({ ...greekOnly, address: { ...greekOnly.address, areaEn: "Kentro" } });
  clear("contact.address.area", { el: "Κέντρο", en: "  " });
  assert.ok(!("areaEn" in cleared[0].address), "an emptied English part is removed");

  // The EN tab of an address part with no English carries the usual missing-language dot.
  assert.ok(renderForm(greekOnly).includes('class="locale-dot"'));
});

test("UX-027: the contact form draws the social fields unless it is told not to (the settings sheet keeps them in «Διαδίκτυο»)", () => {
  const Provider = LocaleProvider as unknown as (props: { children?: ReactNode }) => ReturnType<typeof createElement>;
  const drawn = (showSocials?: boolean) => renderToStaticMarkup(createElement(Provider, null, createElement(ContactInfoForm, { value: CONTACT, onChange: () => undefined, ...(showSocials === undefined ? {} : { showSocials }) })));
  assert.match(drawn(), /Σύνδεσμος LinkedIn/, "a section's data form shows them");
  assert.match(drawn(true), /Σύνδεσμος LinkedIn/);
  assert.doesNotMatch(drawn(false), /Σύνδεσμος LinkedIn/);
  assert.match(drawn(false), /Τηλέφωνο/, "the rest of the form is there");
});

// UXF-34 (R-065): «Παραλήπτης φόρμας» moved out of the contact card into «Φόρμα επικοινωνίας» in the Φόρμες card, next to
// the switch and the status line (`forms-tab.test.ts`); the contact form no longer draws it, whatever it is given.
test("UXF-34: the contact form draws no «Παραλήπτης φόρμας» (it sits in the Φόρμες card); the field keeps its label", () => {
  const paths = widgets(ContactInfoForm.type({ value: CONTACT, onChange: () => {} })).map((w) => w.path);
  assert.ok(!paths.includes("integrations.formDelivery.recipient"));
  assert.equal(editorLabels["integrations.formDelivery.recipient"].label, "Παραλήπτης φόρμας");
});

/** The «Διαφέρει από τα μέρη…» notice element of the form's tree, or null (it is a component of its own: not rendered by the walk). */
function addressNotice(node: ReactNode): { props: Record<string, unknown> } | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = addressNotice(child);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (node.type === FullAddressNotice) return node;
  return addressNotice(node.props.children as ReactNode);
}

test("UXF-33 (UX-006): a stored whole address that differs from the parts says so and offers «Χρήση των μερών», which empties it", () => {
  const differing: Contact = { ...CONTACT, address: { ...CONTACT.address, full: "Άλλη οδός 9, Αττική" } };
  const written: Contact[] = [];
  const notice = addressNotice(ContactInfoForm.type({ value: differing, onChange: (next) => written.push(next) }));
  assert.ok(notice, "a differing line gets the notice");
  const html = renderToStaticMarkup(createElement(FullAddressNotice, notice.props as ComponentProps<typeof FullAddressNotice>));
  assert.match(html, /Διαφέρει από τα μέρη της διεύθυνσης\./);
  assert.match(html, />Χρήση των μερών<\/button>/);
  (notice.props.onUseParts as () => void)();
  assert.equal(written.length, 1);
  assert.equal(written[0].address.full, "", "an empty whole line follows the parts");
  assert.equal(written[0].address.street, differing.address.street, "the parts stay as they are");
  // The line the parts make, or none, differs from nothing: no notice.
  assert.equal(addressNotice(ContactInfoForm.type({ value: { ...CONTACT, address: { ...CONTACT.address, full: "" } }, onChange: () => {} })), null);
  assert.equal(addressNotice(ContactInfoForm.type({ value: { ...CONTACT, address: { ...CONTACT.address, full: fullAddressFrom(CONTACT.address) } }, onChange: () => {} })), null);
});

test("RS-UX-FIX-06: withFormRecipient stores the text typed and removes the key when it is emptied, leaving the rest of formDelivery", () => {
  const document = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
  const typed = withFormRecipient(document, "forms@iatreio.gr");
  assert.equal(typed.integrations.formDelivery.recipient, "forms@iatreio.gr");
  assert.equal(typed.integrations.formDelivery.enabled, document.integrations.formDelivery.enabled);
  const emptied = withFormRecipient(typed, "");
  assert.equal("recipient" in emptied.integrations.formDelivery, false);
  assert.deepEqual(emptied.integrations, document.integrations);
  assert.equal(parseContent(JSON.parse(JSON.stringify(emptied))).integrations.formDelivery.recipient, undefined, "the document with the key removed still loads");
});
