import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { drawPreset, PartsSection } from "@/components/parts/parts-section";
import { partsPopupTargets } from "@/lib/parts/checks";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { boxClassName, textClassName } from "@/lib/parts/part-classes";
import type { PartsData } from "@/lib/parts/parts-data";
import { resolvePartTree, type PartsSources } from "@/lib/parts/resolve";
import { Part, type BoxPart, type TextPart } from "@/lib/parts/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import * as classes from "@/lib/parts/style-classes";
import { cascade, deviceClasses, type DeviceTable } from "@/lib/parts/style-classes";
import en from "@/messages/en.json";

/*
 * The «Σύνθεση» renderer (plan 42 phase 2, step 2): the literal class table, the per-device cascade, the computed
 * heading levels, the clickable box, hiding, lists and components. The coverage page's goldens pin the whole markup.
 */

const DATA: PartsData = {
  locale: "en",
  mediaUrl: (path) => (typeof path === "string" && path ? `/media/${path.replace("content/media/", "")}` : null),
  mediaDimensions: () => null,
  actions: { book: { href: "https://book.example/", external: true, label: null }, call: { href: "tel:+302101234567", external: false } },
  formDefinition: () => null,
  turnstileSiteKey: null,
  deliveryEnabled: false,
  siteMapUrl: null,
  calcom: { username: null, eventType: null },
};

const NO_SOURCES: PartsSources = { component: () => null, listItems: () => [], siteValue: () => undefined };

function draw(root: unknown, as: "h1" | "h2" = "h2", sources: PartsSources = NO_SOURCES): string {
  const tree = resolvePartTree(Part.parse(root), sources);
  const intl = { locale: "en", messages: en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(PartsSection, { tree, as, data: DATA })));
}

let boxCount = 0;
const box = (children: unknown[], extra: Record<string, unknown> = {}) => ({ id: `box${(boxCount += 1)}`, kind: "box", children, ...extra });
const title = (id: string, words: string) => ({ id, kind: "text", props: { role: "title", text: words } });
const subtitle = (id: string, words: string) => ({ id, kind: "text", props: { role: "subtitle", text: words } });

/** The tables of the engine's own classes, not Tailwind's (plan 62 Phase 5): `parts-space-around.test.ts` pins them. */
const ENGINE_TABLES = new Set(["SPACE_ABOVE", "SPACE_BELOW"]);

test("class table: every token value has one literal class string on the tablet and the desktop, prefixed sm: and lg:", () => {
  const tables = Object.entries(classes).filter(
    (entry): entry is [string, DeviceTable<string>] =>
      typeof entry[1] === "object" && entry[1] !== null && "phone" in entry[1] && "tablet" in entry[1] && !ENGINE_TABLES.has(entry[0]),
  );
  assert.ok(tables.length >= 10, "the device tables");
  for (const [name, table] of tables) {
    assert.deepEqual(Object.keys(table.tablet).sort(), Object.keys(table.phone).sort(), `${name}: the same values on every device`);
    for (const [value, tabletClass] of Object.entries(table.tablet)) {
      assert.match(tabletClass, /^sm:\S+( sm:\S+)*$/, `${name}.tablet.${value}`);
      assert.match(table.desktop[value], /^lg:\S+( lg:\S+)*$/, `${name}.desktop.${value}`);
      assert.doesNotMatch(table.phone[value], /(^|\s)(sm|lg|md):/, `${name}.phone.${value}`);
    }
  }
});

test("cascade: the desktop is the base, the tablet keeps it unless it overrides it, the phone keeps the tablet's", () => {
  assert.deepEqual(cascade("m", undefined, undefined, "none"), { desktop: "m", tablet: "m", phone: "m" });
  assert.deepEqual(cascade("m", "s", undefined, "none"), { desktop: "m", tablet: "s", phone: "s" });
  assert.deepEqual(cascade(undefined, undefined, "xl", "none"), { desktop: "none", tablet: "none", phone: "xl" });
  assert.equal(deviceClasses(classes.GAP, { desktop: "l", tablet: "s", phone: "s" }), "gap-4 lg:gap-8");
  assert.equal(deviceClasses(classes.GAP, { desktop: "none", tablet: "none", phone: "xl" }), "gap-12 sm:gap-0");
});

