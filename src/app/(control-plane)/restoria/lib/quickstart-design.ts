/**
 * «Αρχείο γρήγορης έναρξης», the design choices (plan §3.1 «Επιλογές εμφάνισης»). Applied after the seeded variation,
 * so a choice the file names wins and a choice it leaves empty stays the seed's own. The choice lists are generated from the
 * constants the editor itself uses (`THEME_KITS`, `DOCTOR_HERO_LAYOUTS`, the field specs' layout options, `MOBILE_MENUS`).
 *
 * `applyQuickstartDesign(content, design)` also holds the portrait-free hero fix: a hero layout that draws a portrait
 * is never left on a site that has none (unless the file names that layout itself).
 */
import { variantOf, withVariant } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import { DOCTOR_HERO_LAYOUTS, heroEditorFields } from "@/lib/doctor-hero";
import type { Content } from "@/lib/schema";
import { MOBILE_MENUS } from "@/lib/mobile-layout";
import { MOTION_LEVELS, resolveEnterExtra, resolveMotionLevel, withEnterExtra, withMotionLevel, type MotionLevel } from "@/lib/motion";
import { DEFAULT_SECTION_BACKGROUND, SECTION_BAND_PATTERNS, resolveSectionBackground, resolveSectionFocus, withSectionBackground, withSectionFocus, type SectionBackground, type SectionFocusMode } from "@/lib/section-look";
import { applyKit, kitById, kitOf, THEME_KITS } from "@/lib/theme-kits";
import { resolveButtons, resolveCorners, resolveMenuBar, SHAPE_BUTTONS, SHAPE_CORNERS, SHAPE_MENU_BARS, withShape, type ShapeButtons, type ShapeCorners, type ShapeMenuBar } from "@/lib/theme-shape";
import { frameKey, IMAGE_FRAMES } from "@/lib/image-frame";
import { aliasedChoice, ENTER_EXTRA_CHOICES, NO_LOOK, QUICKSTART_DESIGN_KEYS, QUICKSTART_FOCUS_CHOICES, type QuickstartDesignKey } from "./client-preset";
import { propsOf, rec, sectionsOfType, type Doc } from "./quickstart-smart";
import type { DesignChoices } from "./quickstart-types";

type DesignInput = Readonly<Partial<Record<QuickstartDesignKey, string>>>;

/** The section type each layout choice sets, and the page's choice name. */
const LAYOUT_SECTION: Readonly<Record<"home" | "about" | "services" | "contact", string>> = {
  home: "doctor-hero",
  about: "about-doctor",
  services: "services",
  contact: "contact-details",
};

/** The layout keywords of a section type, from its field spec (`[]` when the type has no layout choice). */
function layoutOptions(type: string): string[] {
  return specFor(type)?.variant?.options.map((option) => option.value) ?? [];
}

/** Every design choice's allowed values, generated (never typed twice). */
export function designChoiceLists(): Readonly<Record<QuickstartDesignKey, readonly string[]>> {
  const kits = THEME_KITS.map((kit) => kit.id);
  return {
    style: kits,
    palette: kits,
    fonts: kits,
    home: [...DOCTOR_HERO_LAYOUTS],
    about: layoutOptions(LAYOUT_SECTION.about),
    services: layoutOptions(LAYOUT_SECTION.services),
    contact: layoutOptions(LAYOUT_SECTION.contact),
    phoneMenu: [...MOBILE_MENUS],
    corners: [...SHAPE_CORNERS],
    buttons: [...SHAPE_BUTTONS],
    menuBar: [...SHAPE_MENU_BARS],
    motion: [...MOTION_LEVELS],
    photoFrame: [...IMAGE_FRAMES],
    sectionBackground: [NO_LOOK, ...SECTION_BAND_PATTERNS],
    sectionFocus: [NO_LOOK, ...QUICKSTART_FOCUS_CHOICES],
    enterExtra: ENTER_EXTRA_CHOICES.map(String),
  };
}

/** The sections that draw the doctor's portrait: the home hero (split layout) and the about page. */
const PORTRAIT_SECTIONS: readonly string[] = ["doctor-hero", "about-doctor"];

/**
 * The portrait's frame (`portraitFrame`, written only for «Ελεύθερη» or «Χωρίς φόντο»; «Με πλαίσιο» is the absence of the key,
 * as in the editor, so a seed and a framed choice never carry one).
 */
