import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SECTION_EDITORS } from "@/lib/test-fixtures/section-editor-table";
import { registry } from "@/components/sections";
import { Credentials } from "@/components/sections/credentials";
import { Cv } from "@/components/sections/cv";
import { Prose } from "@/components/sections/prose";
import { resolveLocale } from "@/lib/content-resolve";
import { createReaders, type Practice } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { sectionTypesFor } from "@/lib/section-types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/**
 * Renders section components to HTML, the way the built site does: under a
 * `next-intl` provider holding the real message catalogue. No DOM and no
 * component renderer beyond `react-dom/server`, which is enough to read what a
 * visitor would see — and to catch a message key printed raw, which `next-intl`
 * reports through `onError` and answers with `namespace.key`.
 */
const CATALOGUES = { el, en } as const;

function render(node: ReactNode, locale: "el" | "en" = "el"): { html: string; errors: string[] } {
  const errors: string[] = [];
  const html = renderToStaticMarkup(
    // `children` sits in the props because the provider's props type requires it there.
    // eslint-disable-next-line react/no-children-prop
    createElement(NextIntlClientProvider, {
      locale,
      messages: CATALOGUES[locale],
      timeZone: "Europe/Athens",
      onError: (error) => errors.push(error.message),
      children: node,
    }),
  );
  return { html, errors };
}

const NO_CV: Practice["cv"] = {
  education: [],
  experience: [],
  collaborations: [],
  memberships: [],
  publications: [],
};

test("the CV prints a language the catalogue has no name for as it was typed, never as a raw message key", () => {
  const { html, errors } = render(createElement(Cv, { cv: NO_CV, languages: ["el", "Γερμανικά", "en"] }));
  assert.match(html, /Ελληνικά, Γερμανικά, Αγγλικά/, "codes the catalogue knows become names, the rest stays as typed");
  assert.doesNotMatch(html, /languageNames/);
  assert.deepEqual(errors, [], "no message was looked up and missed");
});

test("the CV names a known code in the visitor's language, and leaves free text alone in either", () => {
  const { html } = render(createElement(Cv, { cv: NO_CV, languages: ["el", "en", "Deutsch"] }), "en");
  assert.match(html, /Greek, English, Deutsch/);
});

test("a blank language never reaches the CV: no empty entry in the sentence, and no section at all if that is all there is", () => {
  const some = render(createElement(Cv, { cv: NO_CV, languages: ["Γερμανικά", "", "   ", " Γαλλικά "] }));
  assert.match(some.html, /<p[^>]*>Γερμανικά, Γαλλικά<\/p>/);
  assert.doesNotMatch(some.html, /languageNames|, ,|,\s*<\/p>/);
  assert.deepEqual(some.errors, []);

  const onlyBlank = render(createElement(Cv, { cv: NO_CV, languages: ["", "  "] }));
  assert.equal(onlyBlank.html, "", "nothing to show: the section hides itself");
});

test("the credentials section prints a language the catalogue has no name for as typed, and skips a blank one", () => {
  const props = { credentials: [], registrationNo: "12345" };
  const { html, errors } = render(createElement(Credentials, { ...props, languages: ["Γερμανικά", "", "en"] }));
  assert.match(html, /Γερμανικά, Αγγλικά/);
  assert.doesNotMatch(html, /languageNames/);
  assert.deepEqual(errors, []);

  const onlyBlank = render(createElement(Credentials, { ...props, languages: ["", " "] }));
  assert.doesNotMatch(onlyBlank.html, /languageNames/);
  assert.doesNotMatch(onlyBlank.html, /Ξένες γλώσσες/, "a list of blanks is no languages row");
  assert.match(onlyBlank.html, /12345/, "the registration number still shows");
});

/** The example documents: the one the site ships and the doctor example it was taken from. */
const DOCUMENTS = {
  live: parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/content.json"), "utf8"))),
  doctor: parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"))),
} as const;

/**
 * Every section type the add-section picker offers, rendered as the picker
 * leaves it — `{type, props: {}}` — against the document it is offered on, in
 * both languages. A type that throws here fails the whole build the moment an
 * owner adds it and publishes (`prose` did: `body.split` on nothing), and the
 * editor could not repair it. Rather than guess, type by type, which ones are
 * safe, the registry is asked.
 */
