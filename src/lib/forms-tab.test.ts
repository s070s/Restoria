import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import type { EditorContextValue } from "@/app/admin/editor-context";
import { IdentityForm } from "@/app/admin/content-forms";
import { LOCAL_TEST_SEND_NOTE, typePatch } from "@/app/admin/forms-builder";
import { HoursForm } from "@/app/admin/hours-form";
import { PageSettings } from "@/app/admin/page-settings";
import TabForms from "@/app/admin/tab-forms";
import { UI_KIT_STYLES } from "@/app/admin/ui-kit/styles";
import { editorLabels } from "@/lib/editor-labels.el";
import { FORMS_NO_TURNSTILE_SENTENCE } from "@/lib/forms-turnstile";
import type { Content } from "@/lib/schema";
import { setUiLanguage } from "@/lib/ui-text";
import { DOCTOR_EXAMPLE, editorHtml, loadContent } from "./test-fixtures/spec-harness";

/** The Φόρμες tab (audit 37). */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);

function context(): Partial<EditorContextValue> {
  return {
    host: { mode: "local", base: "/restoria/sites/a", readOnly: false, siteName: "Ιατρείο Α" },
    readOnly: false,
    setContent: () => undefined,
    commit: () => undefined,
    announce: () => undefined,
    dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false } as unknown as EditorContextValue["dialogs"],
  };
}

/** The `<input>` of the form identifier in a rendered tab. */
function idInput(html: string): string {
  const label = /<label class="field-label" for="([^"]+)">Αναγνωριστικό φόρμας[\s\S]*?<\/label>/.exec(html);
  assert.ok(label, "the identifier's label");
  const input = new RegExp(`<input[^>]*id="${label[1]}"[^>]*>`).exec(html);
  assert.ok(input, "the identifier's input");
  return input[0];
}

test("B-15: a form shown by a section keeps its identifier and says where it is shown; an unused one can be renamed", () => {
  const used = editorHtml(createElement(TabForms, { content: DOCTOR }), context());
  assert.match(idInput(used), /readOnly=""|readonly=""/);
  assert.match(used, /data-form-places="">Η φόρμα εμφανίζεται σε: σελίδα «/);

  const spare = { ...DOCTOR.forms[0], id: "spare" };
  const unusedFirst = editorHtml(createElement(TabForms, { content: { ...DOCTOR, forms: [spare, ...DOCTOR.forms] } }), context());
  assert.doesNotMatch(idInput(unusedFirst), /readonly/i);
  assert.match(unusedFirst, /data-form-places="">Η φόρμα δεν εμφανίζεται ακόμη/);
});

test("B-16: the editor offers no test send (only the published site answers one) and says where a form is tried out", () => {
  assert.ok(DOCTOR.forms.length > 0, "the example has a form");
  const html = editorHtml(createElement(TabForms, { content: DOCTOR }), context());
  assert.ok(!html.includes(">Δοκιμαστική αποστολή</h3>"), "no panel that can only fail");
  assert.ok(!html.includes("/api/forms/"));
  assert.ok(html.includes(LOCAL_TEST_SEND_NOTE));
});

test("UXF2-B5-C (B5-06): the tab says every form has a spam check set up once per site, not that it is protected automatically", () => {
  const html = editorHtml(createElement(TabForms, { content: DOCTOR }), context());
  assert.ok(!html.includes("προστατεύεται αυτόματα"));
  // UXF3-K: the visible line says it; the 10 MB sentence waits behind «Περισσότερα».
  assert.ok(html.includes("Κάθε φόρμα έχει έλεγχο κατά των spam· ρυθμίζεται μία φορά με «Ρύθμιση ελέγχου κατά των spam…»."));
});

test("MEDIA-04: the identifiers sit under «Για προχωρημένους»; the name comes first and a new field's id is made from its label", () => {
  const html = editorHtml(createElement(TabForms, { content: DOCTOR }), context());
  const advanced = html.indexOf("Για προχωρημένους");
  assert.ok(advanced > 0, "an advanced part");
  assert.ok(html.indexOf("Όνομα φόρμας") < html.indexOf("Αναγνωριστικό φόρμας"), "the name is above the identifier");
  assert.ok(html.indexOf("Αναγνωριστικό πεδίου") > html.indexOf("Για προχωρημένους"), "a field's identifier is advanced too");
});

