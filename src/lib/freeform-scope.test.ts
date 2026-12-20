import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FreeformSection } from "@/components/sections/freeform";
import elMessages from "@/messages/el.json";

/**
 * Audit ENGINE2-02: a freeform section's placement CSS finds its cells by `data-el`, which is page-global. A copy, a
 * synced original, a «$ref» copy, a pop-up copy or an old document can hold the same element ids twice, so each
 * section prefixes its own cells' `data-el` and its own rules with a name unique to it.
 */

const intl = { locale: "el", messages: elMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;

const layout = (desktop: unknown, scroll = "none") => ({ desktop, tablet: null, mobile: null, animations: { scroll } });
const element = (id: string, desktop: unknown, scroll?: string) => ({ id, type: "text", props: { text: "x" }, layout: layout(desktop, scroll) });

/** Two sections that store exactly the same element ids but place them differently, drawn on one page. */
function twoSectionsHtml(): string[] {
  const first = { elements: [element("el-1", { x: 0, y: 0, w: 6, h: 1 }), element("el-2", null, "fade-in")] };
  const second = { elements: [element("el-1", { x: 6, y: 0, w: 6, h: 1 }), element("el-2", { x: 0, y: 1, w: 12, h: 1 }, "fade-in")] };
  const page = createElement(
    "main",
    null,
    createElement(FreeformSection, { key: "a", props: first, mediaUrl: () => null }),
    createElement(FreeformSection, { key: "b", props: second, mediaUrl: () => null }),
  );
  const html = renderToStaticMarkup(createElement(NextIntlClientProvider, intl, page));
  return html.split(/(?=<section)/).filter((part) => part.startsWith("<section"));
}

const selectorsOf = (sectionHtml: string): Set<string> => new Set([...sectionHtml.matchAll(/\[data-el="([^"]+)"\]/g)].map((match) => match[1]));
const cellsOf = (sectionHtml: string): Set<string> => new Set([...sectionHtml.matchAll(/<div [^>]*data-el="([^"]+)"/g)].map((match) => match[1]));

test("two freeform sections that share element ids draw CSS that cannot cross (ENGINE2-02)", () => {
  const [first, second] = twoSectionsHtml();
  assert.ok(first && second, "both sections are drawn");
  assert.equal(cellsOf(first).size, 2);
  assert.equal(cellsOf(second).size, 2);
  for (const name of selectorsOf(first)) assert.ok(!selectorsOf(second).has(name), `${name}: a rule of the first section also selects the second`);
  for (const name of cellsOf(first)) assert.ok(!cellsOf(second).has(name), `${name}: both sections draw a cell with this data-el`);
  // Each section's rules reach exactly its own cells, the scroll-effect cell (`Reveal`) included.
  assert.deepEqual([...selectorsOf(first)].sort(), [...cellsOf(first)].sort());
  assert.deepEqual([...selectorsOf(second)].sort(), [...cellsOf(second)].sort());
});

test("a section's prefix is only a prefix: the stored element id still ends the cell's name", () => {
  const [first] = twoSectionsHtml();
  for (const name of cellsOf(first)) assert.match(name, /^freeform[A-Za-z0-9_-]+-el-[12]$/);
});