function setPortraitFrame(content: Doc, frame: string): void {
  for (const type of PORTRAIT_SECTIONS) {
    for (const { section } of sectionsOfType(content, type)) {
      const props = { ...propsOf(section) };
      if (frame === "framed") delete props[frameKey("portrait")];
      else props[frameKey("portrait")] = frame;
      section.props = props;
    }
  }
}

/** The section background a choice names: none removes it, a pattern keeps the new-site colours and edge. */
function sectionBackgroundOf(choice: string): SectionBackground | null {
  if (choice === NO_LOOK) return null;
  return { ...NEW_SITE_SECTION_BACKGROUND, colors: [...NEW_SITE_SECTION_BACKGROUND.colors], pattern: choice as SectionBackground["pattern"] };
}

/** The motion level of a new site whose file names none: the calm set (the Owner's rule), never the engine's older values. */
const NEW_SITE_MOTION_LEVEL: MotionLevel = "calm";

/** The look of the sections of a new site (RS-SITE-LOOK-01): alternating page and tint bands with a soft edge, the focus fade (the blur is gone), 350 ms more on every entrance. */
const NEW_SITE_SECTION_BACKGROUND: Readonly<SectionBackground> = DEFAULT_SECTION_BACKGROUND;
const NEW_SITE_SECTION_FOCUS: SectionFocusMode = "fade";
const NEW_SITE_ENTER_EXTRA = 350;

/** The choices of `design` that name no existing value (so a typo is told to the Owner, never silently random). */
export function invalidDesignChoices(design: DesignChoices | DesignInput): { key: QuickstartDesignKey; value: string }[] {
  const lists = designChoiceLists();
  const invalid: { key: QuickstartDesignKey; value: string }[] = [];
  for (const key of QUICKSTART_DESIGN_KEYS) {
    const value = (design as DesignInput)[key];
    if (value && !lists[key].includes(aliasedChoice(key, value))) invalid.push({ key, value });
  }
  return invalid;
}

/** Whether a hero layout draws the portrait. */
export function layoutDrawsPortrait(layout: string): boolean {
  return (DOCTOR_HERO_LAYOUTS as readonly string[]).includes(layout) && heroEditorFields(layout as (typeof DOCTOR_HERO_LAYOUTS)[number]).includes("portrait");
}

function setLayout(content: Doc, key: "home" | "about" | "services" | "contact", value: string): void {
  const type = LAYOUT_SECTION[key];
  const spec = specFor(type);
  if (!spec) return;
  for (const { section } of sectionsOfType(content, type)) section.props = withVariant(spec, propsOf(section), value);
}

/** The theme with the kit's colours only, or its fonts only. */
function themePart(theme: Content["theme"], kitId: string, part: "palette" | "fonts"): Content["theme"] {
  const kit = kitById(kitId);
  if (!kit) return theme;
  const withKit = applyKit(theme, kit);
  return part === "palette" ? { ...theme, tokens: withKit.tokens } : { ...theme, fonts: withKit.fonts };
}

/**
 * `content` with the file's design choices applied, then the portrait-free hero fix. A value that names nothing is skipped
 * (`invalidDesignChoices` tells the caller beforehand). Pure: a copy comes back.
 */