test("MEDIA-15: a field changed away from «Αναπτυσσόμενη λίστα» drops its hidden options", () => {
  assert.deepEqual(typePatch("text"), { type: "text", options: [] });
  assert.deepEqual(typePatch("dropdown"), { type: "dropdown" });
});

test("ENGINE-05: delivery on with no Turnstile key warns under the switch, with the publish check's sentence; a key or delivery off says nothing", () => {
  const withIntegrations = (formDelivery: { enabled: boolean }, siteKey: string | null) => ({
    ...DOCTOR,
    integrations: { ...DOCTOR.integrations, formDelivery, turnstile: { siteKey } },
  });
  const warning = (content: Content) => editorHtml(createElement(TabForms, { content }), context()).includes('data-forms-turnstile=""');

  assert.ok(warning(withIntegrations({ enabled: true }, null)), "delivery on, no key");
  assert.ok(warning(withIntegrations({ enabled: true }, "")), "delivery on, an empty key");
  assert.ok(!warning(withIntegrations({ enabled: true }, "0x4AAAAAAATestOnlySiteKey00")), "a key");
  assert.ok(!warning(withIntegrations({ enabled: false }, null)), "delivery off");

  const html = editorHtml(createElement(TabForms, { content: withIntegrations({ enabled: true }, null) }), context());
  const sentence = FORMS_NO_TURNSTILE_SENTENCE.replace(/&/g, "&amp;");
  assert.match(html, /<p class="save-status save-status-warn" role="status" data-forms-turnstile="">/);
  assert.ok(html.includes(sentence), "the publish check's own sentence (Greek)");
});

/** The example with delivery on and a spam-check key, so the tab draws no warning of its own; `change` adjusts the document. */
function readyForms(change: (content: Content) => Content = (content) => content): Content {
  const ready = {
    ...DOCTOR,
    integrations: { ...DOCTOR.integrations, formDelivery: { enabled: true, recipient: "forms@example.gr" }, turnstile: { siteKey: "0x4AAAAAAATestOnlySiteKey00" } },
  };
  return change(ready);
}

const withFooterNewsletter = (content: Content): Content => ({
  ...content,
  site: { ...content.site, footer: { ...content.site.footer, newsletter: { enabled: true, title: { el: "", en: "" }, body: { el: "", en: "" } } } },
});

test("UXF-34 R-065: one «Φόρμα επικοινωνίας» group holds the switch, the recipient and the status line, in that order", () => {
  const html = editorHtml(createElement(TabForms, { content: readyForms() }), context());
  assert.equal((html.match(/>Φόρμα επικοινωνίας<\/h3>/g) ?? []).length, 1, "one group, titled «Φόρμα επικοινωνίας»");
  const title = html.indexOf(">Φόρμα επικοινωνίας</h3>");
  const toggle = html.indexOf(">Αποστολή φορμών<");
  const recipient = html.indexOf('data-label-path="integrations.formDelivery.recipient"');
  const status = html.indexOf('data-forms-delivery-status=""');
  assert.ok(title >= 0 && title < toggle && toggle < recipient && recipient < status, `order ${title} ${toggle} ${recipient} ${status}`);
  assert.ok(html.includes("Η φόρμα είναι ρυθμισμένη να στέλνει στο forms@example.gr."), "the status says where the form is set to send");
  assert.ok(status < html.indexOf("Ρυθμίσεις φόρμας"), "the group sits above the forms builder");
});

test("UXF-34 R-065: the status line is drawn as a status (neutral when configured), not a live region, and names the reason when the form does not send", () => {
  const off = readyForms((content) => ({ ...content, integrations: { ...content.integrations, formDelivery: { enabled: false } } }));
  const html = editorHtml(createElement(TabForms, { content: off }), context());
  assert.match(html, /<p class="save-status save-status-warn" data-forms-delivery-status=""><svg[^>]*>.*?<\/svg><span>Η φόρμα δεν στέλνει ακόμη: η αποστολή φορμών είναι απενεργοποιημένη\.<\/span><\/p>/);
  const statusTag = /<p [^>]*data-forms-delivery-status=""[^>]*>/.exec(html);
  assert.ok(statusTag, "the status paragraph");
  assert.doesNotMatch(statusTag[0], /role=|aria-live=/, "the status line is not a live region");
});

test("UXF-34 R-066: the delivery group speaks plain words, with no vendor names", () => {
  const html = editorHtml(createElement(TabForms, { content: readyForms() }), context());
  assert.doesNotMatch(html, /Brevo|Turnstile|Email Routing|Cloudflare/);
});

