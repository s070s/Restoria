import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Navbar } from "@/components/layout/navbar";
import { SectionRenderer } from "@/components/sections";
import { contactSkipIndex, contactSkipPaths } from "@/lib/contact-skip";
import { CLIENT_NAMESPACES } from "@/lib/message-namespaces";
import { resolvedPages } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { CONTACT_SKIP_ID } from "@/lib/site-chrome";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import messages from "@/messages/el.json";

await loadLazyComponents();

/** RS-UI-C12: the second skip link and its jump target. */

const doctorExample = () => parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
const of = (...types: string[]) => types.map((type) => ({ type }));
const checks = (calcomSetUp: boolean) => ({ calcomSetUp, hasForm: (id: string) => id === "contact" });

test("the booking section comes first when Cal.com is set up, else the form, else the contact details", () => {
  const sections = of("prose", "contact-details", "contact-form", "cal-booking");
  assert.equal(contactSkipIndex(sections, checks(true)), 3);
  assert.equal(contactSkipIndex(sections, checks(false)), 2);
  assert.equal(contactSkipIndex(of("prose", "contact-details"), checks(true)), 1);
  assert.equal(contactSkipIndex(of("prose", "cal-booking"), checks(false)), -1);
  assert.equal(contactSkipIndex(of("prose"), checks(true)), -1);
});

test("a contact form with no form of its id draws nothing, so the link passes over it", () => {
  const missing = { type: "contact-form", props: { formId: "gone" } };
  assert.equal(contactSkipIndex([missing, { type: "contact-details" }], checks(false)), 1);
  assert.equal(contactSkipIndex([missing, { type: "contact-form", props: {} }], checks(false)), 1, "the next form that draws");
  assert.equal(contactSkipIndex([missing], checks(false)), -1);
  const content = doctorExample();
  content.forms = [];
  const withoutDetails = { ...content, pages: content.pages.map((page) => ({ ...page, sections: page.sections.filter((section) => !("type" in section) || section.type !== "contact-details") })) };
  assert.deepEqual(contactSkipPaths(withoutDetails), []);
});

const TARGET = '<span id="page-contact" tabindex="-1" class="sr-only"></span>';

/** One page of the doctor example as the site draws it. */
function pageMarkup(slug: string): string {
  const readers = createReaders(doctorExample(), { assertSample: false });
  const page = readers.getPage(slug, "el");
  assert.ok(page, slug);
  const intl = { locale: "el", messages, timeZone: "Europe/Athens" } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const sections: ReactElement = createElement(SectionRenderer, { sections: page.sections, locale: "el", readers });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, sections));
}

test("the contact page has one invisible jump target, before its booking or contact section; a page with none has none", () => {
  const contact = pageMarkup("contact");
  assert.equal(contact.split(TARGET).length - 1, 1);
  const after = contact.slice(contact.indexOf(TARGET) + TARGET.length);
  assert.ok(after.startsWith("<section") || after.startsWith("<div"), after.slice(0, 40));
  assert.ok(!pageMarkup("privacy").includes("page-contact"));
});

test("the contact details take a section's space above and below, so the page starts where the services page starts and the hours never touch the next band (AUD-11-a-001, Owner 2026-11-30)", () => {
  const markup = pageMarkup("contact");
  assert.ok(markup.includes('<section class="mx-auto max-w-6xl px-4 section-y md:px-6">'));
  assert.ok(!markup.includes("section-y-end"));
});

test("the editor's preview draws the jump target too: it is part of the section's node, before the editor branch", () => {
  const source = readFileSync(resolve(process.cwd(), "src/components/sections/index.tsx"), "utf8");
  const target = source.indexOf("<span id={CONTACT_SKIP_ID}");
  assert.ok(target > 0 && target < source.indexOf("if (editor) {"));
});

test("the header's second skip link follows the first, only on a page with a target", () => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
  const header = (currentPath: string) => {
    const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
    const navbar = createElement(Navbar, {
      brand: { wordmark: "ΑΛΦΑ", name: "Άλφα", brandLine: "" },
      items: [],
      mobileItems: [],
      cta: null,
      logoUrl: null,
      showBrandLine: false,
      phone: "",
      currentPath,
      contactSkip: { label: "Μετάβαση στην επικοινωνία", paths: ["/contact"] },
    });
    const withIntl = createElement(NextIntlClientProvider, intl, navbar);
    return renderToStaticMarkup(
      createElement(AppRouterContext.Provider, { value: router as never }, createElement(PathnameContext.Provider, { value: `/el${currentPath}` }, withIntl)),
    );
  };
  assert.match(header("/contact"), /<a href="#main-content" class="(sr-only [^"]*)">[^<]*<[/]a><a href="#page-contact" class="\1">Μετάβαση στην επικοινωνία<[/]a>/);
  assert.ok(!header("/about").includes("#page-contact"));
});

test("the second link's words are a server-only message", () => {
  assert.ok(!(CLIENT_NAMESPACES as readonly string[]).includes("skipLinks"));
  assert.equal(messages.skipLinks.toContact, "Μετάβαση στην επικοινωνία");
});

test("the pages with a target are the served pages that hold such a section, as the site's paths", () => {
  const content = doctorExample();
  const expected = resolvedPages(content)
    .filter((page) => page.enabled && page.sections.some((section) => section.type === "contact-form" || section.type === "contact-details"))
    .map((page) => (page.slug === "home" ? "/" : `/${page.slug}`));
  assert.ok(expected.includes("/contact"));
  assert.deepEqual(contactSkipPaths(content), expected);
  assert.equal(CONTACT_SKIP_ID, "page-contact");
});
