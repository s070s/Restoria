import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { overHeroReach } from "@/lib/header-over-hero";
import { headerOverHeroStyleSheet, OVER_HERO_LAYOUTS } from "@/lib/header-over-hero-css";
import { pageFrameClass } from "@/lib/page-rules";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";

/*
 * RS-UI-HDR-OVER: the menu bar over the first screen. The stylesheet is written only for a site that switched it on, is
 * see-through only over a first screen that fills the width and only before a scroll, and moves nothing.
 */

const SHEET = headerOverHeroStyleSheet(true);
const PHONE_AND_UP = SHEET.slice(0, SHEET.indexOf("@media"));
const WIDE = SHEET.slice(SHEET.indexOf("@media"));
const FIRST = 'body:has(main:not([class]) section:is([data-hero-layout="full-bleed"],[data-hero-layout="color-photo"],[data-hero-layout="photo-low"]) h1)';
const open = (reach: string) => `header[data-over-hero="${reach}"]:not([data-header-scrolled])`;

const HERE = fileURLToPath(new URL(".", import.meta.url));
const DOCTOR = parseContent(JSON.parse(readFileSync(join(HERE, "..", "..", "content", "examples", "doctor.content.json"), "utf8")));
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

const themeSheetOf = (content: Content) =>
  createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW }).getThemeStyleSheet();

test("a site that never switched it on gets none of it in its theme stylesheet", () => {
  assert.ok(!themeSheetOf(DOCTOR).includes("data-over-hero"));
});

test("a site that switched it on gets the sheet in its theme stylesheet", () => {
  const on = structuredClone(DOCTOR);
  on.site.header.overHero = true;
  assert.ok(themeSheetOf(on).includes(headerOverHeroStyleSheet(true)));
});

test("switched off: no CSS at all", () => {
  assert.equal(headerOverHeroStyleSheet(false), "");
});

test("see-through only before a scroll, only on a body whose first screen fills the width", () => {
  assert.deepEqual([...OVER_HERO_LAYOUTS], ["full-bleed", "color-photo", "photo-low"]);
  const seeThrough = "{background-color:transparent;border-bottom-color:transparent;box-shadow:none}";
  assert.ok(PHONE_AND_UP.includes(`${FIRST} ${open("all")}${seeThrough}`));
  assert.equal(SHEET.split(seeThrough).length - 1, 2, "one see-through rule per reach, and no other");
  for (const other of ["centered", "split", "text-only"]) assert.ok(!SHEET.includes(other), other);
});

test("see-through only where the first screen lies under the bar: a bare <main>, never a framed page's", () => {
  // Every rule that reaches into the page asks for the bare frame; a framed page's hero starts below the bar.
  for (const [selector] of SHEET.matchAll(/body:has\([^{]*?h1\)/g)) assert.ok(selector.startsWith("body:has(main:not([class]) section"), selector);
  assert.equal(pageFrameClass("home", [{ type: "doctor-hero" }]), "");
  assert.notEqual(pageFrameClass("about", [{ type: "doctor-hero" }]), "");
});

test("the wide reach applies from computer widths only", () => {
  assert.ok(WIDE.startsWith("@media (min-width:1024px){"));
  assert.ok(!PHONE_AND_UP.includes('data-over-hero="wide"'));
  assert.ok(!WIDE.includes('data-over-hero="all"'));
  assert.ok(WIDE.includes(`${FIRST} ${open("wide")}{background-color:transparent`));
});

test("a light-ink first screen turns the text and the logo white; panels and the announcement keep the page's colours", () => {
  const light = `body:has(main:not([class]) section[data-hero-ink="light"] h1) ${open("all")}`;
  // The menu's faded words would fall under 4.5:1 on the strong colour; those inside a drop-down panel keep their own.
  assert.ok(PHONE_AND_UP.includes(`${light} .text-foreground\\/85:not(:is(.bg-popover,.bg-gold) *){color:#fff}`));
  assert.ok(PHONE_AND_UP.includes(`${light}{--foreground:#fff;--gold:#fff;--muted-foreground:#fff}`));
  assert.ok(PHONE_AND_UP.includes(`${light} img{filter:brightness(0) invert(1)}`));
  assert.ok(SHEET.startsWith(":root{--over-hero-foreground:var(--foreground);--over-hero-gold:var(--gold);--over-hero-muted:var(--muted-foreground)}"));
  assert.ok(PHONE_AND_UP.includes(`${light} [data-slot="sheet-trigger"]{color:#fff}`), "the menu button is white too");
  assert.ok(PHONE_AND_UP.includes(`${light} .bg-primary:not(:is(.bg-popover,.bg-gold) *){border-color:#fff}`), "the filled button keeps its shape");
  const panel = `${FIRST} ${open("all")} :is(.bg-popover,.bg-gold)`;
  assert.ok(PHONE_AND_UP.includes(`${panel}{--foreground:var(--over-hero-foreground);--gold:var(--over-hero-gold);--muted-foreground:var(--over-hero-muted)}`));
  assert.ok(PHONE_AND_UP.includes(`${panel} img{filter:none}`));
});

test("logoBacking: the logo keeps its colours on a white circle instead of being painted white; panels' images untouched", () => {
  const backed = headerOverHeroStyleSheet(true, true);
  const light = `body:has(main:not([class]) section[data-hero-ink="light"] h1) ${open("all")}`;
  assert.ok(!backed.includes("invert(1)"), "nothing is painted white");
  assert.ok(backed.includes(`${light} img:not(:is(.bg-popover,.bg-gold) *){background-color:#fff;border-radius:9999px;box-shadow:0 0 0 4px #fff}`));
  assert.ok(backed.includes(`${light.replace('"all"', '"wide"')} img:not(`), "the wide reach too");
  assert.doesNotMatch(backed, /(^|[;{])(height|padding|margin|border-width|display|position)\s*:/, "the ring is a shadow: nothing moves");
  assert.equal(headerOverHeroStyleSheet(false, true), "", "without the menu over the first screen, nothing");
  assert.equal(headerOverHeroStyleSheet(true, false), SHEET, "off is today's sheet");
  const on = structuredClone(DOCTOR);
  on.site.header.overHero = true;
  on.site.header.logoBacking = true;
  assert.ok(themeSheetOf(on).includes(backed));
});

test("no layout jump: the sheet sets no size, space or position", () => {
  assert.doesNotMatch(SHEET, /(^|[;{])(height|padding|margin|border-width|display|position)\s*:/);
});

test("the bar and the top bar are see-through on a computer only, the side panel and the tabs at every width", () => {
  assert.equal(overHeroReach("bar"), "wide");
  assert.equal(overHeroReach("top"), "wide");
  assert.equal(overHeroReach("drawer"), "all");
  assert.equal(overHeroReach("tabs"), "all");
});
