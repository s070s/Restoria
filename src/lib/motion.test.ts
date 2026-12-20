import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MOTION_NOTE, MOTION_SECTION_NOTE, MotionEditor } from "@/app/admin/motion-editor";
import { rowMenuItems } from "@/app/admin/outline";
import { SectionRenderer, type SectionEditorMarks, type SectionSlotProps } from "@/components/sections";
import { HOVER_EFFECTS } from "@/lib/animation/schema";
import { resolveSections, visibleSectionIndices } from "@/lib/content-resolve";
import { sectionAnnouncement } from "@/lib/outline-dnd";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import { isSectionMotionOff, setSectionMotionOff, type Page, type SectionEntry } from "@/lib/section-ops";
import { lookStyleSheet } from "@/lib/theme";
import { shapeStyleSheet } from "@/lib/theme-shape";
import { EN as EN_MOTION } from "@/lib/ui-text/en/drk1112-motion";
import el from "@/messages/el.json";
import {
  MOTION_ATTRIBUTE,
  MOTION_LEVELS,
  MOTION_VALUES,
  MOTION_VARIABLE_NAMES,
  motionAttribute,
  motionStyleSheet,
  resolveMotionLevel,
  sectionMotionOff,
  withMotionLevel,
  type MotionTheme,
} from "@/lib/motion";

/** DRK1112: `theme.motion`, the motion level — keyword list, resolver, attribute, stylesheet and the editor's one write. */

test("the three levels, in the order the editor shows them, each with a value for every variable", () => {
  assert.deepEqual([...MOTION_LEVELS], ["off", "calm", "lively"]);
  for (const level of MOTION_LEVELS) {
    assert.deepEqual(Object.keys(MOTION_VALUES[level]).sort(), [...MOTION_VARIABLE_NAMES].sort(), level);
    for (const value of Object.values(MOTION_VALUES[level])) assert.match(value, /^\d+(px|ms)$/, `${level}: ${value}`);
  }
  for (const name of MOTION_VARIABLE_NAMES) assert.match(name, /^--motion-[a-z-]+$/);
});

test("the levels are ordered by how much moves: off is zero, calm is more than off and strictly less than lively, in every variable", () => {
  const number = (level: (typeof MOTION_LEVELS)[number], name: (typeof MOTION_VARIABLE_NAMES)[number]) => parseFloat(MOTION_VALUES[level][name]);
  for (const name of MOTION_VARIABLE_NAMES) {
    assert.equal(number("off", name), 0, `off ${name}`);
    assert.ok(number("off", name) < number("calm", name), `off < calm: ${name}`);
    assert.ok(number("calm", name) < number("lively", name), `calm < lively: ${name}`);
  }
});

test("calm is clearly seen (not smaller or quicker than the engine's entrance before levels existed, 32 px over 700 ms) and lively clearly more (DRK1113)", () => {
  assert.deepEqual(MOTION_VALUES.calm, {
    "--motion-reveal-distance": "28px",
    "--motion-reveal-duration": "750ms",
    "--motion-stagger": "90ms",
    "--motion-lift-distance": "4px",
    "--motion-lift-duration": "220ms",
    "--motion-welcome-distance": "18px",
    "--motion-welcome-duration": "700ms",
    "--motion-image-fade": "500ms",
    "--motion-page-fade": "250ms",
  });
  assert.deepEqual(MOTION_VALUES.lively, {
    "--motion-reveal-distance": "48px",
    "--motion-reveal-duration": "900ms",
    "--motion-stagger": "120ms",
    "--motion-lift-distance": "6px",
    "--motion-lift-duration": "240ms",
    "--motion-welcome-distance": "28px",
    "--motion-welcome-duration": "850ms",
    "--motion-image-fade": "650ms",
    "--motion-page-fade": "320ms",
  });
  // A site that names no level keeps the CSS fallbacks of `.reveal-pending` and `.reveal-in`: 32 px over 700 ms.
  assert.ok(parseFloat(MOTION_VALUES.calm["--motion-reveal-duration"]) >= 700, "calm is not quicker than a site without a level");
  assert.ok(parseFloat(MOTION_VALUES.calm["--motion-reveal-distance"]) >= 24, "calm rises a visible distance");
  assert.ok(parseFloat(MOTION_VALUES.calm["--motion-lift-distance"]) >= 4);
  assert.ok(parseFloat(MOTION_VALUES.calm["--motion-image-fade"]) > 0 && parseFloat(MOTION_VALUES.calm["--motion-page-fade"]) > 0, "calm fades photos and the page too");
});

