import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ListRowActions } from "@/app/admin/field-kit";

/**
 * UXF-40 (R-178, R-179): the up/down movers, the outline's handle and the page menu's trigger are lucide icons, not
 * text glyphs, and the movers say what they do in a tooltip while the accessible name keeps naming the row.
 */

const root = process.cwd();
const source = (file: string) => readFileSync(join(root, file), "utf8");

test("the list row's movers are arrow icons with a «Μετακίνηση πάνω/κάτω» tooltip and a name that says the row", () => {
  const html = renderToStaticMarkup(createElement(ListRowActions, { index: 1, count: 3, label: "Τίτλος 2", onMove() {}, onRemove() {} }));
  assert.match(html, /<button[^>]*data-row-action="up"[^>]*aria-label="Μετακίνηση πάνω: Τίτλος 2"[^>]*title="Μετακίνηση πάνω"[^>]*><svg[^>]*lucide-arrow-up/);
  assert.match(html, /<button[^>]*data-row-action="down"[^>]*aria-label="Μετακίνηση κάτω: Τίτλος 2"[^>]*title="Μετακίνηση κάτω"[^>]*><svg[^>]*lucide-arrow-down/);
  assert.ok(!/[↑↓]/.test(html), "no text glyph is left");
});

test("the form builder's and the composition's movers are icons with tooltips too, and the outline handle and page menu use icons", () => {
  for (const file of ["src/app/admin/forms-builder.tsx", "src/app/admin/parts-editor.tsx"]) {
    const text = source(file);
    assert.ok(!/^\s*[↑↓]\s*$/m.test(text), `${file}: a mover still shows a text glyph`);
    assert.ok(text.includes('title={ui("Μετακίνηση πάνω")}') && text.includes('title={ui("Μετακίνηση κάτω")}'), `${file}: the movers have no tooltip`);
    assert.ok(text.includes("<ArrowUp") && text.includes("<ArrowDown"), `${file}: the movers are no icons`);
  }
  assert.ok(!source("src/app/admin/outline.tsx").includes('<span aria-hidden="true">⋮⋮</span>'), "the outline handle is a text glyph");
  assert.ok(source("src/app/admin/outline.tsx").includes("<GripVertical"));
  assert.ok(!source("src/app/admin/panels/page-tabs.tsx").includes('<span aria-hidden="true">⋯</span>'), "the page menu's trigger is a text glyph");
  assert.ok(source("src/app/admin/panels/page-tabs.tsx").includes("<ChevronDown"), "V3-2: the page menu trigger is a down chevron (the ⋯ is the main menu's)");
});
