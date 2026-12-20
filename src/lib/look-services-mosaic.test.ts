import assert from "node:assert/strict";
import { test } from "node:test";
import type { ReactNode } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import { NO_SITE_DATA } from "@/lib/parts/parts-data";
import type { ServiceCard } from "@/lib/parts/presets/services";
import { MOSAIC_PATTERN, mosaicKind, mosaicTile } from "@/lib/parts/presets/services-looks";
import type { RecipeMap } from "@/lib/parts/presets/shared";
import { PHOTO_FADE_CLASS, SERVICE_MOSAIC_TEXT_BOX_CLASS, SERVICE_MOSAIC_TILE_CLASS } from "@/lib/parts/recipes";
import { softTintClass } from "@/lib/soft-tints";
import { assertLookSwitch } from "@/lib/test-fixtures/look-switch";
import { DOCTOR_EXAMPLE, fixedReaders, loadContent, parseMarkup, siteHtml } from "@/lib/test-fixtures/spec-harness";

/*
 * «Μωσαϊκό» (RS-UI-V13), a look of the services: equal square tiles of a photo, a soft tint or plain text in a fixed order.
 */

const SERVICE: ServiceCard = {
  slug: "exam",
  name: "Εξέταση",
  description: "Πρώτη γραμμή\nδεύτερη",
  duration: 30,
  iconSrc: null,
  href: "/services/exam",
  photo: { src: "content/media/portrait.svg", url: "/media/portrait.svg", width: 800, height: 1000, alt: "Το ιατρείο" },
};

/** One tile at `index`, drawn alone inside a plain box. */
function drawTile(service: ServiceCard, index: number) {
  const recipes: RecipeMap = {};
  const card = mosaicTile({ id: "tile", service, index, level: "h3", learnMore: "Περισσότερα", learnMoreName: `Περισσότερα: ${service.name}`, recipes });
  const tree = { id: "root", kind: "box" as const, children: [card] };
  const markup = parseMarkup(siteHtml(drawPreset({ tree, recipes }, "h2", NO_SITE_DATA) as ReactNode, "el"));
  const [tile] = markup.children[0].children;
  return { markup, tile };
}

/** A services section as the editor stores it. */
const STORED = { kicker: { el: "Υπηρεσίες", en: "Services" }, title: { el: "Τι προσφέρουμε", en: "What we offer" } };
const CONTENT = loadContent(DOCTOR_EXAMPLE);
const SERVICE_COUNT = CONTENT.practice.services.length;
/** The example's services have no photo of their own, so each is given one of its pictures. */
const PICTURED = {
  ...CONTENT,
  practice: { ...CONTENT.practice, services: CONTENT.practice.services.map((service) => ({ ...service, image: "content/media/portrait.svg" })) },
};

/** The kind each tile of a drawn section really is, in order. */
function drawnKinds(html: string): string[] {
  const tiles = parseMarkup(html)
    .querySelectorAll("a, div")
    .filter((node) => node.attrs.class?.startsWith(SERVICE_MOSAIC_TILE_CLASS));
  return tiles.map((tile) => {
    if (tile.querySelector("img")) return "photo";
    return tile.attrs.class.endsWith(SERVICE_MOSAIC_TEXT_BOX_CLASS) ? "text" : "tint";
  });
}

const patternOf = (count: number) => Array.from({ length: count }, (_, index) => mosaicKind(index));

test("«Μωσαϊκό»: the editor offers it after the present looks, the preview follows, and switching back is identical", () => {
  const readers = fixedReaders(PICTURED);
  const { chosen } = assertLookSwitch({ type: "services", look: "mosaic", variant: "layout", bag: STORED, readers });
  assert.ok(SERVICE_COUNT > 1);
  assert.deepEqual(drawnKinds(chosen), patternOf(SERVICE_COUNT));
});

test("«Μωσαϊκό»: with no service photo to show, every photo place is a tint tile and no picture is drawn", () => {
  const readers = { ...fixedReaders(CONTENT), mediaUrl: () => null };
  const { chosen } = assertLookSwitch({ type: "services", look: "mosaic", bag: STORED, readers });
  assert.ok(!chosen.includes("<img"), chosen);
  assert.deepEqual(
    drawnKinds(chosen),
    patternOf(SERVICE_COUNT).map((kind) => (kind === "photo" ? "tint" : kind)),
  );
});

test("mosaic: the tiles' kinds follow the fixed pattern and then start again", () => {
  assert.deepEqual(MOSAIC_PATTERN, ["photo", "tint", "text", "text", "photo", "tint"]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7].map(mosaicKind), [...MOSAIC_PATTERN, "photo", "tint"]);
});

test("mosaic: a photo tile holds the picture, the fade and the name over it, and no description", () => {
  const { tile } = drawTile(SERVICE, 0);
  assert.equal(tile.attrs.class, SERVICE_MOSAIC_TILE_CLASS);
  assert.equal(tile.querySelector("img")?.attrs.alt, "Το ιατρείο");
  assert.ok(tile.children.some((child) => child.attrs.class === PHOTO_FADE_CLASS));
  assert.equal(tile.querySelector("h3")?.text, SERVICE.name);
  assert.equal(tile.querySelectorAll("p").length, 0);
});

test("mosaic: a tint tile and a text tile draw the name and the text on their own surface", () => {
  for (const [index, surface] of [[1, softTintClass(1)], [2, SERVICE_MOSAIC_TEXT_BOX_CLASS]] as const) {
    const { tile, markup } = drawTile(SERVICE, index);
    assert.equal(tile.attrs.class, `${SERVICE_MOSAIC_TILE_CLASS} ${surface}`);
    assert.equal(tile.querySelector("h3")?.text, SERVICE.name);
    assert.equal(tile.querySelector("p")?.text, SERVICE.description);
    assert.equal(markup.querySelectorAll("img").length, 0);
  }
});

test("mosaic: a photo place with no photo draws the tint tile", () => {
  const { tile, markup } = drawTile({ ...SERVICE, photo: null }, 4);
  assert.equal(tile.attrs.class, `${SERVICE_MOSAIC_TILE_CLASS} ${softTintClass(4)}`);
  assert.equal(tile.querySelector("p")?.text, SERVICE.description);
  assert.equal(markup.querySelectorAll("img").length, 0);
});

test("mosaic: a service with a page makes its whole tile the link, one without is a plain box", () => {
  const { tile } = drawTile(SERVICE, 1);
  assert.equal(tile.tag, "a");
  assert.ok(tile.attrs.href.endsWith("/services/exam"), tile.attrs.href);
  assert.equal(drawTile({ ...SERVICE, href: null }, 1).tile.tag, "div");
});