test("box classes: a plain box is a column; tokens add only their classes; a row may reverse on the phone", () => {
  const plain = Part.parse({ id: "a", kind: "box" }) as BoxPart;
  assert.equal(boxClassName(plain, false), "flex flex-col");
  const grid = Part.parse({ id: "a", kind: "box", props: { layout: "grid", columns: 3 }, phone: { columns: 1 }, style: { gap: "m", width: "text", background: "surface" } }) as BoxPart;
  assert.equal(boxClassName(grid, false), "grid grid-cols-1 sm:grid-cols-3 gap-6 mx-auto w-full max-w-3xl bg-surface text-foreground");
  const row = Part.parse({ id: "a", kind: "box", props: { layout: "stack-h" }, phone: { layout: "stack-v", reverse: true }, children: [{ id: "x", kind: "divider" }, { id: "y", kind: "divider" }] }) as BoxPart;
  assert.equal(boxClassName(row, true), "group relative flex flex-col-reverse sm:flex-row sm:flex-wrap");
  const free = Part.parse({ id: "a", kind: "box", props: { layout: "free" } }) as BoxPart;
  assert.equal(boxClassName(free, false), "grid grid-cols-12 gap-6", "today's canvas");
});

test("text classes: the role's own size, a chosen size per device inside the role's range, no colour on an accent box", () => {
  const plain = Part.parse({ id: "t", kind: "text", props: { role: "title", text: "x" } }) as TextPart;
  assert.equal(textClassName(plain, false), "leading-tight text-balance text-3xl md:text-4xl");
  const sized = Part.parse({ id: "t", kind: "text", props: { role: "paragraph", text: "x" }, style: { textSize: "l", textColor: "muted" }, phone: { textSize: "s" } }) as TextPart;
  assert.equal(textClassName(sized, false), "leading-relaxed text-sm sm:text-lg text-muted-foreground");
  assert.equal(textClassName(sized, true), "leading-relaxed text-sm sm:text-lg");
});

test("headings: the section's level for a title, one under after a title, one more in a box after a heading; one h1", () => {
  const html = draw(box([title("a", "Main"), subtitle("b", "Sub"), box([title("c", "Inner"), subtitle("d", "Inner sub")])]), "h1");
  assert.match(html, /<h1[^>]*>Main<\/h1><h2[^>]*>Sub<\/h2><div[^>]*><h2[^>]*>Inner<\/h2><h3[^>]*>Inner sub<\/h3>/);
  // A subtitle with no title before it takes the box's level, so no level is skipped; a second h1 is an h2.
  assert.match(draw(box([subtitle("a", "Alone")])), /<h2[^>]*>Alone<\/h2>/);
  assert.match(draw(box([title("a", "One"), title("b", "Two")]), "h1"), /<h1[^>]*>One<\/h1><h2[^>]*>Two<\/h2>/);
});

test("a clickable box is one link, on its first text, stretched over the box; a button inside sits above it", () => {
  const html = draw(
    box([title("t", "Card"), { id: "p", kind: "text", props: { text: "More" } }, { id: "go", kind: "button", props: { label: "Call", target: { type: "action", action: "call" } } }], {
      props: { link: { type: "link", href: "/contact" } },
    }),
  );
  assert.equal(html.match(/<a /g)?.length, 2, "the card's link and the button");
  assert.match(html, /<section class="group relative flex flex-col"><h2[^>]*><a class="after:absolute[^"]*" href="\/en\/contact">Card<\/a><\/h2><p class="leading-relaxed">More<\/p>/);
  assert.match(html, /<a href="tel:\+302101234567"[^>]*class="[^"]*relative z-10/);
  const noText = draw(box([{ id: "x", kind: "divider" }], { props: { link: { type: "link", href: "/ok" } } }));
  assert.doesNotMatch(noText, /group relative|<a /, "a box with no text draws no unnamed link");
});

test("hiding: a part hidden on a device gets its display back where it shows; hidden everywhere = no markup", () => {
  const html = draw(box([{ id: "a", kind: "text", props: { text: "Phone off" }, phone: { hidden: true } }, { id: "b", kind: "text", props: { text: "Never" }, style: { hidden: true } }]));
  assert.match(html, /<p class="leading-relaxed hidden sm:block">Phone off<\/p>/);
  assert.doesNotMatch(html, /Never/);
});

test("an image needs a path the library serves; decorative = empty description; a button needs somewhere to go", () => {
  const html = draw(box([{ id: "i", kind: "image", props: { src: "content/media/a.png", decorative: true } }]));
  assert.match(html, /<img src="\/media\/a.png" alt=""/);
  const nowhere = draw(box([{ id: "b", kind: "button", props: { label: "Go", target: { bind: "href" } } }]));
  assert.doesNotMatch(nowhere, /<a /, "an unbound target draws no button");
});

