import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CREDENTIALS_CARD_CLASS,
  CTA_BAND_BUTTON_CLASS,
  HERO_BUTTON_CLASS,
  QUOTE_CARD_CLASS,
  SERVICE_CARD_CLASS,
  SERVICE_CARD_LINKED_CLASS,
  SERVICE_PHOTO_CARD_CLASS,
  SERVICE_PHOTO_CARD_LINKED_CLASS,
  SERVICES_ALL_BUTTON_CLASS,
} from "@/lib/parts/recipes";
import { lookStyleSheet } from "@/lib/theme";
import {
  BUTTON_RADIUS_ROUNDED,
  CARD_RADIUS,
  CORNER_RADIUS,
  floatingRoomRules,
  ROUNDED_BUTTON_SELECTORS,
  isFloatingMenuBar,
  MENU_INSET,
  MENU_RADIUS_PHONE,
  MENU_RADIUS_WIDE,
  resolveButtons,
  resolveCorners,
  resolveMenuBar,
  SHAPE_BUTTONS,
  SHAPE_CHOICES,
  SHAPE_CORNERS,
  SHAPE_DEFAULTS,
  SHAPE_MENU_BARS,
  shapeStyleSheet,
  withShape,
  type ShapeTheme,
} from "@/lib/theme-shape";

/** DRK1112: `theme.shape`, the roundness — keywords, resolvers, the stylesheet and the editor's one write. */

test("the keyword lists, in the order the editor shows them, and the default of each choice (today's look)", () => {
  assert.deepEqual([...SHAPE_CORNERS], ["square", "standard", "soft", "round"]);
  assert.deepEqual([...SHAPE_BUTTONS], ["pill", "rounded"]);
  assert.deepEqual([...SHAPE_MENU_BARS], ["bar", "floating"]);
  assert.deepEqual({ ...SHAPE_DEFAULTS }, { corners: "standard", buttons: "pill", menuBar: "bar" });
  for (const key of ["corners", "buttons", "menuBar"] as const) assert.ok((SHAPE_CHOICES[key] as readonly string[]).includes(SHAPE_DEFAULTS[key]), key);
});

test("resolvers: a missing key, an empty shape and a value that is none of the keywords all mean today's look", () => {
  for (const shape of [undefined, {}, { corners: "oval" }, { buttons: 3 }, { menuBar: null }]) {
    const loose = shape as Parameters<typeof resolveCorners>[0];
    assert.equal(resolveCorners(loose), "standard", JSON.stringify(shape));
    assert.equal(resolveButtons(loose), "pill", JSON.stringify(shape));
    assert.equal(resolveMenuBar(loose), "bar", JSON.stringify(shape));
  }
  assert.equal(resolveCorners({ corners: "round" }), "round");
  assert.equal(resolveButtons({ buttons: "rounded" }), "rounded");
  assert.equal(resolveMenuBar({ menuBar: "floating" }), "floating");
  assert.equal(isFloatingMenuBar({}), false);
  assert.equal(isFloatingMenuBar({ shape: { menuBar: "bar" } }), false);
  assert.equal(isFloatingMenuBar({ shape: { menuBar: "floating" } }), true);
});

test("shapeStyleSheet: nothing for a missing shape and for every keyword that names today's look", () => {
  assert.equal(shapeStyleSheet({}), "");
  assert.equal(shapeStyleSheet({ shape: {} }), "");
  assert.equal(shapeStyleSheet({ shape: { corners: "standard", buttons: "pill", menuBar: "bar" } }), "");
  assert.equal(lookStyleSheet({}), "", "the seam theme.ts adds to the page is empty too");
});

/** The rule that puts the cards one step above the fields, written once per corners value that is not today's. */
const CARD_RULE = ":root:root .m-card{border-radius:calc(var(--radius) * 1.4)}";
/** The rule that turns the pill buttons into `rounded` ones. */
const BUTTON_RULE = ":root:root .m-button,:root:root .site-button.rounded-full{border-radius:var(--shape-button-radius)}";

test("shapeStyleSheet corners: each value sets --radius and puts the m-card boxes a step above the fields", () => {
  assert.equal(shapeStyleSheet({ shape: { corners: "square" } }), `:root:root{--radius:0rem}${CARD_RULE}`, "0rem, so calc(var(--radius) * 0.6) stays a length");
  assert.equal(shapeStyleSheet({ shape: { corners: "soft" } }), `:root:root{--radius:0.75rem}${CARD_RULE}`);
  assert.equal(shapeStyleSheet({ shape: { corners: "round" } }), `:root:root{--radius:1.25rem}${CARD_RULE}`);
  assert.equal(shapeStyleSheet({ shape: { corners: "standard" } }), "", "today's corners write nothing, not even the card rule");
  assert.equal(CARD_RADIUS, "calc(var(--radius) * 1.4)", "the --radius-xl of globals.css, which @theme inline does not emit as a variable");
});