test("resolveMotionLevel: a missing motion, a missing level and a value that is no level all name none", () => {
  for (const theme of [{}, { motion: {} }, { motion: { level: "wild" } }, { motion: { level: 3 } }, { motion: { level: null } }]) {
    assert.equal(resolveMotionLevel(theme as Parameters<typeof resolveMotionLevel>[0]), null, JSON.stringify(theme));
  }
  for (const level of MOTION_LEVELS) assert.equal(resolveMotionLevel({ motion: { level } }), level);
});

test("motionAttribute: nothing without a level (the <html> a site always had), data-motion with one", () => {
  assert.deepEqual(motionAttribute({}), {});
  assert.deepEqual(motionAttribute({ motion: {} }), {});
  assert.equal(MOTION_ATTRIBUTE, "data-motion");
  assert.deepEqual(motionAttribute({ motion: { level: "calm" } }), { "data-motion": "calm" });
  assert.deepEqual(motionAttribute({ motion: { level: "off" } }), { "data-motion": "off" });
});

test("motionStyleSheet: nothing without a level; one :root:root rule with every variable of the level otherwise", () => {
  assert.equal(motionStyleSheet({}), "");
  assert.equal(motionStyleSheet({ motion: {} }), "");
  assert.equal(lookStyleSheet({ motion: {} }), "", "the seam theme.ts adds to the page is empty too");
  assert.equal(
    motionStyleSheet({ motion: { level: "calm" } }),
    ":root:root{--motion-reveal-distance:28px;--motion-reveal-duration:750ms;--motion-stagger:90ms;--motion-lift-distance:4px;--motion-lift-duration:220ms;--motion-welcome-distance:18px;--motion-welcome-duration:700ms;--motion-image-fade:500ms;--motion-page-fade:250ms}",
  );
  for (const level of MOTION_LEVELS) {
    const css = motionStyleSheet({ motion: { level } });
    assert.ok(css.startsWith(":root:root{") && css.endsWith("}"), css);
    for (const name of MOTION_VARIABLE_NAMES) assert.ok(css.includes(`${name}:${MOTION_VALUES[level][name]}`), `${level} ${name}`);
  }
  assert.equal(lookStyleSheet({ motion: { level: "off" } }), motionStyleSheet({ motion: { level: "off" } }));
});

test("the look seam writes roundness then motion, each only when set", () => {
  const both = lookStyleSheet({ shape: { corners: "soft" }, motion: { level: "off" } });
  assert.ok(both.startsWith(shapeStyleSheet({ shape: { corners: "soft" } }) + ":root:root{--motion-reveal-distance:0px"), both);
});

test("withMotionLevel stores the level, null removes the key and with it motion; the theme given is not changed", () => {
  const theme: MotionTheme & { tokens: object } = { tokens: {} };
  const calm = withMotionLevel(theme, "calm");
  assert.deepEqual(calm.motion, { level: "calm" });
  assert.equal("motion" in theme, false, "the theme it was given is not changed");
  assert.deepEqual(withMotionLevel(calm, "lively").motion, { level: "lively" });
  const back = withMotionLevel(calm, null);
  assert.ok(!Object.hasOwn(back, "motion"), "«as before» stores nothing");
  assert.deepEqual(withMotionLevel(theme, null), theme);
});

test("withMotionLevel(theme, null) keeps motion.components and removes motion only when nothing else is left in it", () => {
  const components = { button: { hover: { effect: HOVER_EFFECTS[1] } } } as const;
  const theme: MotionTheme & { tokens: object } = { tokens: {}, motion: { level: "lively", components } };
  const back = withMotionLevel(theme, null);
  assert.deepEqual(back.motion, { components }, "«Όπως πριν» does not wipe the component defaults");
  assert.deepEqual(theme.motion, { level: "lively", components }, "the theme it was given is not changed");
  assert.deepEqual(withMotionLevel(back, "calm").motion, { level: "calm", components }, "setting the level again keeps them");
  const levelOnly: MotionTheme & { tokens: object } = { tokens: {}, motion: { level: "calm" } };
  assert.ok(!Object.hasOwn(withMotionLevel(levelOnly, null), "motion"), "a level alone: motion goes with it");
  const componentsOnly: MotionTheme & { tokens: object } = { tokens: {}, motion: { components } };
  assert.deepEqual(withMotionLevel(componentsOnly, null).motion, { components }, "no level to remove: components stay");
});