test("own lists: one copy per item with its fields bound, ids suffixed, at most the limit; a real <ul>", () => {
  const items = Array.from({ length: PARTS_LIMITS.maxListItems }, (_, index) => ({ title: `Item ${index + 1}` }));
  const html = draw(box([{ id: "l", kind: "list", props: { source: "own", items, limit: 2 }, children: [{ id: "t", kind: "text", props: { text: { bind: "title" } } }] }]));
  assert.match(html, /<ul class="list-none grid grid-cols-1 gap-6"><li[^>]*><p[^>]*>Item 1<\/p><\/li><li[^>]*><p[^>]*>Item 2<\/p><\/li><\/ul>/);
  // The site's data may hold more than a list draws.
  const many: PartsSources = { ...NO_SOURCES, listItems: () => [...items, ...items] };
  const resolved = resolvePartTree(Part.parse(box([{ id: "l", kind: "list", props: { source: "services" }, children: [{ id: "t", kind: "divider" }] }])), many);
  const list = resolved?.kind === "box" ? resolved.children?.[0] : null;
  assert.equal(list?.kind === "list" ? list.children?.length : 0, PARTS_LIMITS.maxListItems);
  assert.deepEqual(list?.kind === "list" ? list.children?.slice(0, 2).map((child) => child.id) : [], ["t-1", "t-2"]);
});

test("a list with no items shows its empty text, or nothing", () => {
  assert.match(draw(box([{ id: "l", kind: "list", props: { source: "services", empty: "None yet" }, children: [{ id: "t", kind: "divider" }] }])), /<p class="text-muted-foreground">None yet<\/p>/);
  assert.doesNotMatch(draw(box([{ id: "l", kind: "list", props: { source: "services" }, children: [{ id: "t", kind: "divider" }] }])), /<ul|<p/);
});

test("components: a use part draws its component with its overrides; a missing one draws nothing", () => {
  const card = Part.parse(box([{ id: "name", kind: "text", props: { text: "Original" } }], { id: "card" }));
  const sources: PartsSources = { ...NO_SOURCES, component: (id) => (id === "card" ? card : null) };
  const html = draw(box([{ id: "u", kind: "use", props: { component: "card", overrides: { name: { text: "Changed" } } } }]), "h2", sources);
  assert.match(html, /<div class="flex flex-col"><p class="leading-relaxed">Changed<\/p><\/div>/);
  assert.doesNotMatch(draw(box([{ id: "u", kind: "use", props: { component: "gone" } }])), /<div/);
});

test("the drawn-parts limit cuts a page's lists, never crashes", () => {
  const items = Array.from({ length: PARTS_LIMITS.maxListItems }, () => ({ title: "x" }));
  const lists = Array.from({ length: PARTS_LIMITS.maxListsPerTree }, (_, index) => ({
    id: `l${index}`,
    kind: "list",
    props: { source: "own", items },
    children: [box([{ id: `a${index}`, kind: "divider" }, { id: `b${index}`, kind: "divider" }], { id: `c${index}` })],
  }));
  const resolved = resolvePartTree(Part.parse(box(lists)), NO_SOURCES);
  let count = 0;
  const walk = (part: Part) => {
    count += 1;
    if (part.kind === "box" || part.kind === "list") part.children?.forEach(walk);
  };
  if (resolved) walk(resolved);
  assert.ok(count <= PARTS_LIMITS.maxDrawnPartsPerPage, `${count} parts drawn`);
});

test("a preset box with `todayHours` is today's hours line with the recipe's class, whatever its children", async () => {
  // The line sits in its own chunk (`next/dynamic`): loaded here, it draws its real markup.
  await loadLazyComponents();
  const todayHours = { hours: [], closures: [], todayLabel: "Today", closedLabel: "Closed" };
  const html = renderToStaticMarkup(
    createElement("div", null, drawPreset({ tree: { id: "h", kind: "box", children: [] }, recipes: { h: { className: "leading-6", todayHours } } }, "h2")),
  );
  assert.equal(html, '<div><p class="leading-6"><span>Today</span> <span data-hero-hours-text=""></span></p></div>');
});

test("pop-ups: the blocks a tree's buttons and boxes open are the page's pop-ups", () => {
  const props = { partsVersion: 1, root: box([{ id: "b", kind: "button", props: { label: "Open", target: { type: "popup", block: "note" } } }]) };
  assert.deepEqual(partsPopupTargets(props), ["note"]);
  assert.match(draw(props.root), /href="#modal-note"/);
});
