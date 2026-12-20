/**
 * Writes one static HTML page: the doctor example's home page drawn on the server by the engine's own `SectionRenderer`, with a
 * scroll entrance on every section after the first and a load entrance on the last one, and the theme stylesheet the engine
 * generates for them (RS-ANIM-03). The editor run opens it with scripts off (`anim-runtime.mjs`), the check of design rule 18: a page
 * with entrances shows everything without JavaScript, because the server markup never holds a waiting state.
 *
 *   node --import tsx scripts/e2e-steps/anim-fixture-page.mts <output .html file>
 *
 * Run from the repository root (the `@/` paths and the message files are read from there). The page has no site CSS and no script: it
 * holds the server markup and the generated animation rules only, which is all this check needs.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { SectionRenderer } from "@/components/sections";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";

const output = process.argv[2];
if (!output) {
  console.error("usage: node --import tsx scripts/e2e-steps/anim-fixture-page.mts <output .html file>");
  process.exit(2);
}

const document = parseContent(JSON.parse(readFileSync("content/examples/doctor.content.json", "utf8")));
const home = document.pages.find((page) => page.slug === "home");
if (!home) throw new Error("the doctor example has no home page");
const last = home.sections.length - 1;
home.sections.forEach((section, index) => {
  if (index === 0 || !("type" in section)) return;
  const enter = index === last ? { effect: "fade", trigger: "load", duration: 500 } : { effect: "slide", distance: 60, duration: 500 };
  Object.assign(section, { animation: { enter } });
});

const readers = createReaders(document, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
const page = readers.getPage("home", "el");
if (!page) throw new Error("the home page does not resolve");
const provider = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const sections = renderToStaticMarkup(createElement(NextIntlClientProvider, provider, createElement(SectionRenderer, { sections: page.sections, locale: "el", readers })));
const html = `<!doctype html><html lang="el"><head><meta charset="utf-8"><style>${readers.getThemeStyleSheet()}</style></head><body><main>${sections}</main></body></html>`;
writeFileSync(output, html);
console.log(`anim-fixture-page: wrote ${output} (${html.length} bytes)`);