test("sectionMotionOff: only «off» opts a section out", () => {
  assert.equal(sectionMotionOff({}), false);
  assert.equal(sectionMotionOff({ motion: "off" }), true);
  assert.equal(sectionMotionOff({ motion: "calm" }), false);
  assert.equal(sectionMotionOff({ motion: true }), false);
});

// ---- DRK1112 stream 4: the section opt-out, the outline's toggle, the choice list and the preview ----------------------

const HERE = fileURLToPath(new URL(".", import.meta.url));
const COVERAGE = parseContent(JSON.parse(readFileSync(join(HERE, "test-fixtures", "golden", "coverage.content.json"), "utf8")));
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

function extrasWithMotionOff(index: number): Content {
  const doc = structuredClone(COVERAGE);
  const page = doc.pages.find((candidate) => candidate.slug === "extras");
  assert.ok(page && page.sections.length > 2);
  page.sections[index] = { ...page.sections[index], motion: "off" } as SectionEntry;
  return doc;
}

function renderExtras(doc: Content, editor?: SectionEditorMarks): string {
  const readers = createReaders(doc, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
  const page = readers.getPage("extras", "el");
  assert.ok(page);
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: page.sections, locale: "el", readers, editor })));
}

const WRAPPER = '<div data-motion="off" class="contents">';

test("resolveSections carries `motion: off` to the section it belongs to, and writes nothing for the others", () => {
  const doc = extrasWithMotionOff(1);
  const page = doc.pages.find((candidate) => candidate.slug === "extras")!;
  const resolved = resolveSections(doc, page.sections, "el");
  assert.equal(resolved[1].motion, "off");
  assert.deepEqual(resolved.map((section) => Object.hasOwn(section, "motion")), resolved.map((_, index) => index === 1));
  const plain = resolveSections(COVERAGE, COVERAGE.pages.find((candidate) => candidate.slug === "extras")!.sections, "el");
  assert.ok(plain.every((section) => !Object.hasOwn(section, "motion")), "a document that sets none resolves exactly as before");
});

test("a public page: one section that opted out sits in a display:contents wrapper with data-motion=off; no other markup changes", () => {
  const plain = renderExtras(COVERAGE);
  assert.ok(!plain.includes("data-motion"), "no wrapper, no attribute, for a site whose sections follow the site");
  const html = renderExtras(extrasWithMotionOff(1));
  assert.equal(html.split(WRAPPER).length - 1, 1);
  assert.ok(html.includes(`${WRAPPER}<`), "it wraps the section's own markup");
  const start = html.indexOf(WRAPPER);
  assert.equal(html.slice(0, start), plain.slice(0, start), "everything before the section is as it was");
  assert.equal(html.length, plain.length + WRAPPER.length + "</div>".length, "the wrapper's two tags are the only addition");
  assert.equal(html.slice(-200), plain.slice(-200), "everything after it is as it was");
});

test("the editor's frame: the slot is told which section opted out (it carries data-motion itself), and the section is not wrapped twice", () => {
  const doc = extrasWithMotionOff(1);
  const seen: (string | undefined)[] = [];
  const Slot = ({ index, type, motion, children }: SectionSlotProps) => {
    seen.push(motion);
    return createElement("editor-slot", { "data-index": index, "data-type": type, "data-motion": motion }, children);
  };
  const raw = doc.pages.find((candidate) => candidate.slug === "extras")!.sections;
  const indices = visibleSectionIndices(doc, raw);
  const html = renderExtras(doc, { indices, keys: indices.map((index) => sectionKey(raw[index])), Slot });
  assert.equal(seen.filter((motion) => motion === "off").length, 1);
  assert.equal(seen.filter((motion) => motion === undefined).length, seen.length - 1);
  assert.ok(!html.includes('class="contents"'), "no extra wrapper in the frame");
  assert.equal(html.split('data-motion="off"').length - 1, 1);
});

