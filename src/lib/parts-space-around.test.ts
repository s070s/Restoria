import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PartsSection } from "@/components/parts/parts-section";
import { PART_SPECS, type PartStyleField } from "@/lib/field-specs/parts";
import { detachInstance } from "@/lib/parts/component-edits";
import { aroundClasses, usesSpaceAround } from "@/lib/parts/part-classes";
import type { PartsData } from "@/lib/parts/parts-data";
import { resolvePartTree, type PartsSources } from "@/lib/parts/resolve";
import { Part, type UsePart } from "@/lib/parts/schema";
import { SPACE_ABOVE, SPACE_AROUND_CSS, SPACE_BELOW } from "@/lib/parts/style-classes";
import { PART_KINDS, SPACE_STEPS } from "@/lib/parts/tokens";
import en from "@/messages/en.json";

/*
 * «Απόσταση πάνω» / «Απόσταση κάτω» (plan 62 Phase 5, K4): every part but the spacer may keep a room above and below
 * it, per device. Unset, nothing changes: no class and no rule, so the sites that set none keep their markup and CSS.
 */

const DATA: PartsData = {
  locale: "en",
  mediaUrl: () => null,
  mediaDimensions: () => null,
  actions: { book: { href: "https://book.example/", external: true, label: null }, call: { href: "tel:+302101234567", external: false } },
  formDefinition: () => null,
  turnstileSiteKey: null,
  deliveryEnabled: false,
  siteMapUrl: null,
  calcom: { username: null, eventType: null },
};

const NO_SOURCES: PartsSources = { component: () => null, listItems: () => [], siteValue: () => undefined };

function draw(root: unknown, sources: PartsSources = NO_SOURCES): string {
  const tree = resolvePartTree(Part.parse(root), sources);
  const intl = { locale: "en", messages: en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(PartsSection, { tree, as: "h2", data: DATA })));
}

/** A drawn part's stored style values, whatever its kind. */
function styleOf(part: Part | undefined): Record<string, unknown> | undefined {
  return part?.style as Record<string, unknown> | undefined;
}

const paragraph = (id: string, extra: Record<string, unknown> = {}) => ({ id, kind: "text", props: { text: `Words ${id}` }, ...extra });

test("the classes are the engine's own, one per step and device, never a Tailwind name", () => {
  for (const table of [SPACE_ABOVE, SPACE_BELOW]) {
    assert.equal(table.phone.none, "", "the phone's none needs no class");
    for (const step of SPACE_STEPS) {
      for (const device of ["tablet", "desktop"] as const) assert.match(table[device][step], /^rs-[td]-(above|below)-[a-z]+$/);
      if (step !== "none") assert.match(table.phone[step], /^rs-(above|below)-[a-z]+$/);
    }
  }
});

test("the stylesheet: phone rules first, then the tablet's and the desktop's at Tailwind's sm and lg edges", () => {
  assert.match(SPACE_AROUND_CSS, /^\.rs-above-xs\{margin-top:0\.5rem\}/);
  assert.ok(SPACE_AROUND_CSS.includes(".rs-below-xl{margin-bottom:3rem}"));
  assert.ok(SPACE_AROUND_CSS.includes("@media (min-width:40rem){.rs-t-above-none{margin-top:0}"));
  assert.ok(SPACE_AROUND_CSS.includes("@media (min-width:64rem){.rs-d-above-none{margin-top:0}"));
  assert.ok(!SPACE_AROUND_CSS.includes(".rs-above-none"), "the phone's none has no rule");
  assert.ok(SPACE_AROUND_CSS.indexOf("rs-t-") < SPACE_AROUND_CSS.indexOf("rs-d-"), "the desktop's rules win, written last");
});

test("classes cascade desktop → tablet → phone; unset or «Χωρίς» everywhere adds none; a spacer has none", () => {
  assert.equal(aroundClasses(Part.parse(paragraph("a"))), "");
  assert.equal(aroundClasses(Part.parse(paragraph("a", { style: { spaceAbove: "none" } }))), "");
  assert.equal(aroundClasses(Part.parse(paragraph("a", { style: { spaceAbove: "m" } }))), "rs-above-m");
  assert.equal(aroundClasses(Part.parse(paragraph("a", { style: { spaceBelow: "l" }, phone: { spaceBelow: "s" } }))), "rs-below-s rs-t-below-l");
  assert.equal(aroundClasses(Part.parse(paragraph("a", { tablet: { spaceAbove: "xl" }, phone: { spaceAbove: "none" } }))), "rs-t-above-xl rs-d-above-none");
  assert.equal(aroundClasses(Part.parse({ id: "s", kind: "spacer", props: { height: "m" } })), "");
});

test("schema: every kind but the spacer takes spaceAbove and spaceBelow, on the desktop, the tablet and the phone", () => {
  const spacer = { id: "s", kind: "spacer", props: { height: "m" } };
  assert.equal(Part.safeParse({ ...spacer, style: { spaceAbove: "m" } }).success, false);
  assert.equal(Part.safeParse({ ...spacer, phone: { spaceBelow: "m" } }).success, false);
  const parts: Record<string, unknown> = {
    box: { id: "p", kind: "box" },
    text: paragraph("p"),
    rich: { id: "p", kind: "rich", props: { text: "x" } },
    image: { id: "p", kind: "image", props: { src: "" } },
    button: { id: "p", kind: "button", props: { label: "x", target: { type: "action", action: "call" } } },
    icon: { id: "p", kind: "icon", props: { icon: "lucide:phone" } },
    list: { id: "p", kind: "list", props: { source: "own" } },
    video: { id: "p", kind: "video", props: { url: "" } },
    map: { id: "p", kind: "map" },
    form: { id: "p", kind: "form", props: { formId: "" } },
    divider: { id: "p", kind: "divider" },
    use: { id: "p", kind: "use", props: { component: "card" } },
  };
  for (const [kind, part] of Object.entries(parts)) {
    const spaced = { ...(part as object), style: { spaceAbove: "xs" }, tablet: { spaceBelow: "s" }, phone: { spaceAbove: "xl", spaceBelow: "none" } };
    assert.ok(Part.safeParse(spaced).success, kind);
  }
  assert.deepEqual(Object.keys(parts).sort(), PART_KINDS.filter((kind) => kind !== "spacer").sort(), "every kind but the spacer is tried");
});

