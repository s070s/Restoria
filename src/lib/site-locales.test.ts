import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import doctorExample from "../../content/examples/doctor.content.json";
import { LanguageSwitcher } from "@/components/layout/language-switcher";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { runSeoChecklist, seoChecklistPaths } from "@/lib/seo-checklist";
import { siteLocales } from "@/lib/site-locales";
import el from "../messages/el.json";

/** The per-site English switch (plan 39 A3): `identity.englishEnabled`, default on. */

const withEnglish = (englishEnabled: boolean) => {
  const raw = JSON.parse(JSON.stringify(doctorExample)) as { identity: Record<string, unknown> };
  raw.identity.englishEnabled = englishEnabled;
  return parseContent(raw);
};

test("siteLocales: Greek always, English only while its switch is on", () => {
  assert.deepEqual(siteLocales(true), ["el", "en"]);
  assert.deepEqual(siteLocales(false), ["el"]);
});

test("a document without the field still loads, with English on; the field round-trips", () => {
  const raw = JSON.parse(JSON.stringify(doctorExample)) as { identity: Record<string, unknown> };
  delete raw.identity.englishEnabled;
  assert.equal(parseContent(raw).identity.englishEnabled, true);
  assert.equal(withEnglish(false).identity.englishEnabled, false);
});

test("the readers hand out the site's locales", () => {
  assert.deepEqual(createReaders(withEnglish(true), { assertSample: false }).getLocales(), ["el", "en"]);
  assert.deepEqual(createReaders(withEnglish(false), { assertSample: false }).getLocales(), ["el"]);
});

test("the SEO checklist visits only the built locales", () => {
  const both = seoChecklistPaths(withEnglish(true));
  const greekOnly = seoChecklistPaths(withEnglish(false));
  assert.ok(both.some((path) => path.startsWith("/en")));
  assert.ok(greekOnly.length > 0 && greekOnly.every((path) => path.startsWith("/el")));
  assert.equal(greekOnly.length * 2, both.length);
});

test("the SEO checklist asks for en hreflang only on a site built in English", async () => {
  const page = (hreflangs: string[]) =>
    [
      "<title>T</title>",
      '<meta name="description" content="D"/>',
      "<h1>H</h1>",
      ...hreflangs.map((language) => `<link rel="alternate" hrefLang="${language}" href="https://x.test/el"/>`),
      '<script type="application/ld+json">{}</script>',
      '<meta name="robots" content="noindex"/>',
      '<link rel="icon" href="/favicon.ico"/>',
    ].join("");
  const run = (englishEnabled: boolean) =>
    runSeoChecklist({
      content: withEnglish(englishEnabled),
      baseUrl: "https://x.test",
      loadPage: async (pathname) => page(["el", "x-default"]).replace("/el", pathname),
      loadSitemap: async () => "https://x.test",
      faviconResolves: async () => true,
    });
  const hreflangFailures = async (englishEnabled: boolean) =>
    (await run(englishEnabled)).failures.filter((failure) => failure.check === "hreflang");
  assert.ok((await hreflangFailures(true)).some((failure) => failure.detail === 'missing hreflang="en"'));
  assert.deepEqual(await hreflangFailures(false), []);
});

// --- the language switch -------------------------------------------------------------------------------------------

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
  typeof NextIntlClientProvider
>;
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el/about" }, createElement(NextIntlClientProvider, intl, node)),
    ),
  );

test("the language switch hides on a site built in one language, shows on a two-language one", () => {
  assert.equal(render(createElement(LanguageSwitcher, { locales: ["el"] })), "");
  assert.match(render(createElement(LanguageSwitcher, { locales: ["el", "en"] })), /hrefLang="en"|hreflang="en"/);
  assert.match(render(createElement(LanguageSwitcher, {})), /ΕΛ[\s\S]*EN/);
});