test("setSectionMotionOff / isSectionMotionOff: an inline section opts out and back in, storing nothing when it follows the site", () => {
  const page: Page = { slug: "home", enabled: true, seo: null, nav: null, sections: [{ type: "prose", props: {} }, { type: "faq", props: {} }] };
  const off = setSectionMotionOff(page, 1, true);
  assert.equal(isSectionMotionOff(off.sections[1]), true);
  assert.equal(isSectionMotionOff(off.sections[0]), false);
  assert.equal(sectionKey(off.sections[1]), sectionKey(page.sections[1]), "the row and the selection follow the section");
  assert.equal(off.sections[0], page.sections[0], "the other entries are the same objects");
  assert.equal(setSectionMotionOff(off, 1, true), off, "already off: the same page back, so no undo step");
  const back = setSectionMotionOff(off, 1, false);
  assert.ok(!Object.hasOwn(back.sections[1], "motion"), "back on the site's motion: the key is removed, nothing is stored");
  assert.deepEqual(back.sections[1], page.sections[1]);
  assert.equal(setSectionMotionOff(page, 1, false), page, "following the site already: the same page");
  assert.equal(setSectionMotionOff(page, 7, true), page, "no such row");
  const placed: Page = { ...page, sections: [{ $ref: "cta", mode: "synced", props: null }] };
  assert.equal(setSectionMotionOff(placed, 0, true), placed, "a block placement has no motion of its own");
  assert.equal(isSectionMotionOff(placed.sections[0]), false);
});

test("the outline's ⋮⋮ menu offers «Χωρίς κίνηση» as a ticked item, for an inline section only, and runs toggle-motion on that row", () => {
  const page: Page = { slug: "home", enabled: true, seo: null, nav: null, sections: [{ type: "prose", props: {} }, { type: "faq", props: {}, motion: "off" }, { $ref: "cta", mode: "synced", props: null }] };
  const ran: [string, number][] = [];
  const itemOf = (index: number) => rowMenuItems({ page, index, mac: false, run: (command, at) => ran.push([command, at]) }).find((item) => item.label === "Χωρίς κίνηση");
  assert.equal(itemOf(0)?.kind, "checkbox");
  assert.equal(itemOf(0)?.checked, false);
  assert.equal(itemOf(1)?.checked, true, "ticked while the section keeps still");
  assert.equal(itemOf(2), undefined, "a block placement has none");
  itemOf(1)?.onSelect();
  assert.deepEqual(ran, [["toggle-motion", 1]]);
  assert.equal(itemOf(0)?.disabled, undefined, "a section the page needs to keep visible can still be made still");
});

test("the section command runs through the shell: one committed step, announced, and undoable like hide", () => {
  const source = readFileSync(join(HERE, "..", "app", "admin", "shell", "use-section-commands.ts"), "utf8");
  assert.match(source, /case "toggle-motion": \{[\s\S]*setSectionMotionOff\(activePage, index, !off\)[\s\S]*sectionAnnouncement\(off \? "motionOn" : "motionOff", label\)/);
  assert.match(readFileSync(join(HERE, "..", "app", "admin", "editor-context.ts"), "utf8"), /\| "toggle-motion"/);
  assert.equal(sectionAnnouncement("motionOff", "«Ερωτήσεις»"), "Η ενότητα «Ερωτήσεις» δεν έχει πια κίνηση.");
  assert.equal(sectionAnnouncement("motionOn", "Ερωτήσεις"), "Η ενότητα «Ερωτήσεις» ακολουθεί ξανά την κίνηση του ιστότοπου.");
});

test("the Στυλ list: «Όπως πριν» first, then the three levels in order, each with a sentence; the choice is a theme edit through withMotionLevel", () => {
  const theme = { motion: { level: "calm" as const } } as Content["theme"];
  const html = renderToStaticMarkup(createElement(MotionEditor, { value: theme, onChange: () => undefined }));
  const offered = (html.match(/<input[^>]*type="radio"[^>]*>/g) ?? []).map((input) => /value="([^"]*)"/.exec(input)?.[1]);
  assert.deepEqual(offered, ["", ...MOTION_LEVELS]);
  assert.equal(html.match(/type="radio"/g)?.length, 4);
  assert.equal(html.match(/checked=""/g)?.length, 1, "one choice is ticked");
  assert.match(html, /checked="" value="calm"/);
  for (const words of ["Όπως πριν", "Καμία κίνηση", "Ήρεμη (προτεινόμενη)", "Ζωντανή", "δεν βλέπει καμία κίνηση", "Χωρίς κίνηση"]) assert.ok(html.includes(words), words);
  const none = renderToStaticMarkup(createElement(MotionEditor, { value: {} as Content["theme"], onChange: () => undefined }));
  assert.match(none, /checked="" value=""/, "a site with no level shows «Όπως πριν»");
});