test("field specs: «Απόσταση πάνω» and «Απόσταση κάτω» on every kind but the spacer, per device, «Χωρίς» by default", () => {
  for (const kind of PART_KINDS) {
    const names = PART_SPECS[kind].style.map((field) => field.name);
    if (kind === "spacer") {
      assert.ok(!names.includes("spaceAbove") && !names.includes("spaceBelow"));
      continue;
    }
    for (const name of ["spaceAbove", "spaceBelow"]) {
      const field: PartStyleField | undefined = PART_SPECS[kind].style.find((entry) => entry.name === name);
      if (!field || field.kind !== "choice") return assert.fail(`${kind}.${name}`);
      assert.equal(field.home, "style");
      assert.equal(field.devices, "all");
      assert.equal(field.default, "none");
      assert.deepEqual(
        field.options.map((option) => option.value),
        [...SPACE_STEPS],
      );
    }
    assert.equal(names.at(-1), "hidden", `${kind}: «Απόκρυψη» stays last`);
  }
});

test("drawing: no setting, no class and no stylesheet; a setting adds its classes and the sheet once per drawing", () => {
  const plain = draw({ id: "root", kind: "box", children: [paragraph("a"), { id: "d", kind: "divider" }] });
  assert.doesNotMatch(plain, /rs-|<style/);
  const spaced = draw({
    id: "root",
    kind: "box",
    children: [paragraph("a", { style: { spaceBelow: "m" } }), { id: "d", kind: "divider", style: { spaceAbove: "s" }, phone: { spaceAbove: "xs" } }],
  });
  assert.match(spaced, /<p class="leading-relaxed rs-below-m">Words a<\/p>/);
  assert.match(spaced, /<hr class="w-full border-border rs-above-xs rs-t-above-s"\/>/);
  assert.equal(spaced.split("<style").length - 1, 1, "one sheet");
  assert.ok(spaced.includes(SPACE_AROUND_CSS));
});

test("drawing: an icon keeps its inline-flex, a box and a list take their classes on their own element", () => {
  const html = draw({
    id: "root",
    kind: "box",
    children: [
      { id: "i", kind: "icon", props: { icon: "lucide:phone" }, style: { spaceAbove: "l" } },
      { id: "b", kind: "box", style: { spaceBelow: "xl" }, children: [paragraph("x")] },
      { id: "l", kind: "list", props: { source: "own", items: [{ title: "One" }] }, style: { spaceAbove: "s" }, children: [{ id: "t", kind: "text", props: { text: { bind: "title" } } }] },
    ],
  });
  assert.match(html, /<span class="inline-flex rs-above-l">/);
  assert.match(html, /<div class="flex flex-col rs-below-xl">/);
  assert.match(html, /<ul class="list-none grid grid-cols-1 gap-6 rs-above-s">/);
});

test("components: a use part's room above and below goes to its component's root, drawn and detached", () => {
  const card = Part.parse({ id: "card", kind: "box", style: { spaceAbove: "xs" }, children: [paragraph("w")] });
  const sources: PartsSources = { ...NO_SOURCES, component: (id) => (id === "card" ? card : null) };
  const use: UsePart = { id: "c1", kind: "use", props: { component: "card" }, style: { spaceBelow: "l" }, phone: { spaceBelow: "s", hidden: false } };
  const host = Part.parse({ id: "root", kind: "box", children: [use] });
  const drawn = resolvePartTree(host, sources);
  const placed = drawn?.kind === "box" ? drawn.children?.[0] : undefined;
  assert.equal(styleOf(placed)?.spaceAbove, "xs", "the component's own stays");
  assert.equal(styleOf(placed)?.spaceBelow, "l");
  assert.deepEqual(placed?.phone, { spaceBelow: "s", hidden: false });
  assert.match(draw(host, sources), /<div class="flex flex-col rs-above-xs rs-below-s rs-t-below-l">/);

  const detached = detachInstance(host, "c1", card);
  assert.ok(typeof detached !== "string" && "kind" in detached);
  const copy = detached.kind === "box" ? detached.children?.[0] : undefined;
  assert.equal(styleOf(copy)?.spaceBelow, "l");
  assert.ok(Part.safeParse(detached).success);

  // A component whose root is a spacer takes no room: the spacer is room itself, and its schema has no such field.
  const spacerSources: PartsSources = { ...NO_SOURCES, component: () => Part.parse({ id: "gap", kind: "spacer", props: { height: "m" } }) };
  const onSpacer = resolvePartTree(host, spacerSources);
  const spacer = onSpacer?.kind === "box" ? onSpacer.children?.[0] : undefined;
  assert.equal(spacer?.kind, "spacer");
  assert.ok(Part.safeParse(spacer).success);
  assert.equal(usesSpaceAround(onSpacer as Part), false);
});
