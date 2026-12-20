import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DefinitionForm, describedByIds } from "@/components/shared/definition-form";
import { EditorSurfaceProvider } from "@/components/shared/editor-surface";
import { PREVIEW_SURFACE } from "@/lib/test-fixtures/preview-surface";
import { buildSubmissionSchema, createTypedKeys, maxCharsFor, submissionResolver } from "@/lib/form-submission-schema";
import type { FormDefinition, FormField } from "@/lib/schema";
import { formErrorMessageKey, noticeShowsContact, type FormErrorTexts } from "@/lib/submit";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";

/**
 * `DefinitionForm` is a client component and this repo has no browser test
 * runner, so what can be proved here is what the server renders — which is
 * most of what matters for the inert mode (a form that is switched off must
 * be switched off in the HTML, before any script runs) and for how every field
 * type and the consent wording come out. The behaviour that needs a browser
 * (validation messages, the submit flow) is the verification pass's browser
 * check; its pure halves are `form-submission-schema.test.ts`.
 */
const IntlProvider = NextIntlClientProvider as unknown as (
  props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode },
) => ReactElement;

function html(node: ReactElement, locale: "el" | "en" = "el"): string {
  return renderToStaticMarkup(
    createElement(IntlProvider, { locale, messages: locale === "en" ? enMessages : elMessages, timeZone: "Europe/Athens" }, node),
  );
}

function field(id: string, type: FormField["type"], el: string, en: string, extra: Partial<FormField> = {}): FormField {
  return { id, type, label: { el, en }, required: false, placeholder: null, hint: null, options: [], ...extra };
}

/** One field of each type, the way a doctor's contact form would use them. */
const DEFINITION: FormDefinition = {
  id: "contact",
  name: { el: "Φόρμα επικοινωνίας", en: "Contact form" },
  submitLabel: { el: "Αποστολή μηνύματος", en: "Send message" },
  successMessage: null,
  fields: [
    field("name", "text", "Ονοματεπώνυμο", "Full name", { required: true }),
    field("email", "email", "Email", "Email", { required: true, placeholder: { el: "onoma@example.gr", en: "name@example.com" } }),
    field("phone", "phone", "Τηλέφωνο (προαιρετικό)", "Phone (optional)"),
    field("topic", "dropdown", "Θέμα", "Topic", {
      required: true,
      options: [
        { id: "appointment", label: { el: "Ραντεβού", en: "Appointment" } },
        { id: "general", label: { el: "Γενική ερώτηση", en: "General question" } },
      ],
    }),
    field("message", "message", "Μήνυμα", "Message", {
      required: true,
      placeholder: { el: "Για ραντεβού ή γενικές ερωτήσεις.", en: "For appointments or general questions." },
    }),
    field("date", "date", "Ημερομηνία", "Date"),
    field("attachment", "file", "Αρχείο", "File"),
    field("consent", "checkbox", "Συναινώ στην επεξεργασία των στοιχείων μου.", "I consent to my details being processed.", { required: true }),
  ],
};

function render(props: Partial<ComponentProps<typeof DefinitionForm>> = {}, locale: "el" | "en" = "el"): string {
  return html(
    createElement(DefinitionForm, {
      errorTexts: locale === "en" ? enMessages.formErrors : ERROR_TEXTS,
      definition: DEFINITION,
      locale,
      turnstileSiteKey: SITE_KEY,
      deliveryEnabled: true,
      ...props,
    }),
    locale,
  );
}

/** What the server parent hands the form (`useFormErrorTexts`): the catalogue's own words, since the required marker and the contact lines reach the markup (UXF-09). */
const ERROR_TEXTS: FormErrorTexts = elMessages.formErrors;

/** A Turnstile site key: a form with delivery on is live only with one (ENGINE-05). */
const SITE_KEY = "0x4AAAAAAA-site-key";
const TURNSTILE_CONTAINER = /<div id="[^"]+"><\/div>/;
const PRIVACY_LINK = /<a [^>]*href="[^"]*\/privacy"[^>]*>Πολιτική Απορρήτου<span class="sr-only"> [^<]+<\/span><\/a>/;

test("the same form twice on one page: every field id, label and error link is its own (plan 53 CODE-007)", () => {
  const form = () => createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: DEFINITION, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true });
  const out = html(createElement("div", null, form(), form()));
  const ids = [...out.matchAll(/ id="([^"]*-contact-name)"/g)].map((match) => match[1]);
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);
  for (const id of ids) assert.ok(out.includes(` for="${id}"`), id);
});

