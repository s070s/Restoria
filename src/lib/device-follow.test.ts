import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ReactNode } from "react";
import { ElementsAnimationsEditor } from "@/app/admin/animations-behaviors";
import { DeviceContext, nextDevice } from "@/app/admin/device-context";
import type { PreviewDevice } from "@/app/admin/live-preview";
import { PartStyleControl } from "@/app/admin/parts-fields";
import { PART_SPECS } from "@/lib/field-specs/parts";
import type { Part } from "@/lib/parts/schema";
import { editorHtml, sourceText } from "@/lib/test-fixtures/spec-harness";

/**
 * One device choice (plan 62 Phase 5, P6): the freeform fields follow the editor's device and, in the inspector's
 * «Διάταξη», leave the switch to the inspector; a per-device field says «μόνο {device}» on the tablet and the phone;
 * «Κενό» is no longer offered by the add lists, while an element that is one keeps it.
 */

const noop = () => undefined;

test("the phone toolbar's one device button goes desktop → tablet → phone → desktop (RS-UX-FIX-08, UX-028)", () => {
  assert.equal(nextDevice("desktop"), "tablet");
  assert.equal(nextDevice("tablet"), "phone");
  assert.equal(nextDevice("phone"), "desktop");
});

function onDevice(device: PreviewDevice, node: ReactNode): string {
  return editorHtml(createElement(DeviceContext.Provider, { value: { device, setDevice: noop } }, node), { readOnly: false });
}

const ELEMENTS = {
  elements: [
    { id: "a", type: "text", props: {}, layout: { mobile: { x: 3 } } },
    { id: "b", type: "spacer", props: {}, layout: {} },
  ],
};

function freeform(pane?: "content" | "look" | "layout"): ReactNode {
  return createElement(ElementsAnimationsEditor, { props: ELEMENTS, onChange: noop, modalBlockOptions: [], pane });
}

test("the freeform fields follow the editor's device; the inspector's «Διάταξη» has no switch of its own", () => {
  const sidebar = onDevice("tablet", freeform());
  assert.match(sidebar, /aria-pressed="true" class="locale-tab locale-tab-active">Tablet</);
  const layout = onDevice("phone", freeform("layout")).replace(/<style[^>]*>[^]*?<\/style>/g, "");
  assert.ok(!layout.includes("locale-tab"), "no screen-size buttons in the inspector's pane");
  assert.equal(layout.split("μόνο Κινητό").length - 1, ELEMENTS.elements.length, "each element says the device");
  assert.ok(!onDevice("desktop", freeform("layout")).includes("data-device-badge"), "no badge on the desktop");
  assert.match(sourceText("src/app/admin/panels/section-inspector.tsx"), /activeTab === "layout" \? <DeviceSwitch place="inspector" \/> : null/);
});

test("«Κενό» is offered only to an element that already is one, and no longer in the «Σύνθεση» tiles", () => {
  const html = onDevice("desktop", freeform("content"));
  const selects = html.split("<select").slice(1);
  assert.equal(selects.length, 2);
  assert.ok(!selects[0].includes('value="spacer"'), "a text element is not offered «Κενό»");
  assert.ok(selects[1].includes('value="spacer"'), "a spacer keeps its own type");
  assert.match(sourceText("src/app/admin/parts-palette.tsx"), /\{ADDABLE_PART_KINDS\.map\(\(kind\) => \{/);
});

test("a part's per-device style field says «μόνο {device}» on the tablet and the phone; a shared one never", () => {
  const box = { id: "b1", kind: "box", style: {}, children: [] } as unknown as Part;
  const perDevice = PART_SPECS.box.style.find((field) => field.devices === "all")!;
  const shared = PART_SPECS.box.style.find((field) => field.devices === undefined)!;
  const control = (field: typeof perDevice, device: PreviewDevice) =>
    editorHtml(createElement(PartStyleControl, { kind: "box", field, part: box, device, onChange: noop }), { readOnly: false });
  assert.ok(control(perDevice, "phone").includes("μόνο Κινητό"));
  assert.ok(control(perDevice, "tablet").includes("μόνο Tablet"));
  assert.ok(!control(perDevice, "desktop").includes("data-device-badge"));
  assert.ok(!control(shared, "phone").includes("data-device-badge"));
});