test("shapeStyleSheet buttons: rounded sets --shape-button-radius and applies it to m-button and to every pill Button; pill writes nothing", () => {
  assert.equal(shapeStyleSheet({ shape: { buttons: "rounded" } }), `:root:root{--shape-button-radius:${BUTTON_RADIUS_ROUNDED}}${BUTTON_RULE}`);
  assert.equal(ROUNDED_BUTTON_SELECTORS, ":root:root .m-button,:root:root .site-button.rounded-full");
  assert.equal(shapeStyleSheet({ shape: { buttons: "pill" } }), "");
});

test("shapeStyleSheet menuBar: floating sets the inset and the phone corner, and a pill from lg up; bar writes nothing", () => {
  assert.equal(
    shapeStyleSheet({ shape: { menuBar: "floating" } }),
    `:root:root{--shape-menu-inset:${MENU_INSET};--shape-menu-radius:${MENU_RADIUS_PHONE}}${floatingRoomRules()}@media (min-width:64rem){:root:root{--shape-menu-radius:${MENU_RADIUS_WIDE}}}`,
  );
  assert.equal(shapeStyleSheet({ shape: { menuBar: "bar" } }), "");
  assert.equal(MENU_INSET, "0.75rem", "12 px");
});

test("shapeStyleSheet: the three choices together keep one variables rule, then the card and button rules, then the lg pill rule", () => {
  assert.equal(
    shapeStyleSheet({ shape: { corners: "round", buttons: "rounded", menuBar: "floating" } }),
    `:root:root{--radius:1.25rem;--shape-button-radius:0.75rem;--shape-menu-inset:0.75rem;--shape-menu-radius:1.5rem}${CARD_RULE}${BUTTON_RULE}${floatingRoomRules()}@media (min-width:64rem){:root:root{--shape-menu-radius:9999px}}`,
  );
  assert.equal(shapeStyleSheet({ shape: { corners: "round", buttons: "pill", menuBar: "bar" } }), `:root:root{--radius:1.25rem}${CARD_RULE}`, "pill and bar write nothing");
  assert.equal(lookStyleSheet({ shape: { corners: "soft" } }), `:root:root{--radius:0.75rem}${CARD_RULE}`);
});

test("a floating bar is a card on a phone and a pill from lg; the corner values are lengths a stylesheet can hold", () => {
  assert.equal(MENU_RADIUS_PHONE, "1.5rem");
  assert.equal(MENU_RADIUS_WIDE, "9999px");
  for (const radius of Object.values(CORNER_RADIUS)) assert.match(radius, /^\d+(\.\d+)?rem$/);
  assert.equal(CORNER_RADIUS.standard, "0.375rem", "standard is the radius globals.css ships");
});

test("withShape stores a choice, removes the key for today's look and removes shape with its last key; the theme given is not changed", () => {
  const theme: ShapeTheme & { tokens: object } = { tokens: {} };
  const rounded = withShape(theme, "corners", "round");
  assert.deepEqual(rounded.shape, { corners: "round" });
  assert.equal("shape" in theme, false, "the theme it was given is not changed");
  const both = withShape(rounded, "buttons", "rounded");
  assert.deepEqual(both.shape, { corners: "round", buttons: "rounded" });
  assert.deepEqual(withShape(both, "corners", "standard").shape, { buttons: "rounded" });
  const back = withShape(withShape(both, "corners", "standard"), "buttons", "pill");
  assert.ok(!Object.hasOwn(back, "shape"), "everything as before stores nothing");
  assert.deepEqual(withShape(theme, "menuBar", "bar"), theme, "choosing today's look on a theme that has none changes nothing");
});

test("the hook classes: cards carry m-card and buttons m-button, so the later streams can style them without new markup", () => {
  for (const card of [SERVICE_CARD_CLASS, SERVICE_CARD_LINKED_CLASS, SERVICE_PHOTO_CARD_CLASS, SERVICE_PHOTO_CARD_LINKED_CLASS, QUOTE_CARD_CLASS, CREDENTIALS_CARD_CLASS]) {
    assert.ok(card.split(" ").includes("m-card"), card);
  }
  for (const button of [HERO_BUTTON_CLASS, CTA_BAND_BUTTON_CLASS, SERVICES_ALL_BUTTON_CLASS]) {
    assert.ok(button.split(" ").includes("m-button"), button);
  }
});
