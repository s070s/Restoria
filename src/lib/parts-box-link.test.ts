import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { drawTree, NO_WORDS } from "@/components/parts/draw-part";
import { ALL_PARTS } from "@/components/parts/render-part";
import { readFileSync } from "node:fs";
import { MAX_COMPONENT_NESTING } from "@/lib/parts/limits";
import { partProblem, partWarning, treeWarnings } from "@/lib/parts/editor-checks";
import { treeNotes } from "@/app/admin/parts-editor";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { Part } from "@/lib/parts/schema";
import messages from "@/messages/el.json";

/**
 * Audit ENGINE2-12: a clickable box draws its link on its first text only, so a box without a text says so in the
 * editor (a warning: the section stays on the site), and a link inside its rich text sits above the stretched link.
 */

const LINK = { type: "link", href: "/contact" };
const picture: Part = { id: "pic", kind: "image", props: { src: "content/media/a.jpg", alt: { el: "α", en: "a" } } };
const rich: Part = { id: "rich", kind: "rich", props: { text: "Δείτε [τη σελίδα](/services)." } };
const text: Part = { id: "title", kind: "text", props: { role: "title", text: "Τίτλος" } };

const box = (children: Part[], props: object = { link: LINK }): Part => ({ id: "card", kind: "box", props, children }) as Part;

test("a linked box with no text part is warned about, and is no problem that keeps the section off the site", () => {
  const imageOnly = box([picture, rich]);
  assert.equal(partWarning(imageOnly), "box-link-text");
  assert.equal(partProblem(imageOnly), null);
  assert.deepEqual([...treeWarnings(imageOnly)], [["card", "box-link-text"]]);
});

test("a linked box holding only a list of pictures is warned about: the list draws no link of its own", () => {
  const gallery: Part = { id: "pics", kind: "list", props: { display: "grid" }, children: [picture, { ...picture, id: "pic2" }] } as Part;
  const linked = box([gallery]);
  assert.equal(partWarning(linked), "box-link-text");
  assert.deepEqual([...treeWarnings(linked)], [["card", "box-link-text"]]);
  const withText: Part = { ...gallery, children: [picture, text] } as Part;
  assert.equal(partWarning(box([withText])), null, "a text inside the list carries the link");
});

test("the editor shows a warning as its own «Προσοχή» note, never as the red «Σφάλμα» mark", () => {
  const editor = readFileSync(new URL("../app/admin/parts-editor.tsx", import.meta.url), "utf8");
  const marks = /function partMarks\([\s\S]*?\n}\n/.exec(editor.replaceAll("\r\n", "\n"))?.[0] ?? "";
  assert.ok(marks.length > 0 && !marks.includes("WARNINGS") && !marks.includes("PartWarning"), "the error marks hold no warning");
  assert.match(editor, /className="parts-warning">\{ui\("Προσοχή"\)\}/);
  assert.match(editor, /className="save-status save-status-warn">\s*\{note\}/);
});

test("a box with a text, no link, or a link that is already a problem gets no warning", () => {
  assert.equal(partWarning(box([picture, text])), null);
  assert.equal(partWarning(box([picture, rich], {})), null);
  assert.equal(partWarning(box([picture, rich], { link: { type: "link", href: "javascript:alert(1)" } })), null);
  assert.equal(partWarning(picture), null);
});

test("RES-CPE-03: a text with no words carries no link, so a linked box holding only such texts is warned about", () => {
  const empty: Part = { id: "none", kind: "text", props: { text: "" } };
  const blank: Part = { id: "blank", kind: "text", props: { text: "   " } };
  assert.equal(partWarning(box([empty])), "box-link-text");
  assert.equal(partWarning(box([picture, blank])), "box-link-text");
  assert.equal(partWarning(box([empty, text])), null, "one text with words is enough");
});