test("with «Εύκολη χρήση» the consent line is one 48 px label around a 28 px box, never ticked beforehand (RS-UI-C01)", () => {
  const out = render({ easyUse: true });
  const row = out.match(/<label for="([^"]*-consent)" class="flex min-h-12 [^"]*"><input type="checkbox"([^>]*)\/><span[^>]*>([\s\S]*?)<\/label>/);
  assert.ok(row, "one label holds the box and its words");
  assert.match(row[2], /size-7 [^"]*focus-visible:outline-3/);
  assert.ok(!row[2].includes("checked"));
  assert.match(row[3], PRIVACY_LINK);
  assert.ok(!render().includes("size-7"));
});

test("a send with mistakes lists them at the top, with the same words as each field's own message (RS-UI-C07)", () => {
  const source = readFileSync("src/components/shared/definition-form.tsx", "utf8").replace(/\r/g, "");
  assert.ok(source.includes("handleSubmit(onSubmit, loadSummary)"));
  assert.ok(source.includes('const loadSummary = () => void import("./form-error-summary").then(setSummary);'));
  assert.ok(!/^import [^\n]*(form-error-summary|form-fix-text)/m.test(source), "the list's code loads only after a send with mistakes");
  assert.match(source, /aria-busy=\{isSubmitting \|\| undefined\}>\n\s+\{summary \? \(\n\s+<summary\.SendErrors /, "first in the form");
  assert.ok(source.includes("run={submitCount}") && source.includes("textOf={errorText}") && source.includes("{errorText(field, code)}"));
  assert.ok(!render().includes("Ελέγξτε τα παρακάτω"), "no list before a send");
});

test("every field type renders as its own control, labelled and named by the form's own keys", () => {
  const out = render();
  assert.match(out, /<label[^>]*for="[^"]*-contact-name"[^>]*>Ονοματεπώνυμο<span[^>]*> \(υποχρεωτικό\)<\/span><\/label>/);
  assert.match(out, /<input type="text"[^>]*id="[^"]*-contact-name"/);
  assert.match(out, /<input type="email"[^>]*placeholder="onoma@example\.gr"[^>]*id="[^"]*-contact-email"/);
  assert.match(out, /<input type="tel"[^>]*id="[^"]*-contact-phone"/);
  assert.match(out, /<textarea[^>]*placeholder="Για ραντεβού ή γενικές ερωτήσεις\."[^>]*id="[^"]*-contact-message"/);
  assert.match(out, /<select[^>]*id="[^"]*-contact-topic"/);
  assert.match(out, /<input type="date"[^>]*id="[^"]*-contact-date"/);
  assert.match(out, /<input type="file"[^>]*id="[^"]*-contact-attachment"/);
  assert.match(out, /<input type="checkbox"[^>]*id="[^"]*-contact-consent"/);
  // react-hook-form's names are the positional keys, never the (free-text) field ids.
  assert.match(out, /name="f0"/);
  assert.match(out, /name="f7"/);
  assert.doesNotMatch(out, /name="name"/);
  // No control has a maxlength: the caps are the schema's, which says so instead of cutting a paste silently (AUD-05-b-002).
  assert.doesNotMatch(out, /maxlength/i);
  // The definition's own submit label, not a fixed string.
  assert.match(out, /<button[^>]*type="submit"[^>]*>Αποστολή μηνύματος<\/button>/);
});

test("a phone opens the fitting keyboard, and names and e-mail addresses are not spell-checked (RS-UI-C06)", () => {
  const out = render();
  const input = (pattern: RegExp) => out.match(pattern)?.[0] ?? "";
  const email = input(/<input type="email"[^>]*>/);
  assert.match(email, /inputMode="email"/);
  assert.match(email, /spellCheck="false"/);
  assert.match(input(/<input type="tel"[^>]*>/), /inputMode="tel"/);
  assert.match(input(/<input type="text"[^>]*-contact-name"[^>]*>/), /spellCheck="false"/);
  assert.equal((out.match(/spellCheck="false"/g) ?? []).length, 2, "no other field loses its spell check");
  const newsletter = readFileSync("src/components/shared/newsletter-form-fields.tsx", "utf8").replace(/\r/g, "");
  assert.match(newsletter, /autoComplete="email"\n\s+inputMode="email"\n\s+spellCheck=\{false\}/);
});

test("only the name field asks the browser to fill the visitor's name (autocomplete=name, plan 39 A25)", () => {
  const out = render();
  assert.match(out, /<input type="text"[^>]*autoComplete="name"[^>]*id="[^"]*-contact-name"/);
  assert.equal((out.match(/autoComplete="name"/g) ?? []).length, 1);
  const other = { ...DEFINITION, fields: [field("city", "text", "Πόλη", "City")] };
  assert.doesNotMatch(render({ definition: other }), /autoComplete="name"/);
});

test("a dropdown lists its options by label with the id as the value, behind a placeholder option", () => {
  const out = render();
  assert.match(out, /<option value="appointment">Ραντεβού<\/option>/);
  assert.match(out, /<option value="general">Γενική ερώτηση<\/option>/);
  // Required: the empty first option cannot be picked again once a choice is made.
  assert.match(out, /<option value="" disabled="">Επιλέξτε<\/option>/);

  const optional = html(
    createElement(DefinitionForm, {
      errorTexts: ERROR_TEXTS,
      definition: { ...DEFINITION, fields: [{ ...DEFINITION.fields[3], required: false, placeholder: { el: "Διαλέξτε θέμα", en: "Pick a topic" } }] },
      locale: "el",
      turnstileSiteKey: SITE_KEY,
      deliveryEnabled: true,
    }),
  );
  assert.match(optional, /<option value="">Διαλέξτε θέμα<\/option>/, "optional: the empty option stays selectable, worded by the field's placeholder");
});

test("delivery on: the fields are live and no notice is shown (the button waits for the scripts: UXF-09 re-review R2, below)", () => {
  const out = render();
  assert.doesNotMatch(out, /<fieldset[^>]*\sdisabled=""/);
  assert.doesNotMatch(out, /role="status"/);
  assert.doesNotMatch(out, /θα ενεργοποιηθεί σύντομα/);
});

/** A form that cannot send draws no form at all (UXF-09): no fields, no button, no widget. */
function assertNoForm(out: string, label: string) {
  assert.doesNotMatch(out, /<form|<fieldset|<input|<textarea|<select|<button/, `${label}: no dead form`);
  assert.doesNotMatch(out, TURNSTILE_CONTAINER, `${label}: no widget`);
}

test("delivery off: only the notice, no dead form, and no Turnstile widget even with a site key (UXF-09)", () => {
  const out = render({ deliveryEnabled: false, turnstileSiteKey: "0x4AAAAAAA-site-key" });
  assert.match(out, /<p role="status"[^>]*>Η φόρμα θα ενεργοποιηθεί σύντομα\.<\/p>/);
  assertNoForm(out, "delivery off");
  assert.doesNotMatch(out, /καλέστε μας ή στείλτε email|mailto:|tel:/, "no promise of an address or number that may not exist");
  assert.doesNotMatch(out, /challenges\.cloudflare\.com/);

  // The same form with delivery on and a key does mount it.
  assert.match(render({ deliveryEnabled: true, turnstileSiteKey: "0x4AAAAAAA-site-key" }), TURNSTILE_CONTAINER);
  // ...and with no key there is nothing to mount, on or off.
  assert.doesNotMatch(render({ deliveryEnabled: true, turnstileSiteKey: null }), TURNSTILE_CONTAINER);
});

test("delivery on but no Turnstile site key (ENGINE-05): the form is as inert as with delivery off — the notice, disabled fields and button", () => {
  for (const turnstileSiteKey of [null, ""]) {
    const out = render({ deliveryEnabled: true, turnstileSiteKey });
    assert.match(out, /<p role="status"[^>]*>Η φόρμα θα ενεργοποιηθεί σύντομα\.<\/p>/, String(turnstileSiteKey));
    assertNoForm(out, String(turnstileSiteKey));
  }
  // The content-driven notice is the one shown, as with delivery off.
  assert.match(render({ deliveryEnabled: true, turnstileSiteKey: null, disabledNotice: "Η φόρμα ανοίγει με το νέο domain." }), /role="status"[^>]*>Η φόρμα ανοίγει με το νέο domain\.<\/p>/);
  assert.match(render({ deliveryEnabled: true, turnstileSiteKey: null }, "en"), /This form will be enabled soon\./);
});

test("a file input asks the browser for the types the Worker accepts (ENGINE-04)", () => {
  const out = render();
  assert.match(out, /<input type="file"[^>]*accept="\.pdf,\.png,\.jpg,\.jpeg,\.webp,\.gif,\.docx"/);
});

test("the inert notice is content-driven when the section supplies one, and follows the locale otherwise", () => {
  assert.match(render({ deliveryEnabled: false, disabledNotice: "Η φόρμα ανοίγει με το νέο domain." }), /role="status"[^>]*>Η φόρμα ανοίγει με το νέο domain\.<\/p>/);
  assert.doesNotMatch(render({ deliveryEnabled: false, disabledNotice: "Η φόρμα ανοίγει με το νέο domain." }), /θα ενεργοποιηθεί σύντομα/);
  assert.match(render({ deliveryEnabled: false }, "en"), /This form will be enabled soon\./);
});

test("delivery off: the e-mail and phone lines show only the contact details that exist, as links (UXF-09)", () => {
  const both = render({ deliveryEnabled: false, contactEmail: "info@example.gr", contactPhone: "+30 210 1234567" });
  assert.match(both, /Γράψτε μας στο <a href="mailto:info@example\.gr"[^>]*>info@example\.gr<\/a>/);
  assert.match(both, /Καλέστε μας στο <a href="tel:\+302101234567"[^>]*>\+30 210 1234567<\/a>/);
  assertNoForm(both, "with contact lines");

  const emailOnly = render({ deliveryEnabled: false, contactEmail: "info@example.gr", contactPhone: null });
  assert.match(emailOnly, /mailto:info@example\.gr/);
  assert.doesNotMatch(emailOnly, /tel:|Καλέστε μας/);

  const phoneOnly = render({ deliveryEnabled: false, contactPhone: "2101234567" }, "en");
  assert.match(phoneOnly, /Call us on <a href="tel:2101234567"/);
  assert.doesNotMatch(phoneOnly, /mailto:|Email us at/);

  assert.doesNotMatch(render({ deliveryEnabled: false }), /mailto:|tel:|Καλέστε μας|Γράψτε μας/, "nothing known: no line at all");
  // A live form shows the lines only in its noscript line (visitors without scripts), never as visible text.
  const live = render({ contactEmail: "info@example.gr", contactPhone: "2101234567" });
  assert.doesNotMatch(live.replace(/<noscript>.*?<\/noscript>/, ""), /mailto:|tel:/);
});

test("required fields say so in their label, optional ones and the consent checkbox do not (UXF-09)", () => {
  const out = render();
  for (const id of ["name", "email", "topic", "message"]) {
    assert.match(out, new RegExp(`<label[^>]*for="[^"]*-contact-${id}"[^>]*>[^<]*<span[^>]*> \\(υποχρεωτικό\\)</span></label>`), id);
  }
  assert.doesNotMatch(out, /<label[^>]*for="[^"]*-contact-phone"[^>]*>[^<]*<span/);
  assert.doesNotMatch(out, /<label[^>]*for="[^"]*-contact-date"[^>]*>[^<]*<span/);
  assert.equal(out.split("(υποχρεωτικό)").length - 1, 4, "four required fields carry the marker, the consent checkbox is its own act");
  assert.equal(render({}, "en").split("(required)").length - 1, 4);
});

test("sending, slow check, success panel and error size follow the spec (UXF-09)", () => {
  // The state after a click cannot be rendered on the server; these are the pieces of the markup that carry the spec.
  const source = readFileSync("src/components/shared/definition-form.tsx", "utf8");
  assert.ok(source.includes("errorTexts.sending"), "the button says «Αποστολή…» while the send waits behind it");
  assert.ok(source.includes('refusalText("turnstileSlow")'), "after 8 s the slow-check text, not the failed one");
  assert.match(source, /<p id={errorId} role="alert" className="text-sm text-destructive">/, "field errors are 0.875 rem and read out when they appear after a blur");
  assert.ok(source.includes("text-base"), "the success panel text is 1 rem");
  assert.ok(source.includes("CircleCheck"), "the success panel has an icon");
  assert.match(source, /aria-disabled={isSubmitting || undefined}/, "the button keeps keyboard focus while sending");
});

test("a field counts as typed in once anything was entered, even if it was erased again (UXF-09 review)", () => {
  const typed = createTypedKeys();
  assert.equal(typed.wasTyped("f0"), false, "tabbed through: no error");
  typed.markTyped("f0");
  assert.equal(typed.wasTyped("f0"), true, "typed and erased: still checked when left");
  assert.equal(typed.wasTyped("f1"), false);
  typed.reset();
  assert.equal(typed.wasTyped("f0"), false, "a sent form starts clean");
});

test("the editor preview keeps drawing the form greyed out while sending is off; the public site shows only the notice (UXF-09 review)", () => {
  const preview = (props: Partial<ComponentProps<typeof DefinitionForm>>) =>
    html(
      createElement(
        EditorSurfaceProvider,
        { value: PREVIEW_SURFACE },
        createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: DEFINITION, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: false, ...props }),
      ),
    );
  const editor = preview({ contactPhone: "2101234567" });
  assert.match(editor, /θα ενεργοποιηθεί σύντομα/, "the notice is there");
  assert.match(editor, /<fieldset[^>]*\sdisabled=""/, "the fields are drawn, inert");
  assert.match(editor, /<button[^>]*\sdisabled=""[^>]*>Αποστολή μηνύματος/, "and so is the button");
  assert.match(editor, /<label[^>]*>Ονοματεπώνυμο/);
  // Delivery on but no Turnstile key is just as inert.
  assert.match(preview({ deliveryEnabled: true, turnstileSiteKey: null }), /<fieldset[^>]*\sdisabled=""/);
  // A live preview is not greyed out.
  assert.doesNotMatch(preview({ deliveryEnabled: true }), /<fieldset[^>]*\sdisabled/);
  assertNoForm(render({ deliveryEnabled: false }), "the public site");
});

test("without JavaScript a native send never puts the visitor's details in the address: method post, and a noscript line with the contact details (UXF-09 review)", () => {
  assert.match(render(), /<form[^>]*\smethod="post"/);
  const withContacts = render({ contactEmail: "info@example.gr", contactPhone: "2101234567" });
  const noscript = withContacts.match(/<noscript>(.*?)<\/noscript>/)?.[1] ?? "";
  assert.match(noscript, /tel:2101234567/);
  assert.match(noscript, /mailto:info@example\.gr/);
  assert.match(noscript, /^<p class="text-sm">Η φόρμα δεν λειτουργεί όταν το πρόγραμμα περιήγησης έχει απενεργοποιημένα τα σενάρια \(JavaScript\)\. Επικοινωνήστε μαζί μας:<\/p>/, "the line says why, then the contact lines");
  assert.match(render({ contactPhone: "2101234567" }, "en"), /<noscript><p class="text-sm">The form does not work while your browser has scripts \(JavaScript\) turned off\. Contact us:<\/p>/);
  assert.ok(withContacts.indexOf("<noscript>") < withContacts.indexOf("<form"), "the line sits above the form, where it is read first");
  assert.doesNotMatch(render(), /<noscript/, "no contact details: no empty line");
});

test("the send button is disabled in the server HTML, so without JavaScript nothing can be sent, not even with Enter (UXF-09 re-review R2)", () => {
  const button = render().match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? "";
  assert.match(button, /\sdisabled=""/);
  assert.match(readFileSync("src/components/shared/definition-form.tsx", "utf8"), /disabled={!live \|\| !hydrated}/);
});

test("a field error is a role=alert node, announced when it is inserted after a blur (UXF-09 re-review R3)", () => {
  const source = readFileSync("src/components/shared/definition-form.tsx", "utf8");
  assert.match(source, /<p id={errorId} role="alert" className="text-sm text-destructive">/);
  assert.doesNotMatch(source, /aria-live/);
});

test("a required checkbox takes the consent wording as its own label, followed by the Privacy Policy link — once", () => {
  const out = render({ consentText: "Τα στοιχεία σας χρησιμοποιούνται μόνο για να απαντηθεί το μήνυμά σας." });
  assert.equal(out.split("Τα στοιχεία σας χρησιμοποιούνται μόνο").length - 1, 1, "the wording appears once, not as a notice beside a second act");
  assert.match(out, /<label[^>]*for="[^"]*-contact-consent"[^>]*><span>Τα στοιχεία σας χρησιμοποιούνται μόνο για να απαντηθεί το μήνυμά σας\. <a /);
  assert.match(out, PRIVACY_LINK);
  // The definition's own checkbox wording is replaced by it, not printed alongside.
  assert.doesNotMatch(out, /Συναινώ στην επεξεργασία των στοιχείων μου\./);
  assert.equal(out.match(/\/privacy"/g)?.length, 1);
});

test("with no consent wording a required checkbox keeps its own label, still followed by the Privacy Policy link", () => {
  const out = render();
  assert.match(out, /<label[^>]*for="[^"]*-contact-consent"[^>]*><span>Συναινώ στην επεξεργασία των στοιχείων μου\. <a /);
  assert.match(out, PRIVACY_LINK);
});

test("a form with no required checkbox shows the consent wording as a notice above the button, with the link", () => {
  const noCheckbox: FormDefinition = { ...DEFINITION, fields: DEFINITION.fields.filter((f) => f.type !== "checkbox") };
  const out = html(
    createElement(DefinitionForm, {
      errorTexts: ERROR_TEXTS,
      definition: noCheckbox,
      locale: "el",
      turnstileSiteKey: SITE_KEY,
      deliveryEnabled: true,
      consentText: "Τα στοιχεία σας χρησιμοποιούνται μόνο για να απαντηθεί το μήνυμά σας.",
    }),
  );
  assert.match(out, /<p class="[^"]*text-xs[^"]*">Τα στοιχεία σας χρησιμοποιούνται μόνο για να απαντηθεί το μήνυμά σας\. <a /);
  assert.match(out, PRIVACY_LINK);
  assert.ok(out.indexOf("Τα στοιχεία σας") < out.indexOf('type="submit"'), "the notice sits above the button");

  // Without wording and without a checkbox the form still says why it asks and links the privacy page (AUD-16-b-003).
  const bare = html(createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: noCheckbox, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }));
  assert.match(bare, /<p class="[^"]*text-xs[^"]*">Τα στοιχεία σας χρησιμοποιούνται μόνο για να απαντηθεί το μήνυμά σας\. <a /);
  assert.match(bare, PRIVACY_LINK);
  assert.ok(bare.indexOf("Τα στοιχεία σας") < bare.indexOf('type="submit"'), "the notice sits above the button");
  const bareEn = html(
    createElement(DefinitionForm, { errorTexts: enMessages.formErrors, definition: noCheckbox, locale: "en", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }),
    "en",
  );
  assert.match(bareEn, /<p class="[^"]*text-xs[^"]*">Your details are used only to answer your message\. <a [^>]*href="[^"]*\/en\/privacy"/);

  // A form with no fields draws no notice.
  const empty = html(createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: { ...DEFINITION, fields: [] }, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }));
  assert.doesNotMatch(empty, /\/privacy"/);
});

test("an optional checkbox is an ordinary checkbox: its own label, no consent treatment, no link", () => {
  const out = html(
    createElement(DefinitionForm, {
      errorTexts: ERROR_TEXTS,
      definition: { ...DEFINITION, fields: [field("news", "checkbox", "Θέλω να λαμβάνω νέα", "Keep me posted")] },
      locale: "el",
      turnstileSiteKey: SITE_KEY,
      deliveryEnabled: true,
      consentText: "Ένα κείμενο συγκατάθεσης.",
    }),
  );
  assert.match(out, /<label[^>]*for="[^"]*-contact-news"[^>]*><span>Θέλω να λαμβάνω νέα<\/span><\/label>/);
  // The wording has no checkbox to be the label of, so it stands as the notice.
  assert.match(out, /Ένα κείμενο συγκατάθεσης\. <a /);
});

test("labels, placeholders, options and the submit label follow the page's locale", () => {
  const out = render({}, "en");
  assert.match(out, /<label[^>]*for="[^"]*-contact-name"[^>]*>Full name<span[^>]*> \(required\)<\/span><\/label>/);
  assert.match(out, /placeholder="name@example\.com"/);
  assert.match(out, /<option value="general">General question<\/option>/);
  assert.match(out, /<option value="" disabled="">Select an option<\/option>/);
  assert.match(out, />Send message<\/button>/);
  assert.match(out, /Privacy Policy<span class="sr-only"> \(opens in a new tab\)<\/span><\/a>/);
});

test("a definition's field ids are free text: dots, bare numbers and spaces do not leak into the form's own names", () => {
  const odd: FormDefinition = {
    ...DEFINITION,
    fields: [field("a.b", "text", "Πρώτο", "First"), field("1", "text", "Δεύτερο", "Second"), field("my field", "message", "Τρίτο", "Third")],
  };
  const out = html(createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: odd, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }));
  assert.match(out, /name="f0"/);
  assert.match(out, /name="f1"/);
  assert.match(out, /name="f2"/);
  assert.doesNotMatch(out, /name="a\.b"|name="1"|name="my field"/);
  // The DOM ids keep the authored ids, so a label still points at its control.
  assert.match(out, /<label[^>]*for="[^"]*-contact-a\.b"[^>]*>Πρώτο<\/label>/);
  assert.match(out, /id="[^"]*-contact-a\.b"/);
});