test("UXF-34 R-066: the newsletter group shows only when the site shows a newsletter (the footer column or a section)", () => {
  const hidden = editorHtml(createElement(TabForms, { content: readyForms() }), context());
  assert.ok(!hidden.includes("data-newsletter-settings"), "no newsletter on the site: no group");
  const footer = editorHtml(createElement(TabForms, { content: readyForms(withFooterNewsletter) }), context());
  assert.ok(footer.includes("data-newsletter-settings"), "the footer column is on: the group shows");
  const withSection = readyForms((content) => ({
    ...content,
    pages: content.pages.map((page) => (page.slug === "about" ? { ...page, sections: [...page.sections, { type: "newsletter", props: {} }] } : page)),
  })) as Content;
  assert.ok(editorHtml(createElement(TabForms, { content: withSection }), context()).includes("data-newsletter-settings"), "a newsletter section: the group shows");
});

test("UXF-34 review M6: delivery on with NO spam-check key: the whole tab says it in plain words, with no vendor name and no repeated status", async () => {
  const noKey = readyForms((content) => ({ ...content, integrations: { ...content.integrations, turnstile: { siteKey: null } } }));
  for (const language of ["el", "en"] as const) {
    await setUiLanguage(language);
    try {
      const html = editorHtml(createElement(TabForms, { content: noKey }), context());
      assert.ok(html.includes('data-forms-turnstile=""'), `${language}: the warning is drawn`);
      // UXF2-B4-C (B4-10): the status line would only repeat the warning, so it is not drawn.
      assert.ok(!html.includes("data-forms-delivery-status"), `${language}: no status line beside the warning`);
      assert.doesNotMatch(html, /Η φόρμα δεν στέλνει ακόμη|The form does not send yet/, `${language}: one message, not two`);
      assert.doesNotMatch(html, /Cloudflare/, `${language}: no «Cloudflare»`);
      assert.doesNotMatch(html, /κλειδί Turnstile|Turnstile key|Turnstile site key/i, `${language}: the check is named by what it does`);
    } finally {
      await setUiLanguage("el");
    }
  }
  assert.doesNotMatch(FORMS_NO_TURNSTILE_SENTENCE, /Cloudflare|κλειδί Turnstile/);
  assert.ok(FORMS_NO_TURNSTILE_SENTENCE.includes("δεν έχει ακόμη έλεγχο κατά των spam"));
  assert.ok(FORMS_NO_TURNSTILE_SENTENCE.includes("«Μόνο έλεγχος Turnstile»"), "the real menu button keeps its name");
});

test("UXF-34 review L3: the switch's description covers every form of the site, not only the contact form", () => {
  const description = editorLabels["integrations.formDelivery.enabled"].description;
  assert.ok(description.startsWith("Αν είναι ενεργό, οι φόρμες του ιστότοπου στέλνουν τα μηνύματα στο email σας."), description);
});

test("UXF-34 R-066: «Λίστα Brevo» is «Λίστα παραληπτών ενημερωτικού» in the newsletter group", () => {
  const html = editorHtml(createElement(TabForms, { content: readyForms(withFooterNewsletter) }), context());
  assert.ok(html.includes("Λίστα παραληπτών ενημερωτικού"));
  assert.ok(!html.includes("Λίστα Brevo"));
});

test("UXF2-B4-C review: no spam-check key AND no address: the address reason still shows, since it is a different fix", () => {
  const neither = readyForms((content) => ({
    ...content,
    contact: { ...content.contact, email: "" },
    integrations: { ...content.integrations, formDelivery: { enabled: true }, turnstile: { siteKey: null } },
  }));
  const html = editorHtml(createElement(TabForms, { content: neither }), context());
  assert.ok(html.includes('data-forms-turnstile=""'), "the spam-check warning is drawn");
  assert.ok(html.includes("Η φόρμα δεν στέλνει ακόμη: δεν έχει οριστεί έγκυρο email παραλαβής."), "the address reason is drawn");
});

test("UXF2-B4-C: a configured form shows a neutral status (Info icon), not the green or the warning look", () => {
  const html = editorHtml(createElement(TabForms, { content: readyForms() }), context());
  assert.match(html, /<p class="save-status" data-forms-delivery-status=""><svg[^>]*lucide-info/);
  assert.doesNotMatch(html, /<p class="save-status[^"]*save-status-(ok|warn)"[^>]*data-forms-delivery-status/);
});