test("every Greek text of the motion editor and the outline toggle has its English", () => {
  const texts = [MOTION_NOTE, MOTION_SECTION_NOTE, "Ήρεμη (προτεινόμενη)", "Χωρίς κίνηση", "Όπως πριν", "Καμία κίνηση", "Ζωντανή", "Η ενότητα «{name}» δεν έχει πια κίνηση.", "Η ενότητα «{name}» ακολουθεί ξανά την κίνηση του ιστότοπου."];
  for (const text of texts) assert.ok(typeof EN_MOTION[text] === "string" && EN_MOTION[text].length > 0, text);
});

test("the preview frame follows the draft's level (data-motion on its root) and the slot carries the section's opt-out", () => {
  const frame = readFileSync(join(HERE, "..", "app", "admin", "preview", "PreviewApp.tsx"), "utf8");
  assert.match(frame, /const motionLevel = resolveMotionLevel\(message\?\.content\.theme \?\? \{\}\);/);
  assert.match(frame, /root\.setAttribute\(MOTION_ATTRIBUTE, motionLevel\)/);
  assert.match(frame, /root\.removeAttribute\(MOTION_ATTRIBUTE\)/);
  // The slot also carries the section's entrance marks when it has one (RS-ANIM-03), after its opt-out.
  assert.match(frame, /<SectionSlot index=\{index\} type=\{section\.type\} motion=\{section\.motion\} \{\.\.\.\(entrance \? \{ animation: entrance \} : \{\}\)\}>/);
  const overlay = readFileSync(join(HERE, "..", "app", "admin", "preview", "preview-overlay.tsx"), "utf8");
  assert.match(overlay, /data-motion=\{motion\}/);
});

test("the built <html> and the section opt-out use one spelling: data-motion, «off»", () => {
  const layout = readFileSync(join(HERE, "..", "app", "[locale]", "layout.tsx"), "utf8");
  assert.match(layout, /\{\.\.\.motionAttribute\(builtReaders\.content\.theme\)\}/);
  const sections = readFileSync(join(HERE, "..", "components", "sections", "index.tsx"), "utf8");
  assert.ok(sections.includes(`<div data-motion="off" className="contents">`));
  assert.equal(MOTION_ATTRIBUTE, "data-motion");
});

test("the header the menu-bar shadow is drawn on keeps the classes the stylesheet names (fixed inset-x-0 top-0)", () => {
  const navbar = readFileSync(join(HERE, "..", "components", "layout", "navbar.tsx"), "utf8");
  assert.ok(navbar.includes('"fixed inset-x-0 top-0 z-40 overflow-x-clip transition-all duration-300"'));
  assert.ok(readFileSync(join(HERE, "..", "app", "globals.css"), "utf8").includes("header.fixed.inset-x-0.top-0"));
});

test("the hero's welcome has its two targets in every layout: the specialty paragraph right after the name, and the m-button links", () => {
  const recipes = readFileSync(join(HERE, "parts", "recipes.ts"), "utf8");
  assert.ok(recipes.includes('HERO_BUTTON_CLASS = "m-button '), "the hero's buttons carry the hook class");
  for (const specialty of ["HERO_SPECIALTY_CLASS", "HERO_CENTERED_SPECIALTY_CLASS", "HERO_FULL_BLEED_SPECIALTY_CLASS"]) {
    assert.match(recipes, new RegExp(`${specialty} = "[^"]*font-display`), `${specialty} is a font-display paragraph`);
  }
  const preset = readFileSync(join(HERE, "parts", "presets", "doctor-hero.ts"), "utf8");
  // The name is drawn right before the specialty in all six layouts, so `h1 + p.font-display` finds the specialty and nothing else.
  assert.equal(preset.match(/nameOf\("doctor-hero-name"[^\n]*\n\s*lineOf\("doctor-hero-specialty"/g)?.length, 6);
});