test("a form with no fields still renders its button and never throws", () => {
  const out = html(createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: { ...DEFINITION, fields: [], submitLabel: null }, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }));
  assert.match(out, /<button[^>]*type="submit"[^>]*>Αποστολή<\/button>/, "the neutral default label when the definition names none");
});

test("the answer to a send stays written under the form, not only in a toast that vanishes (SITE-010)", () => {
  const source = readFileSync("src/components/shared/definition-form.tsx", "utf8");
  assert.equal(source.match(/toast\.(success|error)\(/g)?.length, 2, "every answer goes through report()");
  assert.ok(source.includes("setNotice({ kind, text, withContact })"));
  assert.ok(source.includes('role={notice.kind === "error" ? "alert" : "status"}'));
  const out = html(createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: DEFINITION, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }));
  assert.doesNotMatch(out, /role="alert"/, "before a try the form draws no answer line");
});

test("a field's hint is a visible paragraph under its label, and the control points to it (UXF2-B6-A, B6-05)", () => {
  const hinted: FormDefinition = {
    ...DEFINITION,
    fields: [
      field("message", "message", "Μήνυμα", "Message", {
        required: true,
        hint: { el: "Μην περιγράφετε ιατρικά συμπτώματα εδώ.", en: "Please do not describe medical symptoms here." },
      }),
      field("name", "text", "Ονοματεπώνυμο", "Full name"),
    ],
  };
  const out = html(createElement(DefinitionForm, { errorTexts: ERROR_TEXTS, definition: hinted, locale: "el", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }));
  const hint = out.match(/<p id="([^"]+-hint)" class="text-sm text-muted-foreground">Μην περιγράφετε ιατρικά συμπτώματα εδώ\.<\/p>/);
  assert.ok(hint, "the hint paragraph is drawn");
  assert.match(out, new RegExp(`<textarea[^>]*aria-describedby="${hint[1]}"`));
  assert.ok(out.indexOf("Μήνυμα") < out.indexOf(hint[0]) && out.indexOf(hint[0]) < out.indexOf("<textarea"), "label, then hint, then control");
  // A field with no hint draws no paragraph and no description.
  assert.equal((out.match(/-hint"/g) ?? []).length, 2, "one id on the paragraph and one in aria-describedby, none for the other field");
  const english = html(createElement(DefinitionForm, { errorTexts: enMessages.formErrors, definition: hinted, locale: "en", turnstileSiteKey: SITE_KEY, deliveryEnabled: true }), "en");
  assert.match(english, />Please do not describe medical symptoms here\.<\/p>/);
});

test("aria-describedby lists the hint and, while the field is invalid, the error too (UXF2-B6-A, B6-05)", () => {
  assert.equal(describedByIds("f-hint", "f-error", false, true), "f-hint");
  assert.equal(describedByIds("f-hint", "f-error", true, true), "f-hint f-error");
  assert.equal(describedByIds("f-hint", "f-error", true, false), "f-error");
  assert.equal(describedByIds("f-hint", "f-error", false, false), undefined);
});

test("every text control is 44 px tall and the checkbox is 24 px (UXF2-B6-A, B6-10)", () => {
  const out = render();
  const controls = [...out.matchAll(/<(?:input|select)\b[^>]*>/g)].map((match) => match[0]).filter((tag) => !tag.includes('type="checkbox"'));
  assert.equal(controls.length, 6, "name, email, phone, dropdown, date, file");
  for (const tag of controls) assert.match(tag, /class="[^"]*\bh-11\b/, tag);
  for (const tag of controls) assert.doesNotMatch(tag, /class="[^"]*\bh-(?:8|9)\b/, tag);
  assert.match(out, /<input type="checkbox"[^>]*class="[^"]*\bsize-6\b/);
  assert.match(out, /<div class="flex min-h-11 items-start gap-2"><input type="checkbox"/);
});