/** The tab's context with `spamCheck`, as the editor supplies it when the host can open the spam-check set-up. */
function contextWithSpamCheck(onSpamCheck: () => void): Partial<EditorContextValue> {
  return { ...context(), spamCheck: onSpamCheck };
}

const noSpamKey = () => readyForms((content) => ({ ...content, integrations: { ...content.integrations, turnstile: { siteKey: null } } }));

test("UXF2-B4-D: with the host's spam-check command the warning is one short sentence and a button; the path sentence goes", async () => {
  for (const language of ["el", "en"] as const) {
    await setUiLanguage(language);
    try {
      const html = editorHtml(createElement(TabForms, { content: noSpamKey() }), contextWithSpamCheck(() => undefined));
      const [warning, button] =
        language === "el"
          ? ["Η φόρμα δεν στέλνει: λείπει ο έλεγχος κατά των spam. Ρυθμίστε τον και δημοσιεύστε ξανά.", "Ρύθμιση ελέγχου κατά των spam…"]
          : ["The form does not send: the spam check is missing. Set it up and publish again.", "Set up the spam check…"];
      assert.equal((html.match(/data-forms-turnstile=""/g) ?? []).length, 1, `${language}: exactly one warning`);
      assert.ok(html.includes(warning), `${language}: the short sentence`);
      assert.ok(html.includes(`data-forms-spam-check="">${button}</button>`), `${language}: the button`);
      assert.doesNotMatch(html, /Μόνο έλεγχος Turnstile|Only the Turnstile check|⋯|Brevo/, `${language}: no menu path`);
      assert.doesNotMatch(html, /Η φόρμα δεν στέλνει ακόμη|The form does not send yet/, `${language}: no second message`);
    } finally {
      await setUiLanguage("el");
    }
  }
});

test("UXF2-B4-D: without the command (no host) the warning keeps the full path sentence and draws no button", () => {
  const html = editorHtml(createElement(TabForms, { content: noSpamKey() }), context());
  assert.ok(html.includes(FORMS_NO_TURNSTILE_SENTENCE.replace(/&/g, "&amp;")));
  assert.ok(!html.includes("data-forms-spam-check"));
});

test("UXF2-B4-D: a spam-check key present draws no button", () => {
  assert.ok(!editorHtml(createElement(TabForms, { content: readyForms() }), contextWithSpamCheck(() => undefined)).includes("data-forms-spam-check"));
});

/**
 * For the switch `name`: the checkbox named by an element whose whole text is `name` (`aria-labelledby`), inside the
 * row's `<label>` (the whole row is the tap target), and the description that checkbox points at.
 */
function toggleParts(html: string, name: string): { input: string; description: string | null } {
  const nameElement = new RegExp(`<span id="([^"]+)" class="field-label">${name}</span>`).exec(html);
  assert.ok(nameElement, `an element whose whole text is «${name}»`);
  const row = new RegExp(`<label class="field-toggle"[^>]*>(<input[^>]*aria-labelledby="${nameElement[1]}"[^>]*>)`).exec(html);
  assert.ok(row, `the checkbox «${name}» names, first in its row's <label>`);
  const describedBy = /aria-describedby="([^"]+)"/.exec(row[1])?.[1];
  assert.ok(describedBy, `«${name}» has aria-describedby`);
  const description = new RegExp(`<span id="${describedBy}"[^>]*>([^<]*)</span>`).exec(html)?.[1] ?? null;
  return { input: row[1], description };
}

test("UXF2-B4-I B4-07: the «Αποστολή φορμών» switch is named by its label alone; the description is read as its description", () => {
  const toggle = toggleParts(editorHtml(createElement(TabForms, { content: readyForms() }), context()), "Αποστολή φορμών");
  assert.match(toggle.input, /type="checkbox"/);
  assert.ok(toggle.description?.includes("Αν είναι ενεργό"), "the description id points at the description");
});

test("UXF2-B4-I B4-07: the page's «Εμφάνιση στο μενού» switch is named by its label alone, its description by aria-describedby", () => {
  const html = editorHtml(createElement(PageSettings, { page: DOCTOR.pages.find((page) => page.slug === "about")!, content: DOCTOR }), context());
  assert.ok(toggleParts(html, "Εμφάνιση στο μενού").description?.includes("κανένας σύνδεσμος"), "the description is a sibling the checkbox points at");
});

