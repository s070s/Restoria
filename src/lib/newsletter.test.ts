import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NewsletterFormFields } from "@/components/shared/newsletter-form-fields";
import {
  buildDoiRequestBody,
  checkNewsletterEmail,
  hasBrevoDoiConfig,
  isDuplicateContactError,
  isValidEmail,
  newsletterErrorMessageKey,
} from "./newsletter";
import { newsletterSchema } from "./schemas";
import el from "../messages/el.json";
import en from "../messages/en.json";

test("hasBrevoDoiConfig requires listId, doiTemplateId and domain all set", () => {
  const full = { listId: "12", doiTemplateId: 2 };
  assert.equal(hasBrevoDoiConfig(full, "example.gr"), true);
  assert.equal(hasBrevoDoiConfig({ listId: null, doiTemplateId: 2 }, "example.gr"), false);
  assert.equal(hasBrevoDoiConfig({ listId: "12", doiTemplateId: null }, "example.gr"), false);
  assert.equal(hasBrevoDoiConfig(full, null), false);
});

test("buildDoiRequestBody matches Brevo's DOI contract exactly", () => {
  const body = buildDoiRequestBody({
    email: "visitor@example.com",
    listId: 12,
    templateId: 2,
    domain: "clinic.example",
  });
  assert.deepEqual(body, {
    email: "visitor@example.com",
    includeListIds: [12],
    redirectionUrl: "https://clinic.example/",
    templateId: 2,
  });
});

test("isDuplicateContactError is true only for Brevo's duplicate_parameter code", () => {
  assert.equal(isDuplicateContactError({ code: "duplicate_parameter" }), true);
  assert.equal(isDuplicateContactError({ code: "invalid_parameter" }), false);
  assert.equal(isDuplicateContactError({ code: "missing_parameter" }), false);
  assert.equal(isDuplicateContactError(null), false);
});

test("newsletterErrorMessageKey: «not available» and «did not go through» for the site's own problems, the general error otherwise", () => {
  assert.equal(newsletterErrorMessageKey("newsletter_unavailable"), "newsletterUnavailable");
  assert.equal(newsletterErrorMessageKey("newsletter_failed"), "newsletterFailed");
  assert.equal(newsletterErrorMessageKey("rate_limited"), "newsletterRateLimited");
  assert.equal(newsletterErrorMessageKey("turnstile_failed"), "newsletterTurnstileFailed");
  assert.equal(newsletterErrorMessageKey("forbidden_origin"), "newsletterError");
  assert.equal(newsletterErrorMessageKey(undefined), "newsletterError");
  const keys = ["newsletterUnavailable", "newsletterFailed", "newsletterRateLimited", "newsletterTurnstileFailed", "newsletterError"] as const;
  for (const key of keys) {
    assert.ok(el.footer[key].trim() !== "", `el footer.${key}`);
    assert.ok(en.footer[key].trim() !== "", `en footer.${key}`);
  }
});

test("isValidEmail takes an ordinary address and refuses one with no @, an inner space, or nothing at all", () => {
  assert.equal(isValidEmail("visitor@example.com"), true);
  assert.equal(isValidEmail("visitor.example.com"), false);
  assert.equal(isValidEmail("visi tor@example.com"), false);
  assert.equal(isValidEmail(""), false);
});

test("isValidEmail agrees with the Worker's newsletterSchema (zod's z.email()) on every sample", () => {
  const samples = [
    "visitor@example.com",
    "first.last+news@sub.example.gr",
    "o'brien@example.ie",
    "a_b-c@example-clinic.gr",
    "UPPER@EXAMPLE.COM",
    "a@b",
    "a@b.c",
    ".dot@example.com",
    "dot.@example.com",
    "two..dots@example.com",
    "visitor@-example.com",
    "visitor@example..com",
    "visitor@exam_ple.com",
    "visitor@example.com ",
    " visitor@example.com",
    "visitor@@example.com",
    "visitor@example.123",
    "ελληνικά@example.gr",
    "visitor@παράδειγμα.gr",
    "",
  ];
  for (const sample of samples) {
    assert.equal(isValidEmail(sample), newsletterSchema.safeParse({ email: sample }).success, JSON.stringify(sample));
  }
});