test("the privacy link opens in a new tab with the screen-reader notice, so the typed message is not lost (UXF2-B6-A, B6-06)", () => {
  for (const locale of ["el", "en"] as const) {
    const out = render({}, locale);
    const link = out.match(/<a [^>]*href="[^"]*\/privacy"[^>]*>.*?<\/a>/);
    assert.ok(link, locale);
    assert.match(link[0], /target="_blank"/);
    assert.match(link[0], /rel="noopener noreferrer"/);
    const notice = locale === "el" ? elMessages.common.opensInNewTab : enMessages.common.opensInNewTab;
    assert.ok(link[0].endsWith(`<span class="sr-only"> ${notice}</span></a>`), link[0]);
  }
});

test("a valid form renders byte for byte as before the blur-check gate: no new class, attribute or space (AUD-05-b-001)", () => {
  // The hashes were taken from the server HTML of this two-field form before the change (old and new component compared).
  // AUD-05-b-002: removing the text input's `maxlength` changed them; old and new HTML were diffed and that attribute is the only difference.
  const definition: FormDefinition = {
    id: "c",
    name: { el: "a", en: "a" },
    submitLabel: { el: "S", en: "S" },
    successMessage: null,
    fields: [field("name", "text", "N", "N", { required: true }), field("ok", "checkbox", "C", "C", { required: true })],
  };
  const hashOf = (locale: "el" | "en") =>
    createHash("sha256")
      .update(
        html(
          createElement(DefinitionForm, {
            errorTexts: locale === "en" ? enMessages.formErrors : ERROR_TEXTS,
            definition,
            locale,
            turnstileSiteKey: "k",
            deliveryEnabled: true,
          }),
          locale,
        ),
      )
      .digest("hex");
  assert.equal(hashOf("el"), "93eefd575de64feda4269b80816a88eaaac7a1e6d5948432717375b820e62f9a");
  assert.equal(hashOf("en"), "27d5065eba54065db28eb4740ba0b419a88390b00dc30f11a8ac5c0616508b44");
});