export function applyQuickstartDesign(content: Content, design: DesignInput): Content {
  const copy = structuredClone(content) as unknown as Doc & { theme: Content["theme"] };
  const inside = designChoiceLists();
  const valid = (key: QuickstartDesignKey): string | undefined => {
    const named = design[key];
    const value = named && aliasedChoice(key, named);
    return value && inside[key].includes(value) ? value : undefined;
  };
  const style = valid("style");
  if (style) copy.theme = applyKit(copy.theme, kitById(style) ?? THEME_KITS[0]);
  const palette = valid("palette");
  if (palette) copy.theme = themePart(copy.theme, palette, "palette");
  const fonts = valid("fonts");
  if (fonts) copy.theme = themePart(copy.theme, fonts, "fonts");
  for (const key of ["home", "about", "services", "contact"] as const) {
    const value = valid(key);
    if (value) setLayout(copy, key, value);
  }
  const menu = valid("phoneMenu");
  if (menu) rec(rec(copy.site).header).mobileMenu = menu;
  // The roundness: a choice left empty keeps what the style gave (today's look, nothing stored); `withShape` stores
  // nothing for the keyword that names it, so «standard» and an empty cell give the same site.
  const corners = valid("corners");
  if (corners) copy.theme = withShape(copy.theme, "corners", corners as ShapeCorners);
  const buttons = valid("buttons");
  if (buttons) copy.theme = withShape(copy.theme, "buttons", buttons as ShapeButtons);
  const menuBar = valid("menuBar");
  if (menuBar) copy.theme = withShape(copy.theme, "menuBar", menuBar as ShapeMenuBar);
  copy.theme = withMotionLevel(copy.theme, (valid("motion") as MotionLevel | undefined) ?? NEW_SITE_MOTION_LEVEL);
  // The look of the sections and the slower entrances (RS-SITE-LOOK-01): what every new site is made with.
  // A choice left empty is that default; «none» (or 0 ms) switches the look off.
  const background = valid("sectionBackground");
  copy.theme = withSectionBackground(copy.theme, sectionBackgroundOf(background ?? NEW_SITE_SECTION_BACKGROUND.pattern));
  const focus = valid("sectionFocus");
  copy.theme = withSectionFocus(copy.theme, focus === undefined ? NEW_SITE_SECTION_FOCUS : focus === NO_LOOK ? null : (focus as SectionFocusMode));
  const enterExtra = valid("enterExtra");
  copy.theme = withEnterExtra(copy.theme, enterExtra === undefined ? NEW_SITE_ENTER_EXTRA : Number(enterExtra));
  const photoFrame = valid("photoFrame");
  if (photoFrame) setPortraitFrame(copy, photoFrame);
  if (!valid("home")) fixPortraitFreeHero(copy);
  return copy as unknown as Content;
}

/** A hero layout that draws a portrait on a site with no portrait becomes the first layout that draws none. */
function fixPortraitFreeHero(content: Doc): void {
  const free = DOCTOR_HERO_LAYOUTS.find((layout) => !layoutDrawsPortrait(layout)) ?? "centered";
  const spec = specFor("doctor-hero");
  for (const { section } of sectionsOfType(content, "doctor-hero")) {
    const props = propsOf(section);
    const hasPortrait = typeof props.portrait === "string" && props.portrait !== "";
    const layout = spec ? variantOf(spec, props) : undefined;
    if (hasPortrait || !layout || !layoutDrawsPortrait(layout)) continue;
    section.props = spec ? withVariant(spec, props, free) : props;
  }
}

/** The design a site shows now, for the export (the file marks it «Δεν αλλάζει με την εισαγωγή»); `seed` is the kept one. */
export function readDesign(content: Content, seed?: number): DesignChoices {
  const doc = content as unknown as Doc;
  const design: DesignChoices = {};
  const kit = kitOf(content.theme);
  if (kit) design.style = kit.id;
  for (const key of ["home", "about", "services", "contact"] as const) {
    const type = LAYOUT_SECTION[key];
    const spec = specFor(type);
    const found = sectionsOfType(doc, type)[0];
    const layout = spec && found ? variantOf(spec, propsOf(found.section)) : undefined;
    if (layout) design[key] = layout;
  }
  const menu = rec(rec(doc.site).header).mobileMenu;
  design.phoneMenu = typeof menu === "string" ? menu : "drawer";
  design.corners = resolveCorners(content.theme.shape);
  design.buttons = resolveButtons(content.theme.shape);
  design.menuBar = resolveMenuBar(content.theme.shape);
  // A site that names no level moves as the engine always did, which is none of the three: nothing is written.
  const level = resolveMotionLevel(content.theme);
  if (level) design.motion = level;
  const frames = PORTRAIT_SECTIONS.flatMap((type) => sectionsOfType(doc, type)).map(({ section }) => propsOf(section)[frameKey("portrait")]);
  // The first frame that is not «framed» (the home hero and the about page may differ); «framed» only when neither has another.
  if (frames.length > 0) design.photoFrame = (frames.find((frame) => frame === "free" || frame === "plain") as string | undefined) ?? "framed";
  design.sectionBackground = resolveSectionBackground(content.theme)?.pattern ?? NO_LOOK;
  design.sectionFocus = resolveSectionFocus(content.theme) === null ? NO_LOOK : "fade";
  const enterExtra = String(resolveEnterExtra(content.theme));
  if (ENTER_EXTRA_CHOICES.map(String).includes(enterExtra)) design.enterExtra = enterExtra;
  if (seed !== undefined) design.seed = seed;
  return design;
}