/** The newsletter field checks itself and says so in the site's words, not in the browser's own bubble (UXF-09). */
test("the newsletter form has noValidate and an e-mail message of our own in both languages", () => {
  const Provider = NextIntlClientProvider as unknown as (props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode }) => ReturnType<typeof createElement>;
  const draw = (locale: "el" | "en") =>
    renderToStaticMarkup(
      createElement(Provider, { locale, messages: locale === "en" ? en : el, timeZone: "Europe/Athens" }, createElement(NewsletterFormFields, {})),
    );
  assert.match(draw("el"), /<form[^>]*\snoValidate=""/, "no browser bubble");
  assert.match(draw("en"), /<form[^>]*\snoValidate=""/);
  assert.equal(el.footer.newsletterEmailInvalid, "Γράψτε ένα έγκυρο email.");
  assert.equal(en.footer.newsletterEmailInvalid, "Enter a valid email.");
  // What the form does on submit, with the real helper and the real catalogues (UXF-09 review).
  const answer = checkNewsletterEmail("x");
  assert.deepEqual(answer, { ok: false, messageKey: "newsletterEmailInvalid" });
  assert.equal(el.footer[answer.ok ? "newsletterEmailInvalid" : answer.messageKey], "Γράψτε ένα έγκυρο email.");
  assert.deepEqual(checkNewsletterEmail("  a@b.gr "), { ok: true, email: "a@b.gr" }, "the address is trimmed");
  assert.equal(checkNewsletterEmail("").ok, false);
});

test("UXF2-B6-D (B6-18): the email field has a visible label that points to it, and no placeholder or aria-label stands in for it", () => {
  const Provider = NextIntlClientProvider as unknown as (props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode }) => ReturnType<typeof createElement>;
  for (const [locale, words] of [["el", "Το email σας"], ["en", "Your email"]] as const) {
    const html = renderToStaticMarkup(
      createElement(Provider, { locale, messages: locale === "en" ? en : el, timeZone: "Europe/Athens" }, createElement(NewsletterFormFields, {})),
    );
    const label = /<label [^>]*for="([^"]+)"[^>]*>([^<]*)<\/label>/.exec(html);
    assert.ok(label, `${locale}: a label element`);
    assert.equal(label[2], words, `${locale}: its words`);
    const input = /<input [^>]*type="email"[^>]*>/.exec(html)?.[0] ?? "";
    assert.ok(input.includes(`id="${label[1]}"`), `${locale}: the label points to the email field`);
    assert.ok(!input.includes("placeholder=") && !input.includes("aria-label="), `${locale}: nothing else names the field`);
    assert.ok(label[0].includes("text-sm"), `${locale}: readable size`);
  }
});

test("without JavaScript the newsletter cannot be sent: disabled button in the server HTML and a noscript line above the form (UXF-09 re-review R2)", () => {
  const Provider = NextIntlClientProvider as unknown as (props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode }) => ReturnType<typeof createElement>;
  const draw = (locale: "el" | "en") =>
    renderToStaticMarkup(
      createElement(Provider, { locale, messages: locale === "en" ? en : el, timeZone: "Europe/Athens" }, createElement(NewsletterFormFields, {})),
    );
  const greek = draw("el");
  assert.match(greek, /<button[^>]*type="submit"[^>]*\sdisabled=""|<button[^>]*\sdisabled=""[^>]*type="submit"/, "the send button is disabled until the scripts run");
  assert.match(greek, /<noscript><p class="text-sm">Η εγγραφή δεν λειτουργεί όταν το πρόγραμμα περιήγησης έχει απενεργοποιημένα τα σενάρια \(JavaScript\)\.<\/p><\/noscript><form/);
  assert.match(draw("en"), /<noscript><p class="text-sm">Signing up does not work while your browser has scripts \(JavaScript\) turned off\.<\/p><\/noscript><form/);
  assert.match(greek, /<form[^>]*\smethod="post"/, "kept as a safety net");
});

test("the newsletter button says Sending… while the signup is on its way, and the success is a 1 rem status panel with an icon", () => {
  assert.equal(el.footer.newsletterSending, "Αποστολή…");
  assert.equal(en.footer.newsletterSending, "Sending…");
  const source = readFileSync("src/components/shared/newsletter-form-fields.tsx", "utf8");
  assert.ok(source.includes('t("newsletterSending")'));
  assert.ok(source.includes("CircleCheck"));
  assert.ok(source.includes("text-base"));
});

test("the newsletter's privacy link opens in a new tab with the screen-reader notice (UXF2-B6-A, B6-06)", () => {
  const Provider = NextIntlClientProvider as unknown as (props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode }) => ReturnType<typeof createElement>;
  for (const locale of ["el", "en"] as const) {
    const out = renderToStaticMarkup(
      createElement(Provider, { locale, messages: locale === "en" ? en : el, timeZone: "Europe/Athens" }, createElement(NewsletterFormFields, {})),
    );
    const link = out.match(/<a [^>]*href="[^"]*\/privacy"[^>]*>.*?<\/a>/);
    assert.ok(link, locale);
    assert.match(link[0], /target="_blank"/);
    assert.match(link[0], /rel="noopener noreferrer"/);
    const notice = locale === "en" ? en.common.opensInNewTab : el.common.opensInNewTab;
    assert.ok(link[0].endsWith(`<span class="sr-only"> ${notice}</span></a>`), link[0]);
  }
});