test("UXF2-B4-I B4-07: the «Και στο υποσέλιδο» switch is named by its label alone, its description by aria-describedby", () => {
  const about = DOCTOR.pages.find((page) => page.slug === "about")!;
  const nav = { ...(about.nav ?? { label: { el: "Σχετικά", en: "About" }, order: 1, group: null }), area: "header" as const };
  const html = editorHtml(createElement(PageSettings, { page: { ...about, nav }, content: DOCTOR }), context());
  assert.ok(toggleParts(html, "Και στο υποσέλιδο").description?.includes("κάτω μέρος κάθε σελίδας"));
});

test("UXF2-B4-I B4-24: the legal switch says what it does and its description is read with it", async () => {
  for (const [language, name, lead] of [["el", "Εμφάνιση νομικών στοιχείων", "επωνυμία, ΑΦΜ"], ["en", "Show legal details", "legal name, Tax ID"]] as const) {
    await setUiLanguage(language);
    try {
      const html = editorHtml(createElement(IdentityForm, { value: DOCTOR.identity, onChange: () => undefined }), context());
      assert.ok(toggleParts(html, name).description?.includes(lead), `${language}: the description names what is shown`);
    } finally {
      await setUiLanguage("el");
    }
  }
});

test("UXF2-B4-I B4-32: the hours form's legend says the times are required on every open day", async () => {
  const week = [{ day: "monday" as const, open: true, ranges: [{ open: "09:00", close: "17:00" }] }];
  const draw = () => editorHtml(createElement(HoursForm, { value: week, onChange: () => undefined, heading: "h3" }));
  assert.ok(draw().includes("Οι ώρες είναι υποχρεωτικές για κάθε ανοιχτή μέρα."));
  await setUiLanguage("en");
  try {
    assert.ok(draw().includes("Times are required on every open day."));
  } finally {
    await setUiLanguage("el");
  }
});

test("UXF2-B4-I B4-22: the save chip is plain muted text: no border, no pill, in either state", () => {
  const rules = [...UI_KIT_STYLES.matchAll(/\.settings-save-chip[^{]*\{[^}]*\}/g)].map((match) => match[0]);
  assert.ok(rules.length >= 2, "the base rule and the error rule");
  for (const rule of rules) assert.doesNotMatch(rule, /border|999px/, rule);
  assert.match(rules.join("\n"), /data-save-state="error"\][^}]*font-weight: 600/, "an error stays bold");
});

test("RS-UI-FIT-a: the kit holds the six field sizes and one text-area rule: no drag handle, grows to a maximum", () => {
  const sizeRule = (name: string) => UI_KIT_STYLES.match(new RegExp(`\\.field-size-${name} \\{[^}]*\\}`))?.[0] ?? "";
  assert.match(sizeRule("xs"), /max-inline-size: 7rem/);
  assert.match(sizeRule("s"), /max-inline-size: 12rem/);
  assert.match(sizeRule("m"), /max-inline-size: 22rem/);
  assert.match(sizeRule("l"), /max-inline-size: 36rem/);
  assert.match(sizeRule("fit"), /inline-size: auto/);
  assert.match(UI_KIT_STYLES, /\.field-size-full \{ inline-size: 100%/);
  const textArea = UI_KIT_STYLES.match(/textarea:is\(\.field-input, \.admin-dialog-input, \.cp-input\)[^{]*\{[^}]*\}/)?.[0] ?? "";
  assert.match(textArea, /resize: none/);
  assert.match(textArea, /field-sizing: content/);
  assert.match(textArea, /min-block-size: calc\(3lh \+ 0\.8rem \+ 2px\); max-block-size: calc\(14lh \+ 0\.8rem \+ 2px\); overflow-y: auto/, "3 to 14 lines, then it scrolls");
  assert.match(sizeRule("fit"), /max-inline-size: 100%/);
  assert.ok(
    UI_KIT_STYLES.includes(":is(.field, .admin-dialog-field, .cp-clients-field, .cp-filter-field) > :is(.field-size-xs, .field-size-s, .field-size-m, .field-size-l, .field-size-fit) { align-self: flex-start; }"),
    "capped boxes line up left in the dialogs' fields and in the Clients screen's wrappers",
  );
  assert.doesNotMatch(UI_KIT_STYLES, /resize: vertical/);
});