test("a message over the cap is refused with its limit, never cut silently (AUD-05-b-002)", async () => {
  const resolver = submissionResolver(buildSubmissionSchema(DEFINITION));
  const options = { fields: {}, names: undefined, shouldUseNativeValidation: false } as unknown as Parameters<typeof resolver>[2];
  const values = { name: "Maria", email: "maria@example.gr", phone: "", topic: "general", message: "x".repeat(5001), date: "", attachment: "", consent: true };
  const refused = await resolver(values, undefined, options);
  const errors = refused.errors as Record<string, { message: string }>;
  assert.equal(errors.message.message, "tooLong");
  for (const locale of ["el", "en"] as const) {
    const messages = locale === "en" ? enMessages : elMessages;
    const text = createTranslator({ locale, messages, namespace: "forms" })("tooLong", { max: maxCharsFor("message") });
    assert.match(text, /5000/, locale);
    assert.doesNotMatch(text, /{max}/, locale);
  }
});

test("a failed send adds the office's phone and e-mail under the notice; a success or a field error does not (AUD-05-b-004)", () => {
  assert.equal(noticeShowsContact(formErrorMessageKey("send_failed")), true, "the Worker failed");
  assert.equal(noticeShowsContact(formErrorMessageKey("delivery_disabled")), true, "sending is not on yet");
  for (const fixable of ["validation_failed", "turnstile_failed", "rate_limited", "unsupported_file", "upload_too_large"] as const) {
    assert.equal(noticeShowsContact(formErrorMessageKey(fixable)), false, fixable);
  }
  const source = readFileSync("src/components/shared/definition-form.tsx", "utf8");
  assert.ok(source.includes("noticeShowsContact(messageKey)"), "only the refusal branch asks for the lines");
  assert.ok(source.includes("{notice?.withContact ? contactLines : null}"), "the existing lines, drawn after the notice");
  assert.equal(source.match(/report\("success", .*, true\)/g), null, "a success never carries the lines");
  const out = render({ contactPhone: "2101234567", contactEmail: "info@example.gr" });
  assert.doesNotMatch(out.replace(/<noscript>.*?<\/noscript>/, ""), /href="tel:/, "before a send the visible form has no contact lines");
});
