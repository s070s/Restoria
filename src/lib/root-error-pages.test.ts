import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import GlobalError from "@/app/global-error";

// UXF2-B6-C (B6-20, B6-21): the two whole-document pages that stand outside the locale layout.

// The 404 imports the generated fonts module, whose `next/font` calls only run inside a Next build: in this test it
// is a module that names no font class, so the page itself can be drawn.
const FONTS_MODULE = "@/generated/fonts";
const FONTS_STAND_IN = "data:text/javascript,export const fontClassNames = 'fonts';";
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === FONTS_MODULE) return { url: FONTS_STAND_IN, shortCircuit: true };
    return nextResolve(specifier, context);
  },
});

const noop = () => {};

/** The error page as the browser draws it: the language comes from the address, so the test sets one. */
function errorPageAt(pathname: string): string {
  const globals = globalThis as unknown as { window?: unknown };
  const before = globals.window;
  globals.window = { location: { pathname } };
  try {
    return renderToStaticMarkup(createElement(GlobalError, { error: new Error("boom"), reset: noop }));
  } finally {
    globals.window = before;
  }
}

/** The root 404 page as the build writes it. */
async function notFoundPage(): Promise<string> {
  const { default: NotFound } = (await import("@/app/global-not-found")) as { default: ComponentType };
  return renderToStaticMarkup(createElement(NotFound));
}

test("B6-21: the root 404 has exactly one h1, hidden from sight, naming both titles (the English half marked lang=en), before the language blocks", async () => {
  const html = await notFoundPage();
  const headings = [...html.matchAll(/<h1\b[^>]*>[\s\S]*?<\/h1>/g)].map((match) => match[0]);
  assert.equal(headings.length, 1, "one h1");
  const [heading] = headings;
  assert.ok(heading.includes("position:absolute") && heading.includes("clip:rect(0 0 0 0)"), "hidden visually, read by a screen reader");
  assert.match(heading, /^<h1[^>]*>[^<]+ \/ <span lang="en">[^<]+<\/span><\/h1>$/, "both titles, the English half marked");
  assert.ok(html.indexOf("<h1") < html.indexOf('id="nf-blocks"'), "the heading comes before the language blocks");
  // The visible Greek title is a paragraph with the heading's old space under it (0.67em of its 2rem).
  assert.match(html, /<div id="nf-el"><p style="margin-top:1rem;margin-bottom:0.67em;font-size:2rem;font-weight:500;[^"]*">[^<]+<\/p>/);
});

test("AUD-12-a-001: the root 404 figure fades to 0.8 like the lines under it (4.5:1 on white), not 0.6", async () => {
  const html = await notFoundPage();
  assert.ok(html.includes('<p style="opacity:0.8;letter-spacing:0.2em">404</p>'), "the figure's style");
  assert.ok(!html.includes("opacity:0.6"), "no 0.6 fade left");
});

test("AUD-11-h-004: the root 404 prints without its buttons: the print block is in its style, the link rows carry the ids", async () => {
  const html = await notFoundPage();
  assert.ok(
    // !important: the rows carry an inline `display: flex`, which beats a plain rule (AUD-11 re-audit).
    html.includes("@media print{#nf-links,#nf-actions a:not(#nf-call){display:none!important}#nf-call{border:0!important;padding:0!important}}"),
    "the print block",
  );
  assert.match(html, /<div id="nf-links"/, "the home and contact row");
  // The book and call row exists only for a site with a booking button or a phone.
  if (html.includes('id="nf-actions"')) assert.ok(!html.includes('id="nf-call"') || html.indexOf('id="nf-actions"') < html.indexOf('id="nf-call"'));
});

test("UXF3-C14-X (C4-07): the error page offers a way home beside «Δοκιμή ξανά», in the address's language", () => {
  assert.match(errorPageAt("/el/services"), /<a href="\/"[^>]*>Αρχική σελίδα<\/a>/);
  assert.match(errorPageAt("/en/services"), /<a href="\/en"[^>]*>Home page<\/a>/);
});

test("B6-20: the error page speaks Greek by default and English under /en, light unless the visitor prefers dark", () => {
  const greek = errorPageAt("/el/services");
  assert.ok(greek.includes('<html lang="el"') && greek.includes("Κάτι πήγε στραβά") && greek.includes("Δοκιμή ξανά"));
  const english = errorPageAt("/en/services");
  assert.ok(english.includes('<html lang="en"'), "the document language");
  assert.ok(english.includes("Something went wrong"), "the title");
  assert.ok(english.includes("The page did not load. Please try refreshing in a moment."), "the message");
  assert.ok(english.includes("Try again"), "the button");
  assert.ok(!english.includes("Κάτι πήγε στραβά"), "no Greek left");
  for (const html of [greek, english]) {
    assert.ok(html.includes("body{background:#ffffff;color:#1a1a1a}"), "light by default");
    // The dark colours only inside the media rule, none in an inline style.
    const withoutDarkRule = html.replace("@media (prefers-color-scheme: dark){body{background:#0c0b09;color:#f3ede3}}", "");
    assert.notEqual(withoutDarkRule, html, "dark only through the media query");
    assert.ok(!withoutDarkRule.includes("#0c0b09") && !withoutDarkRule.includes("#f3ede3"), "no dark colour outside it");
    assert.ok(!html.includes("text-transform"), "no capitals");
  }
});
