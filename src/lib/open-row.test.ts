import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import { openRow } from "@/lib/parts/presets/open-row";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import { OPEN_ROW_CHEVRON_CLASS, OPEN_ROW_SUMMARY_BASE_CLASS } from "@/lib/parts/recipes";
import { parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

const CLASSES = { row: "group", summary: OPEN_ROW_SUMMARY_BASE_CLASS, panel: "pb-4" };

/** One row with a title and a text, as the site's HTML. */
function drawRow(): string {
  const recipes: RecipeMap = { title: { className: "", tag: "span" } };
  const title = { id: "title", kind: "text" as const, props: { role: "paragraph" as const, text: "Τίτλος" } };
  const words = { id: "words", kind: "text" as const, props: { role: "paragraph" as const, text: "Κείμενο" } };
  const row = openRow("r", [title], [words], CLASSES, recipes);
  const tree = { id: "list", kind: "box" as const, children: [row] };
  return siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el");
}

test("openRow: a details whose summary holds the row and a chevron, over its panel", () => {
  const html = drawRow();
  const [row] = parseMarkup(html).querySelectorAll("details");
  assert.equal(row.attrs.class, CLASSES.row);
  assert.deepEqual(
    row.children.map((child) => [child.tag, child.attrs.class]),
    [
      ["summary", CLASSES.summary],
      ["div", CLASSES.panel],
    ],
  );
  const [summary, panel] = row.children;
  assert.equal(summary.text, "Τίτλος");
  assert.equal(panel.text, "Κείμενο");
  assert.ok(!html.includes("<script"), html);
});

test("openRow: the chevron is a decorative glyph, and the summary hides the browser's own marker", () => {
  const [summary] = parseMarkup(drawRow()).querySelectorAll("summary");
  const chevron = summary.querySelector("svg");
  assert.equal(chevron?.attrs["aria-hidden"], "true");
  for (const name of OPEN_ROW_CHEVRON_CLASS.split(" ")) assert.ok(chevron?.attrs.class.split(" ").includes(name), name);
  assert.ok(OPEN_ROW_SUMMARY_BASE_CLASS.split(" ").includes("list-none"));
  assert.ok(OPEN_ROW_SUMMARY_BASE_CLASS.includes("marker]:hidden"));
});
