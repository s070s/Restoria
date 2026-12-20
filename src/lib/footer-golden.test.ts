import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { Footer } from "@/components/layout/footer";
import { SiteShell } from "@/components/layout/site-shell";
import { FOOTER_LEGAL_ROW_CLASS } from "@/lib/parts/frame-recipes";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * Golden HTML of the doctor example's footer, both locales (plan 36): the footer every site draws, with the social
 * row full (DoctorAnytime, WhatsApp, Viber and all eight profiles). New footer options must be opt-in, so a site that
 * sets none of them keeps this markup byte for byte. The files were written from the footer as it was before
 * `site.footer.brandIcons` existed. `UPDATE_GOLDENS=1 npm test` rewrites them — only with an approved reason in the
 * commit message.
 */

const GOLDEN_DIR = join(fileURLToPath(new URL(".", import.meta.url)), "test-fixtures", "golden", "footer");
const UPDATE = process.env.UPDATE_GOLDENS === "1";

/** The first element of `type` in an element tree, walking `props.children` (function components are NOT called). */
function findElement(node: ReactNode, type: unknown): ReactElement | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

function footerHtml(locale: "el" | "en", raw: unknown = doctorExample, currentPath?: string): string {
  const readers = createReaders(parseContent(structuredClone(raw)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const footer = findElement(SiteShell({ readers, locale, currentPath, analytics: false, children: null }), Footer);
  assert.ok(footer, "SiteShell draws the footer");
  const intl = { locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(inRouter(locale, createElement(NextIntlClientProvider, intl, createElement(Footer, footer.props as ComponentProps<typeof Footer>))));
}

// The footer's language link reads the router's path (UXF2-B6-C), so the render needs the providers a page has.
const routerStub = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
function inRouter(locale: "el" | "en", node: ReactNode): ReactElement {
  return createElement(AppRouterContext.Provider, { value: routerStub as never }, createElement(PathnameContext.Provider, { value: `/${locale}` }, node));
}

for (const locale of ["el", "en"] as const) {
  test(`footer golden (${locale}): the doctor example's footer is unchanged`, () => {
    const file = join(GOLDEN_DIR, `doctor-${locale}.html`);
    const html = footerHtml(locale);
    // The year in the copyright line and the build's month in «Τελευταία ενημέρωση» are the clock's: blank them so the
    // file does not age.
    const stable = html.replace(/©\s*\d{4}/g, "© YEAR").replace(/(<p data-footer-updated="">[^:<]+: )[^<]+/g, "$1MONTH YEAR");
    if (UPDATE || !existsSync(file)) {
      assert.ok(UPDATE, `missing golden ${file}: run UPDATE_GOLDENS=1`);
      writeFileSync(file, stable);
      return;
    }
    assert.equal(stable, readFileSync(file, "utf8"));
  });
}

test("UXF2-B6-C (B6-08): the footer holds one plain link to the other language, right after the legal links in their group, never hidden", () => {
  for (const [locale, other, name] of [["el", "en", "English"], ["en", "el", "Ελληνικά"]] as const) {
    const html = footerHtml(locale);
    const links = [...html.matchAll(/<a\b[^>]*hrefLang="[a-z]+"[^>]*>/g)].map((match) => match[0]);
    assert.equal(links.length, 1, `${locale}: one link (a plain link also serves a visitor without JavaScript)`);
    const [link] = links;
    assert.ok(link.includes(`hrefLang="${other}"`) && link.includes(`lang="${other}"`) && link.includes(`href="/${other}`), link);
    assert.ok(!/class="[^"]*\bhidden\b/.test(link), "no hide class");
    const noscript = html.match(/<noscript>[\s\S]*?<\/noscript>/)?.[0] ?? "";
    assert.ok(!noscript.includes("hrefLang"), "no second copy in the no-JavaScript row");
    // The legal links and the language link share one group, so the last row keeps its two items (copyright, legal
    // links) and the legal links stay at the row's end on a wide screen.
    const group = new RegExp(`<div class="${FOOTER_LEGAL_ROW_CLASS}"><nav [^>]*>(?:(?!</nav>)[\\s\\S])*</nav><a [^>]*hrefLang="${other}"[^>]*>${name}</a></div>`);
    assert.match(html, group, `${locale}: the legal nav, then «${name}», in one group`);
  }
});

test("«Τελευταία ενημέρωση» (plan 42): opt-in, the build's month and year in each locale; off draws nothing", () => {
  const raw = structuredClone(doctorExample) as Record<string, any>;
  // The doctor example has it on (plan 42: every new site shows it); a site that never set it has it off.
  const readers = createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const year = String(new Date().getFullYear());
  for (const [locale, words] of [["el", "Τελευταία ενημέρωση: "], ["en", "Last updated: "]] as const) {
    const footer = findElement(SiteShell({ readers, locale, analytics: false, children: null }), Footer);
    const props = footer?.props as ComponentProps<typeof Footer>;
    assert.match(props.lastUpdated ?? "", new RegExp(`^\\p{L}+ ${year}$`, "u"), locale);
    const intl = { locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
      typeof NextIntlClientProvider
    >;
    const html = renderToStaticMarkup(inRouter(locale, createElement(NextIntlClientProvider, intl, createElement(Footer, props))));
    assert.ok(html.includes(`<p data-footer-updated="">${words}${props.lastUpdated}</p>`), locale);
  }
  const off = { ...raw, site: { ...raw.site, footer: { ...raw.site.footer, showUpdated: false } } };
  assert.ok(!footerHtml("el", off).includes("data-footer-updated"), "off: no line");
});

/** The doctor example with the footer newsletter on; `pages` is set only when given (the schema field of UXF-39). */
function withNewsletter(pages?: string): Record<string, any> {
  const raw = structuredClone(doctorExample) as Record<string, any>;
  raw.site.footer.newsletter = { enabled: true, title: { el: "Ενημερωτικό δελτίο", en: "Newsletter" }, body: { el: "Νέα του ιατρείου.", en: "Office news." }, ...(pages ? { pages } : {}) };
  return raw;
}

test("UXF-39 (R-162): footer.newsletter.pages «all» (and no value) draws the newsletter on every page, exactly as before", () => {
  for (const path of ["/", "/contact", "/services", "/privacy"]) {
    const unset = footerHtml("el", withNewsletter(), path);
    assert.ok(unset.includes("Ενημερωτικό δελτίο"), `unset on ${path}`);
    assert.equal(footerHtml("el", withNewsletter("all"), path), unset, `«all» draws the same markup as no value on ${path}`);
  }
});

test("UXF-39 (R-162): footer.newsletter.pages «home-contact» draws the newsletter on the home and contact pages only", () => {
  for (const [locale, title] of [["el", "Ενημερωτικό δελτίο"], ["en", "Newsletter"]] as const) {
    for (const path of ["/", "/contact", "/contact/"]) assert.ok(footerHtml(locale, withNewsletter("home-contact"), path).includes(title), `${locale} ${path} shows it`);
    for (const path of ["/services", "/services/cystoscopy", "/privacy", "/about"]) {
      const html = footerHtml(locale, withNewsletter("home-contact"), path);
      assert.ok(!html.includes(title), `${locale} ${path} hides the title`);
      assert.ok(!html.includes("Νέα του ιατρείου.") && !html.includes("Office news."), `${locale} ${path} hides the text`);
    }
  }
});

/** The same document with the newsletter switched off (`enabled: false` draws no column): the footer of a site without one. */
function withoutNewsletter(raw: Record<string, any>): Record<string, any> {
  const copy = structuredClone(raw);
  copy.site.footer.newsletter = { ...copy.site.footer.newsletter, enabled: false };
  return copy;
}

test("UXF-39 review (M2, L4): «home-contact» on the home and contact pages is the very markup of a footer with no limit (a <div>, not a <section>); elsewhere it is the footer of a site with no newsletter, grid included (no empty fourth column)", () => {
  for (const locale of ["el", "en"] as const) {
    for (const path of ["/", "/contact"]) assert.equal(footerHtml(locale, withNewsletter("home-contact"), path), footerHtml(locale, withNewsletter(), path), `${locale} ${path}`);
    for (const path of ["/services", "/privacy", "/about"]) {
      const html = footerHtml(locale, withNewsletter("home-contact"), path);
      assert.equal(html, footerHtml(locale, withoutNewsletter(withNewsletter()), path), `${locale} ${path}: the footer of a site without a newsletter`);
      assert.ok(html.includes("md:grid-cols-3 ") && !html.includes("lg:grid-cols-4"), `${locale} ${path}: the three-column grid`);
    }
  }
});

test("UXF-39 review (M2): the dr-deigmatias footer (newsletter on, no limit) is drawn as it was; with a limit, a page without the column gets the three-column grid", () => {
  const fixture = JSON.parse(readFileSync(join(GOLDEN_DIR, "..", "..", "dr-deigmatias", "content.json"), "utf8")) as Record<string, any>;
  const limited = structuredClone(fixture);
  limited.site.footer.newsletter.pages = "home-contact";
  for (const locale of ["el", "en"] as const) {
    const unlimited = footerHtml(locale, fixture, "/services");
    assert.ok(unlimited.includes("lg:grid-cols-4"), "no limit: the four-column grid, as before");
    assert.equal(footerHtml(locale, limited, "/"), footerHtml(locale, fixture, "/"), `${locale} /: the same markup as without a limit`);
    assert.equal(footerHtml(locale, limited, "/services"), footerHtml(locale, withoutNewsletter(fixture), "/services"), `${locale} /services: no empty column`);
  }
});

test("UXF-39 (R-162): the schema accepts footer.newsletter.pages «all» and «home-contact», and a document without it still loads and saves without the key", () => {
  assert.equal(parseContent(withNewsletter("home-contact")).site.footer.newsletter?.pages, "home-contact");
  assert.equal(parseContent(withNewsletter("all")).site.footer.newsletter?.pages, "all");
  assert.equal("pages" in (parseContent(withNewsletter()).site.footer.newsletter ?? {}), false);
});

test("the footer's newsletter column hands its own consent line and success message to the form, per locale (plan 39)", () => {
  const raw = structuredClone(doctorExample) as Record<string, any>;
  raw.site.footer.newsletter = {
    enabled: true,
    title: { el: "Ενημερωτικό", en: "Newsletter" },
    body: { el: "", en: "" },
    consentText: { el: "Με την εγγραφή σας αποδέχεστε την", en: "By subscribing you accept the" },
  };
  const readers = createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  for (const [locale, consent] of [["el", "Με την εγγραφή σας αποδέχεστε την"], ["en", "By subscribing you accept the"]] as const) {
    const footer = findElement(SiteShell({ readers, locale, analytics: false, children: null }), Footer);
    const newsletter = (footer?.props as ComponentProps<typeof Footer>).newsletter;
    assert.equal(newsletter?.consentText, consent, locale);
    assert.equal(newsletter?.successMessage, undefined, "unset: the form's own message");
  }
});