test("RES-CPE-03: a component carries the link only when its tree holds a text with words", () => {
  const use: Part = { id: "place", kind: "use", props: { component: "card" } } as Part;
  const wordsComponent = box([text], {});
  const emptyComponent = box([{ id: "none", kind: "text", props: { text: "" } }, picture], {});
  assert.equal(partWarning(box([use]), { card: wordsComponent }), null);
  assert.equal(partWarning(box([use]), { card: emptyComponent }), "box-link-text");
  assert.equal(partWarning(box([use]), {}), "box-link-text", "a component that is not saved draws nothing");
  assert.equal(partWarning(box([use])), null, "with no component trees given the editor cannot tell, so it stays silent");
  assert.deepEqual([...treeWarnings(box([use]), { card: emptyComponent })], [["card", "box-link-text"]]);
});

test("RES-CPE-03: the editor's notes carry the box-link note for a box whose only carrier is a component with no text", () => {
  const use: Part = { id: "place", kind: "use", props: { component: "card" } } as Part;
  const emptyComponent = box([picture], {});
  const notes = treeNotes(box([use]), { card: emptyComponent });
  assert.deepEqual([...notes.keys()], ["card"]);
  assert.match(notes.get("card") ?? "", /σύνδεσμος του κουτιού/);
  assert.equal(treeNotes(box([use]), { card: box([text], {}) }).size, 0);
});

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

function draw(tree: Part): string {
  const data = { ...NO_SITE_DATA, mediaUrl: () => null };
  const drawn = drawTree(tree, "h2", { data, recipes: {}, words: NO_WORDS, scope: "test", drawers: ALL_PARTS });
  // The locale-aware Link needs the providers a page gives it.
  const inRouter = createElement(AppRouterContext.Provider, { value: router as never }, createElement(PathnameContext.Provider, { value: "/el" }, drawn));
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, inRouter));
}

test("a link inside the rich text of a linked box is raised above the stretched link; outside a linked box it is as before", () => {
  const linked = draw(box([text, rich]));
  assert.match(linked, /<a class="[^"]*relative z-10" href="\/el\/services">/);
  const plain = draw({ id: "card", kind: "box", children: [text, rich] } as Part);
  assert.ok(!plain.includes("relative z-10"));
});

const placing = (component: string, overrides?: object): Part => ({ id: "place", kind: "use", props: { component, ...(overrides ? { overrides } : {}) } }) as Part;

test("T3: a bound text carries the link, so no false warning", () => {
  const bound: Part = { id: "name", kind: "text", props: { text: { bind: "name" } } } as Part;
  assert.equal(partWarning(box([bound])), null);
});

test("T3: a component whose empty text gets words from the place's overrides carries the link", () => {
  const empty: Part = { id: "none", kind: "text", props: { text: "" } };
  const component = box([empty], {});
  assert.equal(partWarning(box([placing("card")]), { card: component }), "box-link-text", "without the override the text has no words");
  assert.equal(partWarning(box([placing("card", { none: { text: "Λέξεις" } })]), { card: component }), null);
});

test("T3: a component placed inside another component is followed down to its text", () => {
  const roots = { card: box([placing("inner")], {}), inner: box([text], {}) };
  assert.equal(partWarning(box([placing("card")]), roots), null);
  assert.equal(partWarning(box([placing("card")]), { card: roots.card, inner: box([picture], {}) }), "box-link-text");
});

test("T3: a component that places itself ends the walk and is warned about", () => {
  assert.equal(partWarning(box([placing("card")]), { card: box([placing("card")], {}) }), "box-link-text");
});

test("I2: components nest only as deep as the site draws them (MAX_COMPONENT_NESTING), so a text below that is no carrier", () => {
  const chain = (length: number): Record<string, Part> => {
    const roots: Record<string, Part> = {};
    for (let index = 1; index <= length; index += 1) {
      roots["c" + index] = box([index === length ? text : placing("c" + (index + 1))], {});
    }
    return roots;
  };
  assert.equal(partWarning(box([placing("c1")]), chain(MAX_COMPONENT_NESTING)), null, "the deepest component the site draws");
  assert.equal(partWarning(box([placing("c1")]), chain(MAX_COMPONENT_NESTING + 1)), "box-link-text", "one more is left out by the site");
});
