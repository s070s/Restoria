import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { registry } from "@/components/sections";
import { resolveLocale } from "@/lib/content-resolve";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { proseSplitPreset, type ProseLink } from "@/lib/parts/presets/prose";
import { PROSE_SPLIT_CLASS, PROSE_SPLIT_SIDE_CLASS, PROSE_TEXT_CLASS, PROSE_WIDTH_CLASS, type PresetTree } from "@/lib/parts/recipes";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

/*
 * «Τίτλος αριστερά» (RS-UI-V10), a look of the text section: the heading in a left column, the text and one link in the right.
 */

const BODY = "Κείμενο.\n\n- πρώτο\n- δεύτερο";
const LINK: ProseLink = { label: "Κλείστε ραντεβού", href: "/contact" };

const draw = (preset: PresetTree) => parseMarkup(siteHtml(drawPreset(preset, "h2", NO_SITE_DATA) as ReactNode, "el"));

/** A text section as the editor stores it, with a short list and a button. */
const STORED = {
  heading: { el: "Η προσέγγισή μας", en: "Our approach" },
  body: { el: BODY, en: "Text.\n\n- first\n- second" },
  linkLabel: { el: "Κλείστε ραντεβού", en: "Book" },
  linkHref: "/el/contact",
};

/** The stored section as the site draws it in Greek. */
function site(bag: Record<string, unknown>): string {
  const readers = fixedReaders(loadContent(DOCTOR_EXAMPLE));
  const node = registry.prose({ props: resolveLocale(bag, "el"), locale: "el", as: "h2", readers });
  return siteHtml(node as ReactNode, "el");
}

test("«Τίτλος αριστερά»: the editor offers it after the present widths, the preview follows, and switching back is identical", () => {
  const { chosen } = assertLookSwitch({ type: "prose", look: "split", variant: "width", bag: STORED });
  const [box] = parseMarkup(chosen).querySelectorAll("section");
  assert.deepEqual(
    box.children.map((child) => child.tag),
    ["h2", "div"],
    "the heading comes before the text",
  );
  assert.equal(box.querySelectorAll("li").length, 2);
  assert.deepEqual(
    box.querySelectorAll("a").map((link) => link.text),
    ["Κλείστε ραντεβού"],
  );
});

test("«Τίτλος αριστερά»: a script address draws no button", () => {
  const html = site({ ...STORED, width: "split", linkHref: "javascript:alert(1)" });
  assert.equal(parseMarkup(html).querySelectorAll("a").length, 0);
  assert.ok(!html.includes("javascript:"), html);
});

test("«Τίτλος αριστερά»: the button fields stored under the narrow width change nothing there", () => {
  const bare = { heading: STORED.heading, body: STORED.body };
  assert.equal(site({ ...STORED, width: "narrow" }), site({ ...bare, width: "narrow" }));
});

test("split: the heading comes first, then a side column with the text and one link", () => {
  const markup = draw(proseSplitPreset({ heading: "Η προσέγγισή μας", body: BODY, link: LINK }));
  const [box] = markup.querySelectorAll("section");
  assert.equal(box.attrs.class, PROSE_SPLIT_CLASS);
  const [heading, side, ...more] = box.children;
  assert.equal(more.length, 0);
  assert.equal(heading.tag, "h2");
  assert.equal(side.attrs.class, PROSE_SPLIT_SIDE_CLASS);
  const links = side.querySelectorAll("a");
  assert.deepEqual(
    links.map((link) => [link.text, link.attrs.href.endsWith("/contact")]),
    [[LINK.label, true]],
  );
  assert.equal(side.children.at(-1), links[0], "the link follows the text");
});

test("split: the body's «- » lines draw as a list", () => {
  const markup = draw(proseSplitPreset({ heading: "Τίτλος", body: BODY }));
  const list = markup.querySelector("ul");
  assert.ok(list?.attrs.class.endsWith(PROSE_TEXT_CLASS), list?.attrs.class);
  assert.deepEqual(
    list?.children.map((item) => item.text),
    ["πρώτο", "δεύτερο"],
  );
});

test("split: without a heading the text and link sit in the narrow column, with no empty left column", () => {
  const markup = draw(proseSplitPreset({ body: BODY, link: LINK }));
  const [box] = markup.querySelectorAll("section");
  assert.equal(box.attrs.class, PROSE_WIDTH_CLASS.narrow);
  assert.deepEqual(
    box.children.map((child) => child.attrs.class),
    [PROSE_SPLIT_SIDE_CLASS],
  );
});

test("split: with no label or no address, no link is drawn", () => {
  for (const link of [null, undefined, { label: " ", href: "/contact" }, { label: "Κείμενο", href: "" }]) {
    assert.equal(draw(proseSplitPreset({ heading: "Τίτλος", body: BODY, link })).querySelectorAll("a").length, 0, JSON.stringify(link));
  }
});