for (const name of ["live", "doctor"] as const) {
  test(`every section type offered on the ${name} document renders with the empty props the picker adds`, () => {
    const document = DOCUMENTS[name];
    const readers = createReaders(document, { assertSample: false });
    const offered = sectionTypesFor(document.vertical);
    assert.ok(offered.length > 5, "the picker offers a real list");
    const failures: string[] = [];
    for (const { type } of offered) {
      for (const locale of ["el", "en"] as const) {
        try {
          render(registry[type]({ props: {}, locale, as: "h2", readers }), locale);
        } catch (error) {
          failures.push(`${type} (${locale}): ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
    assert.deepEqual(failures, []);
  });
}

test("a prose section with no body — what the picker adds — is an empty section, not a crash", () => {
  const { html } = render(createElement(Prose, {}));
  assert.match(html, /^<section/);
  assert.doesNotMatch(html, /<p[ >]/, "no paragraphs, no heading");
  // Hand-edited content can hold anything under `body`.
  for (const body of [null, 5, {}, []]) {
    assert.doesNotThrow(() => render(createElement(Prose, { body: body as unknown as string })), JSON.stringify(body));
  }
});

test("prose still splits its body into paragraphs on blank lines, under an optional heading", () => {
  const { html } = render(createElement(Prose, { heading: "Ιστορία", body: "Πρώτη.\n\nΔεύτερη.\n   \nΤρίτη." }));
  assert.equal(html.match(/<p[ >]/g)?.length, 3);
  assert.match(html, /<h2[^>]*>Ιστορία<\/h2>/);
});

/** The first element under `node` whose `path` prop is `path` — a widget in an editor's element tree. */
function findWidget(node: ReactNode, path: string): { props: Record<string, unknown> } | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findWidget(child, path);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (node.props.path === path) return node;
  return findWidget(node.props.children as ReactNode, path);
}

test("what the typed prose editor writes into a fresh section renders through the registry", () => {
  const readers = createReaders(DOCUMENTS.doctor, { assertSample: false });
  const writes: Record<string, unknown>[] = [];
  const tree = SECTION_EDITORS.prose({ props: {}, onChange: (next) => writes.push(next) });
  // Type into the editor's body field, as an owner would.
  const body = findWidget(tree, "sections.prose.body");
  assert.ok(body, "the prose editor has a body field");
  (body.props.onChange as (next: unknown) => void)({ el: "Καλώς ήρθατε.", en: "Welcome." });
  assert.deepEqual(writes, [{ body: { el: "Καλώς ήρθατε.", en: "Welcome." } }]);

  const props = resolveLocale(writes[0], "en");
  const { html } = render(registry.prose({ props, locale: "en", as: "h2", readers }), "en");
  assert.match(html, /<p[^>]*>Welcome\.<\/p>/);
});

/**
 * The doctor example's contact form (`content/examples/doctor.content.json`: a `forms[]` entry, the section that ends
 * the contact page, `integrations.formDelivery.enabled: false`) through the registry, on the server, in both
 * languages: delivery off draws the form inert, and `consentText` is the checkbox's label — the field's own label is
 * only the fallback. `errors` would carry any message key the form printed raw.
 */
test("the doctor example's contact form draws inert, in the practice's own words, with its consent text as the checkbox's label", () => {
  const document = DOCUMENTS.doctor;
  const readers = createReaders(document, { assertSample: false });
  const page = document.pages.find((p) => p.slug === "contact");
  const section = page?.sections[page.sections.length - 1];
  assert.ok(section && "type" in section && section.type === "contact-form", "the contact page ends with the form");
  const props = section.props as Record<string, { el: string; en: string }>;
  const fields = document.forms[0].fields;
  const placeholder = fields.find((field) => field.id === "message")?.placeholder;
  const ownConsentLabel = fields.find((field) => field.type === "checkbox")?.label;
  assert.ok(placeholder && ownConsentLabel);
  // What React prints for a text node or an attribute value.
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

  for (const locale of ["el", "en"] as const) {
    const { html, errors } = render(
      registry["contact-form"]({ props: resolveLocale(section.props, locale), locale, as: "h2", readers }),
      locale,
    );
    assert.deepEqual(errors, [], `${locale}: no message key printed raw`);
    assert.ok(html.includes(esc(props.title[locale])), `${locale}: the heading`);
    assert.ok(html.includes(esc(props.intro[locale])), `${locale}: the intro`);
    // Inert: only the practice's notice (UXF-09: no dead form), and no Turnstile widget.
    assert.ok(html.includes(esc(props.disabledNotice[locale])), `${locale}: the notice`);
    assert.doesNotMatch(html, /<form|<fieldset|<input|<button|<textarea/, `${locale}: no dead form while delivery is off`);
    assert.doesNotMatch(html, /turnstile/i, `${locale}: no widget while delivery is off`);

    // The same document with delivery on and a key: the form is live, with the practice's own words.
    const liveDocument = structuredClone(document);
    liveDocument.integrations.formDelivery.enabled = true;
    liveDocument.integrations.turnstile.siteKey = "0x4AAA-site-key";
    const live = render(
      registry["contact-form"]({ props: resolveLocale(section.props, locale), locale, as: "h2", readers: createReaders(liveDocument, { assertSample: false }) }),
      locale,
    ).html;
    assert.ok(live.includes(`placeholder="${esc(placeholder[locale])}"`), `${locale}: the message field asks for no medical detail`);
    // The consent wording is the section's, in place of the checkbox's own label.
    assert.ok(live.includes(esc(props.consentText[locale])), `${locale}: the practice's consent text`);
    assert.ok(!live.includes(esc(ownConsentLabel[locale])), `${locale}: the field's own label is not drawn beside it`);
  }
});
